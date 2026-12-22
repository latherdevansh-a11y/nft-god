import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  CardSkinId,
  DatabaseSchema,
  DealRecord,
  DealStats,
  DealStatus,
  LanguageCode,
  LeaderEntry,
  LeaderboardPeriod,
  ThemeMode,
  UserProfile,
  WalletRecord,
} from './types.js';

export interface WalletMeta {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  category: 'fiat' | 'crypto' | 'stars';
  gradientFrom: string;
  gradientVia: string;
  gradientTo: string;
  pillColor: string;
  textColor: string;
  defaultBalance: number;
  defaultBound: string | null;
}

export const WALLET_CATALOG: WalletMeta[] = [
  {
    code: 'STARS',
    name: 'Telegram Stars',
    symbol: '★',
    decimals: 0,
    category: 'stars',
    gradientFrom: '#f59e0b',
    gradientVia: '#fbbf24',
    gradientTo: '#d97706',
    pillColor: '#f59e0b',
    textColor: '#1f1300',
    defaultBalance: 0,
    defaultBound: null,
  },
  {
    code: 'TON',
    name: 'Toncoin',
    symbol: '◆',
    decimals: 2,
    category: 'crypto',
    gradientFrom: '#0098ea',
    gradientVia: '#0ea5e9',
    gradientTo: '#0369a1',
    pillColor: '#0098ea',
    textColor: '#ffffff',
    defaultBalance: 0,
    defaultBound: null,
  },
  {
    code: 'USDT',
    name: 'Tether USD',
    symbol: '₮',
    decimals: 2,
    category: 'crypto',
    gradientFrom: '#0d9488',
    gradientVia: '#14b8a6',
    gradientTo: '#0f766e',
    pillColor: '#10b981',
    textColor: '#ffffff',
    defaultBalance: 0,
    defaultBound: null,
  },
  {
    code: 'KZT',
    name: 'Kazakhstani tenge',
    symbol: '₸',
    decimals: 0,
    category: 'fiat',
    gradientFrom: '#0284c7',
    gradientVia: '#0ea5e9',
    gradientTo: '#06b6d4',
    pillColor: '#0ea5e9',
    textColor: '#ffffff',
    defaultBalance: 0,
    defaultBound: null,
  },
  {
    code: 'BTC',
    name: 'Bitcoin',
    symbol: '₿',
    decimals: 5,
    category: 'crypto',
    gradientFrom: '#c2410c',
    gradientVia: '#ea580c',
    gradientTo: '#f59e0b',
    pillColor: '#f97316',
    textColor: '#ffffff',
    defaultBalance: 0,
    defaultBound: null,
  },
  {
    code: 'ETH',
    name: 'Ethereum',
    symbol: 'Ξ',
    decimals: 4,
    category: 'crypto',
    gradientFrom: '#312e81',
    gradientVia: '#4f46e5',
    gradientTo: '#6366f1',
    pillColor: '#6366f1',
    textColor: '#ffffff',
    defaultBalance: 0,
    defaultBound: null,
  },
  {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    decimals: 2,
    category: 'fiat',
    gradientFrom: '#1d4ed8',
    gradientVia: '#2563eb',
    gradientTo: '#38bdf8',
    pillColor: '#2563eb',
    textColor: '#ffffff',
    defaultBalance: 0,
    defaultBound: null,
  },
  {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    decimals: 2,
    category: 'fiat',
    gradientFrom: '#1e3a8a',
    gradientVia: '#2563eb',
    gradientTo: '#7c3aed',
    pillColor: '#3b82f6',
    textColor: '#ffffff',
    defaultBalance: 0,
    defaultBound: null,
  },
  {
    code: 'INR',
    name: 'Indian Rupee',
    symbol: '₹',
    decimals: 2,
    category: 'fiat',
    gradientFrom: '#7c2d12',
    gradientVia: '#d97706',
    gradientTo: '#059669',
    pillColor: '#f59e0b',
    textColor: '#ffffff',
    defaultBalance: 0,
    defaultBound: null,
  },
  {
    code: 'JPY',
    name: 'Japanese Yen',
    symbol: '¥',
    decimals: 0,
    category: 'fiat',
    gradientFrom: '#475569',
    gradientVia: '#64748b',
    gradientTo: '#0f172a',
    pillColor: '#64748b',
    textColor: '#ffffff',
    defaultBalance: 0,
    defaultBound: null,
  },
  {
    code: 'TRY',
    name: 'Turkish Lira',
    symbol: '₺',
    decimals: 2,
    category: 'fiat',
    gradientFrom: '#9f1239',
    gradientVia: '#e11d48',
    gradientTo: '#be123c',
    pillColor: '#e11d48',
    textColor: '#ffffff',
    defaultBalance: 0,
    defaultBound: null,
  },
  {
    code: 'UAH',
    name: 'Ukrainian Hryvnia',
    symbol: '₴',
    decimals: 2,
    category: 'fiat',
    gradientFrom: '#1d4ed8',
    gradientVia: '#0284c7',
    gradientTo: '#eab308',
    pillColor: '#0284c7',
    textColor: '#ffffff',
    defaultBalance: 0,
    defaultBound: null,
  },
];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

