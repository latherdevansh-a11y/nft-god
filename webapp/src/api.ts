import { getTelegramInitData } from './telegram';
import type { BootstrapPayload, CardSkinId, DealStatus, LanguageCode, ThemeMode } from './types';

function authHeaders(): HeadersInit {
  const initData = getTelegramInitData();
  return {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': '1',
    ...(initData ? { 'x-telegram-init-data': initData } : {}),
  };
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = 12_000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      signal: init?.signal ?? controller.signal,
      headers: {
        ...authHeaders(),
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request timed out. Please retry.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  bootstrap: () => request<BootstrapPayload>('/api/bootstrap'),

  topUp: (code: string, amount: number) =>
    request<BootstrapPayload>(`/api/wallets/${encodeURIComponent(code)}/topup`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),

  withdraw: (code: string, amount: number, destination?: string) =>
    request<BootstrapPayload>(`/api/wallets/${encodeURIComponent(code)}/withdraw`, {
      method: 'POST',
      body: JSON.stringify({ amount, destination }),
    }),

  savePayout: (method: string, value: string) =>
    request<BootstrapPayload>('/api/payout', {
      method: 'PUT',
      body: JSON.stringify({ method, value }),
    }),

  savePreferences: (
    patch: Partial<{ theme: ThemeMode; language: LanguageCode; cardSkin: CardSkinId; hideZero: boolean }>
  ) =>
    request<BootstrapPayload>('/api/profile/preferences', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  updateDealStatus: (dealId: string, status: DealStatus) =>
    request<BootstrapPayload>(`/api/deals/${encodeURIComponent(dealId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  updateDealEscrow: (dealId: string, patch: { paidViaTelegramStars?: boolean; giftReceived?: boolean }) =>
    request<BootstrapPayload>(`/api/deals/${encodeURIComponent(dealId)}/escrow`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  markDelivered: (dealId: string) =>
    request<BootstrapPayload>(`/api/deals/${encodeURIComponent(dealId)}/delivered`, {
      method: 'POST',
    }),

  createDeal: (input: {
    title: string;
    description: string;
    amount: number;
    currency: string;
    direction: 'selling' | 'buying';
    counterparty: string;
  }) =>
    request<{ deal: { id: string }; bootstrap: BootstrapPayload }>('/api/deals', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
};
