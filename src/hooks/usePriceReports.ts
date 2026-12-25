import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  formatAuthDisplayName,
  handleFirestoreError,
} from '../lib/firebase';
import type { CityId, PriceReport } from '../types/market';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function usePriceReports(user: User | null, authReady: boolean) {
  const [reports, setReports] = useState<PriceReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmedIds, setConfirmedIds] = useState<Record<string, boolean>>({});
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [reportsError, setReportsError] = useState<string | null>(null);

  useEffect(() => {
    const path = 'priceReports';
    const q = query(
      collection(db, path),
      where('status', '==', 'active'),
      limit(80)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: PriceReport[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (
            typeof data.price === 'number' &&
            typeof data.productId === 'string' &&
            typeof data.cityId === 'string' &&
            typeof data.marketId === 'string'
          ) {
            list.push({
              id: docSnap.id,
              authorUid: String(data.authorUid ?? ''),
              authorName: String(data.authorName ?? 'Shopper'),
              cityId: data.cityId as CityId,
              marketId: data.marketId,
              marketName: String(data.marketName ?? ''),
              productId: data.productId,
              price: data.price,
              note: typeof data.note === 'string' ? data.note : undefined,
              confirmCount: typeof data.confirmCount === 'number' ? data.confirmCount : 1,
              flagCount: typeof data.flagCount === 'number' ? data.flagCount : 0,
              status: data.status === 'archived' ? 'archived' : 'active',
              createdAtMs: toMillis(data.createdAt),
              updatedAtMs: toMillis(data.updatedAt),
            });
          }
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setReports(list);
        setLoading(false);
        setReportsError(null);
      },
      (error) => {
        setLoading(false);
        setReportsError(error.message);
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Keep UI resilient while logging structured context
        }
      }
    );

    return unsubscribe;
  }, []);

  // Reset and hydrate confirmation/flag markers for signed-in user on visible reports
  const uid = user?.uid;

  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      setConfirmedIds({});
      setFlaggedIds({});
      return;
    }

    const candidates = reports.filter((r) => r.authorUid !== uid).slice(0, 40);
    if (candidates.length === 0) return;

    let cancelled = false;
    async function hydrateMarkers() {
      const nextConfirmed: Record<string, boolean> = {};
      const nextFlagged: Record<string, boolean> = {};
      await Promise.all(
        candidates.map(async (r) => {
          try {
            const [cSnap, fSnap] = await Promise.all([
              getDoc(doc(db, 'priceReports', r.id, 'confirmations', uid!)),
              getDoc(doc(db, 'priceReports', r.id, 'flags', uid!)),
            ]);
            nextConfirmed[r.id] = cSnap.exists();
            nextFlagged[r.id] = fSnap.exists();
          } catch {
            // Soft ignore individual marker check failures
          }
        })
      );
      if (!cancelled) {
        setConfirmedIds((prev) => ({ ...prev, ...nextConfirmed }));
        setFlaggedIds((prev) => ({ ...prev, ...nextFlagged }));
      }
    }

    void hydrateMarkers();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, reports]);

  const checkReportConfirmed = useCallback(
    async (reportId: string): Promise<boolean> => {
      if (!authReady || !uid) return false;
      if (reportId in confirmedIds) return confirmedIds[reportId];
      const path = `priceReports/${reportId}/confirmations/${uid}`;
      try {
        const snap = await getDoc(doc(db, 'priceReports', reportId, 'confirmations', uid));
        const exists = snap.exists();
        setConfirmedIds((prev) => ({ ...prev, [reportId]: exists }));
        return exists;
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch {
          // Ignore lookup failures softly
        }
        return false;
      }
    },
    [authReady, uid, confirmedIds]
  );

  const submitReport = useCallback(
    async (input: {
      cityId: CityId;
      marketId: string;
      marketName: string;
      productId: string;
      price: number;
      note?: string;
    }) => {
      if (!user) throw new Error('Please sign in with Google to submit a price report.');
      const cleanPrice = Math.round(Number(input.price));
      if (!Number.isFinite(cleanPrice) || cleanPrice < 1 || cleanPrice > 50000) {
        throw new Error('Price must be between ৳1 and ৳50,000.');
      }

      const reportId = makeDocId('pr');
      const path = `priceReports/${reportId}`;
      const cleanNote = input.note?.trim().slice(0, 200);
      const payload: Record<string, unknown> = {
        authorUid: user.uid,
        authorName: formatAuthDisplayName(user.displayName),
        cityId: input.cityId,
        marketId: input.marketId.slice(0, 64),
        marketName: input.marketName.trim().slice(0, 80),
        productId: input.productId.slice(0, 64),
        price: cleanPrice,
        confirmCount: 1,
        flagCount: 0,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanNote) {
        payload.note = cleanNote;
      }

      try {
        await setDoc(doc(db, 'priceReports', reportId), payload);
        return reportId;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const toggleConfirm = useCallback(
    async (report: PriceReport): Promise<boolean> => {
      if (!user) throw new Error('Sign in with Google to confirm price reports.');
      if (report.authorUid === user.uid) {
        throw new Error('You cannot confirm your own report.');
      }

      const reportRef = doc(db, 'priceReports', report.id);
      const confirmRef = doc(db, 'priceReports', report.id, 'confirmations', user.uid);
      const path = `priceReports/${report.id}`;

      const alreadyConfirmed = await checkReportConfirmed(report.id);
      const batch = writeBatch(db);

      try {
        if (alreadyConfirmed) {
          batch.delete(confirmRef);
          batch.update(reportRef, {
            confirmCount: Math.max(0, report.confirmCount - 1),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          setConfirmedIds((prev) => ({ ...prev, [report.id]: false }));
          return false;
        } else {
          batch.set(confirmRef, {
            userId: user.uid,
            reportId: report.id,
            createdAt: serverTimestamp(),
          });
          batch.update(reportRef, {
            confirmCount: report.confirmCount + 1,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          setConfirmedIds((prev) => ({ ...prev, [report.id]: true }));
          return true;
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [user, checkReportConfirmed]
  );

  const flagReport = useCallback(
    async (report: PriceReport): Promise<boolean> => {
      if (!user) throw new Error('Sign in with Google to flag suspicious reports.');
      if (report.authorUid === user.uid) {
        throw new Error('You cannot flag your own report.');
      }
      if (flaggedIds[report.id]) return false;

      const flagRef = doc(db, 'priceReports', report.id, 'flags', user.uid);
      const reportRef = doc(db, 'priceReports', report.id);
      const path = `priceReports/${report.id}/flags/${user.uid}`;

      try {
        const existingFlag = await getDoc(flagRef);
        if (existingFlag.exists()) {
          setFlaggedIds((prev) => ({ ...prev, [report.id]: true }));
          return false;
        }
        const nextFlagCount = (report.flagCount ?? 0) + 1;
        const nextStatus = nextFlagCount >= 3 ? 'archived' : 'active';

        const batch = writeBatch(db);
        batch.set(flagRef, {
          userId: user.uid,
          reportId: report.id,
          createdAt: serverTimestamp(),
        });
        batch.update(reportRef, {
          flagCount: nextFlagCount,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setFlaggedIds((prev) => ({ ...prev, [report.id]: true }));
        return true;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [user, flaggedIds]
  );

  const deleteReport = useCallback(
    async (reportId: string) => {
      if (!user) return;
      const path = `priceReports/${reportId}`;
      try {
        await deleteDoc(doc(db, 'priceReports', reportId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  return {
    reports,
    loading,
    reportsError,
    confirmedIds,
    flaggedIds,
    checkReportConfirmed,
    submitReport,
    toggleConfirm,
    flagReport,
    deleteReport,
  };
}
