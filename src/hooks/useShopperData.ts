import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import type { CityId, CustomItem, Language, RateCategory, ShoppingTrip } from '../types/market';

const SAVED_KEY = 'market_rates_saved_ids_v2';
const CHECKED_KEY = 'market_rates_checked_ids_v2';
const CUSTOM_KEY = 'market_rates_custom_items_v2';
const QTY_KEY = 'market_rates_quantities_v2';
const ALERTS_KEY = 'market_rates_alerts_v2';
const BUDGET_KEY = 'market_rates_budget_v2';
const CITY_KEY = 'market_rates_city_v2';
const LANG_KEY = 'market_rates_lang_v2';
const TRIPS_KEY = 'market_rates_trips_v2';
const PINNED_MARKETS_KEY = 'market_rates_pinned_markets_v1';

const DEFAULT_SAVED_IDS = ['miniket-rice', 'masoor-dal', 'local-onion', 'brown-eggs'];
const VALID_CITIES: CityId[] = [
  'dhaka',
  'chattogram',
  'sylhet',
  'rajshahi',
  'khulna',
  'barishal',
  'rangpur',
  'mymensingh',
];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

export function useShopperData(user: User | null, authReady: boolean) {
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    const stored = readJson<unknown>(SAVED_KEY, readJson<unknown>('market_rates_saved_ids_v1', DEFAULT_SAVED_IDS));
    return Array.isArray(stored) ? stored.filter((i): i is string => typeof i === 'string').slice(0, 60) : DEFAULT_SAVED_IDS;
  });
  const [checkedIds, setCheckedIds] = useState<string[]>(() => {
    const stored = readJson<unknown>(CHECKED_KEY, []);
    return Array.isArray(stored) ? stored.filter((i): i is string => typeof i === 'string').slice(0, 60) : [];
  });
  const [customItems, setCustomItems] = useState<CustomItem[]>(() => {
    const stored = readJson<unknown>(CUSTOM_KEY, []);
    return Array.isArray(stored) ? (stored as CustomItem[]).slice(0, 40) : [];
  });
  const [quantities, setQuantities] = useState<Record<string, number>>(() => {
    const stored = readJson<unknown>(QTY_KEY, readJson<unknown>('market_rates_quantities_v1', {}));
    return stored && typeof stored === 'object' ? (stored as Record<string, number>) : {};
  });
  const [targetAlerts, setTargetAlerts] = useState<Record<string, number>>(() => {
    const stored = readJson<unknown>(ALERTS_KEY, { 'local-onion': 80, 'potato': 38 });
    return stored && typeof stored === 'object' ? (stored as Record<string, number>) : {};
  });
  const [budgetCap, setBudgetCapState] = useState<number>(() => {
    const stored = readJson<unknown>(BUDGET_KEY, 500);
    return typeof stored === 'number' && Number.isFinite(stored) ? Math.max(0, stored) : 500;
  });
  const [cityId, setCityIdState] = useState<CityId>(() => {
    const stored = readJson<unknown>(CITY_KEY, 'dhaka');
    return typeof stored === 'string' && VALID_CITIES.includes(stored as CityId)
      ? (stored as CityId)
      : 'dhaka';
  });
  const [language, setLanguageState] = useState<Language>(() => {
    const stored = readJson<unknown>(LANG_KEY, 'en');
    return stored === 'bn' ? 'bn' : 'en';
  });
  const [trips, setTrips] = useState<ShoppingTrip[]>(() => {
    const stored = readJson<unknown>(TRIPS_KEY, []);
    return Array.isArray(stored) ? (stored as ShoppingTrip[]).slice(0, 50) : [];
  });
  const [pinnedMarketIds, setPinnedMarketIds] = useState<string[]>(() => {
    const stored = readJson<unknown>(PINNED_MARKETS_KEY, []);
    return Array.isArray(stored)
      ? stored.filter((i): i is string => typeof i === 'string').slice(0, 40)
      : [];
  });

  const [saveError, setSaveError] = useState<string | null>(null);
  const [isCloudSynced, setIsCloudSynced] = useState(false);
  const hydratedUidRef = useRef<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);

  // Persist locally on change
  useEffect(() => writeJson(SAVED_KEY, savedIds), [savedIds]);
  useEffect(() => writeJson(CHECKED_KEY, checkedIds), [checkedIds]);
  useEffect(() => writeJson(CUSTOM_KEY, customItems), [customItems]);
  useEffect(() => writeJson(QTY_KEY, quantities), [quantities]);
  useEffect(() => writeJson(ALERTS_KEY, targetAlerts), [targetAlerts]);
  useEffect(() => writeJson(BUDGET_KEY, budgetCap), [budgetCap]);
  useEffect(() => writeJson(CITY_KEY, cityId), [cityId]);
  useEffect(() => writeJson(LANG_KEY, language), [language]);
  useEffect(() => writeJson(TRIPS_KEY, trips), [trips]);
  useEffect(() => writeJson(PINNED_MARKETS_KEY, pinnedMarketIds), [pinnedMarketIds]);

  // Sync HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const uid = user?.uid ?? null;

  // Hydrate from Firestore when signed in
  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      hydratedUidRef.current = null;
      setIsCloudSynced(false);
      return;
    }

    let cancelled = false;

    async function hydrate() {
      const prefsPath = `users/${uid}/preferences/shopper`;
      try {
        const snap = await getDoc(doc(db, 'users', uid!, 'preferences', 'shopper'));
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data();
          if (Array.isArray(data.savedIds)) {
            setSavedIds(data.savedIds.filter((i: unknown): i is string => typeof i === 'string').slice(0, 60));
          }
          if (Array.isArray(data.checkedIds)) {
            setCheckedIds(data.checkedIds.filter((i: unknown): i is string => typeof i === 'string').slice(0, 60));
          }
          if (Array.isArray(data.customItems)) {
            setCustomItems((data.customItems as CustomItem[]).slice(0, 40));
          }
          if (data.quantities && typeof data.quantities === 'object') {
            setQuantities(data.quantities as Record<string, number>);
          }
          if (data.targetAlerts && typeof data.targetAlerts === 'object') {
            setTargetAlerts(data.targetAlerts as Record<string, number>);
          }
          if (typeof data.budgetCap === 'number' && data.budgetCap >= 0) {
            setBudgetCapState(data.budgetCap);
          }
          if (typeof data.cityId === 'string' && VALID_CITIES.includes(data.cityId as CityId)) {
            setCityIdState(data.cityId as CityId);
          }
          if (data.language === 'en' || data.language === 'bn') {
            setLanguageState(data.language);
          }
          if (Array.isArray(data.pinnedMarketIds)) {
            setPinnedMarketIds(
              data.pinnedMarketIds
                .filter((i: unknown): i is string => typeof i === 'string')
                .slice(0, 40)
            );
          }
        }

        const tripsPath = `users/${uid}/trips`;
        const tripsSnap = await getDocs(
          query(collection(db, 'users', uid!, 'trips'), where('ownerId', '==', uid!), limit(50))
        );
        if (cancelled) return;
        const cloudTrips: ShoppingTrip[] = [];
        tripsSnap.forEach((docSnap) => {
          const d = docSnap.data();
          cloudTrips.push({
            id: docSnap.id,
            ownerId: String(d.ownerId ?? uid),
            marketName: String(d.marketName ?? ''),
            cityId: (VALID_CITIES.includes(d.cityId) ? d.cityId : 'dhaka') as CityId,
            totalSpend: typeof d.totalSpend === 'number' ? d.totalSpend : 0,
            budgetCap: typeof d.budgetCap === 'number' ? d.budgetCap : 0,
            itemCount: typeof d.itemCount === 'number' ? d.itemCount : 0,
            summary: typeof d.summary === 'string' ? d.summary : undefined,
            createdAtMs: toMillis(d.createdAt),
          });
        });
        cloudTrips.sort((a, b) => b.createdAtMs - a.createdAtMs);
        if (cloudTrips.length > 0) {
          setTrips(cloudTrips);
        }

        hydratedUidRef.current = uid;
        setIsCloudSynced(true);
        setSaveError(null);
      } catch (error) {
        if (!cancelled) {
          setSaveError('Cloud sync unavailable right now; changes stay on this device.');
          try {
            handleFirestoreError(error, OperationType.GET, prefsPath);
          } catch {
            // Keep app usable offline
          }
        }
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid]);

  // Debounced cloud write when authenticated shopper updates prefs
  useEffect(() => {
    if (!authReady || !uid || hydratedUidRef.current !== uid) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }

    syncTimerRef.current = window.setTimeout(async () => {
      const path = `users/${uid}/preferences/shopper`;
      try {
        const trimmedSaved = savedIds.slice(0, 60);
        const trimmedChecked = checkedIds.slice(0, 60);
        const trimmedCustom = customItems.slice(0, 40).map((item) => ({
          id: String(item.id).slice(0, 64),
          name: String(item.name).slice(0, 80),
          category: item.category,
          unit: String(item.unit).slice(0, 24),
          price: Math.max(0, Math.min(50000, Math.round(item.price))),
          qty: Math.max(0.25, Math.min(50, Number(item.qty))),
          checked: Boolean(item.checked),
        }));
        const trimmedQty = Object.fromEntries(Object.entries(quantities).slice(0, 60));
        const trimmedAlerts = Object.fromEntries(Object.entries(targetAlerts).slice(0, 60));
        await setDoc(doc(db, 'users', uid, 'preferences', 'shopper'), {
          ownerId: uid,
          savedIds: trimmedSaved,
          checkedIds: trimmedChecked,
          customItems: trimmedCustom,
          pinnedMarketIds: pinnedMarketIds.slice(0, 40),
          quantities: trimmedQty,
          targetAlerts: trimmedAlerts,
          budgetCap: Math.max(0, Math.min(1000000, Math.round(budgetCap))),
          cityId,
          language,
          updatedAt: serverTimestamp(),
        });
        setIsCloudSynced(true);
        setSaveError(null);
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, path);
        } catch {
          setSaveError('Could not sync changes to cloud.');
        }
      }
    }, 900);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [authReady, uid, savedIds, checkedIds, customItems, pinnedMarketIds, quantities, targetAlerts, budgetCap, cityId, language]);

  const isSaved = useCallback((id: string) => savedIds.includes(id), [savedIds]);

  const toggleSaved = useCallback((id: string): boolean => {
    let didSave = false;
    setSavedIds((prev) => {
      if (prev.includes(id)) {
        didSave = false;
        return prev.filter((item) => item !== id);
      }
      didSave = true;
      return [...prev, id].slice(0, 60);
    });
    setCheckedIds((prev) => prev.filter((item) => item !== id));
    return didSave;
  }, []);

  const isChecked = useCallback((id: string) => checkedIds.includes(id), [checkedIds]);

  const toggleChecked = useCallback((id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id].slice(0, 60)
    );
  }, []);

  const resetCheckedIds = useCallback(() => {
    setCheckedIds([]);
    setCustomItems((prev) => prev.map((item) => ({ ...item, checked: false })));
  }, []);

  const addCustomItem = useCallback(
    (input: { name: string; category: RateCategory; unit: string; price: number }) => {
      const cleanName = input.name.trim().slice(0, 80);
      if (!cleanName) return;
      const item: CustomItem = {
        id: `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        category: input.category,
        unit: input.unit.trim().slice(0, 24) || 'kg',
        price: Math.max(1, Math.min(50000, Math.round(input.price))),
        qty: 1,
        checked: false,
      };
      setCustomItems((prev) => [item, ...prev].slice(0, 40));
    },
    []
  );

  const importCustomItems = useCallback(
    (incoming: Array<{ name: string; category: RateCategory; unit: string; price: number; qty?: number }>) => {
      const existingNames = new Set(customItems.map((item) => item.name.trim().toLowerCase()));
      const additions: CustomItem[] = [];
      for (const raw of incoming) {
        const cleanName = raw.name.trim().slice(0, 80);
        if (!cleanName) continue;
        const norm = cleanName.toLowerCase();
        if (existingNames.has(norm)) continue;
        existingNames.add(norm);
        additions.push({
          id: `c_imp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          category: raw.category,
          unit: raw.unit.trim().slice(0, 24) || 'kg',
          price: Math.max(1, Math.min(50000, Math.round(raw.price))),
          qty:
            typeof raw.qty === 'number' && Number.isFinite(raw.qty)
              ? Math.max(0.25, Math.min(50, Number(raw.qty.toFixed(2))))
              : 1,
          checked: false,
        });
      }
      if (additions.length > 0) {
        setCustomItems((prev) => [...additions, ...prev].slice(0, 40));
      }
      return additions.length;
    },
    [customItems]
  );

  const toggleCustomChecked = useCallback((id: string) => {
    setCustomItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  }, []);

  const setCustomQty = useCallback((id: string, qty: number) => {
    const safe = Math.max(0.25, Math.min(50, Number(qty.toFixed(2))));
    setCustomItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, qty: safe } : item))
    );
  }, []);

  const removeCustomItem = useCallback((id: string) => {
    setCustomItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const restoreCustomItem = useCallback((item: CustomItem) => {
    setCustomItems((prev) => {
      if (prev.some((existing) => existing.id === item.id)) return prev;
      return [item, ...prev].slice(0, 40);
    });
  }, []);

  const clearAllSaved = useCallback((): { saved: string[]; checked: string[] } => {
    let snapshot = { saved: savedIds, checked: checkedIds };
    setSavedIds([]);
    setCheckedIds([]);
    return snapshot;
  }, [savedIds, checkedIds]);

  const restoreAllSaved = useCallback((snapshot: { saved: string[]; checked: string[] }) => {
    setSavedIds(snapshot.saved);
    setCheckedIds(snapshot.checked);
  }, []);

  const getQuantity = useCallback((id: string) => quantities[id] ?? 1, [quantities]);

  const setQuantity = useCallback((id: string, qty: number) => {
    const safe = Math.max(0.25, Math.min(20, Number(qty.toFixed(2))));
    setQuantities((prev) => ({ ...prev, [id]: safe }));
  }, []);

  const setTargetAlert = useCallback((id: string, price: number | null) => {
    setTargetAlerts((prev) => {
      const next = { ...prev };
      if (price === null || !Number.isFinite(price) || price <= 0) {
        delete next[id];
      } else {
        next[id] = Math.max(1, Math.min(50000, Math.round(price)));
      }
      return next;
    });
  }, []);

  const setBudgetCap = useCallback((cap: number) => {
    const safe = Math.max(0, Math.min(1000000, Math.round(cap)));
    setBudgetCapState(safe);
  }, []);

  const setCityId = useCallback((nextCity: CityId) => {
    setCityIdState(nextCity);
  }, []);

  const setLanguage = useCallback((nextLang: Language) => {
    setLanguageState(nextLang);
  }, []);

  const isMarketPinned = useCallback(
    (marketId: string) => pinnedMarketIds.includes(marketId),
    [pinnedMarketIds]
  );

  const togglePinMarket = useCallback((marketId: string): boolean => {
    let didPin = false;
    setPinnedMarketIds((prev) => {
      if (prev.includes(marketId)) {
        didPin = false;
        return prev.filter((id) => id !== marketId);
      }
      didPin = true;
      return [marketId, ...prev].slice(0, 40);
    });
    return didPin;
  }, []);

  const addBundle = useCallback(
    (entries: Array<{ productId: string; qty: number }>): number => {
      const existingSet = new Set(savedIds);
      const newIds: string[] = [];
      for (const entry of entries) {
        if (!existingSet.has(entry.productId)) {
          existingSet.add(entry.productId);
          newIds.push(entry.productId);
        }
      }
      if (newIds.length > 0) {
        setSavedIds((prev) => [...prev, ...newIds].slice(0, 60));
      }
      setQuantities((prev) => {
        const next = { ...prev };
        for (const entry of entries) {
          const safe = Math.max(0.25, Math.min(20, Number(entry.qty.toFixed(2))));
          if (newIds.includes(entry.productId) || next[entry.productId] === undefined) {
            next[entry.productId] = safe;
          }
        }
        return next;
      });
      return newIds.length;
    },
    [savedIds]
  );

  const logTrip = useCallback(
    async (input: { marketName: string; totalSpend: number; itemCount: number; summary?: string }) => {
      const tripId = `trip_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const newTrip: ShoppingTrip = {
        id: tripId,
        ownerId: uid ?? undefined,
        marketName: input.marketName.trim().slice(0, 80) || 'Local Bazar',
        cityId,
        totalSpend: Math.max(0, Math.min(1000000, Math.round(input.totalSpend))),
        budgetCap: Math.max(0, Math.min(1000000, Math.round(budgetCap))),
        itemCount: Math.max(1, Math.min(100, Math.round(input.itemCount))),
        summary: input.summary?.slice(0, 240),
        createdAtMs: Date.now(),
      };

      setTrips((prev) => [newTrip, ...prev].slice(0, 50));

      if (uid) {
        const path = `users/${uid}/trips/${tripId}`;
        try {
          const payload: Record<string, unknown> = {
            ownerId: uid,
            marketName: newTrip.marketName,
            cityId: newTrip.cityId,
            totalSpend: newTrip.totalSpend,
            budgetCap: newTrip.budgetCap,
            itemCount: newTrip.itemCount,
            createdAt: serverTimestamp(),
          };
          if (newTrip.summary) payload.summary = newTrip.summary;
          await setDoc(doc(db, 'users', uid, 'trips', tripId), payload);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }
      return newTrip;
    },
    [uid, cityId, budgetCap]
  );

  const deleteTrip = useCallback(
    async (tripId: string) => {
      setTrips((prev) => prev.filter((t) => t.id !== tripId));
      if (uid) {
        const path = `users/${uid}/trips/${tripId}`;
        try {
          await deleteDoc(doc(db, 'users', uid, 'trips', tripId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      }
    },
    [uid]
  );

  return {
    savedIds,
    checkedIds,
    customItems,
    quantities,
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
    isMarketPinned,
    togglePinMarket,
    logTrip,
    deleteTrip,
  };
}