let dbCache: DatabaseSchema | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function createDefaultUser(params: {
  id: string;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string | null;
  isTelegramUser: boolean;
}): UserProfile {
  const wallets: Record<string, number> = {};
  for (const meta of WALLET_CATALOG) {
    wallets[meta.code] = 0;
  }
  const cleanUsername = (params.username || 'member').replace(/^@/, '');
  return {
    id: params.id,
    firstName: params.firstName,
    lastName: params.lastName || '',
    username: cleanUsername,
    photoUrl: params.photoUrl ?? null,
    isTelegramUser: params.isTelegramUser,
    joinedAt: new Date().toISOString(),
    preferences: {
      theme: 'dark',
      language: 'en',
      cardSkin: 'cobalt',
      hideZero: false,
    },
    payout: {
      method: 'Bank card',
      maskedValue: '',
      updatedAt: null,
    },
    wallets,
    deals: [],
    transactions: [],
  };
}

function loadDb(): DatabaseSchema {
  if (dbCache) return dbCache;
  fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      dbCache = JSON.parse(raw) as DatabaseSchema;
      if (!dbCache.users || typeof dbCache.users !== 'object') {
        dbCache = { users: {}, sharedDeals: {} };
      }
      if (!dbCache.sharedDeals || typeof dbCache.sharedDeals !== 'object') {
        dbCache.sharedDeals = {};
      }
      return dbCache;
    } catch {
      dbCache = { users: {}, sharedDeals: {} };
      return dbCache;
    }
  }
  dbCache = { users: {}, sharedDeals: {} };
  return dbCache;
}

function persistDb(): Promise<void> {
  const snapshot = JSON.stringify(loadDb());
  writeQueue = writeQueue
    .catch(() => {})
    .then(async () => {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmpPath = `${DB_PATH}.tmp`;
      await fs.promises.writeFile(tmpPath, snapshot, 'utf8');
      await fs.promises.rename(tmpPath, DB_PATH);
    });
  return writeQueue;
}

export function getOrCreateUser(identity: {
  id: string;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string | null;
  isTelegramUser: boolean;
}): UserProfile {
  const db = loadDb();
  const existing = db.users[identity.id];
  if (existing) {
    let changed = false;
    if (identity.isTelegramUser) {
      const nextLast = identity.lastName || '';
      const nextUser = identity.username ? identity.username.replace(/^@/, '') : existing.username;
      if (existing.firstName !== identity.firstName) {
        existing.firstName = identity.firstName;
        changed = true;
      }
      if (existing.lastName !== nextLast) {
        existing.lastName = nextLast;
        changed = true;
      }
      if (existing.username !== nextUser) {
        existing.username = nextUser;
        changed = true;
      }
      if (identity.photoUrl !== undefined && existing.photoUrl !== identity.photoUrl) {
        existing.photoUrl = identity.photoUrl;
        changed = true;
      }
      if (!existing.isTelegramUser) {
        existing.isTelegramUser = true;
        changed = true;
      }
    }
    for (const meta of WALLET_CATALOG) {
      if (existing.wallets[meta.code] === undefined) {
        existing.wallets[meta.code] = meta.defaultBalance;
        changed = true;
      }
    }
    if (changed) {
      void persistDb();
    }
    return existing;
  }
  const fresh = createDefaultUser(identity);
  db.users[identity.id] = fresh;
  void persistDb();
  return fresh;
}

export function computeWallets(user: UserProfile, usdPriceMap: Record<string, number>): WalletRecord[] {
  return WALLET_CATALOG.map((meta) => {
    const balance = Number((user.wallets[meta.code] ?? 0).toFixed(meta.decimals));
    const unitUsd = usdPriceMap[meta.code] ?? 0;
    const boundLabel =
      meta.defaultBound ?? (meta.code === 'KZT' && user.payout.maskedValue ? user.payout.maskedValue : null);
    return {
      code: meta.code,
      name: meta.name,
      symbol: meta.symbol,
      balance,
      usdValue: Number((balance * unitUsd).toFixed(2)),
      decimals: meta.decimals,
      boundLabel,
      category: meta.category,
      gradientFrom: meta.gradientFrom,
      gradientVia: meta.gradientVia,
      gradientTo: meta.gradientTo,
      pillColor: meta.pillColor,
      textColor: meta.textColor,
    };
  });
}

export function computeStats(deals: DealRecord[]): DealStats {
  let completed = 0;
  let cancelled = 0;
  let active = 0;
  for (const deal of deals) {
    if (deal.status === 'completed') completed += 1;
    else if (deal.status === 'cancelled') cancelled += 1;
    else active += 1;
  }
  return {
    successful: active,
    completed,
    cancelled,
    total: deals.length,
  };
}

