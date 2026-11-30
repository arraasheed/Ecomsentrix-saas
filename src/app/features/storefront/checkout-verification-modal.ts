import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { DEFAULT_FRAUD_BLOCK_POPUP_MESSAGE } from '../../core/models/saas.models';

export interface CheckoutEnabledChannel {
  channel: 'sms' | 'whatsapp' | 'email';
  displayName: string;
  cooldownSeconds: number;
  maxAttempts: number;
}

export interface CheckoutGuardModalState {
  mode: 'block' | 'review';
  phone: string;
  maskedPhone: string;
  tenantId: string;
  storeName: string;
  whatsappNumber?: string;
  fallbackPhone?: string;
  blockMessage?: string;
  customerName?: string;
  customerAddress?: string;
  cartSummary?: string;
  grandTotal?: number;
  enabledChannels: CheckoutEnabledChannel[];
  preferredChannel: 'sms' | 'whatsapp' | 'email';
  enableManualFallback: boolean;
}

@Component({
  selector: 'app-checkout-verification-modal',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state(); as st) {
      <div
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-[70] flex items-center justify-center p-4 text-xs"
      >
        <button
          type="button"
          aria-label="Close modal"
          (click)="closed.emit()"
          class="absolute inset-0 bg-zinc-950/60 backdrop-blur-[2px] cursor-default"
        ></button>

        <div class="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white shadow-2xl overflow-hidden">
          <!-- Header -->
          <div class="flex items-start justify-between gap-3 border-b border-zinc-200 px-5 py-4">
            <div class="flex items-center gap-2.5">
              <span
                [class]="
                  st.mode === 'block'
                    ? 'flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 shrink-0'
                    : 'flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-100 text-zinc-900 shrink-0'
                "
              >
                <mat-icon class="!text-[20px] !w-5 !h-5">
                  {{ st.mode === 'block' ? 'chat' : 'verified_user' }}
                </mat-icon>
              </span>
              <div>
                <h3 class="text-sm font-bold text-zinc-950">
                  @if (st.mode === 'block') {
                    {{ isBn() ? 'হোয়াটসঅ্যাপে সরাসরি অর্ডার সহায়তা' : 'Direct WhatsApp Order Support' }}
                  } @else {
                    {{ isBn() ? 'যোগাযোগ ভেরিফিকেশন' : 'Quick Contact Verification' }}
                  }
                </h3>
                <p class="mt-0.5 text-[11px] text-zinc-500">
                  {{ st.storeName }}
                </p>
              </div>
            </div>
            <button
              type="button"
              (click)="closed.emit()"
              aria-label="Close"
              class="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-100"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
            </button>
          </div>

          <div class="p-5 space-y-4">
            @if (st.mode === 'block') {
              <!-- Polite Technical Notice + Direct WhatsApp Redirect -->
              <div class="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 text-zinc-800">
                <p class="text-[13px] font-medium leading-relaxed text-zinc-900">
                  {{ displayBlockMessage() }}
                </p>
              </div>

              @if (displayWhatsappNumber(); as waNum) {
                <div class="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shrink-0">
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">chat</mat-icon>
                    </span>
                    <div class="min-w-0">
                      <p class="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                        {{ isBn() ? 'অর্ডার হোয়াটসঅ্যাপ নম্বর' : 'WhatsApp Order Number' }}
                      </p>
                      <p class="font-mono text-sm font-bold text-zinc-950 truncate">{{ waNum }}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="copyWhatsappNumber(waNum)"
                    class="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 shrink-0"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">{{ copiedNumber() ? 'check' : 'content_copy' }}</mat-icon>
                    <span>{{ copiedNumber() ? (isBn() ? 'কপি হয়েছে' : 'Copied') : (isBn() ? 'কপি' : 'Copy') }}</span>
                  </button>
                </div>
              }

              @if (whatsappHref(); as waLink) {
                <a
                  [href]="waLink"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">chat</mat-icon>
                  <span>{{ isBn() ? 'হোয়াটসঅ্যাপে সরাসরি অর্ডার করুন' : 'Order Directly on WhatsApp' }}</span>
                </a>
              } @else {
                <div class="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-center text-[11px] text-zinc-600">
                  {{ isBn() ? 'অনুগ্রহ করে স্টোরের কাস্টমার সাপোর্ট নম্বরে যোগাযোগ করুন।' : 'Please contact the store support number to complete your order.' }}
                </div>
              }

              <button
                type="button"
                (click)="closed.emit()"
                class="w-full rounded-xl border border-zinc-200 px-4 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {{ isBn() ? 'বন্ধ করুন' : 'Close' }}
              </button>
            } @else {
              <!-- Neutral Review / OTP Verification Flow -->
              <p class="text-[11px] text-zinc-600 leading-relaxed">
                {{ isBn()
                  ? 'অর্ডারটি সম্পন্ন করতে নিচের যেকোনো একটি মাধ্যম দিয়ে আপনার যোগাযোগ তথ্য ভেরিফাই করুন।'
                  : 'Please verify your contact using one of the available channels below to confirm your order.' }}
              </p>

              @if (st.enabledChannels.length > 0) {
                <!-- Channel Selector -->
                <div class="space-y-2">
                  <p class="text-[11px] font-semibold text-zinc-700">
                    {{ isBn() ? 'ভেরিফিকেশন মাধ্যম নির্বাচন করুন' : 'Select Verification Channel' }}
                  </p>
                  <div class="grid grid-cols-1 gap-2">
                    @for (ch of st.enabledChannels; track ch.channel) {
                      <button
                        type="button"
                        (click)="selectedChannel.set(ch.channel)"
                        [class]="
                          selectedChannel() === ch.channel
                            ? 'flex items-center justify-between rounded-xl border-2 border-zinc-950 bg-zinc-50 px-3.5 py-2.5 text-left'
                            : 'flex items-center justify-between rounded-xl border border-zinc-200 px-3.5 py-2.5 text-left hover:bg-zinc-50'
                        "
                      >
                        <div class="flex items-center gap-2.5">
                          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-zinc-800">
                            {{ ch.channel === 'whatsapp' ? 'chat' : ch.channel === 'email' ? 'mail' : 'sms' }}
                          </mat-icon>
                          <span class="font-semibold text-zinc-900">{{ ch.displayName }}</span>
                        </div>
                        @if (selectedChannel() === ch.channel) {
                          <mat-icon class="!text-[16px] !w-4 !h-4 text-emerald-600">check_circle</mat-icon>
                        }
                      </button>
                    }
                  </div>
                </div>

                @if (selectedChannel() === 'email') {
                  <label class="block font-medium text-zinc-700">
                    <span>{{ isBn() ? 'ইমেইল ঠিকানা *' : 'Email Address *' }}</span>
                    <input
                      [formControl]="emailControl"
                      type="email"
                      placeholder="you@example.com"
                      class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950 focus:border-zinc-950 focus:outline-none"
                    />
                  </label>
                }

                @if (!challengeId()) {
                  <button
                    type="button"
                    (click)="sendOtp()"
                    [disabled]="sending() || (selectedChannel() === 'email' && emailControl.invalid)"
                    class="w-full rounded-xl bg-zinc-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {{ sending()
                      ? (isBn() ? 'কোড পাঠানো হচ্ছে...' : 'Sending Code...')
                      : (isBn() ? 'ভেরিফিকেশন কোড পাঠান' : 'Send Verification Code') }}
                  </button>
                } @else {
                  <div class="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
                    <p class="text-[11px] font-medium text-emerald-700">
                      {{ isBn() ? '৬-ডিজিটের ভেরিফিকেশন কোড পাঠানো হয়েছে।' : 'A 6-digit verification code has been dispatched.' }}
                    </p>
                    <input
                      [formControl]="codeControl"
                      maxlength="6"
                      [placeholder]="isBn() ? '৬-ডিজিটের কোড লিখুন' : 'Enter 6-digit code'"
                      class="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-center font-mono text-sm tracking-[0.35em] text-zinc-950 focus:border-zinc-950 focus:outline-none"
                    />
                    <div class="flex items-center gap-2">
                      <button
                        type="button"
                        (click)="confirmOtp()"
                        [disabled]="verifying() || codeControl.invalid"
                        class="flex-1 rounded-xl bg-zinc-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                      >
                        {{ verifying()
                          ? (isBn() ? 'যাচাই হচ্ছে...' : 'Verifying...')
                          : (isBn() ? 'কোড যাচাই ও অর্ডার করুন' : 'Verify & Confirm Order') }}
                      </button>
                      <button
                        type="button"
                        (click)="sendOtp()"
                        [disabled]="sending()"
                        class="rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                      >
                        {{ isBn() ? 'পুনরায়' : 'Resend' }}
                      </button>
                    </div>
                  </div>
                }
              }

              @if (statusMessage(); as msg) {
                <p class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                  {{ msg }}
                </p>
              }

              @if ((st.enableManualFallback || st.enabledChannels.length === 0) && whatsappHref(); as waFallback) {
                <div class="border-t border-zinc-200 pt-3">
                  <a
                    [href]="waFallback"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">chat</mat-icon>
                    <span>{{ isBn() ? 'অথবা হোয়াটসঅ্যাপে ম্যানুয়াল কনফার্ম করুন' : 'Or Confirm Manually via WhatsApp' }}</span>
                  </a>
                </div>
              }
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class CheckoutVerificationModal {
  readonly state = input<CheckoutGuardModalState | null>(null);
  readonly isBn = input<boolean>(false);

  readonly closed = output<void>();
  readonly verified = output<{ verificationProof: string }>();

  readonly selectedChannel = signal<'sms' | 'whatsapp' | 'email'>('whatsapp');
  readonly challengeId = signal<string | null>(null);
  readonly sending = signal(false);
  readonly verifying = signal(false);
  readonly statusMessage = signal<string | null>(null);
  readonly copiedNumber = signal(false);

  readonly emailControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });
  readonly codeControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(/^\d{6}$/)],
  });

  readonly displayBlockMessage = computed(() => {
    const custom = this.state()?.blockMessage?.trim();
    return custom || DEFAULT_FRAUD_BLOCK_POPUP_MESSAGE;
  });

  readonly displayWhatsappNumber = computed<string | null>(() => {
    const st = this.state();
    const candidate = st?.whatsappNumber?.trim() || st?.fallbackPhone?.trim() || '';
    return candidate || null;
  });

  readonly whatsappHref = computed<string | null>(() => {
    const st = this.state();
    const chosen = st?.whatsappNumber?.trim() || st?.fallbackPhone?.trim() || '';
    const rawWa = chosen.replace(/\D/g, '');
    if (!rawWa) return null;
    const normWa = rawWa.startsWith('01') ? `88${rawWa}` : rawWa;
    const lines = [
      `আসসালামু আলাইকুম ${st?.storeName || ''}, আমি সরাসরি হোয়াটসঅ্যাপে অর্ডার করতে চাই:`,
      ...(st?.cartSummary ? [`পণ্য: ${st.cartSummary}`] : []),
      ...(st?.grandTotal ? [`সর্বমোট: ৳${st.grandTotal}`] : []),
      ...(st?.customerName ? [`নাম: ${st.customerName}`] : []),
      ...(st?.phone ? [`মোবাইল: ${st.phone}`] : []),
      ...(st?.customerAddress ? [`ঠিকানা: ${st.customerAddress}`] : []),
    ];
    return `https://wa.me/${normWa}?text=${encodeURIComponent(lines.join('\n'))}`;
  });

  constructor() {
    effect(() => {
      const st = this.state();
      if (st) {
        this.challengeId.set(null);
        this.statusMessage.set(null);
        this.copiedNumber.set(false);
        this.codeControl.reset('');
        const pref = st.preferredChannel;
        const firstEnabled =
          st.enabledChannels.find((c) => c.channel === pref)?.channel ??
          st.enabledChannels[0]?.channel ??
          'whatsapp';
        this.selectedChannel.set(firstEnabled);
      }
    });
  }

  copyWhatsappNumber(num: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(num);
      this.copiedNumber.set(true);
      setTimeout(() => this.copiedNumber.set(false), 2000);
    }
  }

  async sendOtp(): Promise<void> {
    const st = this.state();
    if (!st || this.sending()) return;
    const channel = this.selectedChannel();
    const destination =
      channel === 'email' ? this.emailControl.getRawValue().trim() : st.phone;

    this.sending.set(true);
    this.statusMessage.set(null);
    try {
      const resp = await fetch('/api/v1/fraud/verification/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: st.tenantId,
          channel,
          destination,
          purpose: 'checkout_verify',
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        challengeId?: string;
        error?: string;
      };
      if (data.ok && data.challengeId) {
        this.challengeId.set(data.challengeId);
      } else {
        this.statusMessage.set(
          data.error ||
            (this.isBn()
              ? 'ভেরিফিকেশন গেটওয়ে এই মুহূর্তে ব্যস্ত। অনুগ্রহ করে হোয়াটসঅ্যাপ সাপোর্ট ব্যবহার করুন।'
              : 'Verification channel is currently unavailable. Please use WhatsApp support below.'),
        );
      }
    } catch {
      this.statusMessage.set('Network error sending verification code.');
    } finally {
      this.sending.set(false);
    }
  }

  async confirmOtp(): Promise<void> {
    const st = this.state();
    const cid = this.challengeId();
    if (!st || !cid || this.verifying() || this.codeControl.invalid) return;

    this.verifying.set(true);
    this.statusMessage.set(null);
    try {
      const resp = await fetch('/api/v1/fraud/verification/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: st.tenantId,
          challengeId: cid,
          code: this.codeControl.getRawValue().trim(),
          phone: st.phone,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        verificationProof?: string;
        error?: string;
      };
      if (data.ok && data.verificationProof) {
        this.verified.emit({ verificationProof: data.verificationProof });
      } else {
        this.statusMessage.set(
          data.error ||
            (this.isBn() ? 'কোডটি সঠিক নয়। আবার চেষ্টা করুন।' : 'Invalid verification code. Please try again.'),
        );
      }
    } catch {
      this.statusMessage.set('Verification failed. Please retry.');
    } finally {
      this.verifying.set(false);
    }
  }
}
