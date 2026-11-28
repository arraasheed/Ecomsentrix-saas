import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AdminI18nService } from '../../../../core/services/admin-i18n.service';
import { ToastService } from '../../../../core/services/toast.service';
import { BtnBubbles } from '../../../../shared/ui/btn-bubbles';
import {
  FraudShieldService,
  VerificationChannelConfig,
  VerificationChannelType,
  VerificationStatus,
} from '../../services/fraud-shield.service';

export interface VerifyCustomerTarget {
  customerName: string;
  phone: string;
  maskedPhone: string;
  orderId: string;
}

interface ChannelAttemptState {
  status: VerificationStatus;
  challengeId?: string;
  attemptsUsed: number;
  cooldownLeftSec: number;
  lastSentLabel: string;
  errorMsg?: string;
}

@Component({
  selector: 'app-fraud-shield-verify-modal',
  imports: [ReactiveFormsModule, MatIconModule, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (target(); as t) {
      <div
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-[60] flex items-center justify-center p-4"
      >
        <button
          type="button"
          aria-label="Close verification dialog"
          (click)="closed.emit()"
          class="absolute inset-0 bg-slate-950/55 dark:bg-black/75 backdrop-blur-[2px] cursor-default"
        ></button>
        <div
          class="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0e131d] shadow-2xl overflow-hidden text-xs"
        >
          <!-- Modal Header -->
          <div class="flex items-start justify-between gap-3 border-b border-slate-200/80 dark:border-white/10 px-5 py-4">
            <div class="flex items-center gap-2.5">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/12 dark:bg-orange-500/20 text-[#ea580c] dark:text-orange-300 shrink-0">
                <mat-icon class="!text-[20px] !w-5 !h-5">verified_user</mat-icon>
              </span>
              <div>
                <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                  {{ i18n.bi('Verify Customer', 'কাস্টমার ভেরিফাই করুন') }}
                </h3>
                <p class="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                  {{ t.customerName }} · <span class="font-mono tabular-nums">{{ t.maskedPhone }}</span> · <span class="font-mono">{{ t.orderId }}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              (click)="closed.emit()"
              aria-label="Close modal"
              class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/15 text-slate-500 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
            </button>
          </div>

          <div class="p-5 space-y-4">
            <!-- Neutral Customer-Facing Privacy Notice -->
            <div class="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.04] px-3.5 py-2.5 flex items-start gap-2.5">
              <mat-icon class="!text-[16px] !w-4 !h-4 text-[#032679] dark:text-orange-400 mt-0.5 shrink-0">lock_outline</mat-icon>
              <p class="text-[11px] leading-relaxed text-slate-600 dark:text-neutral-300">
                {{
                  i18n.bi(
                    'Customer receives a neutral order confirmation OTP via SMS, WhatsApp, or Email. Fraud scores and provider telemetry are never disclosed.',
                    'কাস্টমার শুধু সাধারণ অর্ডার ভেরিফিকেশন কোড (OTP / WhatsApp / Email) পাবেন। কোনো ফ্রড স্কোর বা কুরিয়ার ডেটা কখনোই প্রকাশ করা হবে না।'
                  )
                }}
              </p>
            </div>

            <!-- Enabled Verification Channels List -->
            @if (enabledChannels().length === 0) {
              <div class="rounded-xl border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-4 text-center space-y-2">
                <mat-icon class="!text-[24px] !w-6 !h-6 text-amber-600 dark:text-amber-400">tune</mat-icon>
                <p class="font-bold text-slate-900 dark:text-white">
                  {{ i18n.bi('No verification channels enabled', 'কোনো ভেরিফিকেশন চ্যানেল চালু নেই') }}
                </p>
                <p class="text-[11px] text-slate-600 dark:text-neutral-300">
                  {{ i18n.bi('Ask Super Admin to configure SMS/WhatsApp/Email provider settings and enable a channel inside Provider Integrations.', 'ভেরিফিকেশন পাঠাতে Super Admin থেকে চ্যানেল কনফিগার করে Provider Integrations থেকে চালু করুন।') }}
                </p>
              </div>
            } @else {
              <div class="space-y-2.5">
                @for (ch of enabledChannels(); track ch.channel) {
                  @let st = stateFor(ch);
                  <div class="rounded-xl border border-slate-200/80 dark:border-white/12 bg-white dark:bg-white/[0.04] p-3.5 space-y-2.5">
                    <div class="flex items-start justify-between gap-3">
                      <div class="flex items-center gap-2.5 min-w-0">
                        <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/10 text-[#032679] dark:text-orange-300 shrink-0">
                          <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">{{ ch.icon }}</mat-icon>
                        </span>
                        <div class="min-w-0">
                          <p class="font-bold text-slate-950 dark:text-white truncate">
                            {{ i18n.bi(ch.displayName, ch.displayNameBn) }}
                          </p>
                          <p class="text-[11px] text-slate-500 dark:text-neutral-400 truncate">
                            {{ ch.provider }} · {{ ch.maskedSender }}
                          </p>
                        </div>
                      </div>

                      <span
                        class="text-[11px] font-bold shrink-0"
                        [class]="statusTextClass(st.status)"
                      >
                        {{ st.status }}
                      </span>
                    </div>

                    @if (st.errorMsg) {
                      <p class="text-[11px] font-medium text-red-600 dark:text-red-400">{{ st.errorMsg }}</p>
                    }

                    @if (st.status === 'Verification sent' && st.challengeId && activeConfirmChannel() === ch.channel) {
                      <form [formGroup]="otpForm" (ngSubmit)="confirmCode(ch)" class="flex items-center gap-2 pt-1">
                        <input
                          formControlName="code"
                          maxlength="6"
                          placeholder="Enter 6-digit OTP"
                          class="flex-1 rounded-lg border border-slate-300 dark:border-white/20 bg-white dark:bg-white/[0.06] px-3 py-1.5 font-mono text-xs font-bold tracking-widest text-slate-950 dark:text-white"
                        />
                        <button
                          type="submit"
                          [disabled]="otpForm.invalid || busyChannel() === ch.channel"
                          class="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-45"
                        >
                          {{ busyChannel() === ch.channel ? 'Checking...' : 'Verify OTP' }}
                        </button>
                      </form>
                    }

                    <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-white/10">
                      <span class="font-mono text-[10.5px] text-slate-500 dark:text-neutral-400 tabular-nums">
                        Attempts: {{ st.attemptsUsed }}/{{ ch.maxAttempts }} · Cooldown: {{ ch.cooldownSeconds }}s · Quota left: {{ ch.remainingToday }}
                      </span>

                      <div class="flex items-center gap-1.5">
                        @if (st.status === 'Verification sent' && st.challengeId && activeConfirmChannel() !== ch.channel) {
                          <button
                            type="button"
                            (click)="activeConfirmChannel.set(ch.channel)"
                            class="rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                          >
                            {{ i18n.bi('Enter Code', 'কোড লিখুন') }}
                          </button>
                        }
                        <button
                          type="button"
                          [disabled]="busyChannel() === ch.channel || st.status === 'Quota exhausted' || st.status === 'Maximum attempts reached' || st.status === 'Verified'"
                          (click)="sendVerification(ch)"
                          class="custom-curved-btn gradient-brand min-h-[30px] px-3 py-1 text-[11px] disabled:opacity-45"
                        >
                          <app-btn-bubbles />
                          <span class="btn-content">
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">send</mat-icon>
                            <span>
                              {{
                                busyChannel() === ch.channel
                                  ? i18n.bi('Sending...', 'পাঠানো হচ্ছে...')
                                  : st.status === 'Verification sent'
                                    ? i18n.bi('Resend', 'পুনরায় পাঠান')
                                    : st.status === 'Verified'
                                      ? i18n.bi('Verified', 'ভেরিফাইড')
                                      : i18n.bi('Send OTP', 'OTP পাঠান')
                              }}
                            </span>
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                }
              </div>
            }

            <!-- Footer -->
            <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-white/10">
              <span class="text-[11px] text-slate-500 dark:text-neutral-400">
                Preferred: <strong class="text-slate-800 dark:text-white">{{ shield.verificationPolicy().preferredChannel }}</strong>
              </span>
              <button
                type="button"
                (click)="closed.emit()"
                class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-4 py-2 font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors"
              >
                {{ i18n.bi('Close', 'বন্ধ করুন') }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class FraudShieldVerifyModal {
  readonly shield = inject(FraudShieldService);
  readonly i18n = inject(AdminI18nService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly target = input<VerifyCustomerTarget | null>(null);
  readonly closed = output<void>();

  readonly enabledChannels = computed(() => this.shield.enabledVerificationChannels());
  private readonly channelStates = signal<Record<string, ChannelAttemptState>>({});
  readonly busyChannel = signal<VerificationChannelType | null>(null);
  readonly activeConfirmChannel = signal<VerificationChannelType | null>(null);

  readonly otpForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  constructor() {
    effect(() => {
      const t = this.target();
      if (t) {
        this.channelStates.set({});
        this.activeConfirmChannel.set(null);
        this.otpForm.reset({ code: '' });
      }
    });
  }

  stateFor(ch: VerificationChannelConfig): ChannelAttemptState {
    const existing = this.channelStates()[ch.channel];
    if (existing) return existing;
    return {
      status: ch.remainingToday <= 0 ? 'Quota exhausted' : ch.status,
      attemptsUsed: 0,
      cooldownLeftSec: 0,
      lastSentLabel: '',
    };
  }

  statusTextClass(status: VerificationStatus): string {
    switch (status) {
      case 'Verified':
      case 'Configured':
        return 'text-emerald-600 dark:text-emerald-400';
      case 'Verification sent':
      case 'Paused by Super Admin':
        return 'text-amber-600 dark:text-amber-400';
      case 'Quota exhausted':
      case 'Maximum attempts reached':
      case 'Provider unavailable':
      case 'Expired':
        return 'text-red-600 dark:text-red-400';
      default:
        return 'text-slate-500 dark:text-neutral-400';
    }
  }

  async sendVerification(ch: VerificationChannelConfig): Promise<void> {
    const t = this.target();
    if (!t || this.busyChannel()) return;
    const prev = this.stateFor(ch);
    this.busyChannel.set(ch.channel);
    try {
      const res = await this.shield.sendVerificationOtp({
        phone: t.phone,
        channel: ch.channel,
        orderRef: t.orderId,
      });
      if (!res.sent) {
        const nextStatus = (res.status as VerificationStatus) || 'Provider unavailable';
        this.setChannelState(ch.channel, {
          ...prev,
          status: nextStatus,
          errorMsg: res.message,
        });
        this.toast.show('Unable to send verification', res.message, 'warning');
        return;
      }
      this.setChannelState(ch.channel, {
        status: 'Verification sent',
        challengeId: res.challengeId,
        attemptsUsed: prev.attemptsUsed + 1,
        cooldownLeftSec: res.cooldownSeconds ?? ch.cooldownSeconds,
        lastSentLabel: 'Just now',
        errorMsg: undefined,
      });
      this.activeConfirmChannel.set(ch.channel);
      this.otpForm.reset({ code: '' });
      this.toast.show('Verification sent', res.message, 'success');
    } catch (err) {
      this.toast.show(
        'Send failed',
        err instanceof Error ? err.message : 'Unable to send OTP.',
        'danger',
      );
    } finally {
      this.busyChannel.set(null);
    }
  }

  async confirmCode(ch: VerificationChannelConfig): Promise<void> {
    const st = this.stateFor(ch);
    if (!st.challengeId || this.otpForm.invalid || this.busyChannel()) return;
    this.busyChannel.set(ch.channel);
    try {
      const code = this.otpForm.getRawValue().code;
      const res = await this.shield.confirmVerificationOtp({
        challengeId: st.challengeId,
        code,
      });
      if (res.verified) {
        this.setChannelState(ch.channel, {
          ...st,
          status: 'Verified',
          errorMsg: undefined,
        });
        this.activeConfirmChannel.set(null);
        this.toast.show('Customer verified', res.message, 'success');
      } else {
        const nextStatus = (res.status as VerificationStatus) || st.status;
        this.setChannelState(ch.channel, {
          ...st,
          status: nextStatus,
          errorMsg: res.message,
        });
        this.toast.show('Verification failed', res.message, 'warning');
      }
    } catch (err) {
      this.toast.show(
        'Verification failed',
        err instanceof Error ? err.message : 'Invalid code.',
        'danger',
      );
    } finally {
      this.busyChannel.set(null);
    }
  }

  private setChannelState(channel: VerificationChannelType, next: ChannelAttemptState): void {
    this.channelStates.update((map) => ({ ...map, [channel]: next }));
  }
}
