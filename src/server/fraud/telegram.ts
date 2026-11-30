import { getDecryptedTelegramCredentials } from './db';

export type TelegramAlertKind = 'new_order' | 'incomplete_order' | 'blocked_fraud' | 'test';

export async function sendTenantTelegramAlert(params: {
  tenantId: string;
  kind: TelegramAlertKind;
  title: string;
  lines: string[];
}): Promise<{ ok: boolean; error?: string }> {
  const creds = getDecryptedTelegramCredentials(params.tenantId);
  if (!creds) {
    return { ok: false, error: 'Telegram alerts disabled or bot credentials missing.' };
  }

  if (params.kind === 'new_order' && !creds.config.notifyNewOrder) {
    return { ok: false, error: 'New order alert disabled.' };
  }
  if (params.kind === 'incomplete_order' && !creds.config.notifyIncompleteOrder) {
    return { ok: false, error: 'Incomplete order alert disabled.' };
  }
  if (params.kind === 'blocked_fraud' && !creds.config.notifyBlockedFraud) {
    return { ok: false, error: 'Blocked fraud alert disabled.' };
  }

  const icon =
    params.kind === 'blocked_fraud'
      ? '🛡️'
      : params.kind === 'incomplete_order'
        ? '⚠️'
        : params.kind === 'test'
          ? '✅'
          : '🛒';

  const text = [`${icon} *${escapeTelegramMd(params.title)}*`, ...params.lines.map(escapeTelegramMd)].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const resp = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(creds.botToken)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: creds.chatId,
          text,
          parse_mode: 'MarkdownV2',
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      },
    );
    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      return { ok: false, error: `Telegram HTTP ${resp.status}: ${body.slice(0, 120)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Telegram request failed' };
  } finally {
    clearTimeout(timer);
  }
}

function escapeTelegramMd(raw: string): string {
  return String(raw || '').replace(/([_*[\]()~`>#+\-=|{}.!\\])/g, '\\$1');
}
