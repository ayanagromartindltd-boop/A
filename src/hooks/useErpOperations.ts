import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  formatAuthDisplayName,
  handleFirestoreError,
} from '../lib/firebase';
import type {
  AlertBroadcast,
  CatalogProductOverride,
  CityId,
  DailyPriceHistoryPoint,
  DealerAccount,
  DealerOrder,
  DealerOrderItem,
  ErpRole,
  OrderStatus,
  PaymentStatus,
  PriceTier,
  ProductOrigin,
  RateCategory,
} from '../types/market';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function slugifyId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function resolvePaymentStatus(totalAmount: number, paidAmount: number): PaymentStatus {
  if (paidAmount >= totalAmount && totalAmount > 0) return 'paid';
  if (paidAmount > 0) return 'partial';
  return 'unpaid';
}

export function useErpOperations(user: User | null, authReady: boolean, role: ErpRole) {
  const [catalogOverrides, setCatalogOverrides] = useState<CatalogProductOverride[]>([]);
  const [publishedHistory, setPublishedHistory] = useState<DailyPriceHistoryPoint[]>([]);
  const [broadcasts, setBroadcasts] = useState<AlertBroadcast[]>([]);
  const [dealers, setDealers] = useState<DealerAccount[]>([]);
  const [orders, setOrders] = useState<DealerOrder[]>([]);
  const [opsLoading, setOpsLoading] = useState(false);
  const [opsError, setOpsError] = useState<string | null>(null);

  const isOperator = role === 'admin' || role === 'price_officer';
  const isAdmin = role === 'admin';

  // Public live catalog overrides (custom & edited/hidden SKUs)
  useEffect(() => {
    const q = query(collection(db, 'catalogProducts'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: CatalogProductOverride[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            product: String(d.product ?? docSnap.id),
            banglaName: String(d.banglaName ?? d.product ?? docSnap.id),
            variety: String(d.variety ?? ''),
            varietyBn: String(d.varietyBn ?? ''),
            category: d.category as RateCategory,
            origin: d.origin === 'imported' ? 'imported' : 'local',
            unit: String(d.unit ?? 'per kg'),
            unitBn: String(d.unitBn ?? 'প্রতি কেজি'),
            unitShort: String(d.unitShort ?? 'kg'),
            unitShortBn: String(d.unitShortBn ?? 'কেজি'),
            basePrice: typeof d.basePrice === 'number' ? d.basePrice : 50,
            stockQty: typeof d.stockQty === 'number' ? d.stockQty : undefined,
            active: d.active !== false,
            isCustom: Boolean(d.isCustom),
            updatedByUid: String(d.updatedByUid ?? ''),
            updatedAtMs: toMillis(d.updatedAt),
          });
        });
        setCatalogOverrides(list);
      },
      () => {
        // Offline or empty collection — baseline catalog stays active
      }
    );
    return () => unsub();
  }, []);

  // Public live daily published price history (up to last 30 days)
  useEffect(() => {
    const q = query(
      collection(db, 'dailyPriceHistory'),
      orderBy('dateKey', 'desc'),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: DailyPriceHistoryPoint[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (typeof d.dateKey === 'string' && d.prices && typeof d.prices === 'object') {
            list.push({
              dateKey: d.dateKey,
              version: typeof d.version === 'number' ? d.version : 1,
              prices: d.prices as Record<string, number>,
              updatedAtMs: toMillis(d.updatedAt),
            });
          }
        });
        setPublishedHistory(list);
      },
      () => {
        // Offline or not yet published
      }
    );
    return () => unsub();
  }, []);

  // Public live price drop alert broadcasts (latest 20)
  useEffect(() => {
    const q = query(
      collection(db, 'alertBroadcasts'),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: AlertBroadcast[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            title: String(d.title ?? ''),
            message: String(d.message ?? ''),
            effectiveDate: String(d.effectiveDate ?? ''),
            droppedCount: typeof d.droppedCount === 'number' ? d.droppedCount : 0,
            droppedItems: Array.isArray(d.droppedItems) ? d.droppedItems : [],
            createdByUid: String(d.createdByUid ?? ''),
            createdByName: String(d.createdByName ?? 'Admin'),
            createdAtMs: toMillis(d.createdAt),
          });
        });
        setBroadcasts(list);
      },
      () => {
        // Ignore offline errors
      }
    );
    return () => unsub();
  }, []);

  // Operator-only dealer accounts & orders ledger
  const refreshLedger = useCallback(async () => {
    if (!authReady || !user || !isOperator) {
      setDealers([]);
      setOrders([]);
      return;
    }
    setOpsLoading(true);
    setOpsError(null);
    try {
      const [dealersSnap, ordersSnap] = await Promise.all([
        getDocs(query(collection(db, 'dealerAccounts'), limit(100))),
        getDocs(query(collection(db, 'dealerOrders'), orderBy('createdAt', 'desc'), limit(100))),
      ]);

      const dealerList: DealerAccount[] = [];
      dealersSnap.forEach((docSnap) => {
        const d = docSnap.data();
        dealerList.push({
          id: docSnap.id,
          name: String(d.name ?? ''),
          phone: String(d.phone ?? ''),
          cityId: (d.cityId ?? 'dhaka') as CityId,
          marketName: String(d.marketName ?? ''),
          tier: (d.tier === 'retail' || d.tier === 'wholesale' || d.tier === 'dealer'
            ? d.tier
            : 'dealer') as PriceTier,
          totalBilled: typeof d.totalBilled === 'number' ? d.totalBilled : 0,
          totalPaid: typeof d.totalPaid === 'number' ? d.totalPaid : 0,
          note: typeof d.note === 'string' ? d.note : undefined,
          updatedAtMs: toMillis(d.updatedAt),
        });
      });
      dealerList.sort((a, b) => a.name.localeCompare(b.name));
      setDealers(dealerList);

      const orderList: DealerOrder[] = [];
      ordersSnap.forEach((docSnap) => {
        const d = docSnap.data();
        orderList.push({
          id: docSnap.id,
          invoiceNo: String(d.invoiceNo ?? docSnap.id),
          dealerId: String(d.dealerId ?? ''),
          dealerName: String(d.dealerName ?? ''),
          dealerPhone: String(d.dealerPhone ?? ''),
          tier: (d.tier === 'retail' || d.tier === 'wholesale' || d.tier === 'dealer'
            ? d.tier
            : 'dealer') as PriceTier,
          items: Array.isArray(d.items) ? (d.items as DealerOrderItem[]) : [],
          subtotal: typeof d.subtotal === 'number' ? d.subtotal : 0,
          discount: typeof d.discount === 'number' ? d.discount : 0,
          totalAmount: typeof d.totalAmount === 'number' ? d.totalAmount : 0,
          paidAmount: typeof d.paidAmount === 'number' ? d.paidAmount : 0,
          paymentStatus: (d.paymentStatus === 'paid' ||
          d.paymentStatus === 'partial' ||
          d.paymentStatus === 'unpaid'
            ? d.paymentStatus
            : 'unpaid') as PaymentStatus,
          status: (d.status === 'pending' ||
          d.status === 'dispatched' ||
          d.status === 'delivered' ||
          d.status === 'cancelled'
            ? d.status
            : 'pending') as OrderStatus,
          note: typeof d.note === 'string' ? d.note : undefined,
          createdByUid: String(d.createdByUid ?? ''),
          createdByName: String(d.createdByName ?? 'Staff'),
          createdAtMs: toMillis(d.createdAt),
          updatedAtMs: toMillis(d.updatedAt),
        });
      });
      setOrders(orderList);
    } catch (error) {
      setOpsError('Could not load dealer ledger right now.');
      try {
        handleFirestoreError(error, OperationType.LIST, 'dealerOrders');
      } catch {
        // Keep UI usable
      }
    } finally {
      setOpsLoading(false);
    }
  }, [authReady, user, isOperator]);

  useEffect(() => {
    void refreshLedger();
  }, [refreshLedger]);

  // ---- 1. Catalog Manager actions ----
  const saveCatalogProduct = useCallback(
    async (input: {
      id?: string;
      product: string;
      banglaName: string;
      variety: string;
      varietyBn: string;
      category: RateCategory;
      origin: ProductOrigin;
      unit: string;
      unitBn: string;
      unitShort: string;
      unitShortBn: string;
      basePrice: number;
      stockQty?: number;
      active: boolean;
      isCustom: boolean;
    }) => {
      if (!user || !isOperator) {
        throw new Error('Only Admin or Price Officer can modify the product catalog.');
      }
      const cleanId = slugifyId(input.id || input.product);
      if (!cleanId) throw new Error('Enter a valid product ID or name.');
      const cleanPrice = Math.max(1, Math.min(50000, Math.round(input.basePrice)));
      const payload: Record<string, unknown> = {
        id: cleanId,
        product: input.product.trim().slice(0, 80),
        banglaName: (input.banglaName.trim() || input.product.trim()).slice(0, 80),
        variety: input.variety.trim().slice(0, 100),
        varietyBn: input.varietyBn.trim().slice(0, 100),
        category: input.category,
        origin: input.origin,
        unit: (input.unit.trim() || 'per kg').slice(0, 40),
        unitBn: (input.unitBn.trim() || 'প্রতি কেজি').slice(0, 40),
        unitShort: (input.unitShort.trim() || 'kg').slice(0, 20),
        unitShortBn: (input.unitShortBn.trim() || 'কেজি').slice(0, 20),
        basePrice: cleanPrice,
        active: input.active,
        isCustom: input.isCustom,
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      };
      if (typeof input.stockQty === 'number' && Number.isFinite(input.stockQty)) {
        payload.stockQty = Math.max(0, Math.min(1000000, Math.round(input.stockQty)));
      }
      try {
        await setDoc(doc(db, 'catalogProducts', cleanId), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `catalogProducts/${cleanId}`);
      }
    },
    [user, isOperator]
  );

  const deleteCatalogProduct = useCallback(
    async (productId: string) => {
      if (!user || !isAdmin) {
        throw new Error('Only Admin can permanently delete catalog overrides.');
      }
      try {
        await deleteDoc(doc(db, 'catalogProducts', productId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `catalogProducts/${productId}`);
      }
    },
    [user, isAdmin]
  );

  // ---- 2. Dealer Accounts & Orders / Invoices actions ----
  const saveDealerAccount = useCallback(
    async (input: {
      id?: string;
      name: string;
      phone: string;
      cityId: CityId;
      marketName: string;
      tier: PriceTier;
      note?: string;
      totalBilled?: number;
      totalPaid?: number;
    }) => {
      if (!user || !isOperator) {
        throw new Error('Only Admin or Price Officer can manage dealers.');
      }
      const id = input.id || `dlr_${slugifyId(input.name) || 'acct'}_${Date.now().toString(36).slice(-4)}`;
      const payload: Record<string, unknown> = {
        id,
        name: input.name.trim().slice(0, 80),
        phone: input.phone.trim().slice(0, 30),
        cityId: input.cityId,
        marketName: input.marketName.trim().slice(0, 80),
        tier: input.tier,
        totalBilled: Math.max(0, Math.round(input.totalBilled ?? 0)),
        totalPaid: Math.max(0, Math.round(input.totalPaid ?? 0)),
        updatedAt: serverTimestamp(),
      };
      const cleanNote = input.note?.trim().slice(0, 200);
      if (cleanNote) payload.note = cleanNote;
      try {
        await setDoc(doc(db, 'dealerAccounts', id), payload, { merge: Boolean(input.id) });
        await refreshLedger();
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `dealerAccounts/${id}`);
        throw error;
      }
    },
    [user, isOperator, refreshLedger]
  );

  const deleteDealerAccount = useCallback(
    async (dealerId: string) => {
      if (!user || !isAdmin) throw new Error('Only Admin can remove dealer accounts.');
      try {
        await deleteDoc(doc(db, 'dealerAccounts', dealerId));
        await refreshLedger();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `dealerAccounts/${dealerId}`);
      }
    },
    [user, isAdmin, refreshLedger]
  );

  const createDealerOrder = useCallback(
    async (input: {
      dealerId: string;
      dealerName: string;
      dealerPhone: string;
      tier: PriceTier;
      items: DealerOrderItem[];
      discount: number;
      paidAmount: number;
      note?: string;
    }) => {
      if (!user || !isOperator) {
        throw new Error('Only Admin or Price Officer can create orders.');
      }
      if (input.items.length === 0) throw new Error('Add at least one product to the order.');
      const subtotal = Math.round(input.items.reduce((sum, it) => sum + it.lineTotal, 0));
      const discount = Math.max(0, Math.min(subtotal, Math.round(input.discount)));
      const totalAmount = Math.max(0, subtotal - discount);
      const paidAmount = Math.max(0, Math.min(totalAmount, Math.round(input.paidAmount)));
      const orderId = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const dateStamp = new Date().toISOString().slice(2, 10).replace(/-/g, '');
      const invoiceNo = `INV-${dateStamp}-${orderId.slice(-4).toUpperCase()}`;

      const payload: Record<string, unknown> = {
        id: orderId,
        invoiceNo,
        dealerId: input.dealerId,
        dealerName: input.dealerName.trim().slice(0, 80),
        dealerPhone: input.dealerPhone.trim().slice(0, 30),
        tier: input.tier,
        items: input.items.slice(0, 60),
        subtotal,
        discount,
        totalAmount,
        paidAmount,
        paymentStatus: resolvePaymentStatus(totalAmount, paidAmount),
        status: 'pending' as OrderStatus,
        createdByUid: user.uid,
        createdByName: formatAuthDisplayName(user.displayName || user.email?.split('@')[0]),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const cleanNote = input.note?.trim().slice(0, 240);
      if (cleanNote) payload.note = cleanNote;

      const batch = writeBatch(db);
      batch.set(doc(db, 'dealerOrders', orderId), payload);
      if (dealers.some((d) => d.id === input.dealerId)) {
        batch.update(doc(db, 'dealerAccounts', input.dealerId), {
          totalBilled: increment(totalAmount),
          totalPaid: increment(paidAmount),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        await refreshLedger();
        return invoiceNo;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `dealerOrders/${orderId}`);
        throw error;
      }
    },
    [user, isOperator, dealers, refreshLedger]
  );

  const recordOrderPayment = useCallback(
    async (order: DealerOrder, additionalPayment: number) => {
      if (!user || !isOperator) throw new Error('Only Admin or Price Officer can record payments.');
      const delta = Math.max(0, Math.round(additionalPayment));
      if (delta <= 0) return;
      const nextPaid = Math.min(order.totalAmount, order.paidAmount + delta);
      const actualAdded = nextPaid - order.paidAmount;
      if (actualAdded <= 0) return;

      const batch = writeBatch(db);
      batch.update(doc(db, 'dealerOrders', order.id), {
        paidAmount: nextPaid,
        paymentStatus: resolvePaymentStatus(order.totalAmount, nextPaid),
        updatedAt: serverTimestamp(),
      });
      if (dealers.some((d) => d.id === order.dealerId)) {
        batch.update(doc(db, 'dealerAccounts', order.dealerId), {
          totalPaid: increment(actualAdded),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        await refreshLedger();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `dealerOrders/${order.id}`);
      }
    },
    [user, isOperator, dealers, refreshLedger]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      if (!user || !isOperator) throw new Error('Only Admin or Price Officer can update order status.');
      try {
        await updateDoc(doc(db, 'dealerOrders', orderId), {
          status,
          updatedAt: serverTimestamp(),
        });
        await refreshLedger();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `dealerOrders/${orderId}`);
      }
    },
    [user, isOperator, refreshLedger]
  );

  const deleteDealerOrder = useCallback(
    async (orderId: string) => {
      if (!user || !isAdmin) throw new Error('Only Admin can delete orders.');
      try {
        await deleteDoc(doc(db, 'dealerOrders', orderId));
        await refreshLedger();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `dealerOrders/${orderId}`);
      }
    },
    [user, isAdmin, refreshLedger]
  );

  // ---- 3. Alert Broadcasts actions ----
  const publishAlertBroadcast = useCallback(
    async (input: {
      title: string;
      message: string;
      effectiveDate: string;
      droppedItems: AlertBroadcast['droppedItems'];
    }) => {
      if (!user || !isOperator) {
        throw new Error('Only Admin or Price Officer can publish price alerts.');
      }
      const alertId = `alt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const trimmedDrops = input.droppedItems.slice(0, 40);
      try {
        await setDoc(doc(db, 'alertBroadcasts', alertId), {
          id: alertId,
          title: input.title.trim().slice(0, 100),
          message: input.message.trim().slice(0, 500),
          effectiveDate: input.effectiveDate,
          droppedCount: trimmedDrops.length,
          droppedItems: trimmedDrops,
          createdByUid: user.uid,
          createdByName: formatAuthDisplayName(user.displayName || user.email?.split('@')[0]),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `alertBroadcasts/${alertId}`);
      }
    },
    [user, isOperator]
  );

  const deleteAlertBroadcast = useCallback(
    async (alertId: string) => {
      if (!user || !isAdmin) throw new Error('Only Admin can delete alerts.');
      try {
        await deleteDoc(doc(db, 'alertBroadcasts', alertId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `alertBroadcasts/${alertId}`);
      }
    },
    [user, isAdmin]
  );

  return {
    catalogOverrides,
    publishedHistory,
    broadcasts,
    dealers,
    orders,
    opsLoading,
    opsError,
    refreshLedger,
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
  };
}
