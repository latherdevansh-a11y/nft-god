import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  Copy,
  ExternalLink,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Star,
  XCircle,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BottomSheet } from '../components/BottomSheet';
import type { Translations } from '../i18n';
import { hapticNotify, hapticSelect, hapticTap } from '../telegram';
import type { DealRecord, DealStatus, WalletRecord } from '../types';

interface DealPageProps {
  brandName: string;
  deals: DealRecord[];
  selectedDealId: string;
  wallets: WalletRecord[];
  isAdmin: boolean;
  managerLabel?: string;
  managerUrl?: string;
  t: Translations;
  onSelectDeal: (dealId: string) => void;
  onUpdateStatus: (dealId: string, status: DealStatus) => Promise<void>;
  onUpdateEscrow: (
    dealId: string,
    patch: { paidViaTelegramStars?: boolean; giftReceived?: boolean }
  ) => Promise<void>;
  onMarkDelivered: (dealId: string) => Promise<void>;
  onCreateDeal: (input: {
    title: string;
    description: string;
    amount: number;
    currency: string;
    direction: 'selling' | 'buying';
    counterparty: string;
  }) => Promise<void>;
  onToast: (message: string) => void;
}

function formatAmount(value: number): string {
  return value
    .toLocaleString('en-US', { maximumFractionDigits: 4 })
    .replace(/,/g, ' ');
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function statusDotColor(status: DealStatus): string {
  if (status === 'completed') return '#22c55e';
  if (status === 'cancelled') return '#f43f5e';
  return '#3b9eff';
}

function PartyAvatar({
  avatarUrl,
  avatarColor,
  avatarInitial,
  alt,
}: {
  avatarUrl?: string;
  avatarColor: string;
  avatarInitial: string;
  alt: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImg = Boolean(avatarUrl) && !imgFailed;
  return (
    <div className="escrow-avatar" style={{ background: avatarColor }}>
      {showImg ? (
        <img
          src={avatarUrl}
          alt={alt}
          className="escrow-avatar-img"
          loading="eager"
          onError={() => setImgFailed(true)}
        />
      ) : (
        avatarInitial
      )}
    </div>
  );
}

export function DealPage({
  brandName,
  deals,
  selectedDealId,
  wallets,
  isAdmin,
  managerLabel,
  managerUrl,
  t,
  onSelectDeal,
  onUpdateStatus,
  onUpdateEscrow,
  onMarkDelivered,
  onCreateDeal,
  onToast,
}: DealPageProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('250');
  const [currency, setCurrency] = useState('STARS');
  const [direction, setDirection] = useState<'selling' | 'buying'>('buying');
  const [counterparty, setCounterparty] = useState('');

  const activeDeal = deals.find((item) => item.id === selectedDealId) ?? deals[0] ?? null;

  const handleEscrowToggle = async (patch: { paidViaTelegramStars?: boolean; giftReceived?: boolean }) => {
    if (!activeDeal || busy) return;
    setBusy(true);
    try {
      await onUpdateEscrow(activeDeal.id, patch);
      hapticNotify('success');
      if (patch.paidViaTelegramStars !== undefined) {
        onToast(patch.paidViaTelegramStars ? 'Stars marked received' : 'Stars marked pending');
      } else if (patch.giftReceived !== undefined) {
        onToast(patch.giftReceived ? 'Gift marked received' : 'Gift marked pending');
      }
    } catch (err) {
      hapticNotify('error');
      onToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelivered = async () => {
    if (!activeDeal || busy || activeDeal.sellerMarkedDelivered) return;
    setBusy(true);
    try {
      await onMarkDelivered(activeDeal.id);
      hapticNotify('success');
      onToast('Manager notified! Waiting for confirmation.');
    } catch (err) {
      hapticNotify('error');
      onToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleStatus = async (status: DealStatus) => {
    if (!activeDeal || busy) return;
    setBusy(true);
    try {
      await onUpdateStatus(activeDeal.id, status);
      hapticNotify(status === 'completed' ? 'success' : status === 'cancelled' ? 'warning' : 'success');
      onToast(
        status === 'completed'
          ? 'Deal marked completed'
          : status === 'cancelled'
            ? 'Deal cancelled'
            : 'Deal reopened'
      );
    } catch (err) {
      hapticNotify('error');
      onToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid amount greater than 0.');
      return;
    }
    setBusy(true);
    try {
      await onCreateDeal({
        title: title.trim() || 'Telegram Deal',
        description: description.trim() || title.trim() || 'Deal created in Mini App.',
        amount: parsedAmount,
        currency,
        direction,
        counterparty: counterparty.trim(),
      });
      hapticNotify('success');
      setTitle('');
      setDescription('');
      setCounterparty('');
      setAmount('250');
      setCreateOpen(false);
    } catch (err) {
      setError((err as Error).message);
      hapticNotify('error');
    } finally {
      setBusy(false);
    }
  };

  const stampText = activeDeal
    ? activeDeal.status === 'completed'
      ? t.deal.completedStamp
      : activeDeal.status === 'cancelled'
        ? t.deal.cancelledStamp
        : t.deal.activeStamp
    : '';

  return (
    <div>
      {activeDeal && (
        <div className="deal-controls-row" style={{ alignItems: 'center' }}>
          <button
            type="button"
            className="deal-chip active"
            onClick={() => {
              hapticTap('light');
              setError('');
              setCreateOpen(true);
            }}
          >
            <Plus size={14} strokeWidth={2.6} />
            <span>{t.deal.newDeal}</span>
          </button>

          {deals.map((deal) => {
            const isCurrent = activeDeal.id === deal.id;
            return (
              <button
                key={deal.id}
                type="button"
                className={`deal-chip ${isCurrent ? 'active' : ''}`}
                onClick={() => {
                  hapticSelect();
                  onSelectDeal(deal.id);
                }}
              >
                <span
                  className="deal-chip-dot"
                  style={{ background: isCurrent ? '#ffffff' : statusDotColor(deal.status) }}
                />
                <span>#{deal.id.slice(0, 6)}</span>
              </button>
            );
          })}
        </div>
      )}

      {!activeDeal ? (
        <motion.section
          className="deal-ticket lux-card-shine"
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 330, damping: 30 }}
          style={{ padding: '44px 26px', textAlign: 'center' }}
        >
          <div className="deal-hero" style={{ marginBottom: 22 }}>
            <motion.div
              className="deal-coin-badge"
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 400, damping: 22 }}
            >
              <span className="deal-coin-ring" aria-hidden="true" />
              <span className="deal-coin-gloss" aria-hidden="true" />
              <Star size={28} fill="#ffffff" stroke="#fff7d6" strokeWidth={1.6} />
            </motion.div>
            <h2 style={{ margin: '10px 0 8px', fontSize: 22, fontWeight: 800, color: '#ffffff' }}>
              No active deals yet
            </h2>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)', maxWidth: 320 }}>
              Create a deal to generate a shareable link. Both Telegram usernames connect automatically when the other person opens it.
            </p>
          </div>
          <button
            type="button"
            className="btn-primary"
            style={{ width: '100%' }}
            onClick={() => {
              hapticTap('light');
              setError('');
              setCreateOpen(true);
            }}
          >
            <Plus size={18} strokeWidth={2.5} />
            <span>{t.deal.newDeal}</span>
          </button>
        </motion.section>
      ) : (
        <>
          <AnimatePresence mode="wait">
        <motion.article
          key={activeDeal.id}
          className="deal-ticket lux-card-shine"
          initial={{ opacity: 0, y: 18, scale: 0.975 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 330, damping: 30 }}
        >
          <div className="deal-ticket-body">
            <div className="deal-hero">
              <motion.div
                className="deal-coin-badge"
                initial={{ scale: 0.78, rotate: -14 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 400, damping: 22 }}
              >
                <span className="deal-coin-ring" aria-hidden="true" />
                <span className="deal-coin-gloss" aria-hidden="true" />
                <Star size={28} fill="#ffffff" stroke="#fff7d6" strokeWidth={1.6} />
              </motion.div>

              <div className="deal-amount-line">
                <span className="deal-amount-value">{formatAmount(activeDeal.amount)}</span>
                <span className="deal-amount-currency">{activeDeal.currency}</span>
              </div>

              <span className="deal-direction-pill">
                {activeDeal.direction === 'selling' ? (
                  <ArrowUpRight size={13} />
                ) : (
                  <ArrowDownLeft size={13} />
                )}
                <span>{activeDeal.direction === 'selling' ? t.deal.selling : t.deal.buying}</span>
                {activeDeal.paidViaTelegramStars && (
                  <BadgeCheck size={13} color="#22c55e" />
                )}
              </span>
            </div>

            <div>
              <div className="deal-section-label">{t.deal.description}</div>
              <p className="deal-description">{activeDeal.description}</p>
              {activeDeal.items.length > 0 && (
                <div className="deal-items-list">
                  {activeDeal.items.map((item) => (
                    <span key={item.label} className="deal-item-tag">
                      {item.label}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="escrow-flow-card">
              <div className="escrow-party">
                <PartyAvatar
                  avatarUrl={activeDeal.seller.avatarUrl}
                  avatarColor={activeDeal.seller.avatarColor}
                  avatarInitial={activeDeal.seller.avatarInitial}
                  alt={activeDeal.seller.username}
                />
                <span className="escrow-role">{t.deal.seller}</span>
                <span className="escrow-handle">{activeDeal.seller.username}</span>
                {activeDeal.role === 'seller' && <span className="you-badge">{t.deal.you}</span>}
              </div>

              <div className="escrow-center">
                <div className="escrow-line-wrap">
                  <span
                    className="escrow-line"
                    style={{ background: statusDotColor(activeDeal.status) }}
                  />
                  <span
                    className="escrow-shield"
                    style={{ background: statusDotColor(activeDeal.status) }}
                  >
                    <ShieldCheck size={17} />
                  </span>
                  <span
                    className="escrow-line"
                    style={{ background: statusDotColor(activeDeal.status) }}
                  />
                </div>
                <span className="escrow-brand-label">{brandName}</span>
              </div>

              <div className="escrow-party">
                <PartyAvatar
                  avatarUrl={activeDeal.buyer.avatarUrl}
                  avatarColor={activeDeal.buyer.avatarColor}
                  avatarInitial={activeDeal.buyer.avatarInitial}
                  alt={activeDeal.buyer.username}
                />
                <span className="escrow-role">{t.deal.buyer}</span>
                <span className="escrow-handle">{activeDeal.buyer.username}</span>
                {activeDeal.role === 'buyer' && <span className="you-badge">{t.deal.you}</span>}
              </div>
            </div>

            <div className="deal-meta-row">
              <span className="deal-meta-label">{t.deal.created}</span>
              <span className="deal-meta-value">{formatDate(activeDeal.createdAt)}</span>
            </div>

            {activeDeal.isShared && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: 6,
                  marginTop: 12,
                }}
              >
                {[
                  { label: '1. Stars', done: Boolean(activeDeal.paidViaTelegramStars) },
                  { label: '2. Item', done: Boolean(activeDeal.giftReceived) },
                  { label: '3. Settled', done: activeDeal.status === 'completed' },
                ].map((step) => (
                  <div
                    key={step.label}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 10,
                      textAlign: 'center',
                      fontSize: 10.5,
                      fontWeight: 700,
                      background: step.done ? 'rgba(34, 197, 94, 0.16)' : 'rgba(255, 255, 255, 0.05)',
                      border: `1px solid ${step.done ? 'rgba(34, 197, 94, 0.42)' : 'rgba(255, 255, 255, 0.1)'}`,
                      color: step.done ? '#4ade80' : '#939db2',
                    }}
                  >
                    {step.label}
                  </div>
                ))}
              </div>
            )}

            {activeDeal.shareUrl && (
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ width: '100%', height: 40, fontSize: 12.5 }}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(activeDeal.shareUrl!);
                      hapticNotify('success');
                    } catch {
                      // fallback silently
                    }
                  }}
                >
                  <Copy size={14} />
                  <span>Copy Deal Deep Link</span>
                </button>
              </div>
            )}
          </div>

          <div className="ticket-divider">
            <span className="ticket-notch left" />
            <span className={`ticket-dashed ${activeDeal.status}`} />
            <motion.span
              key={`${activeDeal.id}-${activeDeal.status}`}
              className={`status-stamp ${activeDeal.status}`}
              initial={{ scale: 1.55, opacity: 0, rotate: -18 }}
              animate={{ scale: 1, opacity: 1, rotate: -7 }}
              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            >
              {stampText}
            </motion.span>
            <span className="ticket-notch right" />
          </div>

          <div className={`deal-ticket-footer ${activeDeal.status}`}>{activeDeal.note}</div>
        </motion.article>
      </AnimatePresence>

      {activeDeal.status === 'active' && activeDeal.isShared && activeDeal.role === 'seller' && (
        <div className="deal-status-actions" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ flex: 1, fontSize: 12.5, paddingInline: 10 }}
            onClick={() => {
              hapticTap('light');
              setRulesOpen(true);
            }}
          >
            <BookOpen size={15} />
            <span>Rules to Complete</span>
          </button>
          <button
            type="button"
            className="btn-primary"
            style={{
              flex: 1,
              fontSize: 12.5,
              paddingInline: 10,
              opacity: activeDeal.sellerMarkedDelivered ? 0.65 : 1,
            }}
            disabled={busy || Boolean(activeDeal.sellerMarkedDelivered)}
            onClick={() => void handleDelivered()}
          >
            <Send size={15} />
            <span>{activeDeal.sellerMarkedDelivered ? 'Waiting Manager…' : 'Delivered to Manager'}</span>
          </button>
        </div>
      )}

      {isAdmin && (
        <div style={{ marginTop: 12 }}>
          {activeDeal.status === 'active' && activeDeal.isShared && (
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <button
                type="button"
                className="btn-secondary"
                style={{
                  flex: 1,
                  height: 38,
                  fontSize: 12,
                  borderColor: activeDeal.paidViaTelegramStars ? 'rgba(34, 197, 94, 0.5)' : undefined,
                  color: activeDeal.paidViaTelegramStars ? '#4ade80' : undefined,
                }}
                disabled={busy}
                onClick={() => void handleEscrowToggle({ paidViaTelegramStars: !activeDeal.paidViaTelegramStars })}
              >
                <span>{activeDeal.paidViaTelegramStars ? 'Stars Received ✓' : 'Mark Stars Paid'}</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{
                  flex: 1,
                  height: 38,
                  fontSize: 12,
                  borderColor: activeDeal.giftReceived ? 'rgba(34, 197, 94, 0.5)' : undefined,
                  color: activeDeal.giftReceived ? '#4ade80' : undefined,
                }}
                disabled={busy}
                onClick={() => void handleEscrowToggle({ giftReceived: !activeDeal.giftReceived })}
              >
                <span>{activeDeal.giftReceived ? 'Gift Received ✓' : 'Mark Gift Received'}</span>
              </button>
            </div>
          )}
          <div className="deal-status-actions" style={{ marginTop: 0 }}>
            {activeDeal.status === 'active' ? (
              <>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ flex: 1 }}
                  disabled={busy}
                  onClick={() => void handleStatus('completed')}
                >
                  <CheckCircle2 size={16} />
                  <span>{t.deal.markComplete}</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ flex: 1 }}
                  disabled={busy}
                  onClick={() => void handleStatus('cancelled')}
                >
                  <XCircle size={16} />
                  <span>{t.deal.markCancel}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn-secondary"
                style={{ width: '100%' }}
                disabled={busy}
                onClick={() => void handleStatus('active')}
              >
                <RotateCcw size={15} />
                <span>{t.deal.reopenDeal}</span>
              </button>
            )}
          </div>
        </div>
      )}
        </>
      )}

      <BottomSheet
        open={rulesOpen}
        title="Rules to Complete"
        onClose={() => setRulesOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
          {[
            {
              step: '1',
              title: 'DM the Manager',
              body: `Open a chat with ${managerLabel || 'the manager'} before transferring anything.`,
            },
            {
              step: '2',
              title: 'Confirm Payment Status',
              body: 'In DM, the manager will tell you whether the buyer’s payment has been received or not.',
            },
            {
              step: '3',
              title: 'Send the Gift to Manager',
              body: 'Only after the manager confirms payment, send the gift directly to the manager.',
            },
            {
              step: '4',
              title: 'Tap “Delivered to Manager”',
              body: 'Return here and tap the blue Delivered to Manager button so the manager verifies and completes the deal.',
            },
          ].map((item) => (
            <div
              key={item.step}
              style={{
                display: 'flex',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 14,
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.09)',
              }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 999,
                  background: 'rgba(59, 158, 255, 0.2)',
                  color: '#60a5fa',
                  fontSize: 12,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {item.step}
              </span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#f8fafc', marginBottom: 2 }}>
                  {item.title}
                </div>
                <div style={{ fontSize: 12, color: '#94a3b8', lineHeight: 1.45 }}>{item.body}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {managerUrl && (
            <a
              href={managerUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-primary"
              style={{ width: '100%', textDecoration: 'none' }}
              onClick={() => hapticTap('light')}
            >
              <ExternalLink size={15} />
              <span>Open Manager DM {managerLabel ? `(${managerLabel})` : ''}</span>
            </a>
          )}
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%' }}
            onClick={() => setRulesOpen(false)}
          >
            Got it
          </button>
        </div>
      </BottomSheet>

      <BottomSheet open={createOpen} title={t.deal.createTitle} onClose={() => setCreateOpen(false)}>
        <form onSubmit={(e) => void handleCreateSubmit(e)}>
          <div className="action-grid-2" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={direction === 'selling' ? 'btn-primary' : 'btn-secondary'}
              style={{ height: 42 }}
              onClick={() => setDirection('selling')}
            >
              <ArrowUpRight size={15} />
              <span>{t.deal.selling}</span>
            </button>
            <button
              type="button"
              className={direction === 'buying' ? 'btn-primary' : 'btn-secondary'}
              style={{ height: 42 }}
              onClick={() => setDirection('buying')}
            >
              <ArrowDownLeft size={15} />
              <span>{t.deal.buying}</span>
            </button>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="deal-title">
              {t.deal.itemLabel}
            </label>
            <input
              id="deal-title"
              className="form-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Collector Badge #104"
            />
          </div>

          <div className="action-grid-2" style={{ marginBottom: 12 }}>
            <div className="form-field" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="deal-amount">
                {t.deal.amountLabel}
              </label>
              <input
                id="deal-amount"
                className="form-input"
                type="number"
                step="any"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="form-field" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="deal-currency">
                {t.deal.currencyLabel}
              </label>
              <select
                id="deal-currency"
                className="form-select"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {wallets.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="deal-peer">
              {t.deal.counterpartyLabel}
            </label>
            <input
              id="deal-peer"
              className="form-input"
              value={counterparty}
              onChange={(e) => setCounterparty(e.target.value)}
              placeholder="@username"
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="deal-desc">
              {t.deal.description}
            </label>
            <input
              id="deal-desc"
              className="form-input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Terms or notes for this escrow ticket"
            />
          </div>

          {error && <div className="form-error">{error}</div>}
          <button type="submit" className="btn-primary" style={{ width: '100%' }} disabled={busy}>
            {t.deal.submitCreate}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
