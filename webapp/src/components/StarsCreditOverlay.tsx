import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Star, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { hapticNotify } from '../telegram';
import type { TransactionRecord } from '../types';

interface StarsCreditOverlayProps {
  credit: TransactionRecord | null;
  extraCount?: number;
  onWithdraw: (currency: string) => void;
  onDismiss: () => void;
}

const SPARKLES = Array.from({ length: 12 }, (_, idx) => {
  const angle = (idx / 12) * Math.PI * 2;
  const dist = idx % 2 === 0 ? 86 : 64;
  return {
    id: idx,
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
    size: idx % 3 === 0 ? 11 : 7,
    delay: idx * 0.035,
  };
});

export function StarsCreditOverlay({
  credit,
  extraCount = 0,
  onWithdraw,
  onDismiss,
}: StarsCreditOverlayProps) {
  const [displayAmount, setDisplayAmount] = useState(0);

  useEffect(() => {
    if (!credit) return;
    hapticNotify('success');

    const target = credit.amount;
    const isInt = Math.abs(target - Math.round(target)) < 1e-6;
    const durationMs = 950;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = target * eased;
      setDisplayAmount(isInt ? Math.round(val) : Number(val.toFixed(2)));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayAmount(target);
      }
    };

    setDisplayAmount(0);
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [credit]);

  const formattedAmount = credit
    ? displayAmount.toLocaleString('en-US', {
        maximumFractionDigits: Math.abs(credit.amount - Math.round(credit.amount)) < 1e-6 ? 0 : 2,
      })
    : '0';

  return (
    <AnimatePresence>
      {credit && (
        <motion.div
          className="credit-overlay-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onDismiss}
        >
          <motion.div
            className="credit-overlay-card"
            initial={{ opacity: 0, scale: 0.78, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="credit-burst-stage">
              <motion.div
                className="credit-halo"
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: [0.6, 1.35, 1.15], opacity: [0, 0.7, 0.32] }}
                transition={{ duration: 0.95, ease: 'easeOut' }}
              />
              {SPARKLES.map((spark) => (
                <motion.span
                  key={spark.id}
                  className="credit-sparkle"
                  style={{ width: spark.size, height: spark.size }}
                  initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
                  animate={{
                    x: [0, spark.x * 0.7, spark.x],
                    y: [0, spark.y * 0.7, spark.y],
                    scale: [0, 1.25, 0],
                    opacity: [0, 1, 0],
                  }}
                  transition={{
                    duration: 0.9,
                    delay: 0.1 + spark.delay,
                    ease: 'easeOut',
                  }}
                />
              ))}
              <motion.div
                className="credit-star-badge"
                initial={{ scale: 0, rotate: -35 }}
                animate={{ scale: [0, 1.18, 1], rotate: [-35, 10, 0] }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              >
                <Star size={34} fill="#1f1300" color="#1f1300" strokeWidth={1.8} />
              </motion.div>
            </div>

            <div className="credit-kicker">Deal Completed</div>
            <div className="credit-amount">
              +{formattedAmount} <span>{credit.currency}</span>
            </div>
            <p className="credit-sub">
              Added to your wallet balance{extraCount > 0 ? ` (+${extraCount} more)` : ''}.
            </p>
            <div className="credit-label-pill">{credit.label}</div>

            <div className="credit-actions">
              <button
                type="button"
                className="btn-primary credit-btn-gold"
                onClick={() => onWithdraw(credit.currency)}
              >
                <Wallet size={16} />
                <span>Withdraw</span>
                <ArrowUpRight size={16} />
              </button>
              <button type="button" className="btn-secondary" onClick={onDismiss}>
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
