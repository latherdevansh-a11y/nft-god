import fs from 'node:fs';
import path from 'node:path';
import { Bot, InputFile } from 'grammy';
import type { InlineKeyboardMarkup } from 'grammy/types';
import { renderPaymentReceiptPng } from './receipt.js';
import {
  cancelDealByAdmin,
  completeSettledDealByAdmin,
  confirmGiftReceivedByAdmin,
  createSharedDeal,
  getDealsForUser,
  getOrCreateUser,
  getSharedDeal,
  joinSharedDeal,
  listSharedDeals,
  markDeliveredBySeller,
  markStarsPaidByAdmin,
  recordVerifiedStarsPayment,
  rejectGiftDeliveryByAdmin,
} from './store.js';

export interface BotConfig {
  token: string;
  getMiniAppUrl: () => string;
  brandName: string;
  welcomeMediaPath?: string;
  adminIds: number[];
  onBotReady?: (username: string) => void;
  onManagerInfo?: (info: { label: string; url: string }) => void;
}

type ButtonStyle = 'primary' | 'success' | 'danger';

interface StyledInlineButton {
  text: string;
  web_app?: { url: string };
  url?: string;
  callback_data?: string;
  style?: ButtonStyle;
  icon_custom_emoji_id?: string;
}

interface ButtonSpec {
  label: string;
  fallbackEmoji: string;
  iconId: string;
  style: ButtonStyle;
  page: 'deal' | 'wallets' | 'leaders' | 'profile';
  dealId?: string;
}

// Premium custom emoji IDs provided by the user
const EMOJI = {
  star: '<tg-emoji emoji-id="5440670060093922400">⭐️</tg-emoji>',
  crown: '<tg-emoji emoji-id="5229027828527309057">👑</tg-emoji>',
  skull: '<tg-emoji emoji-id="6141157403342675803">☠️</tg-emoji>',
  fire: '<tg-emoji emoji-id="6276012740712600711">🔥</tg-emoji>',
  bolt: '<tg-emoji emoji-id="6244678063775289843">⚡️</tg-emoji>',
  gem: '<tg-emoji emoji-id="6147524086768604985">💎</tg-emoji>',
  check: '<tg-emoji emoji-id="6147565374289220368">✅</tg-emoji>',
  wallet: '<tg-emoji emoji-id="6039641775377748623">👛</tg-emoji>',
  gear: '<tg-emoji emoji-id="5893161718179173515">⚙️</tg-emoji>',
  phone: '<tg-emoji emoji-id="5895266423952904371">📱</tg-emoji>',
  sparkGem: '<tg-emoji emoji-id="5240147597640876449">💎</tg-emoji>',
} as const;

const EMOJI_ID = {
  star: '5440670060093922400',
  crown: '5229027828527309057',
  wallet: '6039641775377748623',
  gear: '5893161718179173515',
  phone: '5895266423952904371',
  gem: '6147524086768604985',
} as const;

