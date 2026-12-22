import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.join(ROOT, '.env');
const TUNNEL_FILE = path.join(ROOT, 'server', 'data', 'tunnel-url.json');
const PORT = Number(process.env.PORT || 3000);
const HEALTH_INTERVAL_MS = 30_000;
const HEALTH_FAIL_LIMIT = 3;

function findBinary(explicitEnv, absCandidates, fallbackName) {
  const candidates = [explicitEnv, ...absCandidates, fallbackName].filter(Boolean);
  for (const candidate of candidates) {
    if (candidate === fallbackName || fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

const cfBin = findBinary(
  process.env.CLOUDFLARED_PATH,
  [
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'cloudflared', 'cloudflared.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'cloudflared', 'cloudflared.exe'),
  ],
  null
);

const npxBin = findBinary(
  process.env.NPX_PATH,
  [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs', 'npx.cmd'),
  ],
  'npx.cmd'
);

const sshBin =
  process.env.ALLOW_LHR === '1'
    ? findBinary(
        process.env.SSH_PATH,
        [path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'OpenSSH', 'ssh.exe')],
        'ssh'
      )
    : null;

const ngrokBin =
  process.env.ALLOW_NGROK === '1'
    ? findBinary(
        process.env.NGROK_PATH,
        [
          path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python311', 'Scripts', 'ngrok.exe'),
          path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'ngrok.exe'),
        ],
        null
      )
    : null;

function saveTunnelUrl(url) {
  fs.mkdirSync(path.dirname(TUNNEL_FILE), { recursive: true });
  fs.writeFileSync(
    TUNNEL_FILE,
    JSON.stringify({ url, updatedAt: new Date().toISOString() }, null, 2),
    'utf8'
  );

  if (fs.existsSync(ENV_PATH)) {
    const content = fs.readFileSync(ENV_PATH, 'utf8');
    const next = content.match(/^MINI_APP_URL=/m)
      ? content.replace(/^MINI_APP_URL=.*$/m, `MINI_APP_URL=${url}`)
      : `${content.trimEnd()}\nMINI_APP_URL=${url}\n`;
    fs.writeFileSync(ENV_PATH, next, 'utf8');
  }
}

async function probeUrl(url, skipNgrokHeader = false) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${url}/api/health`, {
      signal: controller.signal,
      headers: skipNgrokHeader ? { 'ngrok-skip-browser-warning': '1' } : undefined,
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return false;
    const body = await res.json().catch(() => null);
    if (!body || body.ok !== true) return false;

    const htmlController = new AbortController();
    const htmlTimer = setTimeout(() => htmlController.abort(), 8000);
    const htmlRes = await fetch(`${url}/`, {
      signal: htmlController.signal,
      redirect: 'manual',
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
        ...(skipNgrokHeader ? { 'ngrok-skip-browser-warning': '1' } : {}),
      },
    });
    clearTimeout(htmlTimer);
    if (htmlRes.status !== 200) return false;
    const html = await htmlRes.text();
    return html.includes('id="root"');
  } catch {
    return false;
  }
}

async function waitUntilHealthy(url, isNgrok, maxWaitMs = 35_000) {
  await new Promise((resolve) => setTimeout(resolve, 2000));
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    if (await probeUrl(url, isNgrok)) return true;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return false;
}

const providers = [
  ...(npxBin ? ['tunnelmole'] : []),
  ...(cfBin ? ['cloudflared'] : []),
  ...(sshBin ? ['localhost.run'] : []),
  ...(ngrokBin ? ['ngrok'] : []),
];
if (providers.length === 0) {
  throw new Error('No supported tunnel binary (tunnelmole/npx, cloudflared, ssh, ngrok) was found.');
}
console.log(`[live] Fast tunnel priority (no interstitial): ${providers.join(' -> ')}`);

const serverProc = spawn('node', ['dist/index.js'], {
  cwd: path.join(ROOT, 'server'),
  stdio: 'inherit',
});

serverProc.on('exit', (code) => {
  console.error(`[live] Server exited with code ${code}`);
  process.exit(code ?? 1);
});

let tunnelProc = null;
let currentUrl = '';
let activeProvider = providers[0];
let restarting = false;
let failCount = 0;

function killTunnel() {
  if (!tunnelProc) return;
  const proc = tunnelProc;
  tunnelProc = null;
  try {
    if (process.platform === 'win32' && proc.pid) {
      spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      proc.kill();
    }
  } catch {
    // ignore
  }
}

function nextProviderAfter(provider) {
  const idx = providers.indexOf(provider);
  return providers[(idx + 1) % providers.length];
}

function startTunnel(provider, reason) {
  if (restarting) return;
  restarting = true;
  failCount = 0;
  activeProvider = provider;
  killTunnel();
  console.log(`[live] Starting ${provider} tunnel (${reason})...`);

  const child =
    provider === 'tunnelmole'
      ? spawn('cmd.exe', ['/c', npxBin, '--yes', 'tunnelmole', String(PORT)], {
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      : provider === 'localhost.run'
        ? spawn(
            sshBin,
            [
              '-T',
              '-o',
              'StrictHostKeyChecking=no',
              '-o',
              'UserKnownHostsFile=NUL',
              '-o',
              'BatchMode=yes',
              '-o',
              'ExitOnForwardFailure=yes',
              '-o',
              'ServerAliveInterval=25',
              '-o',
              'ServerAliveCountMax=3',
              '-R',
              `80:127.0.0.1:${PORT}`,
              'nokey@localhost.run',
            ],
            { stdio: ['ignore', 'pipe', 'pipe'] }
          )
        : provider === 'cloudflared'
          ? spawn(cfBin, ['tunnel', '--protocol', 'http2', '--url', `http://127.0.0.1:${PORT}`, '--no-autoupdate'], {
              stdio: ['ignore', 'pipe', 'pipe'],
            })
          : spawn(ngrokBin, ['http', `http://127.0.0.1:${PORT}`, '--log=stdout'], {
              stdio: ['ignore', 'pipe', 'pipe'],
            });

  tunnelProc = child;
  let lastCandidate = '';
  let urlCaptured = false;
  const pattern =
    provider === 'tunnelmole'
      ? /https:\/\/[a-z0-9.-]+\.tunnelmole\.net/i
      : provider === 'localhost.run'
        ? /https:\/\/[a-z0-9.-]+\.lhr\.life/i
        : provider === 'cloudflared'
          ? /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i
          : /url=(https:\/\/[a-z0-9.-]+\.ngrok[-a-z0-9.]*)/i;
  const fallback = nextProviderAfter(provider);

  const handleChunk = (chunk) => {
    const text = chunk.toString();

    const match = text.match(pattern);
    if (match) {
      const candidateUrl = match[1] || match[0];
      const shouldProcess =
        candidateUrl !== lastCandidate && (!urlCaptured || provider === 'localhost.run');
      if (shouldProcess) {
        urlCaptured = true;
        lastCandidate = candidateUrl;
        console.log(`[live] Assigned (${provider}) -> ${candidateUrl} (verifying HTTP 200 JSON...)`);
        waitUntilHealthy(candidateUrl, provider === 'ngrok').then((healthy) => {
          if (tunnelProc !== child || candidateUrl !== lastCandidate) return;
          if (!healthy) {
            console.warn(`[live] ${candidateUrl} failed DNS/HTTP check — failing over to ${fallback}...`);
            restarting = false;
            startTunnel(fallback, `${provider} DNS/HTTP failed`);
            return;
          }
          currentUrl = candidateUrl;
          saveTunnelUrl(candidateUrl);
          restarting = false;
          console.log(`[live] VERIFIED FAST & LIVE -> ${candidateUrl}`);
        });
      }
    }

    if (provider === 'cloudflared' && /Unauthorized:\s*Tunnel not found/i.test(text)) {
      console.warn('[live] Cloudflare tunnel expired — failing over...');
      restarting = false;
      setTimeout(() => startTunnel(fallback, 'cloudflared expired'), 1000);
    }
  };

  child.stdout.on('data', handleChunk);
  child.stderr.on('data', handleChunk);

  child.on('exit', (code) => {
    if (tunnelProc === child) {
      tunnelProc = null;
      console.warn(`[live] ${provider} exited (${code}) — switching to ${fallback} in 3s...`);
      restarting = false;
      setTimeout(() => startTunnel(fallback, `${provider} exited`), 3000);
    }
  });

  setTimeout(() => {
    if (tunnelProc === child && !urlCaptured) {
      console.warn(`[live] ${provider} timed out — switching to ${fallback}...`);
      restarting = false;
      startTunnel(fallback, `${provider} timeout`);
    }
  }, 25_000).unref();
}

startTunnel(activeProvider, 'initial boot');

setInterval(async () => {
  if (!currentUrl || restarting) return;
  const ok = await probeUrl(currentUrl, activeProvider === 'ngrok');
  if (ok) {
    failCount = 0;
    return;
  }
  failCount += 1;
  console.warn(`[live] Health check failed (${failCount}/${HEALTH_FAIL_LIMIT}) for ${currentUrl}`);
  if (failCount >= HEALTH_FAIL_LIMIT) {
    startTunnel(nextProviderAfter(activeProvider), 'health check failed');
  }
}, HEALTH_INTERVAL_MS).unref();

process.on('uncaughtException', (err) => {
  console.error('[live] uncaughtException:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[live] unhandledRejection:', reason);
});
process.on('exit', (code) => {
  console.error(`[live] process exiting with code ${code}`);
});

const shutdown = () => {
  console.log('[live] Shutting down...');
  killTunnel();
  serverProc.kill();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
