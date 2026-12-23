import type { PageId, ThemeMode } from './types';

interface TelegramWebAppInstance {
  initData?: string;
  colorScheme?: 'dark' | 'light';
  initDataUnsafe?: {
    start_param?: string;
    user?: {
      id: number;
      first_name?: string;
      last_name?: string;
      username?: string;
      photo_url?: string;
    };
  };
  ready: () => void;
  expand: () => void;
  requestFullscreen?: () => void;
  disableVerticalSwipes?: () => void;
  isFullscreen?: boolean;
  close: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    selectionChanged: () => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

export function getTelegramWebApp(): TelegramWebAppInstance | null {
  return window.Telegram?.WebApp ?? null;
}

export function initTelegramWebApp(): void {
  const apply = (): boolean => {
    const tg = getTelegramWebApp();
    if (!tg) return false;
    try {
      tg.ready();
      tg.expand();
      tg.disableVerticalSwipes?.();
      if (!tg.isFullscreen && typeof tg.requestFullscreen === 'function') {
        tg.requestFullscreen();
      }
    } catch {
      // Ignore SDK methods unsupported on older clients
    }
    return true;
  };

  if (apply()) return;

  window.addEventListener('load', () => {
    apply();
  }, { once: true });

  let tries = 0;
  const timer = window.setInterval(() => {
    tries += 1;
    if (apply() || tries >= 20) {
      window.clearInterval(timer);
    }
  }, 100);
}

export function syncTelegramChrome(theme: ThemeMode): void {
  const bg = theme === 'dark' ? '#000000' : '#f4f6fa';
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', bg);

  const tg = getTelegramWebApp();
  if (!tg) return;
  try {
    tg.setHeaderColor?.(bg);
    tg.setBackgroundColor?.(bg);
  } catch {
    // Unsupported in legacy WebViews
  }
}

export function hapticTap(style: 'light' | 'medium' | 'soft' = 'light'): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred(style);
  } catch {
    // Browser preview
  }
}

export function hapticSelect(): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.selectionChanged();
  } catch {
    // Browser preview
  }
}

export function hapticNotify(type: 'success' | 'warning' | 'error'): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.notificationOccurred(type);
  } catch {
    // Browser preview
  }
}

export function getInitialRoute(): { page: PageId; dealId: string | null } {
  const params = new URLSearchParams(window.location.search);
  const rawPage = (params.get('page') || params.get('tab') || '').toLowerCase();
  const dealId = params.get('deal');

  const tgParam = (getTelegramWebApp()?.initDataUnsafe?.start_param || '').toLowerCase();
  const pick = rawPage || tgParam;

  if (pick === 'wallets' || pick === 'wallet') return { page: 'wallets', dealId };
  if (pick === 'leaders' || pick === 'leaderboard') return { page: 'leaders', dealId };
  if (pick === 'profile') return { page: 'profile', dealId };
  return { page: 'deal', dealId };
}

const INIT_DATA_CACHE_KEY = 'vd_tg_init_data';

function extractInitDataFromRawParams(): string {
  try {
    const hash = window.location.hash ? window.location.hash.slice(1) : '';
    if (hash) {
      const fromHash = new URLSearchParams(hash).get('tgWebAppData');
      if (fromHash) return fromHash;
    }
    if (window.location.search) {
      const fromSearch = new URLSearchParams(window.location.search).get('tgWebAppData');
      if (fromSearch) return fromSearch;
    }
    const storedTg = sessionStorage.getItem('__telegram__initParams');
    if (storedTg) {
      const parsed = JSON.parse(storedTg) as { tgWebAppData?: string };
      if (parsed.tgWebAppData) return parsed.tgWebAppData;
    }
    const cached = sessionStorage.getItem(INIT_DATA_CACHE_KEY);
    if (cached) return cached;
  } catch {
    // Ignore storage/parsing restrictions in hardened WebViews
  }
  return '';
}

function captureInitData(value: string): string {
  if (!value) return '';
  try {
    sessionStorage.setItem(INIT_DATA_CACHE_KEY, value);
  } catch {
    // Ignore storage restrictions
  }
  return value;
}

// Capture immediately on module load before any router/history calls touch location
const INITIAL_CAPTURED_INIT_DATA = captureInitData(
  (typeof window !== 'undefined' ? window.Telegram?.WebApp?.initData : '') ||
    (typeof window !== 'undefined' ? extractInitDataFromRawParams() : '')
);

export function getTelegramInitData(): string {
  const live = getTelegramWebApp()?.initData || '';
  if (live) return captureInitData(live);
  const extracted = extractInitDataFromRawParams();
  if (extracted) return captureInitData(extracted);
  return INITIAL_CAPTURED_INIT_DATA;
}

export async function waitForTelegramInitData(maxWaitMs = 2500): Promise<string> {
  const immediate = getTelegramInitData();
  if (immediate) return immediate;

  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    const found = getTelegramInitData();
    if (found) return found;
  }
  return '';
}
