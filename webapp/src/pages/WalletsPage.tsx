import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Pencil,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BottomSheet } from '../components/BottomSheet';
import { ContactlessIcon, EmvChip, GuillochePattern } from '../components/CardGraphics';
import {
  WithdrawSuccessOverlay,
  type WithdrawReceipt,
} from '../components/WithdrawSuccessOverlay';
import type { Translations } from '../i18n';
import { hapticNotify, hapticSelect, hapticTap } from '../telegram';
import type { PayoutDetails, WalletRecord } from '../types';

interface WalletsPageProps {
  brandName: string;
  username?: string;
  wallets: WalletRecord[];
  payout: PayoutDetails;
  t: Translations;
  focusRequest?: { code: string; openWithdraw: boolean; token: number } | null;
  onFocusConsumed?: () => void;
  onTopUp: (code: string, amount: number) => Promise<void>;
  onWithdraw: (code: string, amount: number, destination?: string) => Promise<void>;
  onSavePayout: (method: string, value: string) => Promise<void>;
}

const SWIPE_DISTANCE = 68;
const SWIPE_VELOCITY = 420;

function formatWalletBalance(wallet: WalletRecord): string {
  return wallet.balance.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: wallet.decimals,
  });
}

function wrapIndex(index: number, total: number): number {
  return ((index % total) + total) % total;
}

interface ActiveDeckCardProps {
  wallet: WalletRecord;
  brandName: string;
  direction: number;
  balanceLabel: string;
  notBoundLabel: string;
  onSwipeNext: () => void;
  onSwipePrev: () => void;
}

function ActiveDeckCard({
  wallet,
  brandName,
  direction,
  balanceLabel,
  notBoundLabel,
  onSwipeNext,
  onSwipePrev,
}: ActiveDeckCardProps) {
  const dragX = useMotionValue(0);
  const rotateZ = useTransform(dragX, [-260, 0, 260], [-14, 0, 14]);
  const rotateY = useTransform(dragX, [-260, 0, 260], [18, 0, -18]);
  const sheenShift = useTransform(dragX, [-220, 0, 220], [-65, 0, 65]);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -SWIPE_DISTANCE || info.velocity.x < -SWIPE_VELOCITY) {
      hapticSelect();
      onSwipeNext();
    } else if (info.offset.x > SWIPE_DISTANCE || info.velocity.x > SWIPE_VELOCITY) {
      hapticSelect();
      onSwipePrev();
    }
  };

  return (
    <motion.div
      className="deck-card"
      style={{
        background: `linear-gradient(135deg, ${wallet.gradientFrom} 0%, ${wallet.gradientVia} 52%, ${wallet.gradientTo} 100%)`,
        color: wallet.textColor,
        x: dragX,
        rotate: rotateZ,
        rotateY,
        zIndex: 10,
      }}
      initial={{
        opacity: 0.72,
        scale: 0.92,
        y: -26,
        x: direction >= 0 ? 110 : -110,
        rotate: direction >= 0 ? 6 : -6,
      }}
      animate={{
        opacity: 1,
        scale: 1,
        y: 0,
        x: 0,
        rotate: 0,
      }}
      exit={{
        opacity: 0,
        scale: 0.88,
        y: 12,
        x: direction >= 0 ? -340 : 340,
        rotate: direction >= 0 ? -16 : 16,
      }}
      transition={{ type: 'spring', stiffness: 330, damping: 29, mass: 0.9 }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      whileDrag={{ scale: 1.03 }}
      onDragEnd={handleDragEnd}
    >
      <GuillochePattern variant="rings" opacity={wallet.textColor === '#1f1300' ? 0.36 : 0.25} />
      <motion.div className="deck-card-sheen" style={{ x: sheenShift }} />

      <div className="deck-card-top">
        <div className="deck-currency-meta">
          <div className="deck-symbol-circle">{wallet.symbol}</div>
          <div>
            <div className="deck-code">{wallet.code}</div>
            <div className="deck-name">{wallet.name}</div>
          </div>
        </div>
        <div className="deck-brand-mark">
          <span>{brandName}</span>
          <ContactlessIcon />
        </div>
      </div>

      <div className="deck-card-mid">
        <div className="deck-balance-label">{balanceLabel}</div>
        <div className="deck-balance-value">
          <span>{formatWalletBalance(wallet)}</span>
          <span className="deck-balance-code">{wallet.code}</span>
        </div>
      </div>

      <div className="deck-card-bottom">
        <span className="deck-bound-status">{wallet.boundLabel || notBoundLabel}</span>
        <EmvChip />
      </div>
    </motion.div>
  );
}