const SEEDED_LEADERS: Array<{
  id: string;
  name: string;
  avatarColor: string;
  allStars: number;
  monthStars: number;
  weekStars: number;
  allDeals: number;
  monthDeals: number;
  weekDeals: number;
  trend: number;
}> = [
  { id: 'lb_1', name: 'Kael', avatarColor: '#334155', allStars: 48735, monthStars: 14280, weekStars: 4920, allDeals: 31, monthDeals: 10, weekDeals: 4, trend: 2 },
  { id: 'lb_2', name: 'Nadia', avatarColor: '#be123c', allStars: 41190, monthStars: 11840, weekStars: 5615, allDeals: 26, monthDeals: 8, weekDeals: 5, trend: 1 },
  { id: 'lb_3', name: 'Mila', avatarColor: '#ca8a04', allStars: 33640, monthStars: 15490, weekStars: 3780, allDeals: 22, monthDeals: 11, weekDeals: 3, trend: 3 },
  { id: 'lb_4', name: 'Dmitry', avatarColor: '#1e293b', allStars: 27825, monthStars: 9630, weekStars: 3245, allDeals: 19, monthDeals: 7, weekDeals: 3, trend: -1 },
  { id: 'lb_5', name: 'Vlad', avatarColor: '#991b1b', allStars: 22410, monthStars: 8175, weekStars: 2890, allDeals: 16, monthDeals: 6, weekDeals: 2, trend: 1 },
  { id: 'lb_6', name: 'Kira', avatarColor: '#d97706', allStars: 18360, monthStars: 6420, weekStars: 2140, allDeals: 13, monthDeals: 5, weekDeals: 2, trend: 0 },
  { id: 'lb_7', name: 'Alina', avatarColor: '#db2777', allStars: 14980, monthStars: 5110, weekStars: 1790, allDeals: 11, monthDeals: 4, weekDeals: 2, trend: 2 },
  { id: 'lb_8', name: 'Lina', avatarColor: '#64748b', allStars: 11245, monthStars: 3960, weekStars: 1325, allDeals: 9, monthDeals: 3, weekDeals: 1, trend: -1 },
  { id: 'lb_9', name: 'Mark', avatarColor: '#475569', allStars: 8470, monthStars: 2840, weekStars: 960, allDeals: 7, monthDeals: 2, weekDeals: 1, trend: 1 },
];

export function computeLeaderboards(_currentUser?: UserProfile): Record<LeaderboardPeriod, LeaderEntry[]> {
  const db = loadDb();
  const now = Date.now();
  const monthAgo = now - 30 * 24 * 60 * 60 * 1000;
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;

  const buildFor = (period: LeaderboardPeriod): LeaderEntry[] => {
    const minTime = period === 'all' ? 0 : period === 'month' ? monthAgo : weekAgo;
    const totals = new Map<string, { entry: LeaderEntry }>();

    for (const seed of SEEDED_LEADERS) {
      const starsSent =
        period === 'all' ? seed.allStars : period === 'month' ? seed.monthStars : seed.weekStars;
      const dealsCount =
        period === 'all' ? seed.allDeals : period === 'month' ? seed.monthDeals : seed.weekDeals;
      totals.set(seed.id, {
        entry: {
          id: seed.id,
          name: seed.name,
          username: '',
          avatarInitial: seed.name.charAt(0).toUpperCase(),
          avatarColor: seed.avatarColor,
          avatarUrl: `/api/leader-avatar/${seed.id}`,
          starsSent,
          dealsCount,
          trend: seed.trend,
          isCurrentUser: false,
          verified: true,
        },
      });
    }

    for (const deal of Object.values(db.sharedDeals ?? {})) {
      if (deal.currency !== 'STARS' || !deal.paidViaTelegramStars || deal.status === 'cancelled') {
        continue;
      }
      const ts = Date.parse(deal.updatedAt || deal.createdAt);
      if (ts < minTime) continue;
      const buyerId = deal.buyer.id;
      if (!buyerId) continue;

      const existing = totals.get(buyerId);
      if (existing) {
        existing.entry.starsSent += Math.round(deal.amount);
        existing.entry.dealsCount += 1;
      } else {
        const userRecord = db.users[buyerId];
        totals.set(buyerId, {
          entry: {
            id: buyerId,
            name: deal.buyer.name,
            username: '',
            avatarInitial: deal.buyer.avatarInitial,
            avatarColor: deal.buyer.avatarColor,
            avatarUrl: partyAvatarUrl(buyerId, deal.buyer.avatarUrl),
            starsSent: Math.round(deal.amount),
            dealsCount: 1,
            trend: 0,
            isCurrentUser: _currentUser?.id === buyerId,
            verified: Boolean(userRecord?.isTelegramUser),
          },
        });
      }
    }

    return Array.from(totals.values())
      .map((item) => item.entry)
      .sort((a, b) => b.starsSent - a.starsSent);
  };

  return {
    all: buildFor('all'),
    month: buildFor('month'),
    week: buildFor('week'),
  };
}

