# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Core Data Invariants

1. **Tenant Isolation & Master Gate:** Every sub-collection document under `tenants/{tenantId}/...` MUST reference an existing parent `tenants/{tenantId}` document and mirror its `ownerUid` and `tenantId`. Revoking staff membership under `tenants/{tenantId}/members/{uid}` immediately strips sub-collection access.
2. **PII & Secret Isolation:** Public storefront config lives in `tenants/{tenantId}` (strictly zero API keys, merchant secrets, or owner phone/email). Owner PII and payment/courier/CAPI/fraud API secrets live exclusively in `tenants/{tenantId}/private/secrets` (readable/writable only by Tenant Owner or Super Admin). Customer orders, incomplete checkouts, and customer directory documents are strictly unreadable by unauthenticated visitors or rival tenants.
3. **Subscription & Feature Lock Integrity:** During tenant creation, `grantedFeatures`, `revokedFeatures`, `unlockedThemeIds`, and `unlockedBlockIds` must start empty, `subscriptionStatus` must be `'TRIAL'`, and `packageId` must reference an existing package. During tenant updates, owners can NEVER modify `packageId`, `grantedFeatures`, `revokedFeatures`, `unlockedThemeIds`, `unlockedBlockIds`, `subscriptionStatus`, or `domainVerified`; only verified Super Admins may mutate those entitlements.
4. **Public Checkout Integrity:** Unauthenticated storefront buyers can only create `orders` or `incompleteOrders` against an active existing `tenants/{tenantId}` with `orderStatus == 'PENDING'`, `paymentStatus in ['UNPAID', 'PARTIAL_ADVANCE']`, `isRead == false`, `items.size() in 1..30`, and server `request.time` timestamps.
5. **Terminal State Locking:** `subscriptionRequests` in `APPROVED` or `REJECTED` state cannot be altered; `orders` in `CANCELLED` or `RETURN` terminal states cannot be altered by store staff.
6. **Zero-Trust List Queries (O(1) Cost Guard):** Every `allow list` rule evaluates `resource.data` directly (`ownerUid == request.auth.uid`, `staffUids`, or `isBootstrappedAdmin()`) with zero `get()` or `exists()` calls inside `allow list`.
7. **Verified Identity & Strict Field Bounds:** Every authenticated write requires `request.auth.token.email_verified == true`. Every string enforces `.size()`, every array enforces `.size() <= MAX`, and every document write enforces `.keys().hasAll(...)` & `.keys().hasOnly(...)` plus `affectedKeys().hasOnly(...)` on updates.

---

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Target Path | Attack Vector | Expected Rule Outcome |
|---|---|---|---|
| 1 | `/tenants/{tenantId}` (`create`) | **Privilege Escalation on Signup:** Attacker sets `grantedFeatures: ["live_fraud_checker", "meta_pixel_isolate"]` or `subscriptionStatus: "ACTIVE"` on self-signup. | `PERMISSION_DENIED` |
| 2 | `/tenants/{tenantId}` (`update`) | **Entitlement Bypass:** Store owner updates `packageId: "enterprise"` or appends to `unlockedThemeIds` directly via Firestore client SDK. | `PERMISSION_DENIED` |
| 3 | `/tenants/{tenantId}` (`update`) | **Shadow Ghost Field Injection:** Store owner adds undocumented field `isUnlimited: true` alongside valid `name`. | `PERMISSION_DENIED` |
| 4 | `/tenants/{tenantId}/private/secrets` (`read`) | **Unauthenticated / Rival Secret Leak:** Customer or rival merchant reads `tenants/{tenantId}/private/secrets` containing bKash/CAPI keys. | `PERMISSION_DENIED` |
| 5 | `/tenants/{tenantId}/orders/{orderId}` (`create`) | **Checkout Status Spoofing:** Unauthenticated buyer submits `orderStatus: "DELIVERED"` and `paymentStatus: "PAID"` on create. | `PERMISSION_DENIED` |
| 6 | `/tenants/{tenantId}/orders/{orderId}` (`create`) | **Orphan / Cross-Tenant Poisoning:** Buyer creates an order under `tenantA` with `ownerUid` set to attacker UID or non-existent `tenantId`. | `PERMISSION_DENIED` |
| 7 | `/tenants/{tenantId}/orders/{orderId}` (`list`) | **Blanket Customer PII Scraping:** Rival signed-in merchant issues unscoped `getDocs(collection(db, 'tenants/tenantA/orders'))` without matching `ownerUid`. | `PERMISSION_DENIED` |
| 8 | `/tenants/{tenantId}/orders/{orderId}` (`create`) | **Denial-of-Wallet String Overflow:** Attacker supplies a 5KB `orderId` or 1MB `note` string to exhaust storage/compute. | `PERMISSION_DENIED` |
| 9 | `/admins/{uid}` (`create`) | **Self-Admin Promotion:** Authenticated non-admin user attempts to create `/admins/{myUid}` with `role: "SUPER_ADMIN"`. | `PERMISSION_DENIED` |
| 10 | `/subscriptionRequests/{reqId}` (`update`) | **Terminal State & Self-Approval Bypass:** Store owner updates their own `PENDING_REVIEW` TrxID request to `status: "APPROVED"`, or alters an already `APPROVED` request. | `PERMISSION_DENIED` |
| 11 | `/packages/{pkgId}` (`update`) | **Email Spoofing (`email_verified: false`):** Token presents admin email with `email_verified == false` attempting to edit pricing packages. | `PERMISSION_DENIED` |
| 12 | `/tenants/{tenantId}/products/{prodId}` (`update`) | **Immortal Field Tampering:** Staff mutates `ownerUid` or `createdAt` during a product stock update, or uses client clock timestamp instead of `request.time`. | `PERMISSION_DENIED` |
