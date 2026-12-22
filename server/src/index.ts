import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import cors from 'cors';

dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });
dotenv.config();
import express, { type NextFunction, type Request, type Response } from 'express';
import { getDemoIdentity, verifyTelegramInitData, type VerifiedIdentity } from './auth.js';
import { createTelegramBot, promptManagerGiftReceived } from './bot.js';
import { buildUsdPriceMap, getExchangeRates } from './rates.js';
import {
  computeLeaderboards,
  computeStats,
  computeWallets,
  createSharedDeal,
  getDealsForUser,
  getOrCreateUser,
  getUserPhotoUrl,
  markDeliveredBySeller,
  topUpWallet,
  updateDealStatus,
  updateEscrowFlagsByAdmin,
  updatePayout,
  updatePreferences,
  withdrawWallet,
} from './store.js';
import type { BootstrapPayload, DealStatus } from './types.js';

const PORT = Number(process.env.PORT || 3000);
const BOT_TOKEN = (process.env.BOT_TOKEN || '').trim();
const BRAND_NAME = (process.env.BRAND_NAME || 'Playerok').trim();
const MINI_APP_URL = (process.env.MINI_APP_URL || `http://localhost:${PORT}`).trim();
const ALLOW_DEV_PREVIEW = process.env.ALLOW_DEV_PREVIEW !== 'false';
const WELCOME_MEDIA_PATH = (process.env.WELCOME_MEDIA_PATH || '').trim() || undefined;
const ADMIN_IDS = (process.env.ADMIN_IDS || '')
  .split(',')
  .map((item) => Number(item.trim()))
  .filter((num) => Number.isFinite(num) && num > 0);
let activeBotUsername = '';
let managerLabel = ADMIN_IDS[0] ? `ID ${ADMIN_IDS[0]}` : 'Manager';
let managerUrl = ADMIN_IDS[0] ? `tg://user?id=${ADMIN_IDS[0]}` : '';

declare global {
  namespace Express {
    interface Request {
      identity?: VerifiedIdentity;
    }
  }
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

function resolveIdentity(req: Request, res: Response, next: NextFunction): void {
  const initData = req.header('x-telegram-init-data') || (typeof req.query.initData === 'string' ? req.query.initData : undefined);
  const verified = verifyTelegramInitData(initData, BOT_TOKEN);
  if (verified) {
    req.identity = verified;
    next();
    return;
  }
  if (ALLOW_DEV_PREVIEW) {
    req.identity = getDemoIdentity();
    next();
    return;
  }
  res.status(401).json({ error: 'Valid Telegram initData required' });
}

async function buildBootstrapPayload(identity: VerifiedIdentity): Promise<BootstrapPayload> {
  const user = getOrCreateUser(identity);
  const { rates, updatedAt } = await getExchangeRates();
  const usdPriceMap = buildUsdPriceMap(rates);
  const wallets = computeWallets(user, usdPriceMap);
  const isAdminIdentity =
    identity.id.startsWith('tg_') && ADMIN_IDS.includes(Number(identity.id.slice(3)));
  const deals = getDealsForUser(user, activeBotUsername || undefined, isAdminIdentity);
  const tradingVolumeUsd = Number(
    deals
      .filter((deal) => deal.status !== 'cancelled')
      .reduce((sum, deal) => sum + deal.amount * (usdPriceMap[deal.currency] ?? 0), 0)
      .toFixed(2)
  );

  return {
    brandName: BRAND_NAME,
    isDemoMode: !identity.isTelegramUser,
    isAdmin: isAdminIdentity,
    managerLabel,
    managerUrl,
    user: {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      username: user.username,
      photoUrl: user.photoUrl,
      isTelegramUser: user.isTelegramUser,
      joinedAt: user.joinedAt,
      tradingVolumeUsd,
    },
    preferences: user.preferences,
    payout: user.payout,
    wallets,
    deals,
    transactions: user.transactions,
    stats: computeStats(deals),
    leaders: computeLeaderboards(user),
    rates,
    ratesUpdatedAt: updatedAt,
  };
}

const TUNNEL_FILE = path.resolve(process.cwd(), 'data', 'tunnel-url.json');

function getMiniAppUrl(): string {
  try {
    if (fs.existsSync(TUNNEL_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TUNNEL_FILE, 'utf8')) as { url?: string };
      if (parsed.url && parsed.url.startsWith('https://')) {
        return parsed.url.trim();
      }
    }
  } catch {
    // Fallback to env URL
  }
  return MINI_APP_URL;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    brandName: BRAND_NAME,
    botConfigured: Boolean(BOT_TOKEN),
    miniAppUrl: getMiniAppUrl(),
  });
});

