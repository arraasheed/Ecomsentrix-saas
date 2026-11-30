import { buildMetaPurchasePayload, type MetaPurchasePayloadInput } from './payload';

export interface MetaDispatchConfig {
  pixelId: string;
  accessToken: string;
  testEventCode?: string;
  apiVersion?: string;
}

export interface MetaDispatchResponse {
  status: number;
  eventsReceived: number | null;
  fbtraceId: string | null;
  body: Record<string, unknown>;
}

export class MetaCapiError extends Error {
  readonly status: number | null;
  readonly fbtraceId: string | null;
  readonly body: Record<string, unknown>;

  constructor(message: string, status: number | null, body: Record<string, unknown> = {}) {
    super(message);
    this.name = 'MetaCapiError';
    this.status = status;
    this.body = body;
    const errObj = body['error'] as Record<string, unknown> | undefined;
    this.fbtraceId =
      typeof body['fbtrace_id'] === 'string'
        ? body['fbtrace_id']
        : typeof errObj?.['fbtrace_id'] === 'string'
          ? errObj['fbtrace_id']
          : null;
  }
}

export async function sendMetaPurchase(
  event: MetaPurchasePayloadInput,
  config: MetaDispatchConfig,
): Promise<MetaDispatchResponse> {
  const pixelId = String(config.pixelId || '').trim();
  const accessToken = String(config.accessToken || '').trim();
  if (!pixelId || !accessToken) {
    throw new MetaCapiError(
      'Meta Pixel ID and CAPI Access Token must be configured before dispatching.',
      400,
    );
  }

  const version = config.apiVersion || 'v21.0';
  const url = `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(pixelId)}/events`;
  const testCode = String(config.testEventCode || '').trim();
  const payload = {
    ...buildMetaPurchasePayload(event),
    ...(testCode ? { test_event_code: testCode } : {}),
  };

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (networkErr) {
    throw new MetaCapiError(
      networkErr instanceof Error ? networkErr.message : 'Network error reaching Meta Graph API',
      null,
    );
  }

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.ok) {
    return {
      status: response.status,
      eventsReceived:
        typeof body['events_received'] === 'number' ? body['events_received'] : null,
      fbtraceId: typeof body['fbtrace_id'] === 'string' ? body['fbtrace_id'] : null,
      body,
    };
  }

  const errObj = body['error'] as Record<string, unknown> | undefined;
  const errMsg =
    (typeof errObj?.['message'] === 'string' && errObj['message']) ||
    `Meta CAPI HTTP ${response.status}`;
  throw new MetaCapiError(errMsg, response.status, body);
}

export function isRetryableMetaStatus(status: number | null | undefined): boolean {
  return !status || status === 408 || status === 429 || status >= 500;
}
