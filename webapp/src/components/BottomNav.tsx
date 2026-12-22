import { motion } from 'framer-motion';
import { Ticket, Trophy, User, Wallet } from 'lucide-react';
import { hapticSelect } from '../telegram';
import type { PageId } from '../types';

interface BottomNavProps {
  active: PageId;
  labels: { deal: string; wallets: string; leaders: string; profile: string };
  onSelect: (page: PageId) => void;
}

const ITEMS: { id: PageId; icon: typeof Ticket }[] = [
  { id: 'deal', icon: Ticket },
  { id: 'wallets', icon: Wallet },
  { id: 'leaders', icon: Trophy },
  { id: 'profile', icon: User },
];

export function BottomNav({ active, labels, onSelect }: BottomNavProps) {
  return (
    <div className="bottom-nav-wrap">
      <nav className="bottom-nav" aria-label="Main navigation">
        {ITEMS.map(({ id, icon: Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => {
                if (!isActive) {
                  hapticSelect();
                  onSelect(id);
                }
              }}
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-pill"
                  className="nav-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                />
              )}
              <motion.span
                className="nav-icon-wrap"
                animate={{ scale: isActive ? 1.1 : 1, y: isActive ? -1 : 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 28 }}
              >
                <Icon size={17} strokeWidth={isActive ? 2.4 : 1.9} />
              </motion.span>
              <span>{labels[id]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
