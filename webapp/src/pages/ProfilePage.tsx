import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Clock,
  Copy,
  Globe,
  Palette,
  RotateCw,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { BottomSheet } from '../components/BottomSheet';
import { EmvChip, GuillochePattern } from '../components/CardGraphics';
import { Sparkline } from '../components/Sparkline';
import { LANGUAGE_META, type Translations } from '../i18n';
import { hapticNotify, hapticSelect, hapticTap } from '../telegram';
import type {
  CardSkinId,
  DealStats,
  ExchangeRate,
  LanguageCode,
  TransactionRecord,
  UserPreferences,
  WalletRecord,
} from '../types';

interface ProfilePageProps {
  brandName: string;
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
  wallets: WalletRecord[];
  stats: DealStats;
  transactions: TransactionRecord[];
  rates: ExchangeRate[];
  t: Translations;
  onUpdatePreferences: (
    patch: Partial<{ language: LanguageCode; cardSkin: CardSkinId; hideZero: boolean }>
  ) => Promise<void>;
  onToast: (message: string) => void;
}

const CARD_SKINS: Record<CardSkinId, { label: string; gradient: string }> = {
  cobalt: {
    label: 'Cobalt',
    gradient: 'linear-gradient(135deg, #0b4fd6 0%, #1a76ff 55%, #00b4ff 100%)',
  },
  emerald: {
    label: 'Emerald',
    gradient: 'linear-gradient(135deg, #065f46 0%, #10b981 55%, #34d399 100%)',
  },
  violet: {
    label: 'Violet',
    gradient: 'linear-gradient(135deg, #4c1d95 0%, #7c3aed 55%, #a855f7 100%)',
  },
  sunset: {
    label: 'Sunset',
    gradient: 'linear-gradient(135deg, #be123c 0%, #f97316 55%, #facc15 100%)',
  },
  obsidian: {
    label: 'Obsidian',
    gradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #334155 100%)',
  },
  rose: {
    label: 'Rose',
    gradient: 'linear-gradient(135deg, #831843 0%, #db2777 56%, #fb7185 100%)',
  },
};

function formatPrice(value: number): string {
  if (value >= 1000) return `$${Math.round(value).toLocaleString('en-US')}`;
  if (value < 0.1) return `$${value.toFixed(3)}`;
  return `$${value.toFixed(2)}`;
}

