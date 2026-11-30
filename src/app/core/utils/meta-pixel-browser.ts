export interface BrowserPixelSignals {
  fbp?: string;
  fbc?: string;
  eventSourceUrl: string;
  userAgent: string;
}

type FbqFn = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[];
  push?: unknown;
  loaded?: boolean;
  version?: string;
};

declare global {
  interface Window {
    fbq?: FbqFn;
    _fbq?: FbqFn;
    __ecomsentrixInitializedPixels?: Set<string>;
  }
}

function readCookieValue(name: string): string {
  if (typeof document === 'undefined' || !document.cookie) return '';
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]).trim() : '';
}

function readQueryParam(name: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return new URLSearchParams(window.location.search).get(name)?.trim() || '';
  } catch {
    return '';
  }
}

/**
 * Dynamically initializes Meta Pixel (`fbevents.js`) in the storefront browser context
 * once per Pixel ID without crashing SSR.
 */
export function ensureMetaPixelLoaded(pixelIdRaw?: string | null): void {
  const pixelId = String(pixelIdRaw ?? '').trim();
  if (!pixelId || typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!/^\d{5,32}$/.test(pixelId)) return;

  if (!window.fbq) {
    const fbqImpl: FbqFn = function (...args: unknown[]) {
      if (fbqImpl.callMethod) {
        fbqImpl.callMethod(...args);
      } else {
        fbqImpl.queue = fbqImpl.queue || [];
        fbqImpl.queue.push(args);
      }
    };
    fbqImpl.push = fbqImpl;
    fbqImpl.loaded = true;
    fbqImpl.version = '2.0';
    fbqImpl.queue = [];
    window.fbq = fbqImpl;
    if (!window._fbq) window._fbq = fbqImpl;

    const existingScript = document.querySelector('script[data-ecomsentrix-fbevents="true"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      script.setAttribute('data-ecomsentrix-fbevents', 'true');
      const firstScript = document.getElementsByTagName('script')[0];
      if (firstScript?.parentNode) {
        firstScript.parentNode.insertBefore(script, firstScript);
      } else {
        document.head.appendChild(script);
      }
    }
  }

  window.__ecomsentrixInitializedPixels ??= new Set<string>();
  if (!window.__ecomsentrixInitializedPixels.has(pixelId)) {
    window.__ecomsentrixInitializedPixels.add(pixelId);
    window.fbq('init', pixelId);
    window.fbq('track', 'PageView');
  }
}

/**
 * Captures Meta attribution identifiers (_fbp, _fbc or URL fbclid, eventSourceUrl, userAgent)
 * at checkout submission time so delayed server CAPI matches the real ad click.
 */
export function captureBrowserPixelSignals(): BrowserPixelSignals {
  if (typeof window === 'undefined') {
    return { eventSourceUrl: '', userAgent: '' };
  }

  const fbp = readCookieValue('_fbp');
  let fbc = readCookieValue('_fbc');
  if (!fbc) {
    const fbclid = readQueryParam('fbclid');
    if (fbclid) {
      fbc = `fb.1.${Date.now()}.${fbclid}`;
      try {
        document.cookie = `_fbc=${encodeURIComponent(fbc)}; path=/; max-age=${90 * 86400}; SameSite=Lax`;
      } catch {
        // Ignore restricted cookie contexts
      }
    }
  }

  return {
    ...(fbp ? { fbp: fbp.slice(0, 200) } : {}),
    ...(fbc ? { fbc: fbc.slice(0, 200) } : {}),
    eventSourceUrl: window.location.href.slice(0, 500),
    userAgent: (typeof navigator !== 'undefined' ? navigator.userAgent : '').slice(0, 400),
  };
}

/**
 * Enforces Pixel Isolation on Checkout / Thank-You:
 * - When `isolationEnabled === true`: suppresses browser `Purchase` and fires `OrderReceivedHold` decoy custom event.
 * - When `isolationEnabled === false`: fires deduplicated browser `Purchase` with matching `eventID`.
 */
export function fireCheckoutPixelOutcome(params: {
  pixelId?: string | null;
  isolationEnabled: boolean;
  orderId: string;
  orderNumber?: string;
  value: number;
  currency?: string;
  paymentMethod?: string;
  eventId: string;
}): 'FIRE_FAKE_HOLD_EVENT' | 'FIRE_PURCHASE' | 'NO_PIXEL' {
  const pixelId = String(params.pixelId ?? '').trim();
  if (!pixelId || typeof window === 'undefined') return 'NO_PIXEL';

  ensureMetaPixelLoaded(pixelId);
  if (typeof window.fbq !== 'function') return 'NO_PIXEL';

  const currency = params.currency || 'BDT';
  const orderRef = String(params.orderNumber || params.orderId);

  if (params.isolationEnabled) {
    window.fbq('trackCustom', 'OrderReceivedHold', {
      order_id: orderRef,
      value: Number(params.value || 0),
      currency,
      pixel_status: 'held',
      payment_method: String(params.paymentMethod || 'cod').toLowerCase(),
    });
    return 'FIRE_FAKE_HOLD_EVENT';
  }

  window.fbq(
    'track',
    'Purchase',
    {
      value: Number(params.value || 0),
      currency,
      content_ids: [orderRef],
      content_type: 'product',
    },
    { eventID: params.eventId },
  );
  return 'FIRE_PURCHASE';
}