export async function topUpWallet(user: UserProfile, code: string, amount: number): Promise<UserProfile> {
  const meta = WALLET_CATALOG.find((item) => item.code === code.toUpperCase());
  if (!meta) throw new Error(`Unsupported currency: ${code}`);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
    throw new Error('Amount must be between 0 and 1,000,000');
  }
  const current = user.wallets[meta.code] ?? 0;
  user.wallets[meta.code] = Number((current + amount).toFixed(meta.decimals));
  user.transactions.unshift({
    id: `tx_${crypto.randomBytes(4).toString('hex')}`,
    type: 'topup',
    currency: meta.code,
    amount: Number(amount.toFixed(meta.decimals)),
    status: 'completed',
    label: `Top-up (${meta.code})`,
    createdAt: new Date().toISOString(),
  });
  user.transactions = user.transactions.slice(0, 50);
  await persistDb();
  return user;
}

export async function withdrawWallet(user: UserProfile, code: string, amount: number, destination?: string): Promise<UserProfile> {
  const meta = WALLET_CATALOG.find((item) => item.code === code.toUpperCase());
  if (!meta) throw new Error(`Unsupported currency: ${code}`);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Amount must be greater than 0');
  }
  const current = user.wallets[meta.code] ?? 0;
  if (amount > current) {
    throw new Error(`Insufficient ${meta.code} balance`);
  }
  user.wallets[meta.code] = Number((current - amount).toFixed(meta.decimals));
  const destNote = destination?.trim() ? ` to ${destination.trim().slice(0, 24)}` : '';
  user.transactions.unshift({
    id: `tx_${crypto.randomBytes(4).toString('hex')}`,
    type: 'withdraw',
    currency: meta.code,
    amount: Number(amount.toFixed(meta.decimals)),
    status: 'pending',
    label: `Withdraw${destNote}`,
    createdAt: new Date().toISOString(),
  });
  user.transactions = user.transactions.slice(0, 50);
  await persistDb();
  return user;
}

export async function updatePayout(user: UserProfile, method: string, value: string): Promise<UserProfile> {
  const cleanMethod = method.trim().slice(0, 40) || 'Bank card';
  const cleanValue = value.trim().slice(0, 64);
  user.payout = {
    method: cleanMethod,
    maskedValue: maskPayoutValue(cleanValue),
    updatedAt: cleanValue ? new Date().toISOString() : null,
  };
  await persistDb();
  return user;
}

function maskPayoutValue(raw: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\s+/g, '');
  if (digits.length <= 6) return digits;
  return `${digits.slice(0, 3)}••••${digits.slice(-4)}`;
}

export async function updatePreferences(
  user: UserProfile,
  patch: Partial<{ theme: ThemeMode; language: LanguageCode; cardSkin: CardSkinId; hideZero: boolean }>
): Promise<UserProfile> {
  if (patch.theme === 'dark' || patch.theme === 'light') {
    user.preferences.theme = patch.theme;
  }
  if (patch.language === 'en' || patch.language === 'hi' || patch.language === 'ru') {
    user.preferences.language = patch.language;
  }
  const validSkins: CardSkinId[] = ['cobalt', 'emerald', 'violet', 'sunset', 'obsidian', 'rose'];
  if (patch.cardSkin && validSkins.includes(patch.cardSkin)) {
    user.preferences.cardSkin = patch.cardSkin;
  }
  if (typeof patch.hideZero === 'boolean') {
    user.preferences.hideZero = patch.hideZero;
  }
  await persistDb();
  return user;
}

export async function updateDealStatus(
  user: UserProfile,
  dealId: string,
  status: DealStatus,
  isAdminUser = false
): Promise<DealRecord> {
  const db = loadDb();
  const shared = db.sharedDeals?.[dealId];
  if (shared) {
    const isSeller = shared.seller.id === user.id;
    const isBuyer = shared.buyer.id === user.id;
    if (!isAdminUser && !isSeller && !isBuyer) {
      throw new Error('Only authorized middleman can update this deal');
    }
    if (!isAdminUser) {
      throw new Error('Only authorized middleman can update this deal');
    }
    if (status === 'completed') {
      shared.escrowStage = 'completed';
      creditSellerOnCompletion(db, shared);
    } else if (status === 'cancelled') {
      shared.escrowStage = 'cancelled';
    } else {
      shared.escrowStage = shared.giftReceived
        ? 'both_received'
        : shared.paidViaTelegramStars
          ? 'stars_received'
          : 'awaiting_stars';
    }
    shared.status = status;
    shared.updatedAt = new Date().toISOString();
    shared.note =
      status === 'completed'
        ? 'Deal settled and completed.'
        : status === 'cancelled'
          ? 'Deal cancelled by participant.'
          : shared.giftReceived
            ? 'Middleman received both Stars and item. Pending final release.'
            : shared.paidViaTelegramStars
              ? 'Stars received. Waiting for middleman to confirm item receipt.'
              : 'Awaiting Stars from buyer and gift from seller.';
    await persistDb();
    return projectDealForUser(shared, user.id);
  }

  const deal = user.deals.find((item) => item.id === dealId);
  if (!deal) throw new Error('Deal not found');
  deal.status = status;
  deal.updatedAt = new Date().toISOString();
  if (status === 'completed') {
    deal.note = 'Deal completed.';
  } else if (status === 'cancelled') {
    deal.note = 'Deal cancelled.';
  } else {
    deal.note = 'Awaiting participant confirmation.';
  }
  await persistDb();
  return deal;
}

