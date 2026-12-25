import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Bookmark,
  ClipboardList,
  Download,
  LogIn,
  LogOut,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  ShoppingBasket,
  Store,
  Sun,
  X,
} from 'lucide-react';
import { BANGLADESH_CITIES, getCityById } from './data/cities';
import { RATE_CATEGORIES, buildRatesForCity, generateRateSnapshot } from './data/marketRates';
import { useAuth } from './hooks/useAuth';
import { useErpOperations } from './hooks/useErpOperations';
import { useErpPriceSheets } from './hooks/useErpPriceSheets';
import { usePriceReports } from './hooks/usePriceReports';
import { useShopperData } from './hooks/useShopperData';
import { useTheme } from './hooks/useTheme';
import { CATEGORY_LABELS, TRANSLATIONS, toLocaleDigits } from './i18n/translations';
import type {
  CityId,
  MarketRate,
  RateCategory,
  RateSnapshot,
  SortOption,
  TabId,
  TrendFilter,
} from './types/market';
import { downloadMarketRatesCsv } from './utils/csvExport';
import { formatRelativeTime, formatTaka, getPriceDelta } from './utils/format';
import { ErpPriceDesk } from './components/ErpPriceDesk';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MarketCompareModal } from './components/MarketCompareModal';
import { MarketsView } from './components/MarketsView';
import { OfflineBanner } from './components/OfflineBanner';
import { PriceHistoryModal } from './components/PriceHistoryModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RateDetailView } from './components/RateDetailView';
import { RateRow } from './components/RateRow';
import { SavedView } from './components/SavedView';
import { ToastProvider, useToast } from './components/Toast';

