export interface CheckoutClientSignals {
  deviceProviderId: string;
  browserSignalId: string;
  bot: 'detected' | 'clean' | 'unknown';
  incognito: boolean;
  privacyBrowser: boolean;
}

function fnv1aHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `br_${p1}${p2}`;
}

function getCanvasSignature(): string {
  try {
    if (typeof document === 'undefined') return 'ssr';
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 40;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'no2d';
    ctx.textBaseline = 'top';
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText('EcomSentrix-Shield-BD', 2, 2);
    return canvas.toDataURL().slice(-48);
  } catch {
    return 'blocked';
  }
}

async function detectIncognitoFast(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return false;
    const est = await Promise.race([
      navigator.storage.estimate(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 120)),
    ]);
    if (est && typeof est.quota === 'number' && est.quota > 0 && est.quota < 180 * 1024 * 1024) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getOrCreateCheckoutDeviceToken(): string {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return '';
  try {
    let token = localStorage.getItem('ecomsentrix_device_token');
    if (!token) {
      token = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('ecomsentrix_device_token', token);
    }
    return token;
  } catch {
    return '';
  }
}

export async function collectCheckoutClientSignals(
  existingDeviceToken?: string,
): Promise<CheckoutClientSignals> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      deviceProviderId: existingDeviceToken || '',
      browserSignalId: '',
      bot: 'unknown',
      incognito: false,
      privacyBrowser: false,
    };
  }

  const deviceProviderId = existingDeviceToken || getOrCreateCheckoutDeviceToken();
  const tz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown';
    } catch {
      return 'unknown';
    }
  })();

  const rawComponents = [
    navigator.userAgent || '',
    navigator.platform || '',
    navigator.language || '',
    String(navigator.hardwareConcurrency ?? ''),
    String(typeof screen !== 'undefined' ? `${screen.width}x${screen.height}x${screen.colorDepth}` : ''),
    tz,
    getCanvasSignature(),
  ].join('|');

  const nav = navigator as Navigator & { webdriver?: boolean; brave?: unknown; doNotTrack?: string };
  const bot: 'detected' | 'clean' = nav.webdriver === true ? 'detected' : 'clean';
  const privacyBrowser = Boolean(nav.brave) || nav.doNotTrack === '1';
  const incognito = await detectIncognitoFast();

  return {
    deviceProviderId,
    browserSignalId: fnv1aHex(rawComponents),
    bot,
    incognito,
    privacyBrowser,
  };
}
