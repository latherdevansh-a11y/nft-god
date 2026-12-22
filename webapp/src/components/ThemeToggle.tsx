import { motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { hapticTap } from '../telegram';
import type { ThemeMode } from '../types';

interface ThemeToggleProps {
  theme: ThemeMode;
  onChange: (next: ThemeMode) => void;
}

export function ThemeToggle({ theme, onChange }: ThemeToggleProps) {
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
      onClick={() => {
        hapticTap('light');
        onChange(isDark ? 'light' : 'dark');
      }}
    >
      <motion.span
        className="theme-toggle-thumb"
        animate={{ x: isDark ? 32 : 0 }}
        transition={{ type: 'spring', stiffness: 520, damping: 34 }}
      />
      <span className={`theme-toggle-icon ${!isDark ? 'active' : ''}`}>
        <Sun size={14} strokeWidth={2.4} />
      </span>
      <span className={`theme-toggle-icon ${isDark ? 'active' : ''}`}>
        <Moon size={14} strokeWidth={2.4} />
      </span>
    </button>
  );
}
