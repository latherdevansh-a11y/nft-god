import type { ExchangeRate } from './types.js';

const CACHE_TTL_MS = 5 * 60 * 1000;

let cachedRates: ExchangeRate[] | null = null;
let cachedAt = 0;
let refreshInFlight: Promise<void> | null = null;

async function refreshRates(): Promise<void> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const next = BASE_RATES.map((item) => ({ ...item, sparkline: [...item.sparkline] }));
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const response = await fetch(
        'https://api.coingecko.com/api/v3/simple/price?ids=the-open-network,bitcoin,ethereum,tether&vs_currencies=usd&include_24hr_change=true',
        { signal: controller.signal }
      );
      clearTimeout(timer);

      if (response.ok) {
        const data = (await response.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
        const mapping: Record<string, string> = {
          TON: 'the-open-network',
          BTC: 'bitcoin',
          ETH: 'ethereum',
          USDT: 'tether',
        };
        for (const item of next) {
          const key = mapping[item.code];
          const quote = key ? data[key] : undefined;
          if (quote?.usd) {
            const price = quote.usd;
            const change = Number((quote.usd_24h_change ?? 0).toFixed(2));
            item.usdPrice = price;
            item.change24h = change;
            const start = price / (1 + change / 100 || 1);
            const wave = [0, 0.28, 0.16, 0.56, 0.42, 0.84, 1];
            const delta = price - start;
            const rippleScale = price * 0.004;
            item.sparkline = wave.map((t, idx) => {
              if (idx === wave.length - 1) return price;
              const ripple = idx === 0 ? 0 : Math.sin(idx * 1.9) * rippleScale;
              return Number((start + delta * t + ripple).toFixed(price < 10 ? 4 : 2));
            });
          }
        }
        cachedRates = next;
        cachedAt = Date.now();
      }
    } catch {
      // Keep cached or static snapshot when offline or rate-limited
    } finally {
      if (!cachedRates) {
        cachedRates = next;
        cachedAt = Date.now();
      }
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

const BASE_RATES: ExchangeRate[] = [
  {
    code: 'TON',
    name: 'Toncoin',
    symbol: '◆',
    usdPrice: 3.84,
    change24h: 2.41,
    accent: '#0098ea',
    sparkline: [3.62, 3.68, 3.74, 3.71, 3.79, 3.81, 3.84],
  },
  {
    code: 'BTC',
    name: 'Bitcoin',
    symbol: '₿',
    usdPrice: 88420,
    change24h: 1.63,
    accent: '#f59e0b',
    sparkline: [86100, 86540, 86980, 87400, 87120, 87990, 88420],
  },
  {
    code: 'ETH',
    name: 'Ethereum',
    symbol: 'Ξ',
    usdPrice: 2480,
    change24h: -0.84,
    accent: '#6366f1',
    sparkline: [2525, 2518, 2504, 2491, 2502, 2489, 2480],
  },
  {
    code: 'USDT',
    name: 'Tether USD',
    symbol: '₮',
    usdPrice: 1.0,
    change24h: 0.01,
    accent: '#10b981',
    sparkline: [0.999, 1.0, 1.001, 1.0, 0.999, 1.0, 1.0],
  },
  {
    code: 'STARS',
    name: 'Stars',
    symbol: '★',
    usdPrice: 0.013,
    change24h: 0.0,
    accent: '#fbbf24',
    sparkline: [0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013],
  },
  {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    usdPrice: 1.09,
    change24h: 0.22,
    accent: '#3b82f6',
    sparkline: [1.084, 1.085, 1.087, 1.086, 1.088, 1.089, 1.09],
  },
];

const EXTRA_FIAT_USD: Record<string, number> = {
  USD: 1,
  INR: 0.0118,
  KZT: 0.00202,
  JPY: 0.0066,
  TRY: 0.0285,
  UAH: 0.0242,
};

export async function getExchangeRates(): Promise<{ rates: ExchangeRate[]; updatedAt: string }> {
  const now = Date.now();
  if (!cachedRates) {
    // Serve static snapshot immediately on cold boot and refresh CoinGecko in background
    cachedRates = BASE_RATES.map((item) => ({ ...item, sparkline: [...item.sparkline] }));
    cachedAt = now;
    void refreshRates();
    return { rates: cachedRates, updatedAt: new Date(cachedAt).toISOString() };
  }
  if (now - cachedAt >= CACHE_TTL_MS) {
    void refreshRates();
  }
  return { rates: cachedRates, updatedAt: new Date(cachedAt).toISOString() };
}

export function buildUsdPriceMap(rates: ExchangeRate[]): Record<string, number> {
  const map: Record<string, number> = { ...EXTRA_FIAT_USD };
  for (const rate of rates) {
    map[rate.code] = rate.usdPrice;
  }
  return map;
}