export function WalletsPage({
  brandName,
  username,
  wallets,
  payout,
  t,
  focusRequest,
  onFocusConsumed,
  onTopUp,
  onWithdraw,
  onSavePayout,
}: WalletsPageProps) {
  const defaultIndex = Math.max(
    0,
    wallets.findIndex((item) => item.code === 'KZT')
  );
  const [activeIndex, setActiveIndex] = useState(defaultIndex);
  const [direction, setDirection] = useState(1);
  const [sheetMode, setSheetMode] = useState<'topup' | 'withdraw' | 'payout' | null>(null);
  const [amountInput, setAmountInput] = useState('50');
  const ownHandle = username ? `@${username.replace(/^@/, '')}` : '';
  const [destInput, setDestInput] = useState(ownHandle);
  const [useCustomDest, setUseCustomDest] = useState(!ownHandle);
  const [withdrawReceipt, setWithdrawReceipt] = useState<WithdrawReceipt | null>(null);
  const destInputRef = useRef<HTMLInputElement | null>(null);
  const [payoutMethod, setPayoutMethod] = useState(payout.method || 'Bank card');
  const [payoutValue, setPayoutValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pillRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const total = wallets.length;
  const activeWallet = wallets[activeIndex] ?? wallets[0];

  useEffect(() => {
    const el = pillRefs.current[activeIndex];
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeIndex]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (sheetMode) return;
      if (event.key === 'ArrowRight') {
        setDirection(1);
        setActiveIndex((prev) => wrapIndex(prev + 1, total));
      } else if (event.key === 'ArrowLeft') {
        setDirection(-1);
        setActiveIndex((prev) => wrapIndex(prev - 1, total));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [sheetMode, total]);

  const jumpTo = (target: number) => {
    if (target === activeIndex) return;
    setDirection(target > activeIndex ? 1 : -1);
    setActiveIndex(wrapIndex(target, total));
    hapticSelect();
  };

  const stepNext = () => {
    setDirection(1);
    setActiveIndex((prev) => wrapIndex(prev + 1, total));
  };

  const stepPrev = () => {
    setDirection(-1);
    setActiveIndex((prev) => wrapIndex(prev - 1, total));
  };

  if (!activeWallet) return null;

  // Stack the next 3 cards behind the active card for rich layered depth
  const stackBehind = [3, 2, 1].map((depth) => {
    const w = wallets[wrapIndex(activeIndex + depth, total)];
    return { wallet: w, depth };
  });

  const handleTopUpSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const num = Number(amountInput);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a valid amount.');
      return;
    }
    if (num > activeWallet.balance) {
      setError(`Exceeds available balance (${formatWalletBalance(activeWallet)} ${activeWallet.code}).`);
      return;
    }
    setBusy(true);
    try {
      await onTopUp(activeWallet.code, num);
      hapticNotify('success');
      setSheetMode(null);
    } catch (err) {
      setError((err as Error).message);
      hapticNotify('error');
    } finally {
      setBusy(false);
    }
  };

  const handleWithdrawSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const num = Number(amountInput);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a valid amount.');
      return;
    }
    if (num > activeWallet.balance) {
      setError(`Exceeds available balance (${formatWalletBalance(activeWallet)} ${activeWallet.code}).`);
      return;
    }
    const rawDest = destInput.trim();
    const formattedDest =
      activeWallet.code === 'STARS' && rawDest
        ? `@${rawDest.replace(/^@+/, '')}`
        : rawDest;
    if (activeWallet.code === 'STARS' && !formattedDest) {
      setError('Enter recipient @username.');
      return;
    }
    setBusy(true);
    try {
      await onWithdraw(activeWallet.code, num, formattedDest);
      hapticNotify('success');
      setSheetMode(null);
      setWithdrawReceipt({
        amount: num,
        currency: activeWallet.code,
        recipient: formattedDest || undefined,
      });
      setDestInput(ownHandle);
      setUseCustomDest(!ownHandle);
    } catch (err) {
      setError((err as Error).message);
      hapticNotify('error');
    } finally {
      setBusy(false);
    }
  };

  const handlePayoutSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSavePayout(payoutMethod, payoutValue);
      hapticNotify('success');
      setSheetMode(null);
      setPayoutValue('');
    } catch (err) {
      setError((err as Error).message);
      hapticNotify('error');
    } finally {
      setBusy(false);
    }
  };

  const quickSteps =
    activeWallet.code === 'BTC'
      ? [0.001, 0.005, 0.01]
      : activeWallet.code === 'ETH'
        ? [0.05, 0.1, 0.25]
        : activeWallet.code === 'STARS'
          ? [100, 500, 2000]
          : [25, 100, 500];

  const withdrawPresets = quickSteps.filter((step) => step <= activeWallet.balance);
  const parsedWithdrawAmount = Number(amountInput);
  const exceedsBalance =
    Number.isFinite(parsedWithdrawAmount) && parsedWithdrawAmount > activeWallet.balance;
  const lastFocusTokenRef = useRef<number>(0);

  const defaultWithdrawAmount = (wallet: WalletRecord): string => {
    const steps =
      wallet.code === 'BTC'
        ? [0.001, 0.005, 0.01]
        : wallet.code === 'ETH'
          ? [0.05, 0.1, 0.25]
          : wallet.code === 'STARS'
            ? [100, 500, 2000]
            : [25, 100, 500];
    const available = steps.filter((step) => step <= wallet.balance);
    if (available.length > 0) return String(available[0]);
    if (wallet.balance > 0) return String(wallet.balance);
    return '';
  };

  useEffect(() => {
    if (!focusRequest || focusRequest.token === lastFocusTokenRef.current) return;
    lastFocusTokenRef.current = focusRequest.token;
    const idx = wallets.findIndex((item) => item.code === focusRequest.code);
    const targetWallet = idx >= 0 ? wallets[idx] : activeWallet;
    if (idx >= 0) {
      setDirection(idx >= activeIndex ? 1 : -1);
      setActiveIndex(idx);
    }
    if (focusRequest.openWithdraw && targetWallet) {
      setError('');
      setAmountInput(defaultWithdrawAmount(targetWallet));
      if (targetWallet.code === 'STARS' && ownHandle) {
        setDestInput(ownHandle);
        setUseCustomDest(false);
      } else {
        setDestInput('');
        setUseCustomDest(true);
      }
      setSheetMode('withdraw');
    }
    onFocusConsumed?.();
  }, [focusRequest, wallets, activeIndex, activeWallet, ownHandle, onFocusConsumed]);

  return (
    <div>
      <div className="currency-strip" role="tablist" aria-label="Currencies">
        {wallets.map((wallet, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={wallet.code}
              ref={(el) => {
                pillRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`currency-pill ${isActive ? 'active' : ''}`}
              onClick={() => jumpTo(idx)}
            >
              <span className="currency-pill-icon" style={{ background: wallet.pillColor }}>
                {wallet.symbol}
              </span>
              <span>{wallet.code}</span>
            </button>
          );
        })}
      </div>

      <div className="deck-container">
        {stackBehind.map(({ wallet, depth }) => (
          <motion.div
            key={`${wallet.code}-depth-${depth}`}
            className="deck-card"
            style={{
              background: `linear-gradient(135deg, ${wallet.gradientFrom} 0%, ${wallet.gradientVia} 52%, ${wallet.gradientTo} 100%)`,
              zIndex: 10 - depth,
              pointerEvents: 'none',
            }}
            animate={{
              y: -depth * 11,
              scale: 1 - depth * 0.045,
              opacity: 1 - depth * 0.18,
            }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          >
            <GuillochePattern variant="rings" opacity={0.14} />
          </motion.div>
        ))}

        <AnimatePresence initial={false} mode="popLayout" custom={direction}>
          <ActiveDeckCard
            key={activeWallet.code}
            wallet={activeWallet}
            brandName={brandName}
            direction={direction}
            balanceLabel={t.wallets.balance}
            notBoundLabel={t.wallets.notBound}
            onSwipeNext={stepNext}
            onSwipePrev={stepPrev}
          />
        </AnimatePresence>
      </div>

      <div className="deck-nav-controls">
        <button
          type="button"
          className="icon-btn"
          aria-label="Previous card"
          onClick={() => {
            hapticSelect();
            stepPrev();
          }}
        >
          <ChevronLeft size={16} />
        </button>

        <div className="deck-dots">
          {wallets.map((wallet, idx) => (
            <button
              key={wallet.code}
              type="button"
              aria-label={`View ${wallet.code}`}
              className={`deck-dot ${idx === activeIndex ? 'active' : ''}`}
              onClick={() => jumpTo(idx)}
            />
          ))}
        </div>

        <button
          type="button"
          className="icon-btn"
          aria-label="Next card"
          onClick={() => {
            hapticSelect();
            stepNext();
          }}
        >
          <ChevronRight size={16} />
        </button>
      </div>

      <p className="swipe-hint">{t.wallets.swipeHint}</p>

      <div className="action-grid-2">
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            hapticTap('light');
            setError('');
            setAmountInput(String(quickSteps[1]));
            setSheetMode('topup');
          }}
        >
          <ArrowDown size={16} strokeWidth={2.5} />
          <span>{t.wallets.topUp}</span>
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            hapticTap('light');
            setError('');
            setAmountInput(defaultWithdrawAmount(activeWallet));
            if (activeWallet.code === 'STARS' && ownHandle) {
              setDestInput(ownHandle);
              setUseCustomDest(false);
            } else {
              setDestInput('');
              setUseCustomDest(true);
            }
            setSheetMode('withdraw');
          }}
        >
          <ArrowUp size={16} strokeWidth={2.5} />
          <span>{t.wallets.withdraw}</span>
        </button>
      </div>

      <section className="card-surface payout-card lux-card-shine">
        <h2 className="payout-card-title">{t.wallets.payoutDetails}</h2>
        <div className="payout-row">
          <div className="payout-row-left">
            <div className="payout-icon-box">
              <CreditCard size={18} />
            </div>
            <div>
              <div className="payout-method">{payout.method || t.wallets.bankCard}</div>
              <div className="payout-value">{payout.maskedValue || t.wallets.notSpecified}</div>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Edit payout details"
            onClick={() => {
              hapticTap('light');
              setError('');
              setPayoutMethod(payout.method || 'Bank card');
              setSheetMode('payout');
            }}
          >
            <Pencil size={15} />
          </button>
        </div>
      </section>

      <BottomSheet
        open={sheetMode === 'topup'}
        title={`${t.wallets.topUpTitle} · ${activeWallet.code}`}
        onClose={() => setSheetMode(null)}
      >
        <p className="sandbox-note">{t.wallets.sandboxNote}</p>
        <form onSubmit={(e) => void handleTopUpSubmit(e)}>
          <div className="quick-amounts">
            {quickSteps.map((step) => (
              <button
                key={step}
                type="button"
                className="quick-amt-btn"
                onClick={() => setAmountInput(String(step))}
              >
                +{step} {activeWallet.code}
              </button>
            ))}
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="topup-amt">
              {t.wallets.amount}
            </label>
            <input
              id="topup-amt"
              className="form-input"
              type="number"
              step="any"
              min="0"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
            />
          </div>
          {error && <div className="form-error">{error}</div>}
          <button type="submit" className="btn-primary" style={{ width: '100%' }} disabled={busy}>
            {t.wallets.confirmTopUp}
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={sheetMode === 'withdraw'}
        title={`${t.wallets.withdrawTitle} · ${activeWallet.code}`}
        onClose={() => setSheetMode(null)}
      >
        <p className="sandbox-note">
          {t.wallets.available}: <strong>{formatWalletBalance(activeWallet)} {activeWallet.code}</strong>
        </p>
        <form onSubmit={(e) => void handleWithdrawSubmit(e)}>
          {activeWallet.balance > 0 && (
            <div className="quick-amounts" style={{ marginTop: 4 }}>
              {withdrawPresets.map((step) => {
                const isSelected = Number(amountInput) === step;
                return (
                  <button
                    key={step}
                    type="button"
                    className={`quick-amt-btn ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      hapticSelect();
                      setError('');
                      setAmountInput(String(step));
                    }}
                  >
                    {step}
                  </button>
                );
              })}
              <button
                type="button"
                className={`quick-amt-btn max ${Number(amountInput) === activeWallet.balance ? 'active' : ''}`}
                onClick={() => {
                  hapticSelect();
                  setError('');
                  setAmountInput(String(activeWallet.balance));
                }}
              >
                Max ({formatWalletBalance(activeWallet)})
              </button>
            </div>
          )}
          <div className="form-field">
            <label className="form-label" htmlFor="withdraw-amt">
              {t.wallets.amount}
            </label>
            <input
              id="withdraw-amt"
              className="form-input"
              type="number"
              step="any"
              min="0"
              max={activeWallet.balance > 0 ? activeWallet.balance : undefined}
              value={amountInput}
              onChange={(e) => {
                setError('');
                setAmountInput(e.target.value);
              }}
            />
          </div>
          {exceedsBalance && !error && (
            <div className="form-error">
              Exceeds available balance ({formatWalletBalance(activeWallet)} {activeWallet.code}).
            </div>
          )}
          <div className="form-field">
            <label className="form-label" htmlFor="withdraw-dest">
              {activeWallet.code === 'STARS' ? 'Recipient username' : t.wallets.destination}
            </label>
            {ownHandle && (
              <div className="dest-toggle-row">
                <button
                  type="button"
                  className={`quick-amt-btn ${!useCustomDest ? 'active' : ''}`}
                  onClick={() => {
                    hapticSelect();
                    setError('');
                    setUseCustomDest(false);
                    setDestInput(ownHandle);
                  }}
                >
                  My username ({ownHandle})
                </button>
                <button
                  type="button"
                  className={`quick-amt-btn ${useCustomDest ? 'max active' : ''}`}
                  onClick={() => {
                    hapticSelect();
                    setError('');
                    setUseCustomDest(true);
                    setDestInput('');
                    window.setTimeout(() => destInputRef.current?.focus(), 40);
                  }}
                >
                  Use different username
                </button>
              </div>
            )}
            <input
              id="withdraw-dest"
              ref={destInputRef}
              className="form-input"
              value={destInput}
              onChange={(e) => {
                setError('');
                const val = e.target.value;
                setDestInput(val);
                if (ownHandle) {
                  setUseCustomDest(val.trim().toLowerCase() !== ownHandle.toLowerCase());
                }
              }}
              placeholder={
                activeWallet.code === 'STARS'
                  ? ownHandle || '@username'
                  : payout.maskedValue || '@username / Card / TON / UPI'
              }
            />
          </div>
          {error && <div className="form-error">{error}</div>}
          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%' }}
            disabled={busy || activeWallet.balance <= 0 || exceedsBalance}
          >
            {t.wallets.confirmWithdraw}
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={sheetMode === 'payout'}
        title={t.wallets.payoutTitle}
        onClose={() => setSheetMode(null)}
      >
        <form onSubmit={(e) => void handlePayoutSubmit(e)}>
          <div className="form-field">
            <label className="form-label" htmlFor="payout-method">
              {t.wallets.method}
            </label>
            <select
              id="payout-method"
              className="form-select"
              value={payoutMethod}
              onChange={(e) => setPayoutMethod(e.target.value)}
            >
              <option value="Bank card">Bank card</option>
              <option value="UPI ID">UPI ID</option>
              <option value="TON Wallet">TON Wallet</option>
              <option value="USDT TRC20">USDT TRC20</option>
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="payout-val">
              {t.wallets.cardOrWallet}
            </label>
            <input
              id="payout-val"
              className="form-input"
              value={payoutValue}
              onChange={(e) => setPayoutValue(e.target.value)}
              placeholder="4242 4242 •••• 1234"
            />
          </div>
          {error && <div className="form-error">{error}</div>}
          <button type="submit" className="btn-primary" style={{ width: '100%' }} disabled={busy}>
            {t.wallets.save}
          </button>
        </form>
      </BottomSheet>

      <WithdrawSuccessOverlay
        receipt={withdrawReceipt}
        onDismiss={() => setWithdrawReceipt(null)}
      />
    </div>
  );
}
