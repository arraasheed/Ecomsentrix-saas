import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { SentrixCustomerAuth } from './sentrix-customer-auth';

@Component({
  selector: 'app-sentrix-auth-modals',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode() === 'login' || mode() === 'signup') {
      <!-- ==================== LOGIN / SIGN UP MODAL (MATCHES REFERENCE SCREENSHOT) ==================== -->
      <div class="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <button
          type="button"
          aria-label="Close modal"
          (click)="closed.emit()"
          class="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
        ></button>

        <div
          class="relative z-10 w-full max-w-[430px] rounded-3xl border p-6 sm:p-7 shadow-2xl"
          [class]="darkMode() ? 'border-white/10 bg-[#151821] text-slate-100' : 'border-slate-200/80 bg-white text-slate-900'"
        >
          <!-- Close Button -->
          <button
            type="button"
            (click)="closed.emit()"
            aria-label="Close"
            class="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full border transition-colors"
            [class]="darkMode() ? 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10' : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-900'"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
          </button>

          <!-- Brand Lock Badge -->
          <div class="flex flex-col items-center text-center">
            <div
              class="relative flex h-16 w-16 items-center justify-center rounded-full"
              [style.background-color]="primarySoft()"
            >
              <span
                class="flex h-11 w-11 items-center justify-center rounded-full text-white shadow-sm"
                [style.background-color]="primaryColor()"
              >
                <mat-icon class="!text-[22px] !w-[22px] !h-[22px]">shopping_bag</mat-icon>
              </span>
              <span
                class="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full border shadow-xs"
                [class]="darkMode() ? 'border-white/15 bg-[#151821]' : 'border-slate-100 bg-white'"
                [style.color]="primaryColor()"
              >
                <mat-icon class="!text-[12px] !w-3 !h-3">lock</mat-icon>
              </span>
            </div>

            <h2 class="mt-3.5 text-xl font-extrabold tracking-tight">
              @if (activeView() === 'login') {
                {{ isBn() ? 'স্বাগতম! লগইন করুন' : 'Welcome back!' }}
              } @else {
                {{ isBn() ? 'নতুন অ্যাকাউন্ট তৈরি করুন' : 'Create your account' }}
              }
            </h2>
            <p class="mt-1 text-xs" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
              @if (promptReason()) {
                {{ promptReason() }}
              } @else if (activeView() === 'login') {
                {{ isBn() ? 'আপনার অ্যাকাউন্টে লগইন করে অর্ডার ও উইশলিস্ট ম্যানেজ করুন' : 'Please login to your account' }}
              } @else {
                {{ isBn() ? 'দ্রুত অর্ডার ট্র্যাকিং ও এক্সক্লুসিভ অফারের জন্য সাইন আপ করুন' : 'Sign up for faster checkout & order tracking' }}
              }
            </p>
          </div>

          @if (errorMsg()) {
            <div class="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300">
              {{ errorMsg() }}
            </div>
          }

          @if (activeView() === 'login') {
            <form [formGroup]="loginForm" (ngSubmit)="submitLogin()" class="mt-5 space-y-3.5">
              <div class="space-y-1.5">
                <label for="sc-login-id" class="block text-xs font-semibold" [class]="darkMode() ? 'text-slate-300' : 'text-slate-700'">
                  {{ isBn() ? 'ইমেইল / ফোন নম্বর' : 'Email / Phone Number' }}
                </label>
                <div
                  class="flex items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors focus-within:ring-2"
                  [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'"
                  [style.--tw-ring-color]="primarySoft()"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] opacity-55">person_outline</mat-icon>
                  <input
                    id="sc-login-id"
                    type="text"
                    formControlName="identifier"
                    [placeholder]="isBn() ? 'ইমেইল অথবা মোবাইল নম্বর লিখুন' : 'Enter email or phone number'"
                    class="w-full bg-transparent text-xs sm:text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div class="space-y-1.5">
                <label for="sc-login-pwd" class="block text-xs font-semibold" [class]="darkMode() ? 'text-slate-300' : 'text-slate-700'">
                  {{ isBn() ? 'পাসওয়ার্ড' : 'Password' }}
                </label>
                <div
                  class="flex items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors focus-within:ring-2"
                  [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'"
                  [style.--tw-ring-color]="primarySoft()"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] opacity-55">lock_outline</mat-icon>
                  <input
                    id="sc-login-pwd"
                    [type]="showPwd() ? 'text' : 'password'"
                    formControlName="password"
                    [placeholder]="isBn() ? 'পাসওয়ার্ড লিখুন' : 'Enter Password'"
                    class="w-full bg-transparent text-xs sm:text-sm focus:outline-none"
                  />
                  <button
                    type="button"
                    (click)="showPwd.set(!showPwd())"
                    class="opacity-60 hover:opacity-100"
                    aria-label="Toggle password visibility"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                      {{ showPwd() ? 'visibility' : 'visibility_off' }}
                    </mat-icon>
                  </button>
                </div>
                <div class="flex justify-end">
                  <button
                    type="button"
                    (click)="fillDemo()"
                    class="text-[11px] font-semibold hover:underline"
                    [style.color]="primaryColor()"
                  >
                    {{ isBn() ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?' }}
                  </button>
                </div>
              </div>

              <!-- Quick Demo Credentials Box -->
              <div
                class="flex items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-[11px]"
                [style.border-color]="primaryColor() + '38'"
                [style.background-color]="primarySoft()"
              >
                <div class="space-y-0.5 leading-snug">
                  <p class="font-semibold opacity-70">{{ isBn() ? 'ডেমো কাস্টমার অ্যাকাউন্ট' : 'Use demo customer credentials' }}</p>
                  <p class="font-bold">Email: user&#64;sentrixcommerce.com</p>
                  <p class="font-bold">Password: secret</p>
                </div>
                <button
                  type="button"
                  (click)="fillDemo()"
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                  [title]="isBn() ? 'অটো-ফিল করুন' : 'Fill demo credentials'"
                  [style.color]="primaryColor()"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">content_copy</mat-icon>
                </button>
              </div>

              <button
                type="submit"
                class="w-full rounded-xl py-3 text-xs sm:text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-95"
                [style.background-color]="primaryColor()"
              >
                {{ isBn() ? 'লগইন করুন' : 'Log in' }}
              </button>

              <p class="pt-1 text-center text-xs" [class]="darkMode() ? 'text-slate-400' : 'text-slate-600'">
                {{ isBn() ? 'অ্যাকাউন্ট নেই?' : "Don't have an account?" }}
                <button
                  type="button"
                  (click)="switchView('signup')"
                  class="ml-1 font-bold hover:underline"
                  [style.color]="primaryColor()"
                >
                  {{ isBn() ? 'সাইন আপ করুন' : 'Sign Up' }}
                </button>
              </p>
            </form>
          } @else {
            <form [formGroup]="signupForm" (ngSubmit)="submitSignup()" class="mt-5 space-y-3">
              <div class="space-y-1">
                <label for="sc-signup-name" class="block text-xs font-semibold" [class]="darkMode() ? 'text-slate-300' : 'text-slate-700'">
                  {{ isBn() ? 'আপনার পুরো নাম' : 'Full Name' }}
                </label>
                <input
                  id="sc-signup-name"
                  type="text"
                  formControlName="name"
                  [placeholder]="isBn() ? 'যেমন: তানভীর আহমেদ' : 'e.g. Tanvir Ahmed'"
                  class="w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none"
                  [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'"
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="space-y-1">
                  <label for="sc-signup-phone" class="block text-xs font-semibold" [class]="darkMode() ? 'text-slate-300' : 'text-slate-700'">
                    {{ isBn() ? 'মোবাইল নম্বর' : 'Phone Number' }}
                  </label>
                  <input
                    id="sc-signup-phone"
                    type="tel"
                    formControlName="phone"
                    placeholder="017XXXXXXXX"
                    class="w-full rounded-xl border px-3 py-2.5 text-xs sm:text-sm focus:outline-none"
                    [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'"
                  />
                </div>
                <div class="space-y-1">
                  <label for="sc-signup-email" class="block text-xs font-semibold" [class]="darkMode() ? 'text-slate-300' : 'text-slate-700'">
                    {{ isBn() ? 'ইমেইল (ঐচ্ছিক)' : 'Email Address' }}
                  </label>
                  <input
                    id="sc-signup-email"
                    type="email"
                    formControlName="email"
                    placeholder="you@example.com"
                    class="w-full rounded-xl border px-3 py-2.5 text-xs sm:text-sm focus:outline-none"
                    [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'"
                  />
                </div>
              </div>

              <div class="space-y-1">
                <label for="sc-signup-pwd" class="block text-xs font-semibold" [class]="darkMode() ? 'text-slate-300' : 'text-slate-700'">
                  {{ isBn() ? 'পাসওয়ার্ড' : 'Create Password' }}
                </label>
                <div
                  class="flex items-center gap-2 rounded-xl border px-3 py-2.5"
                  [class]="darkMode() ? 'border-white/15 bg-[#0f1117]' : 'border-slate-200 bg-white'"
                >
                  <input
                    id="sc-signup-pwd"
                    [type]="showPwd() ? 'text' : 'password'"
                    formControlName="password"
                    [placeholder]="isBn() ? 'কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড' : 'Minimum 4 characters'"
                    class="w-full bg-transparent text-xs sm:text-sm focus:outline-none"
                  />
                  <button type="button" (click)="showPwd.set(!showPwd())" class="opacity-60 hover:opacity-100">
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                      {{ showPwd() ? 'visibility' : 'visibility_off' }}
                    </mat-icon>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                class="w-full rounded-xl py-3 text-xs sm:text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-95"
                [style.background-color]="primaryColor()"
              >
                {{ isBn() ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create Account' }}
              </button>

              <p class="pt-1 text-center text-xs" [class]="darkMode() ? 'text-slate-400' : 'text-slate-600'">
                {{ isBn() ? 'আগে থেকেই অ্যাকাউন্ট আছে?' : 'Already have an account?' }}
                <button
                  type="button"
                  (click)="switchView('login')"
                  class="ml-1 font-bold hover:underline"
                  [style.color]="primaryColor()"
                >
                  {{ isBn() ? 'লগইন করুন' : 'Log in' }}
                </button>
              </p>
            </form>
          }
        </div>
      </div>
    } @else if (mode() === 'logout') {
      <!-- ==================== LOG OUT CONFIRMATION MODAL (MATCHES REFERENCE SCREENSHOT) ==================== -->
      <div class="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <button
          type="button"
          aria-label="Close modal"
          (click)="closed.emit()"
          class="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
        ></button>

        <div
          class="relative z-10 w-full max-w-[360px] rounded-3xl border p-6 text-center shadow-2xl"
          [class]="darkMode() ? 'border-white/10 bg-[#151821] text-slate-100' : 'border-slate-200/80 bg-white text-slate-900'"
        >
          <button
            type="button"
            (click)="closed.emit()"
            aria-label="Close"
            class="absolute top-3.5 right-3.5 flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <mat-icon class="!text-[17px] !w-4 !h-4">close</mat-icon>
          </button>

          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/12">
            <span class="flex h-10 w-10 items-center justify-center rounded-full bg-rose-500 text-white shadow-sm">
              <mat-icon class="!text-[20px] !w-5 !h-5">logout</mat-icon>
            </span>
          </div>

          <h3 class="mt-3.5 text-lg font-extrabold">
            {{ isBn() ? 'লগআউট করবেন?' : 'Log Out?' }}
          </h3>
          <p class="mt-1.5 text-xs leading-relaxed" [class]="darkMode() ? 'text-slate-400' : 'text-slate-500'">
            {{ isBn() ? 'আপনি কি নিশ্চিত যে অ্যাকাউন্ট থেকে লগআউট করতে চান? পুনরায় অ্যাক্সেস করতে আবার সাইন ইন করতে হবে।' : 'Are you sure you want to log out? You will need to sign in again to access your account.' }}
          </p>

          <div class="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              (click)="closed.emit()"
              class="rounded-xl border py-2.5 text-xs font-bold transition-colors"
              [class]="darkMode() ? 'border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'"
            >
              {{ isBn() ? 'বাতিল' : 'Cancel' }}
            </button>
            <button
              type="button"
              (click)="confirmLogout()"
              class="rounded-xl bg-rose-500 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-rose-600"
            >
              {{ isBn() ? 'হ্যাঁ, লগআউট করুন' : 'Yes, Log Out' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class SentrixAuthModals {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(SentrixCustomerAuth);

  readonly mode = input<'login' | 'signup' | 'logout'>('login');
  readonly primaryColor = input<string>('#EE2B55');
  readonly primarySoft = input<string>('#FFF1F3');
  readonly darkMode = input<boolean>(false);
  readonly isBn = input<boolean>(false);
  readonly promptReason = input<string>('');

  readonly closed = output<void>();
  readonly authenticated = output<void>();
  readonly loggedOut = output<void>();

  readonly viewOverride = signal<'login' | 'signup' | null>(null);
  readonly showPwd = signal<boolean>(false);
  readonly errorMsg = signal<string>('');

  readonly loginForm = this.fb.nonNullable.group({
    identifier: [''],
    password: [''],
  });

  readonly signupForm = this.fb.nonNullable.group({
    name: [''],
    phone: [''],
    email: [''],
    password: [''],
  });

  activeView(): 'login' | 'signup' {
    const ov = this.viewOverride();
    if (ov) return ov;
    return this.mode() === 'signup' ? 'signup' : 'login';
  }

  switchView(v: 'login' | 'signup'): void {
    this.errorMsg.set('');
    this.viewOverride.set(v);
  }

  fillDemo(): void {
    this.loginForm.patchValue({
      identifier: 'user@sentrixcommerce.com',
      password: 'secret',
    });
    this.errorMsg.set('');
  }

  submitLogin(): void {
    const val = this.loginForm.getRawValue();
    const res = this.auth.login(val.identifier, val.password);
    if (!res.ok) {
      this.errorMsg.set(res.error || 'Login failed.');
      return;
    }
    this.errorMsg.set('');
    this.authenticated.emit();
  }

  submitSignup(): void {
    const val = this.signupForm.getRawValue();
    const res = this.auth.signup(val);
    if (!res.ok) {
      this.errorMsg.set(res.error || 'Sign up failed.');
      return;
    }
    this.errorMsg.set('');
    this.authenticated.emit();
  }

  confirmLogout(): void {
    this.auth.logout();
    this.loggedOut.emit();
  }
}
