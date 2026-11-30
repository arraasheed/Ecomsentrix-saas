/**
 * Bangladesh Bank EMVCo / NPSB Bangla QR TLV & CRC-16/CCITT-FALSE Utilities
 * Enables dynamic order amount embedding (Tag 54) and checksum recalculation (Tag 63)
 * for interoperable QR payments across bKash, Nagad, Rocket, Upay, and 45+ Bangladeshi banks.
 */

export interface EmvTlvNode {
  tag: string;
  value: string;
}

export function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function parseEmvCoTlv(rawPayload: string): EmvTlvNode[] | null {
  const payload = rawPayload.trim();
  if (payload.length < 12) return null;

  const nodes: EmvTlvNode[] = [];
  let cursor = 0;
  while (cursor < payload.length) {
    if (cursor + 4 > payload.length) return null;
    const tag = payload.slice(cursor, cursor + 2);
    const lenStr = payload.slice(cursor + 2, cursor + 4);
    if (!/^\d{2}$/.test(lenStr)) return null;
    const len = Number(lenStr);
    const valStart = cursor + 4;
    const valEnd = valStart + len;
    if (valEnd > payload.length) return null;
    const value = payload.slice(valStart, valEnd);
    nodes.push({ tag, value });
    cursor = valEnd;
  }
  return nodes.length > 0 ? nodes : null;
}

export function isValidEmvCoString(rawPayload: string): boolean {
  const nodes = parseEmvCoTlv(rawPayload);
  if (!nodes || nodes.length < 3) return false;
  const formatIndicator = nodes.find((n) => n.tag === '00')?.value;
  if (formatIndicator !== '01') return false;
  const hasCurrencyOrCountry =
    nodes.some((n) => n.tag === '53') || nodes.some((n) => n.tag === '58');
  return hasCurrencyOrCountry;
}

export function extractEmvMerchantSummary(rawPayload: string): {
  merchantName?: string;
  merchantCity?: string;
  countryCode?: string;
} {
  const nodes = parseEmvCoTlv(rawPayload);
  if (!nodes) return {};
  return {
    merchantName: nodes.find((n) => n.tag === '59')?.value,
    merchantCity: nodes.find((n) => n.tag === '60')?.value,
    countryCode: nodes.find((n) => n.tag === '58')?.value,
  };
}

/**
 * Injects Point-of-Initiation Dynamic ('12'), Currency BDT ('050'), exact Amount (Tag 54),
 * and recomputes the EMVCo Tag 63 CRC-16/CCITT-FALSE checksum.
 */
export function buildDynamicEmvCoBanglaQr(baseEmvPayload: string, amountBdt: number): string {
  const trimmed = baseEmvPayload.trim();
  const nodes = parseEmvCoTlv(trimmed);
  if (!nodes) return trimmed;

  const cleanAmount = Number.isFinite(amountBdt) && amountBdt > 0 ? amountBdt.toFixed(2) : '';
  const withoutCrc = nodes.filter((n) => n.tag !== '63');

  const upsert = (tag: string, value: string, afterTag?: string): void => {
    const idx = withoutCrc.findIndex((n) => n.tag === tag);
    if (idx >= 0) {
      withoutCrc[idx] = { tag, value };
      return;
    }
    if (afterTag) {
      const anchorIdx = withoutCrc.findIndex((n) => n.tag === afterTag);
      if (anchorIdx >= 0) {
        withoutCrc.splice(anchorIdx + 1, 0, { tag, value });
        return;
      }
    }
    withoutCrc.push({ tag, value });
  };

  if (cleanAmount) {
    upsert('01', '12', '00');
  }
  if (!withoutCrc.some((n) => n.tag === '53')) {
    upsert('53', '050', '52');
  }
  if (cleanAmount) {
    upsert('54', cleanAmount, '53');
  }

  const serializedWithoutCrc = withoutCrc
    .map((n) => `${n.tag}${String(n.value.length).padStart(2, '0')}${n.value}`)
    .join('');

  const payloadForCrc = `${serializedWithoutCrc}6304`;
  return `${payloadForCrc}${crc16CcittFalse(payloadForCrc)}`;
}