export function getUserPhotoUrl(userId: string): string | null {
  const db = loadDb();
  const photo = db.users[userId]?.photoUrl;
  return photo && photo.startsWith('https://') ? photo : null;
}

function partyAvatarUrl(userId?: string, fallback?: string): string | undefined {
  if (userId && userId.startsWith('tg_') && /^\d+$/.test(userId.slice(3))) {
    return `/api/avatar/${userId.slice(3)}`;
  }
  return fallback;
}

function partyFromUser(user: UserProfile, color: string) {
  const display = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username;
  return {
    id: user.id,
    name: display,
    username: `@${user.username.replace(/^@/, '')}`,
    avatarInitial: (display || 'U').charAt(0).toUpperCase(),
    avatarColor: color,
    avatarUrl: partyAvatarUrl(user.id, user.photoUrl || undefined),
  };
}

export function projectDealForUser(
  deal: DealRecord,
  viewerUserId: string,
  botUsername?: string,
  isAdminUser = false
): DealRecord {
  const role: 'seller' | 'buyer' = deal.buyer.id === viewerUserId ? 'buyer' : 'seller';
  const canShare = isAdminUser || deal.creatorUserId === viewerUserId;
  const shareUrl = canShare && botUsername ? `https://t.me/${botUsername}?start=${deal.id}` : undefined;
  return {
    ...deal,
    seller: {
      ...deal.seller,
      avatarUrl: partyAvatarUrl(deal.seller.id, deal.seller.avatarUrl),
    },
    buyer: {
      ...deal.buyer,
      avatarUrl: partyAvatarUrl(deal.buyer.id, deal.buyer.avatarUrl),
    },
    role,
    direction: role === 'seller' ? 'selling' : 'buying',
    shareUrl,
  };
}

export function getDealsForUser(user: UserProfile, botUsername?: string, isAdminUser = false): DealRecord[] {
  const db = loadDb();
  const shared = Object.values(db.sharedDeals ?? {})
    .filter(
      (deal) =>
        isAdminUser ||
        deal.seller.id === user.id ||
        deal.buyer.id === user.id ||
        deal.creatorUserId === user.id
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((deal) => projectDealForUser(deal, user.id, botUsername, isAdminUser));

  return [...shared, ...user.deals];
}

export function getSharedDeal(dealId: string): DealRecord | null {
  const db = loadDb();
  return db.sharedDeals?.[dealId] ?? null;
}

export async function createSharedDeal(
  creator: UserProfile,
  input: {
    title: string;
    description: string;
    amount: number;
    currency: string;
    direction: 'selling' | 'buying';
    counterparty?: string;
  },
  botUsername?: string
): Promise<DealRecord> {
  const meta = WALLET_CATALOG.find((item) => item.code === input.currency.toUpperCase());
  if (!meta) throw new Error(`Unsupported currency: ${input.currency}`);
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Amount must be greater than 0');
  }

  const db = loadDb();
  if (!db.sharedDeals) db.sharedDeals = {};

  const id = crypto.randomBytes(8).toString('hex');
  const now = new Date().toISOString();
  const creatorParty = partyFromUser(creator, '#e15278');
  const rawPeer = (input.counterparty || '').trim().replace(/^@/, '');
  const peerPlaceholder = rawPeer
    ? {
        name: rawPeer,
        username: `@${rawPeer}`,
        avatarInitial: rawPeer.charAt(0).toUpperCase(),
        avatarColor: '#7c5cdb',
      }
    : {
        name: 'Waiting…',
        username: 'Waiting to join',
        avatarInitial: '?',
        avatarColor: '#475569',
      };

  const title = input.title.trim().slice(0, 60) || 'Telegram Deal';
  const deal: DealRecord = {
    id,
    amount: Number(input.amount.toFixed(meta.decimals)),
    currency: meta.code,
    direction: input.direction,
    title,
    description: input.description.trim().slice(0, 240) || title,
    items: [{ label: title }],
    seller: input.direction === 'selling' ? creatorParty : peerPlaceholder,
    buyer: input.direction === 'selling' ? peerPlaceholder : creatorParty,
    role: input.direction === 'selling' ? 'seller' : 'buyer',
    status: 'active',
    createdAt: now,
    updatedAt: now,
    note:
      meta.code === 'STARS'
        ? 'Step 1: Buyer sends Stars (or pays invoice). Share the deal link with the seller.'
        : 'Share the deep link so both participants attach their verified Telegram usernames.',
    isShared: true,
    creatorUserId: creator.id,
    paidViaTelegramStars: false,
    giftReceived: false,
    escrowStage: 'awaiting_stars',
    shareUrl: botUsername ? `https://t.me/${botUsername}?start=${id}` : undefined,
  };

  db.sharedDeals[id] = deal;
  await persistDb();
  return projectDealForUser(deal, creator.id, botUsername);
}

