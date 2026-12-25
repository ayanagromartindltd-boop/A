import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  formatAuthDisplayName,
  handleFirestoreError,
} from '../lib/firebase';
import type {
  DailyPriceSheetRecord,
  ErpRole,
  ErpRoleRecord,
  PublishedPriceSheet,
  PublishedProductPrice,
} from '../types/market';

const PRIMARY_OWNER_EMAIL = 'ayanagromartindltd@gmail.com';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

export function useErpPriceSheets(user: User | null, authReady: boolean) {
  const [publishedSheet, setPublishedSheet] = useState<PublishedPriceSheet | null>(null);
  const [role, setRole] = useState<ErpRole>('shopper');
  const [history, setHistory] = useState<DailyPriceSheetRecord[]>([]);
  const [teamRoles, setTeamRoles] = useState<ErpRoleRecord[]>([]);
  const [erpLoading, setErpLoading] = useState(false);
  const [erpError, setErpError] = useState<string | null>(null);

  // Live public subscription to official published daily price sheet
  useEffect(() => {
    const ref = doc(db, 'publishedPrices', 'current');
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setPublishedSheet(null);
          return;
        }
        const d = snap.data();
        if (d.prices && typeof d.prices === 'object') {
          setPublishedSheet({
            version: typeof d.version === 'number' ? d.version : 1,
            effectiveDate: typeof d.effectiveDate === 'string' ? d.effectiveDate : '',
            note: typeof d.note === 'string' ? d.note : undefined,
            prices: d.prices as Record<string, PublishedProductPrice>,
            publishedByUid: String(d.publishedByUid ?? ''),
            publishedByName: String(d.publishedByName ?? 'Admin'),
            changedCount: typeof d.changedCount === 'number' ? d.changedCount : 0,
            updatedAtMs: toMillis(d.updatedAt),
          });
        }
      },
      () => {
        // Offline or not yet published — gracefully fall back to baseline rates
      }
    );
    return () => unsub();
  }, []);

  // Resolve authenticated user's ERP role
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setRole('shopper');
      setHistory([]);
      setTeamRoles([]);
      return;
    }

    let cancelled = false;
    async function checkRole() {
      if (
        user!.emailVerified &&
        user!.email?.toLowerCase() === PRIMARY_OWNER_EMAIL
      ) {
        if (!cancelled) setRole('admin');
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'erpRoles', user!.uid));
        if (cancelled) return;
        if (snap.exists()) {
          const r = snap.data().role;
          if (r === 'admin' || r === 'price_officer') {
            setRole(r);
            return;
          }
        }
        setRole('shopper');
      } catch {
        if (!cancelled) setRole('shopper');
      }
    }

    void checkRole();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Load version history and (for admin) team role list
  const refreshErpLogs = useCallback(async () => {
    if (!user || (role !== 'admin' && role !== 'price_officer')) {
      setHistory([]);
      setTeamRoles([]);
      return;
    }
    setErpLoading(true);
    setErpError(null);
    try {
      const sheetsQuery = query(
        collection(db, 'dailyPriceSheets'),
        orderBy('publishedAt', 'desc'),
        limit(25)
      );
      const sheetsSnap = await getDocs(sheetsQuery);
      const items: DailyPriceSheetRecord[] = [];
      sheetsSnap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: docSnap.id,
          version: typeof d.version === 'number' ? d.version : 1,
          effectiveDate: typeof d.effectiveDate === 'string' ? d.effectiveDate : '',
          action: d.action === 'rollback' ? 'rollback' : 'publish',
          note: typeof d.note === 'string' ? d.note : undefined,
          prices: (d.prices ?? {}) as Record<string, PublishedProductPrice>,
          publishedByUid: String(d.publishedByUid ?? ''),
          publishedByName: String(d.publishedByName ?? 'Admin'),
          changedCount: typeof d.changedCount === 'number' ? d.changedCount : 0,
          publishedAtMs: toMillis(d.publishedAt),
        });
      });
      setHistory(items);

      if (role === 'admin') {
        const rolesSnap = await getDocs(collection(db, 'erpRoles'));
        const list: ErpRoleRecord[] = [];
        rolesSnap.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.role === 'admin' || d.role === 'price_officer') {
            list.push({
              uid: docSnap.id,
              label: String(d.label ?? docSnap.id),
              role: d.role,
              assignedBy: String(d.assignedBy ?? 'Admin'),
              updatedAtMs: toMillis(d.updatedAt),
            });
          }
        });
        setTeamRoles(list);
      }
    } catch (error) {
      setErpError('Could not load ERP history right now.');
      try {
        handleFirestoreError(error, OperationType.LIST, 'dailyPriceSheets');
      } catch {
        // Keep UI usable
      }
    } finally {
      setErpLoading(false);
    }
  }, [user, role]);

  useEffect(() => {
    void refreshErpLogs();
  }, [refreshErpLogs]);

  const publishDailySheet = useCallback(
    async (input: {
      effectiveDate: string;
      prices: Record<string, PublishedProductPrice>;
      changedCount: number;
      note?: string;
      action?: 'publish' | 'rollback';
    }) => {
      if (!user) throw new Error('Sign in required.');
      if (role !== 'admin' && role !== 'price_officer') {
        throw new Error('Only Admin or Price Officer accounts can publish official daily prices.');
      }

      const nextVersion = (publishedSheet?.version ?? 0) + 1;
      const authorName = formatAuthDisplayName(user.displayName || user.email?.split('@')[0]);
      const sheetId = `sheet_v${nextVersion}_${Date.now().toString(36)}`;
      const cleanNote = input.note?.trim().slice(0, 240);

      const batch = writeBatch(db);
      const currentPayload: Record<string, unknown> = {
        version: nextVersion,
        effectiveDate: input.effectiveDate,
        prices: input.prices,
        publishedByUid: user.uid,
        publishedByName: authorName,
        changedCount: Math.max(0, Math.min(200, Math.round(input.changedCount))),
        updatedAt: serverTimestamp(),
      };
      if (cleanNote) currentPayload.note = cleanNote;

      const auditPayload: Record<string, unknown> = {
        version: nextVersion,
        effectiveDate: input.effectiveDate,
        action: input.action ?? 'publish',
        prices: input.prices,
        publishedByUid: user.uid,
        publishedByName: authorName,
        changedCount: Math.max(0, Math.min(200, Math.round(input.changedCount))),
        publishedAt: serverTimestamp(),
      };
      if (cleanNote) auditPayload.note = cleanNote;

      const historyPrices: Record<string, number> = {};
      for (const [sku, tier] of Object.entries(input.prices)) {
        if (typeof tier.retail === 'number' && Number.isFinite(tier.retail) && tier.retail >= 1) {
          historyPrices[sku] = Math.round(tier.retail);
        }
      }

      batch.set(doc(db, 'publishedPrices', 'current'), currentPayload);
      batch.set(doc(db, 'dailyPriceSheets', sheetId), auditPayload);
      if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.effectiveDate) && Object.keys(historyPrices).length > 0) {
        batch.set(doc(db, 'dailyPriceHistory', input.effectiveDate), {
          dateKey: input.effectiveDate,
          version: nextVersion,
          prices: historyPrices,
          publishedByUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        await refreshErpLogs();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'publishedPrices/current');
      }
    },
    [user, role, publishedSheet?.version, refreshErpLogs]
  );

  const assignRole = useCallback(
    async (targetUid: string, label: string, targetRole: 'admin' | 'price_officer') => {
      if (!user || role !== 'admin') {
        throw new Error('Only Admin can manage staff roles.');
      }
      const cleanUid = targetUid.trim();
      const cleanLabel = label.trim().slice(0, 80);
      if (!/^[a-zA-Z0-9_-]{4,128}$/.test(cleanUid)) {
        throw new Error('Enter a valid Firebase User UID.');
      }
      if (!cleanLabel) {
        throw new Error('Enter a staff name or label.');
      }
      const path = `erpRoles/${cleanUid}`;
      try {
        await setDoc(doc(db, 'erpRoles', cleanUid), {
          uid: cleanUid,
          label: cleanLabel,
          role: targetRole,
          assignedBy: formatAuthDisplayName(user.displayName || user.email?.split('@')[0]),
          updatedAt: serverTimestamp(),
        });
        await refreshErpLogs();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [user, role, refreshErpLogs]
  );

  const removeRole = useCallback(
    async (targetUid: string) => {
      if (!user || role !== 'admin') {
        throw new Error('Only Admin can remove staff roles.');
      }
      const path = `erpRoles/${targetUid}`;
      try {
        await deleteDoc(doc(db, 'erpRoles', targetUid));
        await refreshErpLogs();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, role, refreshErpLogs]
  );

  return {
    publishedSheet,
    role,
    history,
    teamRoles,
    erpLoading,
    erpError,
    publishDailySheet,
    refreshErpLogs,
    assignRole,
    removeRole,
  };
}