function withQuery(baseUrl: string, params: Record<string, string>): string {
  const url = new URL(baseUrl);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

function resolveMediaPath(explicit?: string): string | null {
  if (explicit && fs.existsSync(explicit)) {
    return path.resolve(explicit);
  }
  const rootVideos = ['welcome_video_hd.mp4', 'welcome_video.mp4'];
  for (const name of rootVideos) {
    const candidate = path.resolve(process.cwd(), '..', name);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  const candidates = ['welcome-banner.png', 'welcome-banner.jpg', 'welcome-banner.jpeg'];
  for (const name of candidates) {
    const candidate = path.resolve(process.cwd(), 'assets', name);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function buildKeyboardMarkup(
  miniAppUrl: string,
  dealId: string | undefined,
  mode: 'full' | 'styled_only' | 'plain'
): { inline_keyboard: StyledInlineButton[][] } {
  const canUseWebApp = miniAppUrl.startsWith('https://');

  const specs: ButtonSpec[][] = [
    [
      {
        label: 'Open Deal',
        fallbackEmoji: '⭐️',
        iconId: EMOJI_ID.star,
        style: 'primary',
        page: 'deal',
        dealId,
      },
    ],
    [
      {
        label: 'My Wallets',
        fallbackEmoji: '👛',
        iconId: EMOJI_ID.wallet,
        style: 'success',
        page: 'wallets',
      },
      {
        label: 'Leaders',
        fallbackEmoji: '👑',
        iconId: EMOJI_ID.crown,
        style: 'danger',
        page: 'leaders',
      },
    ],
    [
      {
        label: 'Profile & Theme',
        fallbackEmoji: '⚙️',
        iconId: EMOJI_ID.gear,
        style: 'primary',
        page: 'profile',
      },
    ],
  ];

  const inline_keyboard: StyledInlineButton[][] = specs.map((row) =>
    row.map((spec) => {
      const targetUrl = withQuery(miniAppUrl, {
        page: spec.page,
        ...(spec.dealId ? { deal: spec.dealId } : {}),
      });

      const btn: StyledInlineButton = {
        text: mode === 'full' ? spec.label : `${spec.fallbackEmoji} ${spec.label}`,
      };

      if (canUseWebApp) {
        btn.web_app = { url: targetUrl };
      } else {
        btn.callback_data = `needs_https:${spec.page}`;
      }

      if (mode === 'full' || mode === 'styled_only') {
        btn.style = spec.style;
      }
      if (mode === 'full') {
        btn.icon_custom_emoji_id = spec.iconId;
      }
      return btn;
    })
  );

  return { inline_keyboard };
}

function stripCustomEmojiTags(html: string): string {
  return html.replace(/<tg-emoji[^>]*>(.*?)<\/tg-emoji>/g, '$1');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

interface MediaCacheEntry {
  key: string;
  fileId: string;
  kind: 'video' | 'photo';
}

const MEDIA_CACHE_PATH = path.resolve(process.cwd(), 'data', 'media-cache.json');

function loadMediaCache(): MediaCacheEntry | null {
  try {
    if (!fs.existsSync(MEDIA_CACHE_PATH)) return null;
    const parsed = JSON.parse(fs.readFileSync(MEDIA_CACHE_PATH, 'utf8')) as MediaCacheEntry;
    if (parsed && parsed.key && parsed.fileId && (parsed.kind === 'video' || parsed.kind === 'photo')) {
      return parsed;
    }
  } catch {
    // ignore corrupt cache
  }
  return null;
}

function saveMediaCache(entry: MediaCacheEntry | null): void {
  try {
    fs.mkdirSync(path.dirname(MEDIA_CACHE_PATH), { recursive: true });
    if (!entry) {
      if (fs.existsSync(MEDIA_CACHE_PATH)) fs.unlinkSync(MEDIA_CACHE_PATH);
      return;
    }
    fs.writeFileSync(MEDIA_CACHE_PATH, JSON.stringify(entry), 'utf8');
  } catch {
    // ignore cache write errors
  }
}

export function createTelegramBot(config: BotConfig): Bot | null {
  if (!config.token) {
    return null;
  }
  const bot = new Bot(config.token);
  const tokenTag = config.token.split(':')[0] || 'bot';
  let cachedMedia: MediaCacheEntry | null = loadMediaCache();
  let activeBotUsername = '';
  let activeBotName = '';
  let middlemanLabel = config.adminIds[0] ? `ID ${config.adminIds[0]}` : 'Middleman';
  let middlemanUrl = config.adminIds[0] ? `tg://user?id=${config.adminIds[0]}` : '';
  const primaryAdminId = config.adminIds[0] ?? null;
  const isAdmin = (userId: number | undefined): boolean =>
    Boolean(userId && config.adminIds.includes(userId));

  const getMediaKey = (mediaPath: string, kind: 'video' | 'photo'): string => {
    try {
      const stat = fs.statSync(mediaPath);
      return `${tokenTag}|${kind}|${mediaPath}|${stat.size}|${Math.floor(stat.mtimeMs)}`;
    } catch {
      return `${tokenTag}|${kind}|${mediaPath}`;
    }
  };

  const getMediaSource = (mediaPath: string, kind: 'video' | 'photo'): string | InputFile => {
    const key = getMediaKey(mediaPath, kind);
    if (cachedMedia && cachedMedia.key === key && cachedMedia.kind === kind) {
      return cachedMedia.fileId;
    }
    return new InputFile(mediaPath);
  };

  const rememberMediaFromMessage = (mediaPath: string, kind: 'video' | 'photo', sent: unknown): void => {
    if (!sent || typeof sent !== 'object') return;
    const msg = sent as { video?: { file_id?: string }; photo?: Array<{ file_id?: string }> };
    const fileId =
      kind === 'video'
        ? msg.video?.file_id
        : msg.photo && msg.photo.length > 0
          ? msg.photo[msg.photo.length - 1].file_id
          : undefined;
    if (!fileId) return;
    const key = getMediaKey(mediaPath, kind);
    if (!cachedMedia || cachedMedia.key !== key || cachedMedia.fileId !== fileId) {
      cachedMedia = { key, fileId, kind };
      saveMediaCache(cachedMedia);
    }
  };

  const clearMediaCache = (): void => {
    cachedMedia = null;
    saveMediaCache(null);
  };

  const buildAdminDealKeyboard = (deal: {
    id: string;
    paidViaTelegramStars?: boolean;
    paymentChargeId?: string;
    giftReceived?: boolean;
    status: string;
  }): { inline_keyboard: StyledInlineButton[][] } => {
    const currentUrl = config.getMiniAppUrl();
    const canUseWebApp = currentUrl.startsWith('https://');
    const rows: StyledInlineButton[][] = [];

    if (deal.status === 'active') {
      if (!deal.paidViaTelegramStars) {
        rows.push([
          {
            text: 'Mark Stars Received',
            style: 'primary',
            icon_custom_emoji_id: EMOJI_ID.star,
            callback_data: `adm_paid:${deal.id}`,
          },
        ]);
      }
      if (!deal.giftReceived) {
        rows.push([
          {
            text: 'Confirm Gift Received',
            style: 'primary',
            icon_custom_emoji_id: EMOJI_ID.gem,
            callback_data: `adm_gift:${deal.id}`,
          },
        ]);
      }
      if (deal.paidViaTelegramStars && deal.giftReceived) {
        rows.push([
          {
            text: 'Mark Settled & Completed',
            style: 'success',
            icon_custom_emoji_id: EMOJI_ID.star,
            callback_data: `adm_done:${deal.id}`,
          },
        ]);
      }
      const hasTelegramCharge =
        Boolean(deal.paidViaTelegramStars && deal.paymentChargeId && deal.paymentChargeId !== 'manual_middleman');
      rows.push([
        {
          text: hasTelegramCharge ? 'Cancel & Refund Stars' : 'Cancel Deal',
          style: 'danger',
          callback_data: `adm_refund:${deal.id}`,
        },
      ]);
    }

    if (canUseWebApp) {
      rows.push([
        {
          text: 'Open Deal',
          style: 'primary',
          web_app: { url: withQuery(currentUrl, { page: 'deal', deal: deal.id }) },
        },
      ]);
    }
    return { inline_keyboard: rows };
  };

  const buildTwoButtonBar = (dealId: string, opts?: { showContactMiddleman?: boolean }): { inline_keyboard: StyledInlineButton[][] } => {
    const currentUrl = config.getMiniAppUrl();
    const canUseWebApp = currentUrl.startsWith('https://');
    const rows: StyledInlineButton[][] = [];

    if (opts?.showContactMiddleman && middlemanUrl) {
      rows.push([
        {
          text: 'Send the gift',
          style: 'success',
          icon_custom_emoji_id: EMOJI_ID.star,
          url: middlemanUrl,
        },
      ]);
    }

    rows.push([
      canUseWebApp
        ? {
            text: 'Open deal',
            style: 'primary',
            icon_custom_emoji_id: EMOJI_ID.phone,
            web_app: { url: withQuery(currentUrl, { page: 'deal', deal: dealId }) },
          }
        : {
            text: 'Open deal',
            style: 'primary',
            callback_data: 'needs_https:deal',
          },
      canUseWebApp
        ? {
            text: 'My balance',
            style: 'primary',
            icon_custom_emoji_id: EMOJI_ID.wallet,
            web_app: { url: withQuery(currentUrl, { page: 'wallets' }) },
          }
        : {
            text: 'My balance',
            style: 'primary',
            callback_data: 'needs_https:wallets',
          },
    ]);

    return { inline_keyboard: rows };
  };

  const buildSingleOrderButton = (dealId: string): { inline_keyboard: StyledInlineButton[][] } => {
    const currentUrl = config.getMiniAppUrl();
    const canUseWebApp = currentUrl.startsWith('https://');
    return {
      inline_keyboard: [
        [
          canUseWebApp
            ? {
                text: 'Open order',
                style: 'primary',
                icon_custom_emoji_id: EMOJI_ID.star,
                web_app: { url: withQuery(currentUrl, { page: 'deal', deal: dealId }) },
              }
            : {
                text: 'Open order',
                style: 'primary',
                callback_data: 'needs_https:deal',
              },
        ],
      ],
    };
  };

  const formatAmount = (amount: number): string =>
    Number.isFinite(amount) ? amount.toFixed(1) : String(amount);

  if (primaryAdminId) {
    config.onManagerInfo?.({ label: middlemanLabel, url: middlemanUrl });
  }

  const sendCard = (chatId: number, html: string, markup: InlineKeyboardMarkup) => {
    bot.api
      .sendMessage(chatId, html, { parse_mode: 'HTML', reply_markup: markup })
      .catch(() => {
        bot.api
          .sendMessage(chatId, stripCustomEmojiTags(html), { parse_mode: 'HTML', reply_markup: markup })
          .catch(() => {});
      });
  };

  const sendCompletionCards = (updated: {
    id: string;
    amount: number;
    currency: string;
    buyer: { id?: string; username: string };
    seller: { id?: string; username: string };
  }) => {
    const amountStr = formatAmount(updated.amount);
    const buyerChatId = telegramIdFromUserKey(updated.buyer.id);
    const sellerChatId = telegramIdFromUserKey(updated.seller.id);

    if (sellerChatId) {
      const sellerDoneCard = [
        `<blockquote>Deal <code>#${updated.id}</code> completed</blockquote>`,
        `<blockquote>Middleman confirmed settlement and released the deal.</blockquote>`,
        `<blockquote>Credited to balance: <b>${amountStr} ${updated.currency}</b>.</blockquote>`,
        `<blockquote>${EMOJI.wallet} <b>How to cash out</b>\nOpen the app → Wallet → Withdraw. Requests are processed manually by the middleman, not instantly.</blockquote>`,
        `<blockquote><i>Thanks for the deal.</i></blockquote>`,
      ].join('\n');
      sendCard(
        sellerChatId,
        sellerDoneCard,
        buildTwoButtonBar(updated.id) as unknown as InlineKeyboardMarkup
      );
    }

    if (buyerChatId && buyerChatId !== sellerChatId) {
      const buyerDoneCard = [
        `<blockquote>Deal <code>#${updated.id}</code> completed</blockquote>`,
        `<blockquote>Middleman released <b>${amountStr} ${updated.currency}</b> to <b>${updated.seller.username}</b> and your item has been delivered.</blockquote>`,
        `<blockquote><i>Thanks for the deal.</i></blockquote>`,
      ].join('\n');
      sendCard(
        buyerChatId,
        buyerDoneCard,
        buildTwoButtonBar(updated.id) as unknown as InlineKeyboardMarkup
      );
    }
  };

  const notifyAdmins = (text: string, deal: { id: string; paidViaTelegramStars?: boolean; paymentChargeId?: string; giftReceived?: boolean; status: string }) => {
    const markup = buildAdminDealKeyboard(deal) as unknown as InlineKeyboardMarkup;
    for (const adminId of config.adminIds) {
      sendCard(adminId, text, markup);
    }
  };

  const middlemanMentionHtml = (): string =>
    primaryAdminId
      ? `<a href="tg://user?id=${primaryAdminId}">${middlemanLabel}</a>`
      : middlemanLabel;

  const buildDealActionKeyboard = (
    dealId: string,
    opts?: { showPayStars?: boolean; amount?: number }
  ): { inline_keyboard: StyledInlineButton[][] } => {
    const currentUrl = config.getMiniAppUrl();
    const canUseWebApp = currentUrl.startsWith('https://');
    const rows: StyledInlineButton[][] = [];

    if (opts?.showPayStars && opts.amount && opts.amount > 0) {
      rows.push([
        {
          text: `Pay ${Math.round(opts.amount)} Stars (XTR)`,
          style: 'success',
          icon_custom_emoji_id: EMOJI_ID.star,
          callback_data: `pay_stars:${dealId}`,
        },
      ]);
    }

    rows.push([
      canUseWebApp
        ? {
            text: 'Open Deal',
            style: 'primary',
            icon_custom_emoji_id: EMOJI_ID.phone,
            web_app: { url: withQuery(currentUrl, { page: 'deal', deal: dealId }) },
          }
        : {
            text: 'Open Deal',
            style: 'primary',
            callback_data: 'needs_https:deal',
          },
      canUseWebApp
        ? {
            text: 'My Wallets',
            style: 'success',
            icon_custom_emoji_id: EMOJI_ID.wallet,
            web_app: { url: withQuery(currentUrl, { page: 'wallets' }) },
          }
        : {
            text: 'My Wallets',
            style: 'success',
            callback_data: 'needs_https:wallets',
          },
    ]);

    return { inline_keyboard: rows };
  };

  const telegramIdFromUserKey = (userKey: string | undefined): number | null => {
    if (!userKey || !userKey.startsWith('tg_')) return null;
    const num = Number(userKey.slice(3));
    return Number.isFinite(num) ? num : null;
  };

  const sendStyled = async (
    sendFn: (markup: { inline_keyboard: StyledInlineButton[][] }, caption: string) => Promise<unknown>,
    dealId: string | undefined,
    richCaption: string
  ) => {
    const currentUrl = config.getMiniAppUrl();
    const attempts: { mode: 'full' | 'styled_only' | 'plain'; caption: string }[] = [
      { mode: 'full', caption: richCaption },
      { mode: 'styled_only', caption: richCaption },
      { mode: 'plain', caption: stripCustomEmojiTags(richCaption) },
    ];

    let lastErr: unknown;
    for (const attempt of attempts) {
      try {
        await sendFn(buildKeyboardMarkup(currentUrl, dealId, attempt.mode), attempt.caption);
        return;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        // Only fall back on Telegram formatting/style/custom-emoji errors
        if (
          /style|icon_custom_emoji|custom_emoji|tg-emoji|BUTTON_TYPE|DOCUMENT_INVALID|entity/i.test(msg)
        ) {
          console.warn(`[bot] Retrying without ${attempt.mode} features: ${msg}`);
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  };

  const sendWelcome = async (
    ctx: {
      from?: { id: number; first_name?: string; last_name?: string; username?: string };
      reply: (text: string, opts?: Record<string, unknown>) => Promise<unknown>;
      replyWithPhoto: (photo: InputFile, opts?: Record<string, unknown>) => Promise<unknown>;
      replyWithVideo: (video: InputFile, opts?: Record<string, unknown>) => Promise<unknown>;
    },
    focusPage?: 'deal' | 'wallets' | 'leaders' | 'profile'
  ) => {
    const from = ctx.from;
    const user = getOrCreateUser({
      id: from ? `tg_${from.id}` : 'local_preview',
      firstName: from?.first_name || 'Member',
      lastName: from?.last_name || '',
      username: from?.username || (from ? `user_${from.id}` : 'member'),
      isTelegramUser: Boolean(from),
    });

    const latestDeal = getDealsForUser(user, activeBotUsername || undefined, isAdmin(from?.id))[0];
    const canUseWebApp = config.getMiniAppUrl().startsWith('https://');
    const headline =
      focusPage === 'wallets'
        ? `${EMOJI.wallet} <b>${config.brandName} — My Wallets</b>\n${EMOJI.bolt} Manage your stacked currency cards, balances, and payout details.`
        : focusPage === 'leaders'
          ? `${EMOJI.crown} <b>${config.brandName} — Leaders</b>\n${EMOJI.fire} Top traders ranked live by Stars sent.`
          : focusPage === 'profile'
            ? `${EMOJI.gear} <b>${config.brandName} — Profile</b>\n${EMOJI.sparkGem} Flip your membership card, switch themes, and check live rates.`
            : `${EMOJI.gem} <b>${config.brandName}</b> ${EMOJI.fire}\n${EMOJI.bolt} Escrow deals, stacked wallets, live leaderboard & profile — all inside one Mini App.`;

    const lines = [
      headline,
      '',
      latestDeal
        ? `<blockquote>${EMOJI.star} Latest deal: <code>#${latestDeal.id}</code>\n${EMOJI.check} Amount: <b>${latestDeal.amount} ${latestDeal.currency}</b> · ${latestDeal.status.toUpperCase()}</blockquote>`
        : '',
      `${EMOJI.phone} <b>Choose a section below to open the Mini App:</b>`,
      !canUseWebApp
        ? `\n<i>${EMOJI.skull} Set an HTTPS <code>MINI_APP_URL</code> in <code>.env</code> so buttons launch the Mini App directly inside Telegram.</i>`
        : '',
    ]
      .filter((line) => line !== undefined && !(line === '' && !latestDeal))
      .join('\n');

    const mediaPath = resolveMediaPath(config.welcomeMediaPath);

    if (mediaPath && !focusPage) {
      const ext = path.extname(mediaPath).toLowerCase();
      const kind: 'video' | 'photo' = ext === '.mp4' || ext === '.mov' || ext === '.webm' ? 'video' : 'photo';
      const sendMedia = async (source: string | InputFile, markup: { inline_keyboard: StyledInlineButton[][] }, caption: string) => {
        const sent =
          kind === 'video'
            ? await ctx.replyWithVideo(source as InputFile, {
                caption,
                parse_mode: 'HTML',
                reply_markup: markup,
                supports_streaming: true,
              })
            : await ctx.replyWithPhoto(source as InputFile, {
                caption,
                parse_mode: 'HTML',
                reply_markup: markup,
              });
        rememberMediaFromMessage(mediaPath, kind, sent);
      };

      const source = getMediaSource(mediaPath, kind);
      try {
        await sendStyled((markup, caption) => sendMedia(source, markup, caption), latestDeal?.id, lines);
      } catch (err) {
        if (typeof source === 'string') {
          clearMediaCache();
          await sendStyled(
            (markup, caption) => sendMedia(new InputFile(mediaPath), markup, caption),
            latestDeal?.id,
            lines
          );
        } else {
          throw err;
        }
      }
      return;
    }

    await sendStyled(
      (markup, caption) =>
        ctx.reply(caption, {
          parse_mode: 'HTML',
          reply_markup: markup,
        }),
      latestDeal?.id,
      lines
    );
  };

  bot.command('start', async (ctx) => {
    const startParam = (ctx.match || '').trim();
    const from = ctx.from;

    if (startParam && from) {
      const joiningUser = getOrCreateUser({
        id: `tg_${from.id}`,
        firstName: from.first_name || 'Member',
        lastName: from.last_name || '',
        username: from.username || `user_${from.id}`,
        isTelegramUser: true,
      });

      const joined = await joinSharedDeal(startParam, joiningUser, activeBotUsername || undefined);
      if (joined) {
        const { deal, joinedAs, otherUserId } = joined;
        const canPay =
          deal.currency === 'STARS' &&
          !deal.paidViaTelegramStars &&
          deal.status === 'active' &&
          deal.role === 'buyer';

        // Message 1: Welcome video banner + short headline + single full-width Open order button
        const heroCaption = [
          `You're in deal <code>#${escapeHtml(deal.id)}</code> for <b>${deal.amount} ${escapeHtml(deal.currency)}</b>.`,
          '',
          `Open ${escapeHtml(config.brandName)} to continue.`,
        ].join('\n');

        const mediaPath = resolveMediaPath(config.welcomeMediaPath);
        const orderMarkup = buildSingleOrderButton(deal.id) as unknown as InlineKeyboardMarkup;
        try {
          if (mediaPath) {
            const ext = path.extname(mediaPath).toLowerCase();
            const kind: 'video' | 'photo' = ext === '.mp4' || ext === '.mov' || ext === '.webm' ? 'video' : 'photo';
            const sendHero = async (source: string | InputFile) => {
              const sent =
                kind === 'video'
                  ? await ctx.replyWithVideo(source as InputFile, {
                      caption: heroCaption,
                      parse_mode: 'HTML',
                      supports_streaming: true,
                      reply_markup: orderMarkup,
                    })
                  : await ctx.replyWithPhoto(source as InputFile, {
                      caption: heroCaption,
                      parse_mode: 'HTML',
                      reply_markup: orderMarkup,
                    });
              rememberMediaFromMessage(mediaPath, kind, sent);
            };
            const source = getMediaSource(mediaPath, kind);
            try {
              await sendHero(source);
            } catch {
              if (typeof source === 'string') {
                clearMediaCache();
                await sendHero(new InputFile(mediaPath));
              } else {
                throw new Error('media upload failed');
              }
            }
          } else {
            await ctx.reply(heroCaption, { parse_mode: 'HTML', reply_markup: orderMarkup });
          }
        } catch {
          await ctx.reply(heroCaption, { parse_mode: 'HTML', reply_markup: orderMarkup });
        }

        // Message 2: Clean blockquoted status card matching the two-message layout
        const isManualPaid = deal.paymentChargeId === 'manual_middleman';
        const statusCard =
          deal.status === 'completed'
            ? [
                `<blockquote>Deal <code>#${escapeHtml(deal.id)}</code> completed</blockquote>`,
                `<blockquote>${escapeHtml(deal.title)} — <b>${formatAmount(deal.amount)} ${escapeHtml(deal.currency)}</b></blockquote>`,
                `<blockquote><i>Thanks for the deal.</i></blockquote>`,
              ].join('\n')
            : deal.status === 'cancelled'
              ? [
                  `<blockquote>Deal <code>#${escapeHtml(deal.id)}</code> cancelled</blockquote>`,
                  `<blockquote>${escapeHtml(deal.title)} — <b>${formatAmount(deal.amount)} ${escapeHtml(deal.currency)}</b></blockquote>`,
                ].join('\n')
              : deal.paidViaTelegramStars
                ? [
                    `<blockquote>Deal <code>#${escapeHtml(deal.id)}</code></blockquote>`,
                    `<blockquote>Buyer <b>${escapeHtml(deal.buyer.username)}</b> paid <b>${formatAmount(deal.amount)} ${escapeHtml(deal.currency)}</b>${isManualPaid ? ' (confirmed by middleman)' : ' (XTR verified)'}.</blockquote>`,
                    `<blockquote>Hand the item to middleman ${middlemanMentionHtml()} and wait for confirmation in the app.</blockquote>`,
                    `<blockquote>🔒 The amount is recorded as pending on your balance. It unlocks when the deal is completed.</blockquote>`,
                  ].join('\n')
                : [
                    `<blockquote>Deal <code>#${escapeHtml(deal.id)}</code></blockquote>`,
                    `<blockquote>${escapeHtml(deal.title)} — <b>${formatAmount(deal.amount)} ${escapeHtml(deal.currency)}</b></blockquote>`,
                    `<blockquote>Buyer: <b>${escapeHtml(deal.buyer.username)}</b> · Seller: <b>${escapeHtml(deal.seller.username)}</b></blockquote>`,
                    deal.role === 'buyer'
                      ? `<blockquote>Tap <b>Pay ${Math.round(deal.amount)} Stars (XTR)</b> below or send Stars to middleman ${middlemanMentionHtml()}.</blockquote>`
                      : `<blockquote>⚠️ <b>DO NOT send any gift yet</b> — buyer's payment has NOT been confirmed yet.</blockquote>`,
                  ].join('\n');

        const secondMarkup = canPay
          ? (buildDealActionKeyboard(deal.id, {
              showPayStars: true,
              amount: deal.amount,
            }) as unknown as InlineKeyboardMarkup)
          : (buildTwoButtonBar(deal.id, {
              showContactMiddleman: Boolean(deal.paidViaTelegramStars && !deal.giftReceived && deal.role === 'seller'),
            }) as unknown as InlineKeyboardMarkup);

        try {
          await ctx.reply(statusCard, { parse_mode: 'HTML', reply_markup: secondMarkup });
        } catch {
          await ctx.reply(stripCustomEmojiTags(statusCard), {
            parse_mode: 'HTML',
            reply_markup: secondMarkup,
          });
        }

        if (joinedAs !== 'existing' && otherUserId) {
          const otherChatId = telegramIdFromUserKey(otherUserId);
          if (otherChatId) {
            bot.api
              .sendMessage(
                otherChatId,
                `${EMOJI.check} <b>@${escapeHtml(joiningUser.username)}</b> joined deal <code>#${escapeHtml(deal.id)}</code> as <b>${joinedAs.toUpperCase()}</b>.`,
                {
                  parse_mode: 'HTML',
                  reply_markup: buildDealActionKeyboard(deal.id) as unknown as InlineKeyboardMarkup,
                }
              )
              .catch(() => {
                // ignore if user hasn't started bot
              });
          }
          notifyAdmins(
            `${EMOJI.bolt} <b>Counterparty Joined</b> <code>#${escapeHtml(deal.id)}</code>\nBuyer: <b>${escapeHtml(deal.buyer.username)}</b>\nSeller: <b>${escapeHtml(deal.seller.username)}</b>\nStars received: <b>${deal.paidViaTelegramStars ? 'YES' : 'NO'}</b>`,
            deal
          );
        }
        return;
      }
    }

    await sendWelcome(ctx);
  });

  bot.command('newdeal', async (ctx) => {
    const from = ctx.from;
    if (!from) return;
    const raw = (ctx.match || '').trim();
    const match = raw.match(/^(\d+(?:\.\d+)?)\s+(.+)$/);
    if (!match) {
      await ctx.reply(
        `Usage: <code>/newdeal 100 My Item Name</code>\nCreates a real deep-link deal that auto-fetches both participants' Telegram usernames.`,
        { parse_mode: 'HTML' }
      );
      return;
    }
    const amount = Math.round(Number(match[1]));
    const title = match[2].trim();
    if (!Number.isFinite(amount) || amount <= 0) {
      await ctx.reply('Enter a positive Stars amount.');
      return;
    }

    const creator = getOrCreateUser({
      id: `tg_${from.id}`,
      firstName: from.first_name || 'Member',
      lastName: from.last_name || '',
      username: from.username || `user_${from.id}`,
      isTelegramUser: true,
    });
    const username = activeBotUsername || ctx.me?.username || '';
    const deal = await createSharedDeal(
      creator,
      {
        title,
        description: title,
        amount,
        currency: 'STARS',
        direction: 'buying',
      },
      username || undefined
    );

    const shareLink = deal.shareUrl || `(set bot username) ?start=${deal.id}`;
    await ctx.reply(
      [
        `${EMOJI.check} <b>Deal Created: <code>#${escapeHtml(deal.id)}</code></b>`,
        `<blockquote>${EMOJI.star} <b>${deal.amount} STARS</b> — ${escapeHtml(deal.title)}\nBuyer (A): <b>${escapeHtml(deal.buyer.username)}</b>\nSeller (B): <i>Waiting to join</i>\nMiddleman: ${middlemanMentionHtml()}</blockquote>`,
        `1️⃣ Pay via Stars button or send Stars directly to middleman ${middlemanMentionHtml()}.\n2️⃣ Share this link with Seller (B):\n<code>${escapeHtml(shareLink)}</code>`,
      ].join('\n\n'),
      {
        parse_mode: 'HTML',
        reply_markup: buildDealActionKeyboard(deal.id, {
          showPayStars: true,
          amount: deal.amount,
        }) as unknown as InlineKeyboardMarkup,
      }
    );

    notifyAdmins(
      `${EMOJI.star} <b>New Deal Created</b> <code>#${escapeHtml(deal.id)}</code>\n${deal.amount} STARS — ${escapeHtml(deal.title)}\nBuyer (A): <b>${escapeHtml(deal.buyer.username)}</b>\nStatus: awaiting Stars payment.`,
      deal
    );
  });

  bot.command('admin', async (ctx) => {
    if (!isAdmin(ctx.from?.id)) {
      await ctx.reply('Authorized middleman only.');
      return;
    }
    const deals = listSharedDeals(10);
    if (deals.length === 0) {
      await ctx.reply('No active shared deals yet.');
      return;
    }
    for (const deal of deals) {
      const txt = [
        `${EMOJI.crown} <b>Deal <code>#${escapeHtml(deal.id)}</code></b> — <b>${deal.amount} ${escapeHtml(deal.currency)}</b>`,
        `Title: ${escapeHtml(deal.title)}`,
        `Buyer (A): <b>${escapeHtml(deal.buyer.username)}</b> | Seller (B): <b>${escapeHtml(deal.seller.username)}</b>`,
        `Stars: <b>${deal.paidViaTelegramStars ? 'RECEIVED' : 'PENDING'}</b> | Gift: <b>${deal.giftReceived ? 'RECEIVED' : 'PENDING'}</b>`,
        `Status: <b>${deal.status.toUpperCase()}</b>`,
      ].join('\n');
      await ctx.reply(txt, {
        parse_mode: 'HTML',
        reply_markup: buildAdminDealKeyboard(deal) as unknown as InlineKeyboardMarkup,
      }).catch(() =>
        ctx.reply(stripCustomEmojiTags(txt), {
          parse_mode: 'HTML',
          reply_markup: buildAdminDealKeyboard(deal) as unknown as InlineKeyboardMarkup,
        })
      );
    }
  });

  bot.command('deal', async (ctx) => {
    await sendWelcome(ctx, 'deal');
  });

  bot.command('wallets', async (ctx) => {
    await sendWelcome(ctx, 'wallets');
  });

  bot.command('leaders', async (ctx) => {
    await sendWelcome(ctx, 'leaders');
  });

  bot.command('profile', async (ctx) => {
    await sendWelcome(ctx, 'profile');
  });

  bot.command('help', async (ctx) => {
    const text = [
      `${EMOJI.gem} <b>${config.brandName} Commands</b>`,
      `${EMOJI.phone} /start — Open launcher with colored buttons`,
      `${EMOJI.star} /newdeal &lt;stars&gt; &lt;title&gt; — Create shareable deal link`,
      `${EMOJI.crown} /admin — Middleman escrow panel`,
      `${EMOJI.star} /deal — Open the Deal ticket view`,
      `${EMOJI.wallet} /wallets — Open the stacked Wallets deck`,
      `${EMOJI.crown} /leaders — Open the Stars leaderboard`,
      `${EMOJI.gear} /profile — Open your Profile & theme switcher`,
    ].join('\n');
    await sendStyled(
      (markup, caption) =>
        ctx.reply(caption, {
          parse_mode: 'HTML',
          reply_markup: markup as unknown as InlineKeyboardMarkup,
        }),
      undefined,
      text
    );
  });

  bot.on('callback_query:data', async (ctx) => {
    const data = ctx.callbackQuery.data;
    if (data.startsWith('needs_https:')) {
      const page = data.split(':')[1] || 'deal';
      await ctx.answerCallbackQuery({
        text: `Set HTTPS MINI_APP_URL in .env to launch ?page=${page} in Telegram.`,
        show_alert: true,
      });
      return;
    }

    if (data.startsWith('pay_stars:')) {
      const dealId = data.slice('pay_stars:'.length);
      const deal = getSharedDeal(dealId);
      if (!deal || deal.status !== 'active' || deal.currency !== 'STARS') {
        await ctx.answerCallbackQuery({ text: 'Deal is no longer payable.', show_alert: true });
        return;
      }
      if (deal.paidViaTelegramStars) {
        await ctx.answerCallbackQuery({ text: 'Already paid via Telegram Stars.', show_alert: true });
        return;
      }
      await ctx.answerCallbackQuery();
      await ctx.replyWithInvoice(
        deal.title,
        `Deal #${deal.id} — verified Telegram Stars (XTR) payment`,
        `deal:${deal.id}`,
        'XTR',
        [{ label: deal.title, amount: Math.round(deal.amount) }]
      );
      return;
    }

    if (
      data.startsWith('adm_paid:') ||
      data.startsWith('adm_gift:') ||
      data.startsWith('adm_gift_yes:') ||
      data.startsWith('adm_gift_no:') ||
      data.startsWith('adm_done:') ||
      data.startsWith('adm_refund:')
    ) {
      if (!isAdmin(ctx.from?.id)) {
        await ctx.answerCallbackQuery({ text: 'Middleman only.', show_alert: true });
        return;
      }
      const [action, dealId] = data.split(':');
      try {
        if (action === 'adm_paid') {
          const updated = await markStarsPaidByAdmin(dealId);
          await ctx.answerCallbackQuery({ text: 'Stars marked as received.' });
          const amountStr = formatAmount(updated.amount);
          const isManual = updated.paymentChargeId === 'manual_middleman';
          const buyerChatId = telegramIdFromUserKey(updated.buyer.id);
          const sellerChatId = telegramIdFromUserKey(updated.seller.id);

          if (sellerChatId) {
            const sellerCard = [
              `<blockquote>Deal <code>#${updated.id}</code></blockquote>`,
              `<blockquote>Buyer <b>${updated.buyer.username}</b> paid <b>${amountStr} ${updated.currency}</b>${isManual ? ' (confirmed by middleman)' : ''}.</blockquote>`,
              `<blockquote>Hand the item to middleman ${middlemanMentionHtml()} and wait for confirmation in the app.</blockquote>`,
              `<blockquote>🔒 The amount is recorded as pending on your balance. It unlocks when the deal is completed.</blockquote>`,
            ].join('\n');
            sendCard(
              sellerChatId,
              sellerCard,
              buildTwoButtonBar(updated.id, { showContactMiddleman: !updated.giftReceived }) as unknown as InlineKeyboardMarkup
            );
          }

          if (buyerChatId && buyerChatId !== sellerChatId) {
            const buyerCard = [
              `<blockquote>Deal <code>#${updated.id}</code></blockquote>`,
              `<blockquote>${EMOJI.check} Payment of <b>${amountStr} ${updated.currency}</b>${isManual ? ' confirmed by middleman' : ' verified (XTR)'}.</blockquote>`,
              updated.giftReceived
                ? `<blockquote>Both Stars and the item are received. Pending final settlement.</blockquote>`
                : `<blockquote>Waiting for seller <b>${updated.seller.username}</b> to hand the item to middleman ${middlemanMentionHtml()}.</blockquote>`,
            ].join('\n');
            const buyerMarkup = buildTwoButtonBar(updated.id) as unknown as InlineKeyboardMarkup;
            try {
              const feePercent = Number(process.env.SERVICE_FEE_PERCENT || 0);
              const receiptPng = renderPaymentReceiptPng({
                brandName: activeBotName || ctx.me?.first_name || config.brandName,
                dealId: updated.id,
                amount: updated.amount,
                currency: updated.currency,
                timestampIso: updated.updatedAt,
                feePercent,
              });
              bot.api
                .sendPhoto(buyerChatId, new InputFile(receiptPng, `receipt_${updated.id}.png`), {
                  caption: buyerCard,
                  parse_mode: 'HTML',
                  reply_markup: buyerMarkup,
                })
                .catch(() => {
                  bot.api
                    .sendPhoto(buyerChatId, new InputFile(receiptPng, `receipt_${updated.id}.png`), {
                      caption: stripCustomEmojiTags(buyerCard),
                      parse_mode: 'HTML',
                      reply_markup: buyerMarkup,
                    })
                    .catch(() => sendCard(buyerChatId, buyerCard, buyerMarkup));
                });
            } catch {
              sendCard(buyerChatId, buyerCard, buyerMarkup);
            }
          }

          await ctx.editMessageReplyMarkup({
            reply_markup: buildAdminDealKeyboard(updated) as unknown as InlineKeyboardMarkup,
          }).catch(() => {});
          return;
        }

        if (action === 'adm_gift') {
          const updated = await confirmGiftReceivedByAdmin(dealId);
          await ctx.answerCallbackQuery({ text: 'Gift receipt confirmed.' });
          const note = updated.paidViaTelegramStars
            ? `${EMOJI.check} <b>Middleman confirmed gift receipt</b> for deal <code>#${updated.id}</code>.\nBoth Stars and the item are received. Pending final settlement.`
            : `${EMOJI.check} <b>Middleman confirmed gift receipt</b> for deal <code>#${updated.id}</code>.\nWaiting for buyer's Stars.`;
          for (const id of [telegramIdFromUserKey(updated.buyer.id), telegramIdFromUserKey(updated.seller.id)]) {
            if (id) {
              bot.api
                .sendMessage(id, note, {
                  parse_mode: 'HTML',
                  reply_markup: buildDealActionKeyboard(updated.id) as unknown as InlineKeyboardMarkup,
                })
                .catch(() => {});
            }
          }
          await ctx.editMessageReplyMarkup({
            reply_markup: buildAdminDealKeyboard(updated) as unknown as InlineKeyboardMarkup,
          }).catch(() => {});
          return;
        }

        if (action === 'adm_gift_yes') {
          await confirmGiftReceivedByAdmin(dealId);
          const updated = await completeSettledDealByAdmin(dealId);
          await ctx.answerCallbackQuery({ text: 'Gift confirmed! Deal completed.' });
          sendCompletionCards(updated);
          await ctx
            .editMessageText(
              `✅ <b>Confirmed — Deal <code>#${updated.id}</code> Completed</b>\nSeller: <b>${updated.seller.username}</b> · Buyer: <b>${updated.buyer.username}</b>\nCredited <b>${formatAmount(updated.amount)} ${updated.currency}</b> to seller's balance.`,
              { parse_mode: 'HTML' }
            )
            .catch(() => {
              ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } }).catch(() => {});
            });
          return;
        }

        if (action === 'adm_gift_no') {
          const updated = await rejectGiftDeliveryByAdmin(dealId);
          await ctx.answerCallbackQuery({ text: 'Marked not received yet.' });
          const sellerChatId = telegramIdFromUserKey(updated.seller.id);
          if (sellerChatId) {
            sendCard(
              sellerChatId,
              [
                `<blockquote>Deal <code>#${updated.id}</code></blockquote>`,
                `<blockquote>Manager has not received the gift yet.</blockquote>`,
                `<blockquote>Please send the gift to manager ${middlemanMentionHtml()} in DM, then tap <b>Delivered to Manager</b> again.</blockquote>`,
              ].join('\n'),
              buildTwoButtonBar(updated.id, { showContactMiddleman: true }) as unknown as InlineKeyboardMarkup
            );
          }
          await ctx
            .editMessageText(
              `❌ <b>Gift not received yet — Deal <code>#${updated.id}</code></b>\nSeller (<b>${updated.seller.username}</b>) has been notified to send the gift and retry.`,
              { parse_mode: 'HTML' }
            )
            .catch(() => {
              ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } }).catch(() => {});
            });
          return;
        }

        if (action === 'adm_done') {
          const updated = await completeSettledDealByAdmin(dealId);
          await ctx.answerCallbackQuery({ text: 'Deal marked completed!' });
          sendCompletionCards(updated);

          await ctx.editMessageReplyMarkup({
            reply_markup: buildAdminDealKeyboard(updated) as unknown as InlineKeyboardMarkup,
          }).catch(() => {});
          return;
        }

        if (action === 'adm_refund') {
          const existing = getSharedDeal(dealId);
          if (!existing) throw new Error('Deal not found');
          let refunded = false;
          if (
            existing.paidViaTelegramStars &&
            existing.paymentChargeId &&
            existing.paymentChargeId !== 'manual_middleman'
          ) {
            const buyerChatId = telegramIdFromUserKey(existing.buyer.id);
            if (buyerChatId) {
              await bot.api.refundStarPayment(buyerChatId, existing.paymentChargeId);
              refunded = true;
            }
          }
          const updated = await cancelDealByAdmin(dealId, refunded);
          await ctx.answerCallbackQuery({
            text: refunded ? 'Stars refunded via Telegram API.' : 'Deal cancelled.',
          });
          const note = refunded
            ? `${EMOJI.check} <b>Deal <code>#${updated.id}</code> cancelled & refunded</b> — Telegram Stars (XTR) returned to ${updated.buyer.username}.`
            : `${EMOJI.skull} <b>Deal <code>#${updated.id}</code> cancelled</b> by middleman.`;
          for (const id of [telegramIdFromUserKey(updated.buyer.id), telegramIdFromUserKey(updated.seller.id)]) {
            if (id) {
              bot.api
                .sendMessage(id, note, {
                  parse_mode: 'HTML',
                  reply_markup: buildDealActionKeyboard(updated.id) as unknown as InlineKeyboardMarkup,
                })
                .catch(() => {});
            }
          }
          await ctx.editMessageReplyMarkup({
            reply_markup: buildAdminDealKeyboard(updated) as unknown as InlineKeyboardMarkup,
          }).catch(() => {});
          return;
        }
      } catch (err) {
        await ctx.answerCallbackQuery({ text: (err as Error).message, show_alert: true });
      }
      return;
    }

    await ctx.answerCallbackQuery();
  });

  // Verify real Telegram Stars (XTR) checkout before charging the buyer
  bot.on('pre_checkout_query', async (ctx) => {
    const payload = ctx.preCheckoutQuery.invoice_payload;
    if (!payload.startsWith('deal:')) {
      await ctx.answerPreCheckoutQuery(false, { error_message: 'Unknown invoice.' });
      return;
    }
    const dealId = payload.slice('deal:'.length);
    const deal = getSharedDeal(dealId);
    if (!deal || deal.status !== 'active' || deal.paidViaTelegramStars) {
      await ctx.answerPreCheckoutQuery(false, { error_message: 'Deal unavailable or already paid.' });
      return;
    }
    if (ctx.preCheckoutQuery.currency !== 'XTR' || ctx.preCheckoutQuery.total_amount !== Math.round(deal.amount)) {
      await ctx.answerPreCheckoutQuery(false, { error_message: 'Invoice amount mismatch.' });
      return;
    }
    await ctx.answerPreCheckoutQuery(true);
  });

  // Runs ONLY after Telegram itself completes & verifies an XTR Stars payment
  bot.on('message:successful_payment', async (ctx) => {
    const payment = ctx.message.successful_payment;
    if (!payment.invoice_payload.startsWith('deal:') || !ctx.from) return;

    const dealId = payment.invoice_payload.slice('deal:'.length);
    const payer = getOrCreateUser({
      id: `tg_${ctx.from.id}`,
      firstName: ctx.from.first_name || 'Member',
      lastName: ctx.from.last_name || '',
      username: ctx.from.username || `user_${ctx.from.id}`,
      isTelegramUser: true,
    });

    const updated = await recordVerifiedStarsPayment(
      dealId,
      payer,
      payment.telegram_payment_charge_id,
      payment.total_amount
    );
    if (!updated) return;

    const notice = [
      `${EMOJI.check} <b>Telegram Stars Payment Verified</b>`,
      `<blockquote>${EMOJI.star} Deal: <code>#${updated.id}</code>\nAmount: <b>${payment.total_amount} XTR</b>\nBuyer: <b>${updated.buyer.username}</b>\nSeller: <b>${updated.seller.username}</b></blockquote>`,
      `Telegram charge ID: <code>${payment.telegram_payment_charge_id}</code>`,
    ].join('\n\n');

    await ctx.reply(notice, {
      parse_mode: 'HTML',
      reply_markup: buildDealActionKeyboard(updated.id) as unknown as InlineKeyboardMarkup,
    });

    const sellerChatId = telegramIdFromUserKey(updated.seller.id);
    if (sellerChatId && sellerChatId !== ctx.from.id) {
      const sellerVerifiedCard = [
        `<blockquote>Deal <code>#${updated.id}</code></blockquote>`,
        `<blockquote>Buyer <b>${updated.buyer.username}</b> paid <b>${payment.total_amount} STARS</b> (XTR verified).</blockquote>`,
        `<blockquote>Transfer the item to middleman ${middlemanMentionHtml()} and wait for confirmation.</blockquote>`,
        `<blockquote>${EMOJI.check} Charge ID: <code>${payment.telegram_payment_charge_id}</code></blockquote>`,
      ].join('\n');

      bot.api
        .sendMessage(sellerChatId, sellerVerifiedCard, {
          parse_mode: 'HTML',
          reply_markup: buildTwoButtonBar(updated.id, {
            showContactMiddleman: true,
          }) as unknown as InlineKeyboardMarkup,
        })
        .catch(() => {
          // ignore
        });
    }

    notifyAdmins(
      `${EMOJI.check} <b>Verified XTR Stars Received!</b>\nDeal: <code>#${updated.id}</code> — <b>${payment.total_amount} XTR</b>\nBuyer (A): <b>${updated.buyer.username}</b>\nSeller (B): <b>${updated.seller.username}</b>\nCharge ID: <code>${payment.telegram_payment_charge_id}</code>\n\nOnce you receive the gift from Seller (B), tap <b>Confirm Gift Received</b>.`,
      updated
    );
  });

  bot.catch((err) => {
    console.error('[bot] error:', err.message);
  });

  let lastMenuUrl = '';
  const syncMenuButton = () => {
    const url = config.getMiniAppUrl();
    if (!url.startsWith('https://') || url === lastMenuUrl) return;
    lastMenuUrl = url;
    bot.api
      .setChatMenuButton({
        menu_button: {
          type: 'web_app',
          text: 'Сделки',
          web_app: { url: withQuery(url, { page: 'deal' }) },
        },
      })
      .then(() => {
        console.log(`[bot] Menu button updated -> ${url}`);
      })
      .catch((err) => {
        console.warn('[bot] could not set menu button:', err.message);
      });
  };
  syncMenuButton();
  setInterval(syncMenuButton, 15_000).unref();

  const syncUsername = (username: string) => {
    activeBotUsername = username;
    config.onBotReady?.(username);
  };
  bot.api
    .getMe()
    .then((info) => {
      if (info.username) syncUsername(info.username);
      if (info.first_name) activeBotName = info.first_name;
    })
    .catch(() => {
      // will sync in onStart
    });

  if (primaryAdminId) {
    bot.api
      .getChat(primaryAdminId)
      .then((chat) => {
        if ('username' in chat && chat.username) {
          middlemanLabel = `@${chat.username}`;
          middlemanUrl = `https://t.me/${chat.username}`;
        } else if ('first_name' in chat && chat.first_name) {
          middlemanLabel = chat.first_name;
        }
        config.onManagerInfo?.({ label: middlemanLabel, url: middlemanUrl });
      })
      .catch(() => {
        // fallback stays ID <adminId>
      });
  }

  return bot;
}

export function promptManagerGiftReceived(
  bot: Bot | null,
  adminIds: number[],
  deal: {
    id: string;
    title: string;
    amount: number;
    currency: string;
    paidViaTelegramStars?: boolean;
    seller: { username: string };
    buyer: { username: string };
  }
): void {
  if (!bot || adminIds.length === 0) return;
  const amountStr = Number.isFinite(deal.amount) ? deal.amount.toFixed(1) : String(deal.amount);
  const html = [
    `<blockquote>🎁 <b>Gift Delivery Reported</b></blockquote>`,
    `<blockquote>Deal <code>#${escapeHtml(deal.id)}</code> — <b>${amountStr} ${escapeHtml(deal.currency)}</b>\nItem: ${escapeHtml(deal.title)}\nSeller (B): <b>${escapeHtml(deal.seller.username)}</b>\nBuyer (A): <b>${escapeHtml(deal.buyer.username)}</b>\nStars received: <b>${deal.paidViaTelegramStars ? 'YES' : 'NO'}</b></blockquote>`,
    `Did you receive the gift from <b>${escapeHtml(deal.seller.username)}</b>?`,
  ].join('\n');

  const markup: InlineKeyboardMarkup = {
    inline_keyboard: [
      [
        {
          text: 'Yes, Gift Received — Complete Deal',
          callback_data: `adm_gift_yes:${deal.id}`,
          style: 'success',
        } as unknown as InlineKeyboardMarkup['inline_keyboard'][number][number],
      ],
      [
        {
          text: 'No, Not Yet',
          callback_data: `adm_gift_no:${deal.id}`,
          style: 'danger',
        } as unknown as InlineKeyboardMarkup['inline_keyboard'][number][number],
      ],
    ],
  };

  for (const adminId of adminIds) {
    bot.api
      .sendMessage(adminId, html, { parse_mode: 'HTML', reply_markup: markup })
      .catch(() => {
        bot.api
          .sendMessage(adminId, stripCustomEmojiTags(html), {
            parse_mode: 'HTML',
            reply_markup: markup,
          })
          .catch(() => {});
      });
  }
}
