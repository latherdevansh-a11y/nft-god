import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { BottomNav } from './components/BottomNav';
import { StarsCreditOverlay } from './components/StarsCreditOverlay';
import { ThemeToggle } from './components/ThemeToggle';
import { TRANSLATIONS } from './i18n';
import { DealPage } from './pages/DealPage';
import { LeadersPage } from './pages/LeadersPage';
import { ProfilePage } from './pages/ProfilePage';
import { WalletsPage } from './pages/WalletsPage';
import {
  getInitialRoute,
  initTelegramWebApp,
  syncTelegramChrome,
  waitForTelegramInitData,
} from './telegram';
import type {
  BootstrapPayload,
  CardSkinId,
  DealStatus,
  LanguageCode,
  PageId,
  ThemeMode,
  TransactionRecord,
} from './types';

const SEEN_CREDITS_KEY = 'vd_seen_credit_txs';

function loadSeenCreditIds(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_CREDITS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function saveSeenCreditIds(ids: string[]): void {
  try {
    localStorage.setItem(SEEN_CREDITS_KEY, JSON.stringify(ids.slice(-100)));
  } catch {
    // ignore storage errors
  }
}

const PAGE_ORDER: PageId[] = ['deal', 'wallets', 'leaders', 'profile'];

export function App() {
  const initialRoute = getInitialRoute();
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [activePage, setActivePage] = useState<PageId>(initialRoute.page);
  const [navDirection, setNavDirection] = useState(1);
  const [selectedDealId, setSelectedDealId] = useState<string>(initialRoute.dealId || '');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const stored = localStorage.getItem('vd_theme');
    return stored === 'light' || stored === 'dark' ? stored : 'dark';
  });
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [creditCelebration, setCreditCelebration] = useState<{
    tx: TransactionRecord;
    allIds: string[];
    extraCount: number;
  } | null>(null);
  const [walletFocusRequest, setWalletFocusRequest] = useState<{
    code: string;
    openWithdraw: boolean;
    token: number;
  } | null>(null);

  useEffect(() => {
    if (!data) return;
    const seen = new Set(loadSeenCreditIds());
    const unseen = data.transactions.filter(
      (tx) => tx.type === 'deal_credit' && tx.status === 'completed' && !seen.has(tx.id)
    );
    if (unseen.length > 0) {
      setCreditCelebration((prev) =>
        prev && prev.tx.id === unseen[0].id
          ? prev
          : {
              tx: unseen[0],
              allIds: unseen.map((tx) => tx.id),
              extraCount: Math.max(0, unseen.length - 1),
            }
      );
    }
  }, [data]);

  const dismissCreditCelebration = (openWithdrawCurrency?: string) => {
    if (creditCelebration) {
      const merged = Array.from(new Set([...loadSeenCreditIds(), ...creditCelebration.allIds]));
      saveSeenCreditIds(merged);
    }
    setCreditCelebration(null);
    if (openWithdrawCurrency) {
      setWalletFocusRequest({
        code: openWithdrawCurrency,
        openWithdraw: true,
        token: Date.now(),
      });
      navigate('wallets');
    }
  };

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2400);
  }, []);

  useEffect(() => {
    initTelegramWebApp();
  }, []);

  useEffect(() => {
    syncTelegramChrome(theme);
    localStorage.setItem('vd_theme', theme);
  }, [theme]);

  useEffect(() => {
    let alive = true;
    waitForTelegramInitData(2500)
      .then(() => api.bootstrap())
      .then((payload) => {
        if (!alive) return;
        setData(payload);
        const stored = localStorage.getItem('vd_theme');
        if (stored !== 'light' && stored !== 'dark') {
          setTheme(payload.preferences.theme);
        }
        setSelectedDealId((prev) => {
          if (prev && payload.deals.some((d) => d.id === prev)) return prev;
          return payload.deals[0]?.id || '';
        });
      })
      .catch((err) => {
        if (!alive) return;
        setLoadError((err as Error).message);
      });
    return () => {
      alive = false;
    };
  }, []);

  const navigate = (nextPage: PageId) => {
    const curIdx = PAGE_ORDER.indexOf(activePage);
    const nextIdx = PAGE_ORDER.indexOf(nextPage);
    setNavDirection(nextIdx >= curIdx ? 1 : -1);
    setActivePage(nextPage);
    const url = new URL(window.location.href);
    url.searchParams.set('page', nextPage);
    window.history.replaceState({}, '', url.toString());
  };

  const handleThemeChange = async (next: ThemeMode) => {
    setTheme(next);
    if (!data) return;
    try {
      const updated = await api.savePreferences({ theme: next });
      setData(updated);
    } catch {
      // Keep local theme even if offline
    }
  };

  const handlePreferences = async (
    patch: Partial<{ language: LanguageCode; cardSkin: CardSkinId; hideZero: boolean }>
  ) => {
    if (!data) return;
    const updated = await api.savePreferences(patch);
    setData(updated);
  };

  const handleTopUp = async (code: string, amount: number) => {
    const updated = await api.topUp(code, amount);
    setData(updated);
    showToast(`+${amount} ${code}`);
  };

  const handleWithdraw = async (code: string, amount: number, destination?: string) => {
    const updated = await api.withdraw(code, amount, destination);
    setData(updated);
    showToast(`-${amount} ${code}`);
  };

  const handleSavePayout = async (method: string, value: string) => {
    const updated = await api.savePayout(method, value);
    setData(updated);
    showToast('Payout details saved');
  };

  const handleUpdateDealStatus = async (dealId: string, status: DealStatus) => {
    const updated = await api.updateDealStatus(dealId, status);
    setData(updated);
  };

  const handleUpdateDealEscrow = async (
    dealId: string,
    patch: { paidViaTelegramStars?: boolean; giftReceived?: boolean }
  ) => {
    const updated = await api.updateDealEscrow(dealId, patch);
    setData(updated);
  };

  const handleMarkDelivered = async (dealId: string) => {
    const updated = await api.markDelivered(dealId);
    setData(updated);
  };

  const handleCreateDeal = async (input: {
    title: string;
    description: string;
    amount: number;
    currency: string;
    direction: 'selling' | 'buying';
    counterparty: string;
  }) => {
    const { deal, bootstrap } = await api.createDeal(input);
    setData(bootstrap);
    setSelectedDealId(deal.id);
    showToast(`Deal #${deal.id.slice(0, 6)} created`);
  };

  if (loadError) {
    return (
      <div className="loading-screen">
        <div style={{ color: 'var(--danger)', fontWeight: 700 }}>API unreachable</div>
        <div style={{ fontSize: 13 }}>{loadError}</div>
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="loading-screen">
        <span className="spinner" />
        <span>Loading Mini App…</span>
      </div>
    );
  }

  const t = TRANSLATIONS[data.preferences.language] ?? TRANSLATIONS.en;
  const activeDeal = data.deals.find((d) => d.id === selectedDealId) ?? data.deals[0];

  const pageTitle =
    activePage === 'deal'
      ? t.deal.title
      : activePage === 'wallets'
        ? t.wallets.title
        : activePage === 'leaders'
          ? t.leaders.title
          : t.profile.title;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-title-group">
          <h1 className="page-title">{pageTitle}</h1>
          {activePage === 'deal' && activeDeal && (
            <p className="page-subtitle">#{activeDeal.id}</p>
          )}
          {activePage === 'leaders' && (
            <p className="page-subtitle subtitle-sans">{t.leaders.subtitle}</p>
          )}
          {activePage === 'profile' && (
            <span className="mode-badge">
              <span className="mode-badge-dot" />
              <span>{data.isDemoMode ? t.profile.previewBadge : t.profile.liveTelegram}</span>
            </span>
          )}
        </div>
        <div className="topbar-actions">
          <ThemeToggle theme={theme} onChange={(next) => void handleThemeChange(next)} />
        </div>
      </header>

      <main className="page-stage">
        <AnimatePresence mode="wait" custom={navDirection}>
          <motion.div
            key={activePage}
            custom={navDirection}
            initial={{ opacity: 0, x: navDirection >= 0 ? 36 : -36, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: navDirection >= 0 ? -36 : 36, scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32, mass: 0.85 }}
          >
            {activePage === 'deal' && (
              <DealPage
                brandName={data.brandName}
                deals={data.deals}
                selectedDealId={selectedDealId}
                wallets={data.wallets}
                isAdmin={data.isAdmin}
                managerLabel={data.managerLabel}
                managerUrl={data.managerUrl}
                t={t}
                onSelectDeal={setSelectedDealId}
                onUpdateStatus={handleUpdateDealStatus}
                onUpdateEscrow={handleUpdateDealEscrow}
                onMarkDelivered={handleMarkDelivered}
                onCreateDeal={handleCreateDeal}
                onToast={showToast}
              />
            )}
            {activePage === 'wallets' && (
              <WalletsPage
                brandName={data.brandName}
                username={data.user.username}
                wallets={data.wallets}
                payout={data.payout}
                t={t}
                focusRequest={walletFocusRequest}
                onFocusConsumed={() => setWalletFocusRequest(null)}
                onTopUp={handleTopUp}
                onWithdraw={handleWithdraw}
                onSavePayout={handleSavePayout}
              />
            )}
            {activePage === 'leaders' && (
              <LeadersPage leaders={data.leaders} t={t} />
            )}
            {activePage === 'profile' && (
              <ProfilePage
                brandName={data.brandName}
                user={data.user}
                preferences={data.preferences}
                wallets={data.wallets}
                stats={data.stats}
                transactions={data.transactions}
                rates={data.rates}
                t={t}
                onUpdatePreferences={handlePreferences}
                onToast={showToast}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <BottomNav active={activePage} labels={t.nav} onSelect={navigate} />

      <StarsCreditOverlay
        credit={creditCelebration?.tx ?? null}
        extraCount={creditCelebration?.extraCount ?? 0}
        onWithdraw={(currency) => dismissCreditCelebration(currency)}
        onDismiss={() => dismissCreditCelebration()}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            initial={{ opacity: 0, y: -18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
export default App;
