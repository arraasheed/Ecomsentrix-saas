export type PixelEngineState =
  | 'held'
  | 'queued'
  | 'sending'
  | 'sent'
  | 'retryable_failed'
  | 'permanent_failed'
  | 'suppressed';

export type DelayCapiMilestone = 'order_confirm' | 'delivery_confirm';

export interface PixelDispatchAttemptRecord {
  attemptNumber: number;
  httpStatus: number | null;
  eventsReceived: number | null;
  fbtraceId: string | null;
  responseSummary: string;
  errorMessage: string | null;
  createdAt: string;
}

export interface PixelSettingsRecord {
  tenantId: string;
  pixelId: string;
  accessTokenEnc: string;
  testEventCode: string;
  isolationEnabled: boolean;
  delayCapiUntil: DelayCapiMilestone;
  updatedAt: string;
}

export interface ServerPixelEventRecord {
  id: string;
  tenantId: string;
  orderId: string;
  orderNumber: string;
  eventName: 'Purchase';
  eventId: string;
  state: PixelEngineState;
  isolationEnabled: boolean;
  delayCapiUntil: DelayCapiMilestone;
  pixelId: string;
  orderValue: number;
  currency: string;
  customerEmail?: string;
  customerPhone?: string;
  customerName?: string;
  fbp?: string;
  fbc?: string;
  clientIp?: string;
  clientUserAgent?: string;
  eventSourceUrl?: string;
  eventTime: string;
  confirmedAt?: string | null;
  sentAt?: string | null;
  retryCount: number;
  nextRetryAt?: string | null;
  lastError?: string | null;
  lastResponse?: string;
  fbtraceId?: string | null;
  lastHttpStatus?: number | null;
  attempts: PixelDispatchAttemptRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface PixelDatabaseSnapshot {
  version: number;
  settings: PixelSettingsRecord[];
  events: ServerPixelEventRecord[];
}