/**
 * Automatically fetches & binds the joining Telegram user's real username
 * into whichever party slot (buyer or seller) is still open.
 */
export async function joinSharedDeal(
  dealId: string,
  joiningUser: UserProfile,
  botUsername?: string
): Promise<{ deal: DealRecord; joinedAs: 'seller' | 'buyer' | 'existing'; otherUserId?: string } | null> {
  const db = loadDb();
  const deal = db.sharedDeals?.[dealId];
  if (!deal) return null;

  if (deal.seller.id === joiningUser.id || deal.buyer.id === joiningUser.id) {
    const existingRole = deal.buyer.id === joiningUser.id ? 'buyer' : 'seller';
    const otherUserId = existingRole === 'seller' ? deal.buyer.id : deal.seller.id;
    return { deal: projectDealForUser(deal, joiningUser.id, botUsername), joinedAs: 'existing', otherUserId };
  }

  let joinedAs: 'seller' | 'buyer' = 'buyer';
  let otherUserId: string | undefined;

  if (!deal.buyer.id) {
    deal.buyer = partyFromUser(joiningUser, '#7c5cdb');
    joinedAs = 'buyer';
    otherUserId = deal.seller.id;
  } else if (!deal.seller.id) {
    deal.seller = partyFromUser(joiningUser, '#e15278');
    joinedAs = 'seller';
    otherUserId = deal.buyer.id;
  } else {
    return null;
  }

  deal.updatedAt = new Date().toISOString();
  deal.note = deal.paidViaTelegramStars
    ? 'Stars received by middleman. Seller may hand over the item to the manager.'
    : 'Both participants joined with verified usernames. Awaiting Stars payment confirmation from middleman.';
  await persistDb();
  return { deal: projectDealForUser(deal, joiningUser.id, botUsername), joinedAs, otherUserId };
}

/**
 * Called ONLY from Telegram's verified message:successful_payment handler (currency XTR).
 */
export async function recordVerifiedStarsPayment(
  dealId: string,
  payerUser: UserProfile,
  chargeId: string,
  totalAmount: number
): Promise<DealRecord | null> {
  const db = loadDb();
  const deal = db.sharedDeals?.[dealId];
  if (!deal || deal.status !== 'active' || deal.currency !== 'STARS') return null;

  if (!deal.buyer.id) {
    deal.buyer = partyFromUser(payerUser, '#7c5cdb');
  }
  deal.paidViaTelegramStars = true;
  deal.escrowStage = deal.giftReceived ? 'both_received' : 'stars_received';
  deal.paymentChargeId = chargeId;
  deal.updatedAt = new Date().toISOString();
  deal.note = `Verified Telegram Stars received (${totalAmount} XTR). Seller may now transfer the item to the middleman.`;

  payerUser.transactions.unshift({
    id: `tx_${crypto.randomBytes(4).toString('hex')}`,
    type: 'deal_lock',
    currency: 'STARS',
    amount: totalAmount,
    status: 'pending',
    label: `Deal #${deal.id.slice(0, 8)} paid via Stars`,
    createdAt: new Date().toISOString(),
  });
  payerUser.transactions = payerUser.transactions.slice(0, 50);

  if (deal.seller.id && db.users[deal.seller.id]) {
    const seller = db.users[deal.seller.id];
    seller.transactions.unshift({
      id: `tx_${crypto.randomBytes(4).toString('hex')}`,
      type: 'deal_credit',
      currency: 'STARS',
      amount: totalAmount,
      status: 'pending',
      label: `Deal #${deal.id.slice(0, 8)} verified Stars receipt`,
      createdAt: new Date().toISOString(),
    });
    seller.transactions = seller.transactions.slice(0, 50);
  }

  await persistDb();
  return deal;
}

export function listSharedDeals(limit = 15): DealRecord[] {
  const db = loadDb();
  return Object.values(db.sharedDeals ?? {})
    .sort((a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt))
    .slice(0, limit);
}