app.get('/api/bootstrap', resolveIdentity, async (req, res) => {
  try {
    const payload = await buildBootstrapPayload(req.identity!);
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

const avatarCache = new Map<
  string,
  { buf: Buffer | null; contentType: string; expiresAt: number }
>();

app.get('/api/avatar/:tgId', async (req, res) => {
  const tgId = String(req.params.tgId || '').trim();
  if (!/^\d{4,20}$/.test(tgId)) {
    res.status(400).end();
    return;
  }

  const cached = avatarCache.get(tgId);
  if (cached && cached.expiresAt > Date.now()) {
    if (!cached.buf) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', cached.contentType);
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.end(cached.buf);
    return;
  }

  let imgBuf: Buffer | null = null;
  let contentType = 'image/jpeg';

  if (bot && BOT_TOKEN) {
    try {
      const photos = await bot.api.getUserProfilePhotos(Number(tgId), { limit: 1 });
      const sizes = photos.photos?.[0];
      if (sizes && sizes.length > 0) {
        const picked = sizes.length >= 2 ? sizes[1] : sizes[0];
        const file = await bot.api.getFile(picked.file_id);
        if (file.file_path) {
          const ac = new AbortController();
          const t = setTimeout(() => ac.abort(), 5000);
          try {
            const resp = await fetch(`https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`, {
              signal: ac.signal,
            });
            if (resp.ok) {
              imgBuf = Buffer.from(await resp.arrayBuffer());
              contentType = resp.headers.get('content-type') || 'image/jpeg';
            }
          } finally {
            clearTimeout(t);
          }
        }
      }
    } catch {
      // Fallback below
    }
  }

  if (!imgBuf) {
    const fallbackUrl = getUserPhotoUrl(`tg_${tgId}`);
    if (fallbackUrl) {
      try {
        const ac = new AbortController();
        const t = setTimeout(() => ac.abort(), 5000);
        try {
          const resp = await fetch(fallbackUrl, { signal: ac.signal });
          if (resp.ok) {
            imgBuf = Buffer.from(await resp.arrayBuffer());
            contentType = resp.headers.get('content-type') || 'image/jpeg';
          }
        } finally {
          clearTimeout(t);
        }
      } catch {
        // Leave null
      }
    }
  }

  avatarCache.set(tgId, {
    buf: imgBuf,
    contentType,
    expiresAt: Date.now() + (imgBuf ? 30 * 60_000 : 5 * 60_000),
  });

  if (!imgBuf) {
    res.status(404).end();
    return;
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=1800');
  res.end(imgBuf);
});

const LEADER_ASSETS_DIR = path.resolve(process.cwd(), 'assets', 'leaders');

app.get('/api/leader-avatar/:id', (req, res) => {
  const id = String(req.params.id || '').trim();
  if (!/^lb_[1-9]\d*$/.test(id)) {
    res.status(404).end();
    return;
  }
  const filePath = path.resolve(LEADER_ASSETS_DIR, `${id}.jpg`);
  if (!filePath.startsWith(LEADER_ASSETS_DIR) || !fs.existsSync(filePath)) {
    res.status(404).end();
    return;
  }
  res.setHeader('Content-Type', 'image/jpeg');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(filePath);
});

app.get('/api/rates', async (_req, res) => {
  try {
    res.json(await getExchangeRates());
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/leaderboard', resolveIdentity, (req, res) => {
  try {
    const user = getOrCreateUser(req.identity!);
    const boards = computeLeaderboards(user);
    const raw = String(req.query.period || 'all');
    const period = raw === 'month' || raw === 'week' ? raw : 'all';
    res.json({ period, entries: boards[period] });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/wallets/:code/topup', resolveIdentity, async (req, res) => {
  try {
    const user = getOrCreateUser(req.identity!);
    await topUpWallet(user, String(req.params.code), Number(req.body?.amount));
    res.json(await buildBootstrapPayload(req.identity!));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/wallets/:code/withdraw', resolveIdentity, async (req, res) => {
  try {
    const user = getOrCreateUser(req.identity!);
    await withdrawWallet(user, String(req.params.code), Number(req.body?.amount), req.body?.destination);
    res.json(await buildBootstrapPayload(req.identity!));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.put('/api/payout', resolveIdentity, async (req, res) => {
  try {
    const user = getOrCreateUser(req.identity!);
    await updatePayout(user, String(req.body?.method || 'Bank card'), String(req.body?.value || ''));
    res.json(await buildBootstrapPayload(req.identity!));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.patch('/api/profile/preferences', resolveIdentity, async (req, res) => {
  try {
    const user = getOrCreateUser(req.identity!);
    await updatePreferences(user, {
      theme: req.body?.theme,
      language: req.body?.language,
      cardSkin: req.body?.cardSkin,
      hideZero: req.body?.hideZero,
    });
    res.json(await buildBootstrapPayload(req.identity!));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/deals', resolveIdentity, async (req, res) => {
  try {
    const user = getOrCreateUser(req.identity!);
    const deal = await createSharedDeal(
      user,
      {
        title: String(req.body?.title || ''),
        description: String(req.body?.description || ''),
        amount: Number(req.body?.amount),
        currency: String(req.body?.currency || 'STARS'),
        direction: req.body?.direction === 'buying' ? 'buying' : 'selling',
        counterparty: String(req.body?.counterparty || ''),
      },
      activeBotUsername || undefined
    );
    res.status(201).json({ deal, bootstrap: await buildBootstrapPayload(req.identity!) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.patch('/api/deals/:id/status', resolveIdentity, async (req, res) => {
  try {
    const isAdminUser =
      req.identity!.id.startsWith('tg_') && ADMIN_IDS.includes(Number(req.identity!.id.slice(3)));
    if (!isAdminUser) {
      res.status(403).json({ error: 'Only the authorized middleman can update deal status.' });
      return;
    }
    const status = req.body?.status as DealStatus;
    if (status !== 'active' && status !== 'completed' && status !== 'cancelled') {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }
    const freshUser = getOrCreateUser(req.identity!);
    await updateDealStatus(freshUser, String(req.params.id), status, true);
    res.json(await buildBootstrapPayload(req.identity!));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.patch('/api/deals/:id/escrow', resolveIdentity, async (req, res) => {
  try {
    const isAdminUser =
      req.identity!.id.startsWith('tg_') && ADMIN_IDS.includes(Number(req.identity!.id.slice(3)));
    if (!isAdminUser) {
      res.status(403).json({ error: 'Only the authorized middleman can update escrow flags.' });
      return;
    }
    await updateEscrowFlagsByAdmin(String(req.params.id), {
      paidViaTelegramStars:
        typeof req.body?.paidViaTelegramStars === 'boolean' ? req.body.paidViaTelegramStars : undefined,
      giftReceived: typeof req.body?.giftReceived === 'boolean' ? req.body.giftReceived : undefined,
    });
    res.json(await buildBootstrapPayload(req.identity!));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/deals/:id/delivered', resolveIdentity, async (req, res) => {
  try {
    const user = getOrCreateUser(req.identity!);
    const updated = await markDeliveredBySeller(String(req.params.id), user.id);
    promptManagerGiftReceived(bot, ADMIN_IDS, updated);
    res.json(await buildBootstrapPayload(req.identity!));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

const webappDist = path.resolve(process.cwd(), '..', 'webapp', 'dist');
if (fs.existsSync(webappDist)) {
  const MIME_BY_EXT: Record<string, string> = {
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.json': 'application/json; charset=utf-8',
  };

  // Cache pre-gzipped JS/CSS/HTML in memory keyed by mtimeMs for sub-millisecond serving
  const staticGzCache = new Map<string, { mtimeMs: number; gz: Buffer; mime: string }>();

  app.use((req, res, next) => {
    if (req.method !== 'GET' || !/\bgzip\b/.test(req.header('accept-encoding') || '')) {
      next();
      return;
    }
    const rel = req.path === '/' ? '/index.html' : req.path;
    const ext = path.extname(rel).toLowerCase();
    const mime = MIME_BY_EXT[ext];
    if (!mime) {
      next();
      return;
    }
    const filePath = path.resolve(webappDist, `.${rel}`);
    if (!filePath.startsWith(webappDist)) {
      next();
      return;
    }
    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
    } catch {
      next();
      return;
    }
    if (stat.isDirectory()) {
      next();
      return;
    }

    let entry = staticGzCache.get(filePath);
    if (!entry || entry.mtimeMs !== stat.mtimeMs) {
      const raw = fs.readFileSync(filePath);
      const gz = zlib.gzipSync(raw, { level: 6 });
      entry = { mtimeMs: stat.mtimeMs, gz, mime };
      staticGzCache.set(filePath, entry);
    }

    res.setHeader('Content-Type', entry.mime);
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader(
      'Cache-Control',
      ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable'
    );
    res.setHeader('Content-Length', String(entry.gz.length));
    res.end(entry.gz);
  });

  app.use(express.static(webappDist, { maxAge: '365d', immutable: true, index: false }));
  app.get('/{*splat}', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(webappDist, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.json({
      message: `${BRAND_NAME} API running. Build webapp first (npm run build) or open Vite dev server.`,
    });
  });
}

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] ${BRAND_NAME} listening on http://0.0.0.0:${PORT}`);
  console.log(`[server] Mini App URL: ${getMiniAppUrl()}`);
});

const bot = createTelegramBot({
  token: BOT_TOKEN,
  getMiniAppUrl,
  brandName: BRAND_NAME,
  welcomeMediaPath: WELCOME_MEDIA_PATH,
  adminIds: ADMIN_IDS,
  onBotReady: (username) => {
    activeBotUsername = username;
  },
  onManagerInfo: (info) => {
    if (info.label) managerLabel = info.label;
    if (info.url) managerUrl = info.url;
  },
});

if (bot) {
  bot.start({
    onStart: (info) => {
      activeBotUsername = info.username || '';
      console.log(`[bot] Connected as @${info.username}`);
    },
  });
} else {
  console.log('[bot] BOT_TOKEN not set — running in Mini App preview mode.');
}

const shutdown = async () => {
  server.close();
  if (bot) await bot.stop();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
