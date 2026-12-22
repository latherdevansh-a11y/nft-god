import fs from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const LINUX_FONT_CANDIDATES = [
  '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf',
];
const AVAILABLE_LINUX_FONTS = LINUX_FONT_CANDIDATES.filter((p) => fs.existsSync(p));

export interface ReceiptInput {
  brandName: string;
  dealId: string;
  amount: number;
  currency: string;
  timestampIso?: string;
  feePercent?: number;
  operationId?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatNum(value: number): string {
  const isInt = Math.abs(value - Math.round(value)) < 1e-6;
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: isInt ? 0 : 2,
  });
}

function formatTimestamp(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return iso || new Date().toISOString();
  return date.toLocaleString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function shortOpId(opId: string): string {
  if (opId.length <= 18) return opId;
  return `${opId.slice(0, 10)}...${opId.slice(-6)}`;
}

function splitBrand(brandName: string): { first: string; second: string } {
  const clean = brandName.trim() || 'Playerok';
  const mid = clean.match(/[A-Z]/g)?.length === 2
    ? clean.slice(1).search(/[A-Z]/) + 1
    : Math.max(1, Math.round(clean.length * 0.72));
  return {
    first: clean.slice(0, mid),
    second: clean.slice(mid),
  };
}

function buildZigzagPath(x: number, y: number, w: number, h: number, toothW = 24, toothH = 14): string {
  const teeth = Math.floor(w / toothW);
  const actualW = w / teeth;
  const parts: string[] = [`M ${x} ${y + toothH}`];

  for (let i = 0; i < teeth; i += 1) {
    const midX = x + i * actualW + actualW / 2;
    const endX = x + (i + 1) * actualW;
    parts.push(`L ${midX.toFixed(1)} ${y}`);
    parts.push(`L ${endX.toFixed(1)} ${y + toothH}`);
  }

  parts.push(`L ${x + w} ${y + h - toothH}`);

  for (let i = teeth - 1; i >= 0; i -= 1) {
    const midX = x + i * actualW + actualW / 2;
    const endX = x + i * actualW;
    parts.push(`L ${midX.toFixed(1)} ${y + h}`);
    parts.push(`L ${endX.toFixed(1)} ${y + h - toothH}`);
  }

  parts.push('Z');
  return parts.join(' ');
}

function buildBarcodeRects(seedText: string, startX: number, y: number, width: number, height: number): string {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const nextRand = () => {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    return ((hash >>> 0) % 1000) / 1000;
  };

  const rects: string[] = [];
  let cursor = startX;
  const end = startX + width;

  // Quiet guard bars on left
  rects.push(`<rect x="${cursor}" y="${y}" width="4" height="${height}" fill="#0f172a"/>`);
  cursor += 8;
  rects.push(`<rect x="${cursor}" y="${y}" width="4" height="${height}" fill="#0f172a"/>`);
  cursor += 10;

  while (cursor < end - 20) {
    const r = nextRand();
    const barW = r < 0.42 ? 3 : r < 0.72 ? 5 : r < 0.9 ? 8 : 11;
    const gapW = nextRand() < 0.55 ? 4 : nextRand() < 0.85 ? 7 : 10;
    if (cursor + barW > end - 18) break;
    rects.push(`<rect x="${cursor.toFixed(1)}" y="${y}" width="${barW}" height="${height}" fill="#0f172a"/>`);
    cursor += barW + gapW;
  }

  // Guard bars on right
  rects.push(`<rect x="${end - 12}" y="${y}" width="4" height="${height}" fill="#0f172a"/>`);
  rects.push(`<rect x="${end - 4}" y="${y}" width="4" height="${height}" fill="#0f172a"/>`);
  return rects.join('');
}

export function renderPaymentReceiptPng(input: ReceiptInput): Buffer {
  const feePct = Number.isFinite(input.feePercent) && (input.feePercent ?? 0) > 0 ? (input.feePercent ?? 0) : 0;
  const feeAmount = Number(((input.amount * feePct) / 100).toFixed(2));
  const totalAmount = Number((input.amount + feeAmount).toFixed(2));

  const receiptNo = input.dealId.slice(-6).toUpperCase();
  const opId = input.operationId || `pay_${input.dealId}`;
  const opShort = shortOpId(opId);
  const { first, second } = splitBrand(input.brandName);
  const timeText = formatTimestamp(input.timestampIso);
  const dealText = `#${input.dealId}`;
  const amountText = `${formatNum(input.amount)} ${input.currency}`;
  const feeText = `${formatNum(feeAmount)} ${input.currency}`;
  const totalText = `−${formatNum(totalAmount)}`;
  const totalFullText = `−${formatNum(totalAmount)} ${input.currency}`;

  const W = 760;
  const H = 1265;
  const rx = 44;
  const ry = 44;
  const rw = W - rx * 2;
  const rh = H - ry * 2;
  const paperPath = buildZigzagPath(rx, ry, rw, rh, 28, 15);
  const barcodeSvg = buildBarcodeRects(opId, rx + 42, 924, rw - 84, 108);

  const leftCol = rx + 42;
  const rightCol = rx + rw - 42;

  const row = (y: number, label: string, valueSvg: string, dotStart: number, dotEnd: number) => `
    <text x="${leftCol}" y="${y}" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="25" font-weight="500" fill="#64748b">${escapeXml(label)}</text>
    <line x1="${dotStart}" y1="${y - 4}" x2="${dotEnd}" y2="${y - 4}" stroke="#cbd5e1" stroke-width="2.5" stroke-dasharray="3,8" stroke-linecap="round"/>
    ${valueSvg}
  `;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#192331"/>
      <stop offset="55%" stop-color="#111824"/>
      <stop offset="100%" stop-color="#0b1018"/>
    </linearGradient>
    <linearGradient id="coinGrad" x1="20%" y1="10%" x2="85%" y2="95%">
      <stop offset="0%" stop-color="#ffd53d"/>
      <stop offset="55%" stop-color="#f5a60a"/>
      <stop offset="100%" stop-color="#e28700"/>
    </linearGradient>
    <linearGradient id="lockGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2ea2ff"/>
      <stop offset="100%" stop-color="#0a6bff"/>
    </linearGradient>
    <filter id="paperShadow" x="-10%" y="-5%" width="120%" height="114%">
      <feDropShadow dx="0" dy="18" stdDeviation="20" flood-color="#000000" flood-opacity="0.45"/>
    </filter>
  </defs>

  <rect x="0" y="0" width="${W}" height="${H}" fill="url(#bgGrad)"/>

  <path d="${paperPath}" fill="#ffffff" filter="url(#paperShadow)"/>

  <!-- Header -->
  <text x="${leftCol}" y="128" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="38" font-weight="800" letter-spacing="-0.6">
    <tspan fill="#0f172a">${escapeXml(first)}</tspan><tspan fill="#1a7cff">${escapeXml(second)}</tspan>
  </text>
  <text x="${rightCol}" y="124" text-anchor="end" font-family="Consolas, Liberation Mono, DejaVu Sans Mono, Courier New, monospace" font-size="22" font-weight="700" letter-spacing="1.2" fill="#475569">
    <tspan fill="#64748b">RECEIPT № </tspan><tspan fill="#0f172a">${escapeXml(receiptNo)}</tspan>
  </text>

  <!-- Gold Star Circle + Blue Lock Badge -->
  <circle cx="${W / 2}" cy="240" r="64" fill="url(#coinGrad)"/>
  <path transform="translate(${W / 2}, 240) scale(1.18)" d="M0-28 L8.2-11.2 L26.6-8.6 L13.3 4.3 L16.4 22.6 L0 14 L-16.4 22.6 L-13.3 4.3 L-26.6-8.6 L-8.2-11.2 Z" fill="#ffffff"/>
  <circle cx="${W / 2 + 46}" cy="288" r="27" fill="url(#lockGrad)" stroke="#ffffff" stroke-width="5"/>
  <rect x="${W / 2 + 36}" y="286" width="20" height="15" rx="3.5" fill="none" stroke="#ffffff" stroke-width="3"/>
  <path d="M ${W / 2 + 40} 286 v -4 a 6 6 0 0 1 12 0 v 4" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>

  <!-- Hero Title & Amount -->
  <text x="${W / 2}" y="352" text-anchor="middle" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="27" font-weight="700" fill="#64748b">Deal payment</text>
  <text x="${W / 2}" y="432" text-anchor="middle" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-weight="800" letter-spacing="-2">
    <tspan font-size="76" fill="#0f172a">${escapeXml(totalText)}</tspan><tspan dx="10" dy="-28" font-size="28" letter-spacing="0.4" fill="#64748b">${escapeXml(input.currency)}</tspan>
  </text>
  <text x="${W / 2}" y="484" text-anchor="middle" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="23" font-weight="600" fill="#64748b">${escapeXml(timeText)}</text>

  <!-- Divider + PAID Stamp -->
  <line x1="${rx + 20}" y1="530" x2="${rx + rw - 20}" y2="530" stroke="#cbd5e1" stroke-width="3" stroke-dasharray="12,10"/>
  <g transform="translate(${rightCol - 90}, 526) rotate(-8)">
    <rect x="-78" y="-29" width="156" height="58" rx="12" fill="rgba(255,255,255,0.92)" stroke="#1a7cff" stroke-width="3.5"/>
    <rect x="-71" y="-22" width="142" height="44" rx="8" fill="none" stroke="#1a7cff" stroke-width="1.6" stroke-dasharray="6,3"/>
    <text x="0" y="10" text-anchor="middle" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="800" letter-spacing="3.5" fill="#1a7cff">PAID</text>
  </g>

  <!-- Key-Value Rows -->
  ${row(
    610,
    'Operation',
    `<text x="${rightCol}" y="610" text-anchor="end" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="25" font-weight="800" fill="#0f172a">Deal payment</text>`,
    leftCol + 132,
    rightCol - 178
  )}
  ${row(
    668,
    'Status',
    `<circle cx="${rightCol - 68}" cy="660" r="8" fill="rgba(26,124,255,0.22)"/><circle cx="${rightCol - 68}" cy="660" r="4.5" fill="#1a7cff"/><text x="${rightCol}" y="668" text-anchor="end" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="25" font-weight="800" fill="#1a7cff">Paid</text>`,
    leftCol + 94,
    rightCol - 94
  )}
  ${row(
    726,
    'Deal',
    `<text x="${rightCol}" y="726" text-anchor="end" font-family="Consolas, Liberation Mono, DejaVu Sans Mono, Courier New, monospace" font-size="24" font-weight="700" fill="#1a7cff" text-decoration="underline">${escapeXml(dealText)}</text>`,
    leftCol + 74,
    rightCol - (dealText.length * 14 + 20)
  )}
  ${row(
    784,
    'Deal amount',
    `<text x="${rightCol}" y="784" text-anchor="end" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="25" font-weight="800" fill="#0f172a">${escapeXml(amountText)}</text>`,
    leftCol + 162,
    rightCol - (amountText.length * 14 + 16)
  )}
  ${row(
    842,
    'Service fee',
    `<text x="${rightCol}" y="842" text-anchor="end" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="25" font-weight="800" fill="#0f172a">${escapeXml(feeText)}</text>`,
    leftCol + 148,
    rightCol - (feeText.length * 14 + 16)
  )}

  <!-- Lower Dashed Divider + Operation ID + TOTAL -->
  <text x="${leftCol}" y="892" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="21" font-weight="600" fill="#64748b">Operation ID</text>
  <text x="${rightCol}" y="892" text-anchor="end" font-family="Consolas, Liberation Mono, DejaVu Sans Mono, Courier New, monospace" font-size="21" font-weight="700" fill="#0f172a">${escapeXml(opShort)}</text>

  <!-- Barcode -->
  ${barcodeSvg}
  <text x="${W / 2}" y="1066" text-anchor="middle" font-family="Consolas, Liberation Mono, DejaVu Sans Mono, Courier New, monospace" font-size="21" font-weight="600" letter-spacing="1.4" fill="#475569">${escapeXml(opId)}</text>

  <!-- Total Footer -->
  <line x1="${rx + 28}" y1="1096" x2="${rx + rw - 28}" y2="1096" stroke="#cbd5e1" stroke-width="2.5" stroke-dasharray="10,8"/>
  <text x="${leftCol}" y="1140" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="21" font-weight="700" letter-spacing="2.2" fill="#64748b">TOTAL</text>
  <text x="${rightCol}" y="1142" text-anchor="end" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="29" font-weight="800" fill="#0f172a">${escapeXml(totalFullText)}</text>

  <text x="${W / 2}" y="1182" text-anchor="middle" font-family="Segoe UI, Liberation Sans, DejaVu Sans, Arial, sans-serif" font-size="19" font-weight="600" fill="#64748b">✦  Thank you for trading with ${escapeXml(input.brandName)}  ✦</text>
</svg>`;

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: W },
    font:
      AVAILABLE_LINUX_FONTS.length > 0
        ? {
            fontFiles: AVAILABLE_LINUX_FONTS,
            loadSystemFonts: false,
            defaultFontFamily: 'Liberation Sans',
            sansSerifFamily: 'Liberation Sans',
            monospaceFamily: 'Liberation Mono',
          }
        : {
            loadSystemFonts: true,
            defaultFontFamily: 'Segoe UI',
          },
  });
  return Buffer.from(resvg.render().asPng());
}