export function ProfilePage({
  brandName,
  user,
  preferences,
  wallets,
  stats,
  transactions,
  rates,
  t,
  onUpdatePreferences,
  onToast,
}: ProfilePageProps) {
  const [flipped, setFlipped] = useState(false);
  const [sheet, setSheet] = useState<'tx' | 'lang' | 'skin' | null>(null);

  const skin = CARD_SKINS[preferences.cardSkin] ?? CARD_SKINS.cobalt;
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username;
  const avatarInitial = (fullName || user.username || 'U').charAt(0).toUpperCase();
  const visibleWallets = preferences.hideZero
    ? wallets.filter((w) => w.balance > 0)
    : wallets;
  const shortLang = LANGUAGE_META.find((l) => l.code === preferences.language)?.short ?? 'EN';
  const joinedLabel = new Date(user.joinedAt).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
  const cardCode = `VD-${user.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()}`;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(cardCode);
      hapticNotify('success');
      onToast(`${t.profile.copied}: ${cardCode}`);
    } catch {
      onToast(cardCode);
    }
  };

  return (
    <div>
      {/* 3D Flip Membership Card */}
      <div className="flip-scene">
        <motion.div
          className="flip-card-inner"
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        >
          {/* Front Face */}
          <div
            className="flip-face"
            aria-hidden={flipped}
            style={{
              background: skin.gradient,
              pointerEvents: flipped ? 'none' : 'auto',
              visibility: flipped ? 'hidden' : 'visible',
              transform: 'rotateY(0deg) translateZ(1px)',
            }}
          >
            <GuillochePattern variant="spiral" opacity={0.28} />

            <div className="profile-card-top">
              <span className="profile-brand">{brandName}</span>
              <div className="profile-card-icons">
                <button
                  type="button"
                  tabIndex={flipped ? -1 : 0}
                  className="glass-circle-btn"
                  aria-label={t.profile.chooseSkin}
                  onClick={() => {
                    hapticTap('light');
                    setSheet('skin');
                  }}
                >
                  <Palette size={15} />
                </button>
                <span className="glass-circle-btn" title={t.profile.verifiedEscrow}>
                  <ShieldCheck size={15} />
                </span>
              </div>
            </div>

            <div className="profile-identity">
              <div className="profile-avatar">
                {user.photoUrl ? (
                  <img src={user.photoUrl} alt={fullName} />
                ) : (
                  <span>{avatarInitial}</span>
                )}
              </div>
              <div>
                <div className="profile-name">{fullName}</div>
                <div className="profile-handle">@{user.username}</div>
              </div>
            </div>

            <div className="profile-card-bottom">
              <div>
                <div className="volume-label">{t.profile.tradingVolume}</div>
                <div className="volume-value">
                  ${user.tradingVolumeUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
              <div className="card-chip-col">
                <EmvChip />
                <button
                  type="button"
                  tabIndex={flipped ? -1 : 0}
                  className="flip-pill-btn"
                  onClick={() => {
                    hapticTap('soft');
                    setFlipped(true);
                  }}
                >
                  <RotateCw size={11} />
                  <span>{t.profile.flip}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Back Face */}
          <div
            className="flip-face flip-face-back"
            aria-hidden={!flipped}
            style={{
              background: skin.gradient,
              pointerEvents: flipped ? 'auto' : 'none',
              visibility: flipped ? 'visible' : 'hidden',
              transform: 'rotateY(180deg) translateZ(1px)',
            }}
          >
            <GuillochePattern variant="rings" opacity={0.22} />

            <div className="profile-card-top">
              <span className="profile-brand">{t.profile.verifiedEscrow}</span>
              <span className="glass-circle-btn">
                <ShieldCheck size={15} />
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, position: 'relative', zIndex: 2 }}>
              <div className="back-field">
                <span style={{ fontSize: 10, fontWeight: 700, opacity: 0.78 }}>{t.profile.cardId}</span>
                <button
                  type="button"
                  tabIndex={flipped ? 0 : -1}
                  onClick={() => void copyId()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 800,
                    fontFamily: "'JetBrains Mono', monospace",
                    color: '#ffffff',
                  }}
                >
                  <span>{cardCode}</span>
                  <Copy size={12} />
                </button>
              </div>
              <div className="back-field">
                <span style={{ fontSize: 10, fontWeight: 700, opacity: 0.78 }}>{t.profile.memberSince}</span>
                <span style={{ fontSize: 13, fontWeight: 800 }}>{joinedLabel}</span>
              </div>
            </div>

            <div className="profile-card-bottom">
              <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.85 }}>
                {user.isTelegramUser ? t.profile.liveTelegram : t.profile.previewBadge}
              </div>
              <button
                type="button"
                tabIndex={flipped ? 0 : -1}
                className="flip-pill-btn"
                onClick={() => {
                  hapticTap('soft');
                  setFlipped(false);
                }}
              >
                <RotateCw size={11} />
                <span>{t.profile.flipBack}</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Primary Action Row */}
      <div className="action-grid-2">
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            hapticTap('light');
            setSheet('tx');
          }}
        >
          <Clock size={16} />
          <span>{t.profile.transactions}</span>
        </button>
        <button
          type="button"
          className="btn-secondary"
          style={{ justifyContent: 'space-between' }}
          onClick={() => {
            hapticTap('light');
            setSheet('lang');
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Globe size={16} />
            <span>{t.profile.languages}</span>
          </span>
          <span className="lang-badge">{shortLang}</span>
        </button>
      </div>

      {/* Balances with Hide Zero Switch */}
      <section className="card-surface" style={{ padding: '15px 18px', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="switch-card-label">{t.profile.balances}</span>
          <div className="switch-right">
            <button
              type="button"
              role="switch"
              aria-checked={preferences.hideZero}
              className={`toggle-switch ${preferences.hideZero ? 'on' : ''}`}
              onClick={() => {
                hapticSelect();
                void onUpdatePreferences({ hideZero: !preferences.hideZero });
              }}
            >
              <motion.span
                className="toggle-knob"
                animate={{ x: preferences.hideZero ? 20 : 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 32 }}
              />
            </button>
            <span>{t.profile.hideZero}</span>
          </div>
        </div>

        <AnimatePresence initial={false}>
          <motion.div layout className="mini-balances-grid">
            {visibleWallets.slice(0, 6).map((w) => (
              <motion.div
                key={w.code}
                layout
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="mini-balance-item"
              >
                <span className="mini-balance-code">
                  <span style={{ color: w.pillColor }}>{w.symbol}</span>
                  <span>{w.code}</span>
                </span>
                <span className="mini-balance-val">
                  {w.balance.toLocaleString('en-US', { maximumFractionDigits: w.decimals })}
                </span>
              </motion.div>
            ))}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Deal Statistics */}
      <section className="card-surface stats-card lux-card-shine">
        <h2 className="section-card-title">{t.profile.dealStats}</h2>
        <div className="stats-grid">
          <div className="stat-col">
            <span className="stat-bar" style={{ background: '#22c55e' }} />
            <span className="stat-num">{stats.successful}</span>
            <span className="stat-label">{t.profile.successful}</span>
          </div>
          <div className="stat-col">
            <span className="stat-bar" style={{ background: '#3b82f6' }} />
            <span className="stat-num">{stats.completed}</span>
            <span className="stat-label">{t.profile.completed}</span>
          </div>
          <div className="stat-col">
            <span className="stat-bar" style={{ background: '#f43f5e' }} />
            <span className="stat-num">{stats.cancelled}</span>
            <span className="stat-label">{t.profile.cancelled}</span>
          </div>
          <div className="stat-col">
            <span className="stat-bar" style={{ background: '#64748b' }} />
            <span className="stat-num">{stats.total}</span>
            <span className="stat-label">{t.profile.total}</span>
          </div>
        </div>
      </section>

      {/* Exchange Rates */}
      <section className="card-surface rates-card lux-card-shine">
        <h2 className="section-card-title">{t.profile.exchangeRates}</h2>
        <div className="rates-scroll">
          {rates.slice(0, 4).map((rate) => {
            const positive = rate.change24h >= 0;
            return (
              <div key={rate.code} className="rate-tile">
                <div className="rate-tile-head">
                  <span className="rate-symbol" style={{ background: rate.accent }}>
                    {rate.symbol}
                  </span>
                  <span className={`rate-change ${positive ? 'pos' : 'neg'}`}>
                    {positive ? '+' : ''}
                    {rate.change24h}%
                  </span>
                </div>
                <div className="rate-price">{formatPrice(rate.usdPrice)}</div>
                <div className="rate-name">
                  {rate.code} · {rate.name}
                </div>
                <Sparkline points={rate.sparkline} color={positive ? '#22c55e' : '#f43f5e'} />
              </div>
            );
          })}
        </div>
      </section>

      {/* Transactions Sheet */}
      <BottomSheet open={sheet === 'tx'} title={t.profile.transactions} onClose={() => setSheet(null)}>
        {transactions.length === 0 ? (
          <p className="sandbox-note">{t.profile.noTransactions}</p>
        ) : (
          <div className="tx-list">
            {transactions.map((tx) => {
              const incoming = tx.type === 'topup' || tx.type === 'deal_credit';
              return (
                <div key={tx.id} className="tx-row">
                  <div>
                    <div className="tx-label">{tx.label}</div>
                    <div className="tx-date">
                      {new Date(tx.createdAt).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                  <div
                    className="tx-amount"
                    style={{ color: incoming ? 'var(--success)' : 'var(--text)' }}
                  >
                    {incoming ? '+' : '-'}
                    {tx.amount.toLocaleString('en-US')} {tx.currency}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* Language Picker Sheet */}
      <BottomSheet
        open={sheet === 'lang'}
        title={t.profile.chooseLanguage}
        onClose={() => setSheet(null)}
      >
        <div className="tx-list">
          {LANGUAGE_META.map((lang) => {
            const active = preferences.language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                className="tx-row"
                style={{
                  width: '100%',
                  borderColor: active ? 'var(--accent-bright)' : 'var(--border)',
                }}
                onClick={() => {
                  hapticSelect();
                  void onUpdatePreferences({ language: lang.code });
                  setSheet(null);
                }}
              >
                <span className="tx-label">{lang.label}</span>
                {active ? <Check size={16} color="var(--accent-bright)" /> : <span className="lang-badge">{lang.short}</span>}
              </button>
            );
          })}
        </div>
      </BottomSheet>

      {/* Card Theme Skin Picker Sheet */}
      <BottomSheet
        open={sheet === 'skin'}
        title={t.profile.chooseSkin}
        onClose={() => setSheet(null)}
      >
        <div className="skin-grid">
          {(Object.keys(CARD_SKINS) as CardSkinId[]).map((id) => {
            const active = preferences.cardSkin === id;
            return (
              <button
                key={id}
                type="button"
                className={`skin-swatch ${active ? 'active' : ''}`}
                style={{ background: CARD_SKINS[id].gradient }}
                onClick={() => {
                  hapticSelect();
                  void onUpdatePreferences({ cardSkin: id });
                  setSheet(null);
                }}
              >
                {CARD_SKINS[id].label}
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}