function recordPendingDealTransactions(db: DatabaseSchema, deal: DealRecord): void {
  const shortId = deal.id.slice(0, 8);
  const labelMatch = `Deal #${shortId}`;

  if (deal.buyer.id && db.users[deal.buyer.id]) {
    const buyer = db.users[deal.buyer.id];
    const alreadyExists = buyer.transactions.some(
      (tx) => tx.type === 'deal_lock' && tx.label.includes(labelMatch)
    );
    if (!alreadyExists) {
      buyer.transactions.unshift({
        id: `tx_${crypto.randomBytes(4).toString('hex')}`,
        type: 'deal_lock',
        currency: deal.currency,
        amount: deal.amount,
        status: 'pending',
        label: `${labelMatch} paid via Stars`,
        createdAt: new Date().toISOString(),
      });
      buyer.transactions = buyer.transactions.slice(0, 50);
    }
  }

  if (deal.seller.id && db.users[deal.seller.id]) {
    const seller = db.users[deal.seller.id];
    const alreadyExists = seller.transactions.some(
      (tx) => tx.type === 'deal_credit' && tx.label.includes(labelMatch)
    );
    if (!alreadyExists) {
      seller.transactions.unshift({
        id: `tx_${crypto.randomBytes(4).toString('hex')}`,
        type: 'deal_credit',
        currency: deal.currency,
        amount: deal.amount,
        status: 'pending',
        label: `${labelMatch} locked pending release`,
        createdAt: new Date().toISOString(),
      });
      seller.transactions = seller.transactions.slice(0, 50);
    }
  }
}

function creditSellerOnCompletion(db: DatabaseSchema, deal: DealRecord): void {
  if (deal.creditedToSeller) return;
  const shortId = deal.id.slice(0, 8);
  const labelMatch = `Deal #${shortId}`;
  const meta = WALLET_CATALOG.find((item) => item.code === deal.currency.toUpperCase());
  const decimals = meta?.decimals ?? 0;

  if (deal.buyer.id && db.users[deal.buyer.id]) {
    const buyer = db.users[deal.buyer.id];
    for (const tx of buyer.transactions) {
      if (tx.type === 'deal_lock' && tx.status === 'pending' && tx.label.includes(labelMatch)) {
        tx.status = 'completed';
      }
    }
  }

  if (deal.seller.id && db.users[deal.seller.id]) {
    const seller = db.users[deal.seller.id];
    const code = meta?.code ?? deal.currency.toUpperCase();
    const current = seller.wallets[code] ?? 0;
    seller.wallets[code] = Number((current + deal.amount).toFixed(decimals));

    let updatedExisting = false;
    for (const tx of seller.transactions) {
      if (tx.type === 'deal_credit' && tx.status === 'pending' && tx.label.includes(labelMatch)) {
        tx.status = 'completed';
        tx.label = `${labelMatch} credited to balance`;
        updatedExisting = true;
      }
    }
    if (!updatedExisting) {
      seller.transactions.unshift({
        id: `tx_${crypto.randomBytes(4).toString('hex')}`,
        type: 'deal_credit',
        currency: code,
        amount: Number(deal.amount.toFixed(decimals)),
        status: 'completed',
        label: `${labelMatch} credited to balance`,
        createdAt: new Date().toISOString(),
      });
      seller.transactions = seller.transactions.slice(0, 50);
    }
  }

  deal.creditedToSeller = true;
}

/**
 * Middleman manually confirms receiving Stars from Buyer (User A).
 */
export async function markStarsPaidByAdmin(dealId: string): Promise<DealRecord> {
  const db = loadDb();
  const deal = db.sharedDeals?.[dealId];
  if (!deal) throw new Error('Deal not found');
  if (deal.status !== 'active') throw new Error('Deal is no longer active');
  deal.paidViaTelegramStars = true;
  if (!deal.paymentChargeId) {
    deal.paymentChargeId = 'manual_middleman';
  }
  deal.escrowStage = deal.giftReceived ? 'both_received' : 'stars_received';
  deal.updatedAt = new Date().toISOString();
  deal.note = deal.giftReceived
    ? 'Middleman confirmed receiving both Stars and the gift. Ready to release.'
    : 'Middleman confirmed receiving Stars from buyer. Waiting for gift from seller.';
  recordPendingDealTransactions(db, deal);
  await persistDb();
  return deal;
}

/**
 * Middleman manually confirms gift receipt from Seller (User B).
 */
export async function confirmGiftReceivedByAdmin(dealId: string): Promise<DealRecord> {
  const db = loadDb();
  const deal = db.sharedDeals?.[dealId];
  if (!deal) throw new Error('Deal not found');
  if (deal.status !== 'active') throw new Error('Deal is no longer active');
  deal.giftReceived = true;
  deal.escrowStage = deal.paidViaTelegramStars ? 'both_received' : 'awaiting_stars';
  deal.updatedAt = new Date().toISOString();
  deal.note = deal.paidViaTelegramStars
    ? 'Middleman confirmed receiving both Stars and the item. Ready to release.'
    : 'Middleman confirmed receiving the item from seller. Waiting for Stars from buyer.';
  await persistDb();
  return deal;
}

