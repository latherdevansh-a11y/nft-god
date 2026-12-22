export type DealStatus = 'active' | 'completed' | 'cancelled';
export type DealDirection = 'selling' | 'buying';
export type LanguageCode = 'en' | 'hi' | 'ru';
export type ThemeMode = 'dark' | 'light';
export type CardSkinId = 'cobalt' | 'emerald' | 'violet' | 'sunset' | 'obsidian' | 'rose';

export interface WalletRecord {
  code: string;
  name: string;
  symbol: string;
  balance: number;
  usdValue: number;
  decimals: number;
  boundLabel: string | null;
  category: 'fiat' | 'crypto' | 'stars';
  gradientFrom: string;
  gradientVia: string;
  gradientTo: string;
  pillColor: string;
  textColor: string;
}

export interface DealRecord {
  id: string;
  amount: number;
  currency: string;
  direction: DealDirection;
  title: string;
  description: string;
  items: { label: string; url?: string }[];
  seller: {
    id?: string;
    name: string;
    username: string;
    avatarInitial: string;
    avatarColor: string;
    avatarUrl?: string;
  };
  buyer: {
    id?: string;
    name: string;
    username: string;
    avatarInitial: string;
    avatarColor: string;
    avatarUrl?: string;
  };
  role: 'seller' | 'buyer';
  status: DealStatus;
  createdAt: string;
  updatedAt: string;
  note: string;
  isShared?: boolean;
  shareUrl?: string;
  paymentChargeId?: string;
  paidViaTelegramStars?: boolean;
  giftReceived?: boolean;
  sellerMarkedDelivered?: boolean;
  creditedToSeller?: boolean;
  escrowStage?: 'awaiting_stars' | 'stars_received' | 'both_received' | 'completed' | 'cancelled';
  creatorUserId?: string;
}

export interface TransactionRecord {
  id: string;
  type: 'topup' | 'withdraw' | 'deal_credit' | 'deal_lock';
  currency: string;
  amount: number;
  status: 'completed' | 'pending' | 'cancelled';
  label: string;
  createdAt: string;
}

export interface PayoutDetails {
  method: string;
  maskedValue: string;
  updatedAt: string | null;
}

export interface UserPreferences {
  theme: ThemeMode;
  language: LanguageCode;
  cardSkin: CardSkinId;
  hideZero: boolean;
}

export interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  photoUrl: string | null;
  isTelegramUser: boolean;
  joinedAt: string;
  preferences: UserPreferences;
  payout: PayoutDetails;
  wallets: Record<string, number>;
  deals: DealRecord[];
  transactions: TransactionRecord[];
}

export interface ExchangeRate {
  code: string;
  name: string;
  symbol: string;
  usdPrice: number;
  change24h: number;
  accent: string;
  sparkline: number[];
}

export type DealStats = {
  successful: number;
  completed: number;
  cancelled: number;
  total: number;
};

export type LeaderboardPeriod = 'all' | 'month' | 'week';

export interface LeaderEntry {
  id: string;
  name: string;
  username: string;
  avatarInitial: string;
  avatarColor: string;
  avatarUrl?: string;
  starsSent: number;
  dealsCount: number;
  trend: number;
  isCurrentUser?: boolean;
  verified?: boolean;
}

export interface BootstrapPayload {
  brandName: string;
  isDemoMode: boolean;
  isAdmin: boolean;
  managerLabel?: string;
  managerUrl?: string;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    username: string;
    photoUrl: string | null;
    isTelegramUser: boolean;
    joinedAt: string;
    tradingVolumeUsd: number;
  };
  preferences: UserPreferences;
  payout: PayoutDetails;
  wallets: WalletRecord[];
  deals: DealRecord[];
  transactions: TransactionRecord[];
  stats: DealStats;
  leaders: Record<LeaderboardPeriod, LeaderEntry[]>;
  rates: ExchangeRate[];
  ratesUpdatedAt: string;
}

export interface DatabaseSchema {
  users: Record<string, UserProfile>;
  sharedDeals?: Record<string, DealRecord>;
}
