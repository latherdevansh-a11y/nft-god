import { AnimatePresence, motion, animate } from 'framer-motion';
import {
  BadgeCheck,
  Crown,
  Minus,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Translations } from '../i18n';
import { hapticSelect } from '../telegram';
import type { LeaderEntry, LeaderboardPeriod } from '../types';

interface LeadersPageProps {
  leaders: Record<LeaderboardPeriod, LeaderEntry[]>;
  t: Translations;
}

function CountUpStars({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const controls = animate(0, value, {
      duration: 0.78,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value]);

  return <>{display.toLocaleString('en-US')}</>;
}

const MEDAL_STYLES: Record<
  1 | 2 | 3,
  { ring: string; glow: string; badgeBg: string; labelColor: string }
> = {
  1: {
    ring: 'linear-gradient(135deg, #fff3b0 0%, #f59e0b 48%, #b45309 100%)',
    glow: '0 0 28px rgba(245, 158, 11, 0.5)',
    badgeBg: 'linear-gradient(135deg, #fde047 0%, #f59e0b 100%)',
    labelColor: '#fcd34d',
  },
  2: {
    ring: 'linear-gradient(135deg, #f8fafc 0%, #cbd5e1 52%, #64748b 100%)',
    glow: '0 0 20px rgba(203, 213, 225, 0.35)',
    badgeBg: 'linear-gradient(135deg, #e2e8f0 0%, #94a3b8 100%)',
    labelColor: '#e2e8f0',
  },
  3: {
    ring: 'linear-gradient(135deg, #fed7aa 0%, #ea580c 52%, #7c2d12 100%)',
    glow: '0 0 20px rgba(234, 88, 12, 0.38)',
    badgeBg: 'linear-gradient(135deg, #fdba74 0%, #ea580c 100%)',
    labelColor: '#fdba74',
  },
};

function LeaderAvatar({
  avatarUrl,
  avatarColor,
  avatarInitial,
  alt,
  className,
}: {
  avatarUrl?: string;
  avatarColor: string;
  avatarInitial: string;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={className} style={{ background: avatarColor }}>
      {avatarUrl && !failed ? (
        <img
          src={avatarUrl}
          alt={alt}
          className="leader-avatar-img"
          onError={() => setFailed(true)}
        />
      ) : (
        avatarInitial
      )}
    </div>
  );
}

export function LeadersPage({ leaders, t }: LeadersPageProps) {
  const [period, setPeriod] = useState<LeaderboardPeriod>('all');
  const entries = leaders[period] ?? [];
  const topThree = entries.slice(0, 3);
  const rest = entries.slice(3);
  const maxStars = entries[0]?.starsSent || 1;
  const myIndex = entries.findIndex((item) => item.isCurrentUser);
  const myEntry = myIndex >= 0 ? entries[myIndex] : null;

  // Podium display order: #2 left, #1 center elevated, #3 right
  const podiumOrder: { entry: LeaderEntry; rank: 1 | 2 | 3 }[] = [];
  if (topThree[1]) podiumOrder.push({ entry: topThree[1], rank: 2 });
  if (topThree[0]) podiumOrder.push({ entry: topThree[0], rank: 1 });
  if (topThree[2]) podiumOrder.push({ entry: topThree[2], rank: 3 });

  const tabs: { id: LeaderboardPeriod; label: string }[] = [
    { id: 'all', label: t.leaders.allTime },
    { id: 'month', label: t.leaders.month },
    { id: 'week', label: t.leaders.week },
  ];

  return (
    <div>
      {/* Segmented Timeframe Switcher */}
      <div className="leader-tabs card-surface">
        {tabs.map((tab) => {
          const active = tab.id === period;
          return (
            <button
              key={tab.id}
              type="button"
              className={`leader-tab ${active ? 'active' : ''}`}
              onClick={() => {
                if (!active) {
                  hapticSelect();
                  setPeriod(tab.id);
                }
              }}
            >
              {active && (
                <motion.span
                  layoutId="leader-period-pill"
                  className="leader-tab-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                />
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Luxury Pitch-Black Podium */}
      <section className="card-surface podium-card lux-card-shine">
        <div className="podium-ambient-glow" aria-hidden="true" />
        <div className="podium-header">
          <span className="podium-eyebrow">
            <Sparkles size={12} />
            <span>{t.leaders.starsSent.toUpperCase()}</span>
          </span>
        </div>

        {entries.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '26px 12px' }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#f8fafc', marginBottom: 6 }}>
              No rankings yet
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Verified Telegram Stars deals will appear here automatically.
            </div>
          </div>
        ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={period}
            className="podium-grid"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {podiumOrder.map(({ entry, rank }) => {
              const medal = MEDAL_STYLES[rank];
              const isFirst = rank === 1;
              return (
                <motion.div
                  key={entry.id}
                  className={`podium-slot rank-${rank}`}
                  initial={{ opacity: 0, y: 24, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 340,
                    damping: 26,
                    delay: rank === 1 ? 0.04 : rank === 2 ? 0.12 : 0.18,
                  }}
                >
                  <div className="podium-avatar-wrap">
                    {isFirst && (
                      <motion.span
                        className="podium-crown"
                        animate={{ y: [0, -3, 0] }}
                        transition={{ repeat: Infinity, duration: 2.8, ease: 'easeInOut' }}
                      >
                        <Crown size={18} fill="#fbbf24" color="#fde047" />
                      </motion.span>
                    )}
                    <div
                      className="podium-avatar-ring"
                      style={{ background: medal.ring, boxShadow: medal.glow }}
                    >
                      <LeaderAvatar
                        avatarUrl={entry.avatarUrl}
                        avatarColor={entry.avatarColor}
                        avatarInitial={entry.avatarInitial}
                        alt={entry.name}
                        className="podium-avatar-inner"
                      />
                    </div>
                    <span
                      className="podium-rank-badge"
                      style={{ background: medal.badgeBg }}
                    >
                      {rank}
                    </span>
                  </div>

                  <div className="podium-name">
                    <span>{entry.name.split(' ')[0]}</span>
                    {entry.verified && (
                      <BadgeCheck size={12} color="#38bdf8" fill="rgba(56,189,248,0.18)" />
                    )}
                  </div>

                  <div className="podium-stars-pill" style={{ color: medal.labelColor }}>
                    <Star size={11} fill="#fbbf24" color="#fbbf24" />
                    <span>
                      <CountUpStars value={entry.starsSent} />
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </AnimatePresence>
        )}
      </section>

      {/* Ranked Leaderboard List */}
      {rest.length > 0 && (
      <section className="card-surface leader-list-card">
        <div className="leader-list-head">
          <h2 className="section-card-title" style={{ margin: 0 }}>
            {t.leaders.rankingTitle}
          </h2>
          <span className="leader-count-badge">{entries.length}</span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={`list-${period}`}
            className="leader-rows"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {rest.map((entry, idx) => {
              const rank = idx + 4;
              const pct = Math.max(8, Math.round((entry.starsSent / maxStars) * 100));
              return (
                <motion.div
                  key={entry.id}
                  layout
                  className={`leader-row ${entry.isCurrentUser ? 'is-me' : ''}`}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    type: 'spring',
                    stiffness: 380,
                    damping: 30,
                    delay: idx * 0.045,
                  }}
                >
                  <span className="leader-rank-num">{rank}</span>
                  <LeaderAvatar
                    avatarUrl={entry.avatarUrl}
                    avatarColor={entry.avatarColor}
                    avatarInitial={entry.avatarInitial}
                    alt={entry.name}
                    className="leader-row-avatar"
                  />

                  <div className="leader-row-meta">
                    <div className="leader-row-name-line">
                      <span className="leader-row-name">{entry.name}</span>
                      {entry.verified && (
                        <BadgeCheck size={13} color="#38bdf8" fill="rgba(56,189,248,0.18)" />
                      )}
                      {entry.isCurrentUser && <span className="you-badge">{t.leaders.you}</span>}
                    </div>
                    <div className="leader-row-sub">
                      <span>
                        {entry.dealsCount} {t.leaders.deals}
                      </span>
                    </div>
                    <div className="leader-progress-track">
                      <motion.div
                        className="leader-progress-fill"
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.65, delay: 0.1 + idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                  </div>

                  <div className="leader-row-score">
                    <div className="leader-stars-value">
                      <Star size={12} fill="#fbbf24" color="#fbbf24" />
                      <span>
                        <CountUpStars value={entry.starsSent} />
                      </span>
                    </div>
                    <div
                      className={`leader-trend ${
                        entry.trend > 0 ? 'up' : entry.trend < 0 ? 'down' : 'flat'
                      }`}
                    >
                      {entry.trend > 0 ? (
                        <>
                          <TrendingUp size={10} />
                          <span>+{entry.trend}</span>
                        </>
                      ) : entry.trend < 0 ? (
                        <>
                          <TrendingDown size={10} />
                          <span>{entry.trend}</span>
                        </>
                      ) : (
                        <Minus size={10} />
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </section>
      )}

      {/* Pinned Current User Position Card */}
      {myEntry && myIndex >= 0 && (
        <motion.div
          className="card-surface leader-me-summary lux-card-shine"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        >
          <div className="leader-me-left">
            <span className="leader-me-rank">#{myIndex + 1}</span>
            <div>
              <div className="leader-me-label">{t.leaders.yourRank}</div>
              <div className="leader-me-name">{myEntry.name}</div>
            </div>
          </div>
          <div className="leader-stars-value" style={{ fontSize: 15 }}>
            <Star size={14} fill="#fbbf24" color="#fbbf24" />
            <span>
              <CountUpStars value={myEntry.starsSent} />
            </span>
          </div>
        </motion.div>
      )}
    </div>
  );
}
