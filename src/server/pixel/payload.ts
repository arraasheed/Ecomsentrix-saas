import { createHash } from 'node:crypto';
import {
  deterministicMetaEventId,
  normalizeMetaBdPhone,
  splitFullName,
} from '../../app/core/models/saas.models';
import type { ServerPixelEventRecord } from './types';

export function normalizeEmail(value?: string | null): string {
  return String(value ?? '').trim().toLowerCase();
}

export function normalizeBdPhoneForMeta(value?: string | null): string {
  return normalizeMetaBdPhone(value);
}

export function sha256Hex(value?: string | null): string | undefined {
  const clean = String(value ?? '').trim();
  if (!clean) return undefined;
  return createHash('sha256').update(clean).digest('hex');
}

export function buildDeterministicEventId(tenantId: string, orderId: string): string {
  return deterministicMetaEventId(tenantId, orderId);
}

/**
 * 7-Day Attribution Guard:
 * Meta penalizes/rejects Purchase events older than 7 days, and rejects future-skewed timestamps.
 */
export function isWithinAttributionWindow(
  eventTimeInput: string | number | Date,
  maxDays = 7,
): { valid: boolean; reason?: string } {
  const ts = new Date(eventTimeInput).getTime();
  if (!Number.isFinite(ts)) {
    return { valid: false, reason: 'Invalid order event_time timestamp.' };
  }
  const ageMs = Date.now() - ts;
  if (ageMs < -300_000) {
    return { valid: false, reason: 'Blocked future-skewed event_time timestamp.' };
  }
  if (ageMs > maxDays * 86_400_000) {
    return { valid: false, reason: 'Blocked by 7-Day Attribution Guard (order older than 7 days).' };
  }
  return { valid: true };
}

export interface MetaPurchasePayloadInput {
  eventId: string;
  eventTime: string;
  eventSourceUrl?: string;
  email?: string;
  phone?: string;
  customerName?: string;
  fbp?: string;
  fbc?: string;
  clientIp?: string;
  clientUserAgent?: string;
  currency?: string;
  orderValue: number;
  orderId: string;
  orderNumber?: string;
}

export function buildMetaPurchasePayload(input: MetaPurchasePayloadInput): Record<string, unknown> {
  const phone = normalizeBdPhoneForMeta(input.phone);
  const email = normalizeEmail(input.email);
  const { fn, ln } = splitFullName(input.customerName);
  const eventTs = Math.floor(new Date(input.eventTime).getTime() / 1000);
  const safeTs = Number.isFinite(eventTs) && eventTs > 0 ? eventTs : Math.floor(Date.now() / 1000);
  const externalSeed = phone || input.orderId;

  const userData: Record<string, unknown> = {
    country: [sha256Hex('bd')],
  };
  if (email) userData['em'] = [sha256Hex(email)];
  if (phone) userData['ph'] = [sha256Hex(phone)];
  if (fn) userData['fn'] = [sha256Hex(fn)];
  if (ln) userData['ln'] = [sha256Hex(ln)];
  if (externalSeed) userData['external_id'] = [sha256Hex(externalSeed)];
  if (input.fbp) userData['fbp'] = input.fbp;
  if (input.fbc) userData['fbc'] = input.fbc;
  if (input.clientIp) userData['client_ip_address'] = input.clientIp;
  if (input.clientUserAgent) userData['client_user_agent'] = input.clientUserAgent;

  return {
    data: [
      {
        event_name: 'Purchase',
        event_id: input.eventId,
        event_time: safeTs,
        ...(input.eventSourceUrl ? { event_source_url: input.eventSourceUrl } : {}),
        action_source: 'website',
        user_data: userData,
        custom_data: {
          currency: input.currency || 'BDT',
          value: Number(input.orderValue || 0),
          order_id: String(input.orderNumber || input.orderId),
        },
      },
    ],
  };
}

export function payloadFromEventRecord(ev: ServerPixelEventRecord): MetaPurchasePayloadInput {
  return {
    eventId: ev.eventId,
    eventTime: ev.eventTime || ev.createdAt,
    eventSourceUrl: ev.eventSourceUrl,
    email: ev.customerEmail,
    phone: ev.customerPhone,
    customerName: ev.customerName,
    fbp: ev.fbp,
    fbc: ev.fbc,
    clientIp: ev.clientIp,
    clientUserAgent: ev.clientUserAgent,
    currency: ev.currency || 'BDT',
    orderValue: ev.orderValue,
    orderId: ev.orderId,
    orderNumber: ev.orderNumber,
  };
}
