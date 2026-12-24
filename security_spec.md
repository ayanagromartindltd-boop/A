# Market Rates — Security Specification

## 1. Data Invariants
1. No PII (email, phone, physical address) is ever written to public `/priceReports` documents or private shopper docs.
2. Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) can submit a price report or confirm another shopper's report.
3. Every `priceReport` document must have `authorUid == request.auth.uid`, positive numeric `price` (`1 <= price <= 50000`), bounded `cityId` enum, `confirmCount == 1` on create, `status == 'active'` on create, and server-enforced `createdAt == request.time` & `updatedAt == request.time`.
4. Confirming/unconfirming a report requires an atomic batched write between `/priceReports/{reportId}/confirmations/{uid}` and `/priceReports/{reportId}` (`confirmCount` moves by exactly `+1` or `-1` verified with `getAfter`).
5. Private collections (`/users/{userId}/preferences/shopper` and `/users/{userId}/trips/{tripId}`) are strictly owner-only for `get`, `list`, `create`, `update`, `delete`.
6. Every document ID validated with `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. Adversarial Payloads ("Dirty Dozen") Rejected with `PERMISSION_DENIED`
1. Unauthenticated create on `/priceReports/{id}`.
2. Spoofed `authorUid` mismatching `request.auth.uid` on `/priceReports/{id}`.
3. Shadow/ghost field (`isVerified: true`) injected on `/priceReports/{id}`.
4. Negative or absurd `price: -50` or `price: 999999` on `/priceReports/{id}`.
5. Fake client `createdAt` timestamp not equal to `request.time`.
6. Direct `confirmCount` inflation (`+99`) without confirmation doc batch.
7. Duplicate confirmation doc creation or creating confirmation for another `userId`.
8. Non-owner reading `/users/{otherUid}/preferences/shopper`.
9. Non-owner listing `/users/{otherUid}/trips` without matching `ownerId`.
10. Injecting oversized string (`> 200` chars) in `note` or `> 240` chars in `summary`.
11. Injecting invalid `cityId: "mars"` outside the 8 Bangladesh city allowlist.
12. Over-sized array (`savedIds.size() > 60`) on `/users/{uid}/preferences/shopper`.

## 3. Verification Note
Please review and further harden `firestore.rules` before launching broadly, especially if adding moderation roles or higher-volume community reporting.