/**
 * Middleman updates manual escrow flags from the Mini App.
 */
export async function updateEscrowFlagsByAdmin(
  dealId: string,
  patch: { paidViaTelegramStars?: boolean; giftReceived?: boolean }
): Promise<DealRecord> {
  const db = loadDb();
  const deal = db.sharedDeals?.[dealId];
  if (!deal) throw new Error('Deal not found');
  if (deal.status !== 'active') throw new Error('Deal is no longer active');

  if (typeof patch.paidViaTelegramStars === 'boolean') {
    deal.paidViaTelegramStars = patch.paidViaTelegramStars;
    if (patch.paidViaTelegramStars && !deal.paymentChargeId) {
      deal.paymentChargeId = 'manual_middleman';
    } else if (!patch.paidViaTelegramStars && deal.paymentChargeId === 'manual_middleman') {
      delete deal.paymentChargeId;
    }
    if (patch.paidViaTelegramStars) {
      recordPendingDealTransactions(db, deal);
    }
  }
  if (typeof patch.giftReceived === 'boolean') {
    deal.giftReceived = patch.giftReceived;
  }

  deal.escrowStage =
    deal.paidViaTelegramStars && deal.giftReceived
      ? 'both_received'
      : deal.paidViaTelegramStars
        ? 'stars_received'
        : 'awaiting_stars';
  deal.updatedAt = new Date().toISOString();
  deal.note =
    deal.paidViaTelegramStars && deal.giftReceived
      ? 'Middleman confirmed receiving both Stars and the item. Ready to release.'
      : deal.paidViaTelegramStars
        ? 'Middleman confirmed receiving Stars from buyer. Waiting for gift from seller.'
        : deal.giftReceived
          ? 'Middleman confirmed receiving the item from seller. Waiting for Stars from buyer.'
          : 'Awaiting Stars from buyer and gift from seller.';
  await persistDb();
  return deal;
}

/**
 * Seller (User B) notifies the manager that the gift was sent.
 */
export async function markDeliveredBySeller(dealId: string, sellerUserId: string): Promise<DealRecord> {
  const db = loadDb();
  const deal = db.sharedDeals?.[dealId];
  if (!deal) throw new Error('Deal not found');
  if (deal.status !== 'active') throw new Error('Deal is no longer active');
  if (deal.seller.id !== sellerUserId) {
    throw new Error('Only the seller can mark this gift delivered.');
  }
  deal.sellerMarkedDelivered = true;
  deal.updatedAt = new Date().toISOString();
  deal.note = 'Seller marked gift delivered to manager. Waiting for manager confirmation.';
  await persistDb();
  return deal;
}

/**
 * Manager indicates the gift has not arrived yet, allowing seller to retry.
 */
export async function rejectGiftDeliveryByAdmin(dealId: string): Promise<DealRecord> {
  const db = loadDb();
  const deal = db.sharedDeals?.[dealId];
  if (!deal) throw new Error('Deal not found');
  if (deal.status !== 'active') throw new Error('Deal is no longer active');
  deal.sellerMarkedDelivered = false;
  deal.updatedAt = new Date().toISOString();
  deal.note = 'Manager has not received the gift yet. Send it in manager DM and tap Delivered again.';
  await persistDb();
  return deal;
}

/**
 * Completes the deal after middleman releases Stars to seller and item to buyer.
 */
export async function completeSettledDealByAdmin(dealId: string): Promise<DealRecord> {
  const db = loadDb();
  const deal = db.sharedDeals?.[dealId];
  if (!deal) throw new Error('Deal not found');
  if (deal.status !== 'active') throw new Error('Deal is no longer active');
  deal.status = 'completed';
  deal.escrowStage = 'completed';
  deal.sellerMarkedDelivered = false;
  deal.updatedAt = new Date().toISOString();
  deal.note = 'Middleman released Stars to seller and item to buyer. Deal completed.';
  creditSellerOnCompletion(db, deal);
  await persistDb();
  return deal;
}

export async function cancelDealByAdmin(dealId: string, refunded: boolean): Promise<DealRecord> {
  const db = loadDb();
  const deal = db.sharedDeals?.[dealId];
  if (!deal) throw new Error('Deal not found');
  deal.status = 'cancelled';
  deal.escrowStage = 'cancelled';
  deal.updatedAt = new Date().toISOString();
  deal.note = refunded
    ? 'Deal cancelled and Telegram Stars (XTR) refunded via Telegram API.'
    : 'Deal cancelled by middleman.';
  await persistDb();
  return deal;
}