function MarketRatesApp() {
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();
  const { user, authReady, authLoading, authError, signIn, signOut } = useAuth();
  const {
    reports,
    reportsError,
    confirmedIds,
    flaggedIds,
    submitReport,
    toggleConfirm,
    flagReport,
    deleteReport,
  } = usePriceReports(user, authReady);

  const {
    publishedSheet,
    role: erpRole,
    history: erpHistory,
    teamRoles: erpTeamRoles,
    erpLoading,
    erpError,
    publishDailySheet,
    assignRole,
    removeRole,
  } = useErpPriceSheets(user, authReady);

  const {
    catalogOverrides,
    publishedHistory,
    broadcasts,
    dealers,
    orders,
    opsLoading,
    opsError,
    saveCatalogProduct,
    deleteCatalogProduct,
    saveDealerAccount,
    deleteDealerAccount,
    createDealerOrder,
    recordOrderPayment,
    updateOrderStatus,
    deleteDealerOrder,
    publishAlertBroadcast,
    deleteAlertBroadcast,
  } = useErpOperations(user, authReady, erpRole);

  const {
    savedIds,
    customItems,
    targetAlerts,
    budgetCap,
    cityId,
    language,
    trips,
    pinnedMarketIds,
    saveError,
    isCloudSynced,
    isSaved,
    toggleSaved,
    addBundle,
    isChecked,
    toggleChecked,
    resetCheckedIds,
    addCustomItem,
    importCustomItems,
    toggleCustomChecked,
    setCustomQty,
    removeCustomItem,
    restoreCustomItem,
    clearAllSaved,
    restoreAllSaved,
    getQuantity,
    setQuantity,
    setTargetAlert,
    setBudgetCap,
    setCityId,
    setLanguage,
    togglePinMarket,
    logTrip,
    deleteTrip,
  } = useShopperData(user, authReady);

  const t = TRANSLATIONS[language];
  const activeCity = getCityById(cityId);

  const [rateSnapshot, setRateSnapshot] = useState<RateSnapshot | null>(() => {
    try {
      const raw = window.localStorage.getItem('market_rates_snapshot_v1');
      if (!raw) return null;
      return JSON.parse(raw) as RateSnapshot;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (!rateSnapshot) return;
    try {
      window.localStorage.setItem('market_rates_snapshot_v1', JSON.stringify(rateSnapshot));
    } catch {
      // Ignore storage quota errors
    }
  }, [rateSnapshot]);

  const [activeTab, setActiveTab] = useState<TabId>('market');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | RateCategory>('All');
  const [trendFilter, setTrendFilter] = useState<TrendFilter>('all');
  const [importedOnly, setImportedOnly] = useState(false);
  const [liveOnly, setLiveOnly] = useState(false);
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [selectedId, setSelectedId] = useState<string>('miniket-rice');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [erpInitialTab, setErpInitialTab] = useState<'sheet' | 'catalog' | 'ledger' | 'alerts'>('sheet');

  const cityRates = useMemo(
    () =>
      buildRatesForCity(
        cityId,
        reports,
        rateSnapshot,
        publishedSheet,
        catalogOverrides,
        publishedHistory
      ),
    [cityId, reports, rateSnapshot, publishedSheet, catalogOverrides, publishedHistory]
  );

  // Trigger native browser notification once per target hit when user has granted permission
  const notifiedHitsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    const versionTag = publishedSheet?.version ?? 0;
    for (const rate of cityRates) {
      const target = targetAlerts[rate.id];
      if (typeof target !== 'number' || rate.price > target) continue;
      const key = `${rate.id}:${rate.price}:v${versionTag}`;
      if (notifiedHitsRef.current.has(key)) continue;
      notifiedHitsRef.current.add(key);
      try {
        new Notification(
          language === 'bn' ? 'টার্গেট দরে পৌঁছেছে!' : 'Target Price Hit!',
          {
            body:
              language === 'bn'
                ? `${rate.banglaName} এখন ৳${rate.price} (আপনার টার্গেট ৳${target})`
                : `${rate.product} is now ৳${rate.price} (target ৳${target}).`,
          }
        );
      } catch {
        // Ignore restricted notification contexts
      }
    }
  }, [cityRates, targetAlerts, publishedSheet?.version, language]);

  const handleRefreshRates = () => {
    const next = generateRateSnapshot(rateSnapshot?.version ?? 0);
    setRateSnapshot(next);
    toast.show({ message: t.ratesUpdatedToast });
  };

  const selectedRate = useMemo(
    () => cityRates.find((item) => item.id === selectedId) ?? cityRates[0],
    [cityRates, selectedId]
  );

  const summary = useMemo(() => {
    let down = 0;
    let up = 0;
    let steady = 0;
    let importedCount = 0;
    let liveCount = 0;
    let alertHitCount = 0;
    for (const rate of cityRates) {
      const { direction } = getPriceDelta(rate);
      if (direction === 'down') down += 1;
      else if (direction === 'up') up += 1;
      else steady += 1;
      if (rate.origin === 'imported') importedCount += 1;
      if ((rate.liveReportCount ?? 0) > 0) liveCount += 1;
      if (typeof targetAlerts[rate.id] === 'number' && rate.price <= targetAlerts[rate.id]) {
        alertHitCount += 1;
      }
    }
    return { total: cityRates.length, down, up, steady, importedCount, liveCount, alertHitCount };
  }, [cityRates, targetAlerts]);

  const filteredRates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matches = cityRates.filter((rate) => {
      if (categoryFilter !== 'All' && rate.category !== categoryFilter) {
        return false;
      }
      if (trendFilter !== 'all' && getPriceDelta(rate).direction !== trendFilter) {
        return false;
      }
      if (importedOnly && rate.origin !== 'imported') {
        return false;
      }
      if (liveOnly && (rate.liveReportCount ?? 0) === 0) {
        return false;
      }
      if (alertsOnly) {
        const target = targetAlerts[rate.id];
        if (typeof target !== 'number' || rate.price > target) return false;
      }
      if (!q) return true;
      return (
        rate.product.toLowerCase().includes(q) ||
        rate.banglaName.toLowerCase().includes(q) ||
        rate.variety.toLowerCase().includes(q) ||
        rate.varietyBn.toLowerCase().includes(q) ||
        rate.category.toLowerCase().includes(q) ||
        CATEGORY_LABELS[rate.category].bn.toLowerCase().includes(q) ||
        rate.market.toLowerCase().includes(q) ||
        rate.marketBangla.toLowerCase().includes(q)
      );
    });

    const sorted = [...matches];
    switch (sortBy) {
      case 'price-asc':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'drop':
        sorted.sort((a, b) => getPriceDelta(a).percent - getPriceDelta(b).percent);
        break;
      case 'rise':
        sorted.sort((a, b) => getPriceDelta(b).percent - getPriceDelta(a).percent);
        break;
      default:
        break;
    }
    return sorted;
  }, [cityRates, searchQuery, categoryFilter, trendFilter, importedOnly, liveOnly, alertsOnly, targetAlerts, sortBy]);

  const savedRates = useMemo(
    () => cityRates.filter((item) => savedIds.includes(item.id)),
    [cityRates, savedIds]
  );

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSheetOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSheetOpen]);

  const handleToggleSaved = (rate: MarketRate) => {
    const wasSaved = isSaved(rate.id);
    toggleSaved(rate.id);
    const label = language === 'bn' ? rate.banglaName : rate.product;
    toast.show({
      message: wasSaved ? t.removedToast(label) : t.savedToast(label),
      action: {
        label: t.undo,
        onPress: () => toggleSaved(rate.id),
      },
    });
  };

  const handleClearAllSaved = () => {
    const previous = clearAllSaved();
    if (previous.saved.length === 0) return;
    toast.show({
      message:
        language === 'bn'
          ? `${toLocaleDigits(String(previous.saved.length), 'bn')}টি পণ্য সরানো হয়েছে।`
          : `Cleared ${previous.saved.length} saved items.`,
      action: {
        label: t.undo,
        onPress: () => restoreAllSaved(previous),
      },
    });
  };

  const handleRemoveCustomItem = (item: { id: string; name: string; category: RateCategory; unit: string; price: number; qty: number; checked: boolean }) => {
    removeCustomItem(item.id);
    toast.show({
      message: t.removedToast(item.name),
      action: {
        label: t.undo,
        onPress: () => restoreCustomItem(item),
      },
    });
  };

  const handleOpenRate = (rate: MarketRate) => {
    setSelectedId(rate.id);
    if (activeTab !== 'market') {
      if (window.innerWidth < 1024) {
        setMobileSheetOpen(true);
      } else {
        setActiveTab('market');
      }
      return;
    }
    if (window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const handleCopyList = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.show({ message: t.copiedList });
    } catch {
      toast.show({ message: t.errorPrefix });
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('All');
    setTrendFilter('all');
    setImportedOnly(false);
    setLiveOnly(false);
    setAlertsOnly(false);
    setSortBy('default');
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    categoryFilter !== 'All' ||
    trendFilter !== 'all' ||
    importedOnly ||
    liveOnly ||
    alertsOnly ||
    sortBy !== 'default';

  const handleExportFilteredCsv = () => {
    if (filteredRates.length === 0) {
      toast.show({
        message:
          language === 'bn'
            ? 'এক্সপোর্ট করার মতো কোনো পণ্য নেই।'
            : 'No matching rates to export.',
      });
      return;
    }
    downloadMarketRatesCsv(filteredRates, {
      cityId,
      lang: language,
      categoryFilter,
      filtered: hasActiveFilters,
    });
    toast.show({
      message:
        language === 'bn'
          ? `${toLocaleDigits(String(filteredRates.length), 'bn')}টি পণ্যের CSV ডাউনলোড হয়েছে।`
          : `Exported ${filteredRates.length} ${filteredRates.length === 1 ? 'rate' : 'rates'} as CSV.`,
    });
  };

  const totalSavedCount = savedRates.length + customItems.length;
  const savedCountLabel = toLocaleDigits(String(totalSavedCount), language);
  const liveBasketTotal = useMemo(() => {
    const catalogSum = savedRates.reduce(
      (sum, item) => sum + Math.round(item.price * getQuantity(item.id)),
      0
    );
    const customSum = customItems.reduce(
      (sum, item) => sum + Math.round(item.price * item.qty),
      0
    );
    return catalogSum + customSum;
  }, [savedRates, customItems, getQuantity]);
  const basketOverBudget = budgetCap > 0 && liveBasketTotal > budgetCap;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Top Bar — 3-Zone Contract on Desktop, Compact 52px App Bar on Mobile */}
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-[52px] max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:h-[64px]">
          <button
            type="button"
            onClick={() => setActiveTab('market')}
            className="font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md sm:text-xl"
          >
            {t.appName}
          </button>

          <nav className="hidden h-full md:flex items-center gap-7" aria-label="Primary navigation">
            <button
              type="button"
              onClick={() => setActiveTab('market')}
              className={`relative flex h-full items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
                activeTab === 'market' ? 'text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.navMarket}
              {activeTab === 'market' && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('saved')}
              className={`relative flex h-full items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
                activeTab === 'saved' ? 'text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.navSaved} ({savedCountLabel})
              {activeTab === 'saved' && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('markets')}
              className={`relative flex h-full items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
                activeTab === 'markets' ? 'text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.navMarkets}
              {activeTab === 'markets' && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setErpInitialTab('sheet');
                setActiveTab('erp');
              }}
              className={`relative flex h-full items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
                activeTab === 'erp' ? 'text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <span>{language === 'bn' ? 'দর ডেস্ক' : 'Price Desk'}</span>
              {activeTab === 'erp' && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />
              )}
            </button>
          </nav>

          {/* Single Primary Action Zone: Sign In / Account */}
          <button
            type="button"
            disabled={authLoading}
            onClick={() => {
              if (user) {
                void signOut();
              } else {
                void signIn();
              }
            }}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0 transition-colors"
          >
            {user ? (
              <>
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.signOut}</span>
              </>
            ) : (
              <>
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{authLoading ? t.signingIn : t.signIn}</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 pt-4 pb-24 sm:px-6 sm:pt-6 lg:pb-12">
        <OfflineBanner lang={language} />

        {(authError || reportsError) && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-up/30 bg-up-soft px-4 py-2.5 text-xs font-medium text-up"
          >
            {authError || reportsError}
          </div>
        )}

        {/* Compact Workspace Utility Bar: City + EN/বাংলা + Install + Theme */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <label htmlFor="city-selector" className="sr-only">
              {t.cityLabel}
            </label>
            <div className="relative inline-flex items-center">
              <MapPin
                className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-ink-muted"
                aria-hidden="true"
              />
              <select
                id="city-selector"
                value={cityId}
                onChange={(e) => setCityId(e.target.value as CityId)}
                className="h-9 rounded-xl border border-line bg-surface pr-3 pl-8 text-xs font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              >
                {BANGLADESH_CITIES.map((city) => (
                  <option key={city.id} value={city.id}>
                    {language === 'bn' ? city.banglaName : city.name}
                  </option>
                ))}
              </select>
            </div>
            <span className="hidden text-xs text-ink-muted sm:inline">
              {isCloudSynced ? t.synced : t.localOnly}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton lang={language} />
            <div
              className="inline-flex items-center rounded-xl border border-line bg-surface p-0.5"
              role="group"
              aria-label="Language"
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`min-h-[30px] rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  language === 'en' ? 'bg-accent text-accent-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('bn')}
                className={`min-h-[30px] rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  language === 'bn' ? 'bg-accent text-accent-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                বাংলা
              </button>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-subtle transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {theme === 'dark' ? t.light : t.dark}
              </span>
            </button>
          </div>
        </div>

        {activeTab === 'market' && (
          <div className="space-y-5">
            {broadcasts.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-down/35 bg-down-soft/70 px-4 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2 text-down">
                  <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <p className="truncate font-semibold">
                    {broadcasts[0].title}
                    {broadcasts[0].droppedCount > 0 && (
                      <span className="font-normal">
                        {' '}· {toLocaleDigits(String(broadcasts[0].droppedCount), language)}{' '}
                        {language === 'bn' ? 'টি পণ্যের দাম কমেছে' : 'items dropped'}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setErpInitialTab('alerts');
                    setActiveTab('erp');
                  }}
                  className="shrink-0 font-semibold text-down underline-offset-2 hover:underline whitespace-nowrap"
                >
                  {language === 'bn' ? 'বিস্তারিত দেখুন' : 'View alert'}
                </button>
              </div>
            )}
            {/* Search Bar + Category Filter Chips right at the top of Market Rates */}
            <div className="space-y-3">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.searchPlaceholder}
                    aria-label={t.searchAria}
                    className="h-11 w-full rounded-xl border border-line bg-surface pr-10 pl-10 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label={t.clearSearch}
                      className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
                  <div
                    className="inline-flex shrink-0 items-center rounded-xl border border-line bg-surface p-1"
                    role="group"
                    aria-label="Filter by price trend"
                  >
                    {(
                      [
                        { id: 'all', label: t.all },
                        { id: 'down', label: t.trendDown },
                        { id: 'steady', label: t.trendSteady },
                        { id: 'up', label: t.trendUp },
                      ] as const
                    ).map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setTrendFilter(option.id)}
                        className={`min-h-[34px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          trendFilter === option.id
                            ? 'bg-accent text-accent-ink'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>

                  <label className="sr-only" htmlFor="sort-rates">
                    Sort market rates
                  </label>
                  <select
                    id="sort-rates"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="h-11 shrink-0 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  >
                    <option value="default">{t.sortFeatured}</option>
                    <option value="drop">{t.sortDrop}</option>
                    <option value="rise">{t.sortRise}</option>
                    <option value="price-asc">{t.sortLow}</option>
                    <option value="price-desc">{t.sortHigh}</option>
                  </select>
                </div>
              </div>

              {/* Category Filter Chips */}
              <div
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
                role="group"
                aria-label="Filter by category"
              >
                {(['All', ...RATE_CATEGORIES] as const).map((cat) => {
                  const active = categoryFilter === cat;
                  const label = cat === 'All' ? t.all : CATEGORY_LABELS[cat][language];
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`min-h-[36px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        active
                          ? 'bg-ink text-surface'
                          : 'border border-line bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setImportedOnly((prev) => !prev)}
                  className={`min-h-[36px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    importedOnly
                      ? 'bg-accent text-accent-ink'
                      : 'border border-line bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink'
                  }`}
                >
                  {t.importedFilter} ({toLocaleDigits(String(summary.importedCount), language)})
                </button>
                {summary.alertHitCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setAlertsOnly((prev) => !prev)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      alertsOnly
                        ? 'bg-accent text-accent-ink'
                        : 'animate-target-glow border border-down/40 bg-down-soft text-down hover:opacity-90'
                    }`}
                  >
                    <BellRing className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {t.alertsFilter} ({toLocaleDigits(String(summary.alertHitCount), language)})
                    </span>
                  </button>
                )}
                {summary.liveCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setLiveOnly((prev) => !prev)}
                    className={`min-h-[36px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      liveOnly
                        ? 'bg-accent text-accent-ink'
                        : 'border border-line bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink'
                    }`}
                  >
                    {t.liveOnly} ({toLocaleDigits(String(summary.liveCount), language)})
                  </button>
                )}
              </div>
            </div>

            {/* Heading & Summary Strip */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-ink text-balance sm:text-3xl">
                  {t.todayHeading}
                </h1>
                <p className="mt-0.5 text-sm text-ink-muted">
                  {t.todaySub} · {language === 'bn' ? activeCity.banglaName : activeCity.name}
                  {publishedSheet && (
                    <>
                      {' · '}
                      <span className="font-medium text-accent">
                        {language === 'bn'
                          ? `অফিশিয়াল v${toLocaleDigits(String(publishedSheet.version), 'bn')} (${publishedSheet.effectiveDate})`
                          : `Official v${publishedSheet.version} (${publishedSheet.effectiveDate})`}
                      </span>
                    </>
                  )}
                  {!publishedSheet && rateSnapshot && (
                    <>
                      {' · '}
                      {t.ratesSnapshotLabel(formatRelativeTime(rateSnapshot.generatedAtMs, language))}
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium tabular-nums text-ink-muted">
                  <span>
                    <strong className="font-semibold text-down">
                      {toLocaleDigits(String(summary.down), language)}
                    </strong>{' '}
                    {t.down}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="font-semibold text-ink">
                      {toLocaleDigits(String(summary.steady), language)}
                    </strong>{' '}
                    {t.steady}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="font-semibold text-up">
                      {toLocaleDigits(String(summary.up), language)}
                    </strong>{' '}
                    {t.up}
                  </span>
                  {summary.alertHitCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setAlertsOnly((prev) => !prev)}
                        aria-pressed={alertsOnly}
                        className="animate-target-glow inline-flex items-center gap-1 rounded-md border border-down/35 bg-down-soft px-2 py-0.5 text-[11px] font-semibold text-down whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <BellRing className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>
                          {toLocaleDigits(String(summary.alertHitCount), language)}{' '}
                          {t.alertsFilter.toLowerCase()}
                        </span>
                      </button>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={filteredRates.length === 0}
                    onClick={handleExportFilteredCsv}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-subtle disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {hasActiveFilters
                        ? `${t.exportCsv} (${toLocaleDigits(String(filteredRates.length), language)})`
                        : t.exportCsv}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRefreshRates}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-subtle whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.updateRates}</span>
                  </button>
                </div>
              </div>
            </div>

            {saveError && (
              <div
                role="alert"
                className="rounded-xl border border-up/30 bg-up-soft px-4 py-3 text-sm text-up"
              >
                {saveError}
              </div>
            )}

            {/* Split Grid: Rate List + Desktop Sticky Detail Inspector */}
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px]">
              <section className="overflow-hidden rounded-2xl border border-line bg-surface">
                <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
                  <span className="text-xs font-medium text-ink-muted tabular-nums">
                    {t.showingOf(filteredRates.length, cityRates.length)}
                  </span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-xs font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
                    >
                      {t.resetFilters}
                    </button>
                  )}
                </div>

                {filteredRates.length > 0 ? (
                  <div className="divide-y divide-line">
                    {filteredRates.map((rate) => (
                      <RateRow
                        key={rate.id}
                        rate={rate}
                        lang={language}
                        saved={isSaved(rate.id)}
                        selected={rate.id === selectedRate.id}
                        alertPrice={targetAlerts[rate.id]}
                        onOpen={() => handleOpenRate(rate)}
                        onToggleSaved={() => handleToggleSaved(rate)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="px-6 py-12 text-center">
                    <h2 className="font-display text-lg font-semibold text-ink">
                      {t.noMatchingTitle}
                    </h2>
                    <p className="mt-1 text-sm text-ink-muted">
                      {t.noMatchingBody}
                    </p>
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {t.resetFilters}
                    </button>
                  </div>
                )}
              </section>

              <aside
                className="hidden lg:sticky lg:top-[84px] lg:block"
                aria-label={t.rateDetails}
              >
                <RateDetailView
                  rate={selectedRate}
                  cityId={cityId}
                  lang={language}
                  saved={isSaved(selectedRate.id)}
                  alertPrice={targetAlerts[selectedRate.id]}
                  reports={reports}
                  pinnedMarketIds={pinnedMarketIds}
                  confirmedIds={confirmedIds}
                  flaggedIds={flaggedIds}
                  user={user}
                  onToggleSaved={() => handleToggleSaved(selectedRate)}
                  onSetAlert={(price) => setTargetAlert(selectedRate.id, price)}
                  onSubmitReport={submitReport}
                  onToggleConfirmReport={async (r) => {
                    const nowConfirmed = await toggleConfirm(r);
                    toast.show({ message: nowConfirmed ? t.reportConfirmed : t.undo });
                  }}
                  onFlagReport={flagReport}
                  onDeleteReport={async (id) => {
                    await deleteReport(id);
                    toast.show({ message: t.reportRemoved });
                  }}
                  onRequestSignIn={signIn}
                  onToast={(msg) => toast.show({ message: msg })}
                  onCompareMarkets={() => setCompareOpen(true)}
                  onOpenHistory={() => setHistoryOpen(true)}
                  mode="panel"
                />
              </aside>
            </div>
          </div>
        )}

        {activeTab === 'saved' && (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                {t.savedHeading}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">{t.savedSub}</p>
            </div>
            <SavedView
              items={savedRates}
              allRates={cityRates}
              savedIds={savedIds}
              pinnedMarketIds={pinnedMarketIds}
              customItems={customItems}
              cityId={cityId}
              lang={language}
              budgetCap={budgetCap}
              targetAlerts={targetAlerts}
              trips={trips}
              onAddBundle={addBundle}
              getQuantity={getQuantity}
              isChecked={isChecked}
              onToggleChecked={toggleChecked}
              onResetChecks={resetCheckedIds}
              onSetQuantity={setQuantity}
              onAddCustomItem={addCustomItem}
              onImportCustomItems={importCustomItems}
              onToggleCustomChecked={toggleCustomChecked}
              onSetCustomQty={setCustomQty}
              onRemoveCustomItem={handleRemoveCustomItem}
              onSetBudgetCap={setBudgetCap}
              onLogTrip={logTrip}
              onDeleteTrip={deleteTrip}
              onOpen={handleOpenRate}
              onToggleSaved={handleToggleSaved}
              onClearAll={handleClearAllSaved}
              onBrowseMarket={() => setActiveTab('market')}
              onCopyList={(text) => void handleCopyList(text)}
              onToast={(msg) => toast.show({ message: msg })}
              saveError={saveError}
            />
          </div>
        )}

        {activeTab === 'markets' && (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                {t.marketsHeading}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                {t.marketsSub(language === 'bn' ? activeCity.banglaName : activeCity.name)}
              </p>
            </div>
            <MarketsView
              cityId={cityId}
              lang={language}
              rates={cityRates}
              reports={reports}
              pinnedMarketIds={pinnedMarketIds}
              onTogglePinMarket={(mId, mLabel) => {
                const pinned = togglePinMarket(mId);
                toast.show({
                  message: pinned
                    ? language === 'bn'
                      ? `${mLabel} পিন করা হয়েছে।`
                      : `Pinned ${mLabel} to top.`
                    : language === 'bn'
                      ? `${mLabel} আনপিন করা হয়েছে।`
                      : `Unpinned ${mLabel}.`,
                });
              }}
              onOpenRate={handleOpenRate}
            />
          </div>
        )}

        {activeTab === 'erp' && (
          <ErpPriceDesk
            lang={language}
            user={user}
            role={erpRole}
            publishedSheet={publishedSheet}
            history={erpHistory}
            teamRoles={erpTeamRoles}
            erpLoading={erpLoading}
            erpError={erpError}
            onRequestSignIn={signIn}
            onPublishSheet={publishDailySheet}
            onAssignRole={assignRole}
            onRemoveRole={removeRole}
            catalogOverrides={catalogOverrides}
            publishedHistory={publishedHistory}
            broadcasts={broadcasts}
            dealers={dealers}
            orders={orders}
            opsLoading={opsLoading}
            opsError={opsError}
            onSaveCatalogProduct={saveCatalogProduct}
            onDeleteCatalogProduct={deleteCatalogProduct}
            onSaveDealer={saveDealerAccount}
            onDeleteDealer={deleteDealerAccount}
            onCreateOrder={createDealerOrder}
            onRecordPayment={recordOrderPayment}
            onUpdateOrderStatus={updateOrderStatus}
            onDeleteOrder={deleteDealerOrder}
            onPublishBroadcast={publishAlertBroadcast}
            onDeleteBroadcast={deleteAlertBroadcast}
            initialSubTab={erpInitialTab}
            onToast={(msg) => toast.show({ message: msg })}
          />
        )}

        <footer className="mt-10 border-t border-line pt-5 text-xs text-ink-muted">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <p>{t.footerNote}</p>
            <p>{t.footerSync}</p>
          </div>
        </footer>
      </main>

      {/* Sticky Live Basket Total Bar on Market Tab */}
      {activeTab === 'market' && totalSavedCount > 0 && !mobileSheetOpen && (
        <div className="fixed right-3 bottom-[68px] left-3 z-30 md:right-6 md:bottom-5 md:left-auto">
          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className="mx-auto flex w-full max-w-md items-center justify-between gap-4 rounded-2xl border border-accent/30 bg-surface/95 px-4 py-2.5 text-left shadow-lg backdrop-blur-md transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:w-auto md:min-w-[290px]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink">
                <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-muted tabular-nums">
                  {t.itemsCount(totalSavedCount)}
                  {budgetCap > 0 && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className={basketOverBudget ? 'font-semibold text-up' : 'text-down'}>
                        {basketOverBudget
                          ? `${formatTaka(liveBasketTotal - budgetCap, { lang: language })} ${t.overBudget}`
                          : `${formatTaka(budgetCap - liveBasketTotal, { lang: language })} ${t.remaining}`}
                      </span>
                    </>
                  )}
                </p>
                <p className="font-mono text-sm font-semibold tabular-nums text-ink">
                  {formatTaka(liveBasketTotal, { lang: language })}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-accent whitespace-nowrap">
              <span>{language === 'bn' ? 'তালিকা দেখুন' : 'View list'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </button>
        </div>
      )}

      {/* Mobile Bottom Tab Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md pb-safe md:hidden"
      >
        <div className="grid h-[58px] grid-cols-4 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('market')}
            aria-current={activeTab === 'market' ? 'page' : undefined}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
              activeTab === 'market' ? 'text-accent' : 'text-ink-muted'
            }`}
          >
            <Store
              className="h-[21px] w-[21px]"
              strokeWidth={activeTab === 'market' ? 2.25 : 1.75}
              aria-hidden="true"
            />
            <span>{t.navMarket}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            aria-current={activeTab === 'saved' ? 'page' : undefined}
            className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
              activeTab === 'saved' ? 'text-accent' : 'text-ink-muted'
            }`}
          >
            <Bookmark
              className="h-[21px] w-[21px]"
              fill={activeTab === 'saved' ? 'currentColor' : 'none'}
              strokeWidth={activeTab === 'saved' ? 2.25 : 1.75}
              aria-hidden="true"
            />
            <span className="tabular-nums">
              {t.navSaved}
              {totalSavedCount > 0 ? ` (${savedCountLabel})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('markets')}
            aria-current={activeTab === 'markets' ? 'page' : undefined}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
              activeTab === 'markets' ? 'text-accent' : 'text-ink-muted'
            }`}
          >
            <MapPin
              className="h-[21px] w-[21px]"
              strokeWidth={activeTab === 'markets' ? 2.25 : 1.75}
              aria-hidden="true"
            />
            <span>{t.navMarkets}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('erp')}
            aria-current={activeTab === 'erp' ? 'page' : undefined}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
              activeTab === 'erp' ? 'text-accent' : 'text-ink-muted'
            }`}
          >
            <ClipboardList
              className="h-[21px] w-[21px]"
              strokeWidth={activeTab === 'erp' ? 2.25 : 1.75}
              aria-hidden="true"
            />
            <span>{language === 'bn' ? 'দর ডেস্ক' : 'Price Desk'}</span>
          </button>
        </div>
      </nav>

      {/* Mobile Detail Sheet Overlay */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t.rateDetails}
        >
          <button
            type="button"
            aria-label={t.close}
            onClick={() => setMobileSheetOpen(false)}
            className="animate-fade-in absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <div className="animate-sheet-in relative z-10 h-[92dvh] w-full overflow-hidden rounded-t-3xl bg-surface shadow-2xl">
            <RateDetailView
              rate={selectedRate}
              cityId={cityId}
              lang={language}
              saved={isSaved(selectedRate.id)}
              alertPrice={targetAlerts[selectedRate.id]}
              reports={reports}
              pinnedMarketIds={pinnedMarketIds}
              confirmedIds={confirmedIds}
              flaggedIds={flaggedIds}
              user={user}
              onToggleSaved={() => handleToggleSaved(selectedRate)}
              onSetAlert={(price) => setTargetAlert(selectedRate.id, price)}
              onSubmitReport={submitReport}
              onToggleConfirmReport={async (r) => {
                const nowConfirmed = await toggleConfirm(r);
                toast.show({ message: nowConfirmed ? t.reportConfirmed : t.undo });
              }}
              onFlagReport={flagReport}
              onDeleteReport={async (id) => {
                await deleteReport(id);
                toast.show({ message: t.reportRemoved });
              }}
              onRequestSignIn={signIn}
              onToast={(msg) => toast.show({ message: msg })}
              onCompareMarkets={() => setCompareOpen(true)}
              onOpenHistory={() => setHistoryOpen(true)}
              onClose={() => setMobileSheetOpen(false)}
              mode="sheet"
            />
          </div>
        </div>
      )}

      {/* Side-by-Side Dhaka vs Regional Wholesale Comparison Modal */}
      <MarketCompareModal
        open={compareOpen}
        initialProductId={selectedRate.id}
        activeCityId={cityId}
        lang={language}
        reports={reports}
        pinnedMarketIds={pinnedMarketIds}
        rateSnapshot={rateSnapshot}
        publishedSheet={publishedSheet}
        catalogOverrides={catalogOverrides}
        publishedHistory={publishedHistory}
        onClose={() => setCompareOpen(false)}
        onToast={(msg) => toast.show({ message: msg })}
      />

      {/* Recharts 30-Day Historical Price & Volatility Modal */}
      <PriceHistoryModal
        open={historyOpen}
        initialProductId={selectedRate.id}
        activeCityId={cityId}
        lang={language}
        reports={reports}
        rateSnapshot={rateSnapshot}
        publishedSheet={publishedSheet}
        catalogOverrides={catalogOverrides}
        publishedHistory={publishedHistory}
        onClose={() => setHistoryOpen(false)}
        onToast={(msg) => toast.show({ message: msg })}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <MarketRatesApp />
      </ToastProvider>
    </ErrorBoundary>
  );
}
