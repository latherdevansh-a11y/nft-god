import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock3 } from 'lucide-react';
import { useEffect } from 'react';
import { hapticNotify } from '../telegram';

export interface WithdrawReceipt {
  amount: number;
  currency: string;
  recipient?: string;
}

interface WithdrawSuccessOverlayProps {
  receipt: WithdrawReceipt | null;
  onDismiss: () => void;
}

const SPARKS = Array.from({ length: 10 }, (_, idx) => {
  const angle = (idx / 10) * Math.PI * 2;
  const dist = idx % 2 === 0 ? 78 : 58;
  return {
    id: idx,
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
    size: idx % 3 === 0 ? 9 : 6,
    delay: idx * 0.035,
  };
});

export function WithdrawSuccessOverlay({ receipt, onDismiss }: WithdrawSuccessOverlayProps) {
  useEffect(() => {
    if (receipt) {
      hapticNotify('success');
    }
  }, [receipt]);

  const formattedAmount = receipt
    ? receipt.amount.toLocaleString('en-US', {
        maximumFractionDigits: Math.abs(receipt.amount - Math.round(receipt.amount)) < 1e-6 ? 0 : 4,
      })
    : '0';

  return (
    <AnimatePresence>
      {receipt && (
        <motion.div
          className="credit-overlay-backdrop withdraw-overlay-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onDismiss}
        >
          <motion.div
            className="credit-overlay-card withdraw-overlay-card"
            initial={{ opacity: 0, scale: 0.8, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="credit-burst-stage">
              <motion.div
                className="withdraw-halo"
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: [0.6, 1.35, 1.15], opacity: [0, 0.72, 0.32] }}
                transition={{ duration: 0.95, ease: 'easeOut' }}
              />
              {SPARKS.map((spark) => (
                <motion.span
                  key={spark.id}
                  className="withdraw-sparkle"
                  style={{ width: spark.size, height: spark.size }}
                  initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
                  animate={{
                    x: [0, spark.x * 0.72, spark.x],
                    y: [0, spark.y * 0.72, spark.y],
                    scale: [0, 1.2, 0],
                    opacity: [0, 1, 0],
                  }}
                  transition={{
                    duration: 0.88,
                    delay: 0.08 + spark.delay,
                    ease: 'easeOut',
                  }}
                />
              ))}
              <motion.div
                className="withdraw-check-badge"
                initial={{ scale: 0, y: 14 }}
                animate={{ scale: [0, 1.16, 1], y: [14, -4, 0] }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              >
                <CheckCircle2 size={36} color="#ffffff" strokeWidth={2.2} />
              </motion.div>
            </div>

            <div className="withdraw-kicker">Withdrawal Submitted</div>
            <div className="credit-amount">
              {formattedAmount} <span className="withdraw-currency">{receipt.currency}</span>
            </div>
            {receipt.recipient && (
              <div className="credit-label-pill" style={{ marginTop: 10 }}>
                To {receipt.recipient}
              </div>
            )}

            <div className="withdraw-eta-banner">
              <Clock3 size={16} />
              <span>Credited in 1–2 hours in your account</span>
            </div>

            <button
              type="button"
              className="btn-primary"
              style={{ width: '100%' }}
              onClick={onDismiss}
            >
              Done
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
