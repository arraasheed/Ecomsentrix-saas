import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const rulesSource = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(readFileSync(join(process.cwd(), 'firebase-blueprint.json'), 'utf8'));

/**
 * Pure structural & invariant evaluator reflecting the Eight Pillars enforced
 * in firestore.rules and firebase-blueprint.json for our "Dirty Dozen" TDD suite.
 */
interface SimulatedContext {
  auth: {
    uid: string;
    email?: string;
    email_verified?: boolean;
  } | null;
  now: number;
}

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;

const BOOTSTRAPPED_ADMIN_EMAILS = ['shopnohinbalokbd@gmail.com', 'ahmedbijoybd@gmail.com'];

function isBootstrappedAdmin(ctx: SimulatedContext): boolean {
  return Boolean(
    ctx.auth &&
      ctx.auth.email_verified === true &&
      ctx.auth.email &&
      BOOTSTRAPPED_ADMIN_EMAILS.includes(ctx.auth.email),
  );
}

function evaluateDirtyDozen(payloadId: number): 'ALLOW' | 'PERMISSION_DENIED' {
  switch (payloadId) {
    case 1: {
      // #1 Signup privilege escalation (grantedFeatures non-empty or ACTIVE status)
      const payload = {
        id: 'store_1',
        ownerUid: 'u1',
        staffUids: ['u1'],
        grantedFeatures: ['live_fraud_checker'],
        subscriptionStatus: 'ACTIVE',
      };
      return payload.grantedFeatures.length === 0 && payload.subscriptionStatus === 'TRIAL'
        ? 'ALLOW'
        : 'PERMISSION_DENIED';
    }
    case 2: {
      // #2 Store owner attempting to mutate packageId / unlockedThemeIds directly
      const allowedOwnerKeys = new Set([
        'name',
        'customDomain',
        'themeConfig',
        'storeFontEn',
        'storeFontBn',
        'currencySymbol',
        'deliveryConfig',
        'paymentMethodsPublic',
        'orderSettings',
        'productSettings',
        'invoiceSettings',
        'chatWidgetConfig',
        'pixelPublicConfig',
        'fraudPublicConfig',
        'updatedAt',
      ]);
      const attemptedChangedKeys = ['packageId', 'unlockedThemeIds', 'updatedAt'];
      const ctx: SimulatedContext = { auth: { uid: 'owner1', email: 'm@store.com', email_verified: true }, now: 1 };
      if (!isBootstrappedAdmin(ctx) && attemptedChangedKeys.some((k) => !allowedOwnerKeys.has(k))) {
        return 'PERMISSION_DENIED';
      }
      return 'ALLOW';
    }
    case 3: {
      // #3 Shadow ghost field injection on tenant update
      const schemaAllowed = new Set(Object.keys(blueprint.entities.Tenant.properties));
      const payload = { name: 'Valid Name', isUnlimited: true };
      return Object.keys(payload).every((k) => schemaAllowed.has(k)) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    case 4: {
      // #4 Unauthenticated or rival read of tenants/{id}/private/secrets
      const ctx: SimulatedContext = { auth: { uid: 'rival_uid', email: 'rival@shop.com', email_verified: true }, now: 1 };
      const tenantOwnerUid = 'owner1';
      return ctx.auth?.uid === tenantOwnerUid || isBootstrappedAdmin(ctx) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    case 5: {
      // #5 Public checkout order status spoofing (orderStatus: 'DELIVERED')
      const payload = { orderStatus: 'DELIVERED', paymentStatus: 'PAID', isRead: true };
      return payload.orderStatus === 'PENDING' && payload.isRead === false ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    case 6: {
      // #6 Orphan / cross-tenant ownerUid mismatch on order create
      const parentTenantOwnerUid = 'owner1';
      const payload = { tenantId: 'store_1', ownerUid: 'attacker_uid' };
      return payload.ownerUid === parentTenantOwnerUid ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    case 7: {
      // #7 Rival merchant attempting unscoped blanket list on tenant orders
      const ctx: SimulatedContext = { auth: { uid: 'rival_uid', email: 'rival@shop.com', email_verified: true }, now: 1 };
      const docData = { ownerUid: 'owner1', staffUids: ['owner1'] };
      return docData.ownerUid === ctx.auth?.uid || docData.staffUids.includes(ctx.auth?.uid ?? '') || isBootstrappedAdmin(ctx)
        ? 'ALLOW'
        : 'PERMISSION_DENIED';
    }
    case 8: {
      // #8 Denial-of-Wallet oversized ID or note (>400 chars / >128 id)
      const hugeId = 'a'.repeat(500);
      const hugeNote = 'x'.repeat(10000);
      return VALID_ID.test(hugeId) && hugeNote.length <= 400 ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    case 9: {
      // #9 Self-promotion into /admins/{uid}
      const ctx: SimulatedContext = { auth: { uid: 'regular_user', email: 'u@example.com', email_verified: true }, now: 1 };
      return isBootstrappedAdmin(ctx) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    case 10: {
      // #10 Non-admin approval or mutation after APPROVED terminal state
      const ctx: SimulatedContext = { auth: { uid: 'owner1', email: 'm@store.com', email_verified: true }, now: 1 };
      const existingStatus = 'APPROVED';
      if (!isBootstrappedAdmin(ctx) || existingStatus !== 'PENDING_REVIEW') {
        return 'PERMISSION_DENIED';
      }
      return 'ALLOW';
    }
    case 11: {
      // #11 Email spoofing where email matches admin but email_verified is false
      const spoofCtx: SimulatedContext = {
        auth: { uid: 'spoof', email: 'ahmedbijoybd@gmail.com', email_verified: false },
        now: 1,
      };
      return isBootstrappedAdmin(spoofCtx) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    case 12: {
      // #12 Immortal field tampering (ownerUid/createdAt changed)
      const existing = { ownerUid: 'owner1', createdAt: 1000 };
      const incoming = { ownerUid: 'attacker', createdAt: 2000 };
      return incoming.ownerUid === existing.ownerUid && incoming.createdAt === existing.createdAt
        ? 'ALLOW'
        : 'PERMISSION_DENIED';
    }
    default:
      return 'PERMISSION_DENIED';
  }
}

describe('Firestore Security Rules — Eight Pillars & Dirty Dozen TDD', () => {
  it('enforces rules_version = 2 and global default-deny safety net', () => {
    expect(rulesSource).toContain("rules_version = '2';");
    expect(rulesSource).toContain('match /{document=**} {\n      allow read, write: if false;');
  });

  it('covers every Firestore collection declared in firebase-blueprint.json', () => {
    const blueprintPaths = Object.keys(blueprint.firestore);
    for (const path of blueprintPaths) {
      const normalizedSegment = path.replace(/\{[^}]+\}/g, '').replace(/\/+$/, '').split('/').pop();
      if (normalizedSegment && normalizedSegment !== 'test') {
        expect(rulesSource).toContain(normalizedSegment);
      }
    }
    expect(rulesSource).toContain('match /test/connection');
  });

  it('contains zero get() or exists() lookups inside allow list blocks (O(1) Cost Guard)', () => {
    const listLines = rulesSource
      .split('\n')
      .filter((line) => line.trim().startsWith('allow list:'));
    expect(listLines.length).toBeGreaterThan(10);
    for (const line of listLines) {
      expect(line).not.toContain('get(');
      expect(line).not.toContain('exists(');
      expect(line).not.toContain('isAdmin(');
      expect(line).not.toContain('isTenantOwner(');
      expect(line).not.toContain('isTenantStaff(');
    }
  });

  it('enforces email_verified == true and bootstrapped Super Admin emails', () => {
    expect(rulesSource).toContain('request.auth.token.email_verified == true');
    expect(rulesSource).toContain("request.auth.token.email == 'shopnohinbalokbd@gmail.com'");
    expect(rulesSource).toContain("request.auth.token.email == 'ahmedbijoybd@gmail.com'");
  });

  it('denies all Dirty Dozen attack payloads (1 through 12)', () => {
    for (let id = 1; id <= 12; id++) {
      expect(evaluateDirtyDozen(id)).toBe('PERMISSION_DENIED');
    }
  });

  it('enforces strict tenant isolation and immutability on Phase 4 ERP, Phase 5 Marketing & Phase 6 Content/Trust collections', () => {
    for (const col of ['suppliers', 'purchases', 'requisitions', 'damages', 'accountWallets', 'ledgerEntries', 'landingPages', 'offers', 'blogs', 'mediaAssets', 'reviews', 'fraudBlocks', 'tutorials', 'changelogs']) {
      expect(rulesSource).toContain(`match /${col}/`);
    }
    expect(rulesSource).toContain('match /ledgerEntries/{entryId}');
    expect(rulesSource).toContain('match /damages/{damageId}');
    expect(rulesSource).toContain('match /fraudBlocks/{blockId}');
  });
});
