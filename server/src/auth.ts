import crypto from 'node:crypto';

export interface VerifiedIdentity {
  id: string;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string | null;
  isTelegramUser: boolean;
}

interface TelegramRawUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

/**
 * Verifies Telegram Mini App initData using the WebAppData HMAC-SHA256 derivation.
 * Falls back cleanly to a sandbox user only when ALLOW_DEV_PREVIEW is enabled.
 */
export function verifyTelegramInitData(initData: string | undefined, botToken: string): VerifiedIdentity | null {
  if (!initData || !botToken) return null;

  const params = new URLSearchParams(initData);
  const providedHash = params.get('hash');
  if (!providedHash) return null;

  const checkEntries: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    checkEntries.push(`${key}=${value}`);
  }
  checkEntries.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = checkEntries.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const a = Buffer.from(computedHash, 'hex');
  const b = Buffer.from(providedHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  const rawUser = params.get('user');
  if (!rawUser) return null;

  try {
    const parsed = JSON.parse(rawUser) as TelegramRawUser;
    if (!parsed.id) return null;
    return {
      id: `tg_${parsed.id}`,
      firstName: parsed.first_name || 'Member',
      lastName: parsed.last_name || '',
      username: parsed.username || `user_${parsed.id}`,
      photoUrl: parsed.photo_url || null,
      isTelegramUser: true,
    };
  } catch {
    return null;
  }
}

export function getDemoIdentity(): VerifiedIdentity {
  return {
    id: 'local_preview',
    firstName: 'Member',
    lastName: '',
    username: 'member',
    photoUrl: null,
    isTelegramUser: false,
  };
}
