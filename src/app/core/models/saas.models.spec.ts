import { describe, expect, it } from 'vitest';
import { normalizeBdPhone, resolveEffectiveFeatureKeys } from './saas.models';

describe('Multi-tenant feature entitlements & BD phone normalization', () => {
  it('merges package features + custom grants - custom revokes cleanly', () => {
    const effective = resolveEffectiveFeatureKeys(
      {
        packageId: 'starter',
        subscriptionStatus: 'ACTIVE',
        grantedFeatures: ['live_fraud_checker', 'meta_pixel_isolate'],
        revokedFeatures: ['chat_manage'],
      },
      {
        featureKeys: ['delivery_charge', 'chat_manage', 'order_settings'],
      },
    );

    expect(effective.has('delivery_charge')).toBe(true);
    expect(effective.has('live_fraud_checker')).toBe(true);
    expect(effective.has('meta_pixel_isolate')).toBe(true);
    expect(effective.has('chat_manage')).toBe(false);
  });

  it('denies all features when subscription is SUSPENDED or EXPIRED', () => {
    const suspended = resolveEffectiveFeatureKeys(
      {
        packageId: 'enterprise',
        subscriptionStatus: 'SUSPENDED',
        grantedFeatures: ['accounts_erp_v2'],
        revokedFeatures: [],
      },
      { featureKeys: ['delivery_charge', 'live_fraud_checker'] },
    );

    expect(suspended.size).toBe(0);
  });

  it('normalizes 8801XXXXXXXXX and spaced BD numbers into 11 digits', () => {
    expect(normalizeBdPhone('+8801711-223344')).toBe('01711223344');
    expect(normalizeBdPhone('8801819556679')).toBe('01819556679');
    expect(normalizeBdPhone('019 1234 5678')).toBe('01912345678');
  });
});
