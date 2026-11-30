import { DecimalPipe, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, PLATFORM_ID, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import {
  DelayCapiMilestone,
  FraudCheckResult,
  PixelIsolateEvent,
  TenantRole,
} from '../../../core/models/saas.models';
import { SaasStoreService } from '../../../core/services/saas-store.service';
import { ToastService } from '../../../core/services/toast.service';
import { TenantAdminService } from '../services/tenant-admin.service';
import { TenantMarketingService } from '../services/tenant-marketing.service';

const SETTING_TO_FEATURE_KEY: Record<string, string> = {
  'delivery-charge': 'delivery_charge',
  'advance-payment': 'advance_payment',
  sms: 'sms_gateway',
  courier: 'courier_sync',
  'fraud-check': 'live_fraud_checker',
  'payment-methods': 'payment_gateways',
  'facebook-pixel': 'meta_pixel_isolate',
  'add-custom-domain': 'custom_domain',
  'chat-manage': 'chat_manage',
  currency: 'currency_country',
  'order-setting': 'order_settings',
  'product-setting': 'product_settings',
  'invoice-setting': 'invoice_customizer',
  'facebook-catalog': 'facebook_catalog',
  'tiktok-pixel': 'tiktok_pixel',
  'google-tag-manager': 'gtm_datalayer',
  'manage-offer': 'manage_offers',
  'social-login': 'social_login',
  'google-console': 'google_console',
  'accounts-preview': 'accounts_erp_v2',
  'staff-office': 'staff_management_office',
};

@Component({
  selector: 'app-admin-setting-detail-page',
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Top Back Bar -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2 text-xs text-zinc-500">
          <a routerLink="/admin/feature-hub" class="inline-flex items-center gap-1 font-medium text-zinc-800 hover:text-zinc-950">
            <mat-icon class="!text-[16px] !w-4 !h-4">arrow_back</mat-icon>
            <span>Advance Feature Hub</span>
          </a>
          <span>/</span>
          <span class="font-semibold text-zinc-950">{{ sectionTitle() }}</span>
        </div>

        @if (requiredFeature(); as feat) {
          @if (!featureUnlocked()) {
            <a
              [routerLink]="['/admin/feature-hub']"
              [queryParams]="{ unlock: feat.key }"
              class="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition-colors"
            >
              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">lock</mat-icon>
              <span>Locked Module (Preview Mode) — Unlock ৳{{ feat.addonPriceBdt | number }}/mo</span>
            </a>
          }
        }
      </div>

      <!-- SECTION ROUTING -->
      <div [class]="!featureUnlocked() ? 'pointer-events-none select-none opacity-95' : ''">
      @switch (activeSection()) {
        <!-- 1. DELIVERY CHARGE -->
        @case ('delivery-charge') {
          <form [formGroup]="deliveryForm" (ngSubmit)="saveDelivery()" class="max-w-2xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
            <h1 class="text-base font-bold text-zinc-950">Delivery Charge & Zone Configuration</h1>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block font-medium text-zinc-700">
                <span>Inside Dhaka Charge (৳)</span>
                <input formControlName="insideDhakaCharge" type="number" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Outside Dhaka Charge (৳)</span>
                <input formControlName="outsideDhakaCharge" type="number" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Free Delivery Above Cart Total (৳)</span>
                <input formControlName="freeDeliveryAbove" type="number" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Inside Dhaka ETA</span>
                <input formControlName="estimatedDaysInside" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
              </label>
            </div>
            <button type="submit" [disabled]="saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
              {{ saving() ? 'Saving...' : 'Save Delivery Tariff' }}
            </button>
          </form>
        }

        <!-- 2. COURIER INTEGRATION (Steadfast / Pathao / RedX) -->
        @case ('courier') {
          <form [formGroup]="courierForm" (ngSubmit)="saveCourierSecrets()" class="max-w-2xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
            <h1 class="text-base font-bold text-zinc-950">Courier API Integration (Steadfast & Pathao)</h1>
            <p class="text-zinc-600">API credentials are stored exclusively in your store's owner-isolated private vault.</p>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block font-medium text-zinc-700">
                <span>Steadfast API Key</span>
                <input formControlName="steadfastApiKey" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Steadfast Secret Key</span>
                <input formControlName="steadfastSecretKey" type="password" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Pathao Client ID</span>
                <input formControlName="pathaoClientId" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Pathao Client Secret</span>
                <input formControlName="pathaoClientSecret" type="password" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
            </div>
            <button type="submit" [disabled]="saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
              Save Courier Keys
            </button>
          </form>
        }

        <!-- 3. PAYMENT METHODS & ADVANCE PAYMENT -->
        @case ('payment-methods') {
          <form [formGroup]="paymentForm" (ngSubmit)="savePaymentSettings()" class="max-w-2xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
            <h1 class="text-base font-bold text-zinc-950">Checkout Payment Methods & Merchant Keys</h1>
            <div class="grid gap-3 sm:grid-cols-2">
              <label class="flex items-center gap-2 rounded-lg border border-zinc-200 p-3">
                <input type="checkbox" formControlName="codEnabled" class="h-4 w-4 accent-zinc-950" />
                <span class="font-medium">Cash on Delivery (COD)</span>
              </label>
              <label class="flex items-center gap-2 rounded-lg border border-zinc-200 p-3">
                <input type="checkbox" formControlName="bkashEnabled" class="h-4 w-4 accent-zinc-950" />
                <span class="font-medium">bKash Payment</span>
              </label>
              <label class="flex items-center gap-2 rounded-lg border border-zinc-200 p-3">
                <input type="checkbox" formControlName="nagadEnabled" class="h-4 w-4 accent-zinc-950" />
                <span class="font-medium">Nagad Payment</span>
              </label>
              <label class="flex items-center gap-2 rounded-lg border border-zinc-200 p-3">
                <input type="checkbox" formControlName="advanceDeliveryOnlyOnHighRisk" class="h-4 w-4 accent-zinc-950" />
                <span class="font-medium">Require Delivery Advance if High Risk</span>
              </label>
            </div>

            <div class="grid gap-4 sm:grid-cols-2 border-t border-zinc-100 pt-4">
              <label class="block font-medium text-zinc-700">
                <span>bKash Merchant App Key</span>
                <input formControlName="bkashAppKey" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Nagad Merchant ID</span>
                <input formControlName="nagadMerchantId" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
            </div>
            <button type="submit" [disabled]="saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
              Save Payment Configuration
            </button>
          </form>
        }

        @case ('advance-payment') {
          <form [formGroup]="paymentForm" (ngSubmit)="savePaymentSettings()" class="max-w-xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
            <h1 class="text-base font-bold text-zinc-950">Smart Advance Payment Shield</h1>
            <p class="text-zinc-600">
              When a shopper enters a phone number whose courier delivery rate is below your safe threshold, checkout automatically requires delivery charge payment first.
            </p>
            <label class="flex items-center gap-2 rounded-lg border border-zinc-200 p-3">
              <input type="checkbox" formControlName="advanceDeliveryOnlyOnHighRisk" class="h-4 w-4 accent-zinc-950" />
              <span class="font-medium">Enable Risk-Triggered Delivery Fee Advance</span>
            </label>
            <button type="submit" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
              Update Advance Rule
            </button>
          </form>
        }

        <!-- 4. EXTERNAL FRAUD CHECKER API CONNECTOR (SETTINGS HUB FORMAT) -->
        @case ('fraud-check') {
          <div class="grid gap-6 lg:grid-cols-2 text-xs">
            <form [formGroup]="fraudForm" (ngSubmit)="saveFraudSettings()" class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h1 class="text-base font-bold text-zinc-950">External Fraud Checker API Connector</h1>
                <span
                  class="rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold"
                  [class]="tenantAdmin.secrets()?.fraudApiKey ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-800'"
                >
                  {{ tenantAdmin.secrets()?.fraudApiKey ? 'API CONNECTED' : 'NOT CONNECTED' }}
                </span>
              </div>
              <p class="text-[11px] text-zinc-500 leading-relaxed">
                Connect your own purchased third-party Courier / Fraud Checker API key here to activate the external lookup window below. For Ecomsentrix's built-in 4-source live engine, use the highlighted <strong>Fraud Checker API</strong> menu in the sidebar.
              </p>

              <label class="block font-medium text-zinc-700">
                <span>Third-Party Fraud Checker API Key (Packzy / BDCourier / External Provider)</span>
                <input formControlName="fraudApiKey" placeholder="Paste your purchased API Key to activate..." class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>

              <div class="grid gap-3 sm:grid-cols-2 pt-1">
                <label class="flex items-center gap-2 rounded-lg border border-zinc-200 p-2.5">
                  <input type="checkbox" formControlName="enabled" class="h-4 w-4 accent-zinc-950" />
                  <span class="font-medium">Enable Order Fraud Check</span>
                </label>
                <label class="flex items-center gap-2 rounded-lg border border-zinc-200 p-2.5">
                  <input type="checkbox" formControlName="autoCheckOnCheckout" class="h-4 w-4 accent-zinc-950" />
                  <span class="font-medium">Live 11-Digit Checkout Check</span>
                </label>
              </div>

              <label class="block font-medium text-zinc-700">
                <span>Minimum Safe Delivery Rate (%)</span>
                <input formControlName="minSafeSuccessRate" type="number" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>

              <button type="submit" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
                Save & Connect API
              </button>
            </form>

            <!-- External Checker Window (Activates when API Key is connected) -->
            <div class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                <div>
                  <p class="font-semibold text-zinc-950">Built-in Fraud Checker API & Blocker</p>
                  <p class="text-[11px] text-zinc-500">Use platform 4-source live engine or IP/Phone/Device blocklists.</p>
                </div>
                <div class="flex items-center gap-2">
                  <a
                    routerLink="/admin/fraud-checker-api"
                    class="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-medium text-zinc-900 hover:bg-zinc-100 whitespace-nowrap"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">verified_user</mat-icon>
                    <span>Fraud API</span>
                  </a>
                  <a
                    routerLink="/admin/fraud-shield"
                    class="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-2.5 py-1.5 font-medium text-white hover:bg-zinc-800 whitespace-nowrap"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">shield</mat-icon>
                    <span>Shield</span>
                  </a>
                </div>
              </div>

              @if (tenantAdmin.secrets()?.fraudApiKey) {
                <div class="space-y-3">
                  <h2 class="text-sm font-semibold text-zinc-950">External API Fraud Checker Window</h2>
                  <form [formGroup]="fraudTestForm" (ngSubmit)="runFraudTest()" class="flex gap-2">
                    <input formControlName="phone" placeholder="017XXXXXXXX" class="flex-1 rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
                    <button type="submit" [disabled]="fraudLoading()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white">
                      {{ fraudLoading() ? 'Checking...' : 'Check via API' }}
                    </button>
                  </form>

                  @if (fraudTestResult(); as fr) {
                    <div class="rounded-lg border border-zinc-200 bg-zinc-50 p-4 space-y-2">
                      <div class="flex items-center justify-between">
                        <span class="font-mono font-bold text-lg tabular-nums" [class]="fr.successRate < 65 ? 'text-red-600' : 'text-emerald-700'">
                          {{ fr.successRate }}% Success
                        </span>
                        <span class="font-mono text-zinc-600">{{ fr.riskLevel }} RISK · {{ fr.source }}</span>
                      </div>
                      @for (c of fr.couriers; track c.name) {
                        <div class="flex justify-between text-zinc-700">
                          <span>{{ c.name }}</span>
                          <span class="font-mono tabular-nums">{{ c.delivered }}/{{ c.total }} ({{ c.successRate }}%)</span>
                        </div>
                      }
                    </div>
                  }
                </div>
              } @else {
                <div class="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center space-y-2">
                  <mat-icon class="!text-[28px] text-zinc-400">vpn_key_off</mat-icon>
                  <p class="font-semibold text-zinc-900">External Checker Window Inactive</p>
                  <p class="text-[11px] text-zinc-500">
                    Connect and save your third-party API Key on the left to activate the external courier fraud checker window here.
                  </p>
                </div>
              }
            </div>
          </div>
        }

        <!-- 5. META PIXEL ISOLATE & CAPI OUTBOX -->
        @case ('facebook-pixel') {
          <div class="space-y-6 text-xs">
            <form [formGroup]="pixelForm" (ngSubmit)="savePixelSettings()" class="max-w-2xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h1 class="text-base font-bold text-zinc-950">Meta Pixel Isolate & Conversions API (CAPI)</h1>
                <a routerLink="/admin/pixel-isolate" class="text-[11px] font-semibold text-blue-700 hover:underline">
                  Open Full Pixel Isolate Console →
                </a>
              </div>
              <p class="text-zinc-600">
                When Isolate Mode is active, Purchase events stay HELD in your outbox on new orders and dispatch to Meta Ads ONLY when an order reaches your verified milestone.
              </p>
              <label class="flex items-center gap-2">
                <input type="checkbox" formControlName="isolateModeEnabled" class="h-4 w-4 accent-zinc-950" />
                <span class="font-medium">Enable Meta Pixel Isolate (Suppress unverified browser Purchase)</span>
              </label>
              <div class="grid gap-4 sm:grid-cols-2">
                <label class="block font-medium text-zinc-700">
                  <span>Meta Pixel ID</span>
                  <input formControlName="pixelId" placeholder="123456789012345" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
                </label>
                <label class="block font-medium text-zinc-700">
                  <span>Dispatch Milestone</span>
                  <select formControlName="delayCapiUntil" class="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2">
                    <option value="order_confirm">On Order Confirmed (Recommended)</option>
                    <option value="delivery_confirm">On Delivery Confirmed</option>
                  </select>
                </label>
                <label class="block font-medium text-zinc-700">
                  <span>Test Event Code (Optional)</span>
                  <input formControlName="metaTestEventCode" placeholder="TEST12345" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
                </label>
              </div>
              <label class="block font-medium text-zinc-700">
                <div class="flex items-center justify-between gap-2">
                  <span>Meta CAPI Access Token (Write-Only)</span>
                  @if (tenantAdmin.pixelSettings()?.hasAccessToken) {
                    <span class="text-[10px] font-mono font-semibold text-emerald-700">
                      Vaulted: {{ tenantAdmin.pixelSettings()?.maskedAccessToken }}
                    </span>
                  }
                </div>
                <input
                  formControlName="metaCapiAccessToken"
                  type="password"
                  autocomplete="new-password"
                  [placeholder]="tenantAdmin.pixelSettings()?.hasAccessToken ? '•••••••••••••••• (Leave blank to keep vaulted token)' : 'Paste Meta CAPI Access Token...'"
                  class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono"
                />
              </label>
              <button type="submit" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
                Save Pixel Isolate Settings
              </button>
            </form>

            <!-- Outbox Queue Table -->
            <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
              <div class="border-b border-zinc-200 px-5 py-3 flex items-center justify-between">
                <h2 class="text-sm font-semibold text-zinc-950">Pixel Isolate Event Queue ({{ tenantAdmin.pixelEvents().length }})</h2>
              </div>
              @if (tenantAdmin.pixelEvents().length === 0) {
                <p class="p-6 text-center text-zinc-500">No purchase events queued yet.</p>
              } @else {
                <div class="overflow-x-auto">
                  <table class="w-full text-left">
                    <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                      <tr>
                        <th class="px-4 py-2.5">Order</th>
                        <th class="px-4 py-2.5">Event</th>
                        <th class="px-4 py-2.5">Value</th>
                        <th class="px-4 py-2.5">Status</th>
                        <th class="px-4 py-2.5">Response</th>
                        <th class="px-4 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-zinc-100">
                      @for (evt of tenantAdmin.pixelEvents(); track evt.id) {
                        <tr>
                          <td class="px-4 py-2.5 font-mono font-semibold">{{ evt.orderNumber || evt.orderId }}</td>
                          <td class="px-4 py-2.5">{{ evt.eventName }}</td>
                          <td class="px-4 py-2.5 font-mono tabular-nums">৳{{ evt.eventValue | number }}</td>
                          <td class="px-4 py-2.5 font-mono font-semibold" [class]="evt.status === 'sent' || evt.status === 'SENT' ? 'text-emerald-700' : evt.status === 'permanent_failed' || evt.status === 'FAILED' ? 'text-red-600' : 'text-amber-700'">
                            {{ evt.status }}
                          </td>
                          <td class="px-4 py-2.5 max-w-xs truncate text-zinc-500">{{ evt.lastResponse }}</td>
                          <td class="px-4 py-2.5 text-right">
                            @if (evt.status !== 'sent' && evt.status !== 'SENT' && evt.status !== 'suppressed') {
                              <button
                                type="button"
                                (click)="retryPixel(evt)"
                                class="rounded border border-zinc-200 bg-white px-2.5 py-1 font-medium text-zinc-900 hover:bg-zinc-100"
                              >
                                Dispatch CAPI
                              </button>
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </div>
          </div>
        }

        <!-- 6. SMS GATEWAY -->
        @case ('sms') {
          <form [formGroup]="smsForm" (ngSubmit)="saveSmsSecrets()" class="max-w-xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
            <h1 class="text-base font-bold text-zinc-950">SMS Gateway Configuration</h1>
            <label class="block font-medium text-zinc-700">
              <span>SMS API Key (Greenweb / ElitBuzz)</span>
              <input formControlName="smsApiKey" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
            </label>
            <label class="block font-medium text-zinc-700">
              <span>Masking / Sender ID</span>
              <input formControlName="smsSenderId" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
            </label>
            <button type="submit" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
              Save SMS Gateway
            </button>
          </form>
        }

        <!-- 7. CHAT MANAGE + EXTERNAL CHAT DESK -->
        @case ('chat-manage') {
          <form [formGroup]="chatForm" (ngSubmit)="saveChatSettings()" class="max-w-xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
            <h1 class="text-base font-bold text-zinc-950">WhatsApp, Messenger & External Chat Desk</h1>
            <label class="block font-medium text-zinc-700">
              <span>WhatsApp Support Number</span>
              <input formControlName="whatsappNumber" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
            </label>
            <label class="block font-medium text-zinc-700">
              <span>Messenger Page ID</span>
              <input formControlName="messengerPageId" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
            </label>
            <label class="block font-medium text-zinc-700">
              <span>External Chat Desk Webhook / Portal URL</span>
              <input formControlName="externalDeskUrl" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
            </label>
            <button type="submit" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
              Save Chat Integration
            </button>
          </form>
        }

        <!-- 8. CUSTOM DOMAIN -->
        @case ('add-custom-domain') {
          <form [formGroup]="domainForm" (ngSubmit)="saveCustomDomain()" class="max-w-xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
            <h1 class="text-base font-bold text-zinc-950">Custom Storefront Domain</h1>
            <div class="rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-1 text-zinc-700">
              <p class="font-semibold text-zinc-950">DNS CNAME Record Target:</p>
              <p>Point your domain <span class="font-mono">www.yourbrand.com</span> CNAME to <span class="font-mono font-semibold">cname.ecomsentrix.com</span></p>
              <p>Verification Status: <span class="font-mono font-semibold">{{ saas.activeTenant()?.domainVerified ? 'VERIFIED' : 'PENDING_DNS_VERIFY' }}</span></p>
            </div>
            <label class="block font-medium text-zinc-700">
              <span>Domain Name</span>
              <input formControlName="customDomain" placeholder="shop.yourbrand.com" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
            </label>
            <button type="submit" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
              Save Custom Domain
            </button>
          </form>
        }

        <!-- 9. ACCOUNTS & OFFICE ERP V2 PREVIEW -->
        @case ('accounts-preview') {
          <div class="space-y-6 text-xs">
            <div class="rounded-xl border border-zinc-200 bg-white p-5">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 class="text-lg font-bold text-zinc-950">Accounts, COGS & Stock Valuation Ledger (V2 ERP Hook)</h1>
                  <p class="mt-0.5 text-zinc-600">
                    Powered by immutable order item cost snapshots & automated stock movement auditing.
                  </p>
                </div>
              </div>

              <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div class="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                  <p class="text-zinc-500">Delivered Sales Revenue</p>
                  <p class="mt-1 font-mono text-xl font-bold tabular-nums text-zinc-950">৳{{ ledgerSummary().deliveredSales | number }}</p>
                </div>
                <div class="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                  <p class="text-zinc-500">Delivered COGS (Purchase Cost)</p>
                  <p class="mt-1 font-mono text-xl font-bold tabular-nums text-zinc-950">৳{{ ledgerSummary().deliveredCogs | number }}</p>
                </div>
                <div class="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                  <p class="text-zinc-500">Delivered Gross Profit</p>
                  <p class="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700">৳{{ ledgerSummary().grossProfit | number }}</p>
                </div>
                <div class="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                  <p class="text-zinc-500">Current Stock Cost Valuation</p>
                  <p class="mt-1 font-mono text-xl font-bold tabular-nums text-zinc-950">৳{{ ledgerSummary().stockValuation | number }}</p>
                </div>
              </div>
            </div>

            <!-- Immutable Stock Movement Audit Ledger -->
            <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
              <div class="border-b border-zinc-200 px-5 py-3">
                <h2 class="text-sm font-semibold text-zinc-950">Immutable Stock Movement Audit Trail ({{ tenantAdmin.stockMovements().length }})</h2>
              </div>
              @if (tenantAdmin.stockMovements().length === 0) {
                <p class="p-6 text-center text-zinc-500">
                  Stock ledger entries appear automatically when orders are Confirmed, Cancelled, Returned, or Adjusted inline.
                </p>
              } @else {
                <div class="overflow-x-auto">
                  <table class="w-full text-left">
                    <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                      <tr>
                        <th class="px-4 py-2.5">Product</th>
                        <th class="px-4 py-2.5">Movement</th>
                        <th class="px-4 py-2.5">Qty Delta</th>
                        <th class="px-4 py-2.5">Unit Cost</th>
                        <th class="px-4 py-2.5">Note</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-zinc-100">
                      @for (m of tenantAdmin.stockMovements(); track m.id) {
                        <tr>
                          <td class="px-4 py-2.5 font-medium text-zinc-950">{{ m.productName || m.productId }}</td>
                          <td class="px-4 py-2.5 font-mono">{{ m.movementType }}</td>
                          <td class="px-4 py-2.5 font-mono font-bold tabular-nums" [class]="m.qtyDelta < 0 ? 'text-red-600' : 'text-emerald-700'">
                            {{ m.qtyDelta > 0 ? '+' + m.qtyDelta : m.qtyDelta }}
                          </td>
                          <td class="px-4 py-2.5 font-mono tabular-nums">৳{{ m.unitCostSnapshot | number }}</td>
                          <td class="px-4 py-2.5 text-zinc-500">{{ m.note }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </div>
          </div>
        }

        <!-- 10. CUSTOMERS CRM -->
        @case ('customers') {
          <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden text-xs">
            <div class="border-b border-zinc-200 px-5 py-4">
              <h1 class="text-base font-bold text-zinc-950">Customer Intelligence & Repeat Buyer CRM</h1>
            </div>
            @if (derivedCustomers().length === 0) {
              <p class="p-8 text-center text-zinc-500">Customers appear automatically from orders placed in your store.</p>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left">
                  <thead class="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                    <tr>
                      <th class="px-4 py-3">Customer</th>
                      <th class="px-4 py-3">Phone</th>
                      <th class="px-4 py-3">Orders</th>
                      <th class="px-4 py-3">Total Spent</th>
                      <th class="px-4 py-3 text-right">Contact</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-zinc-100">
                    @for (c of derivedCustomers(); track c.phone) {
                      <tr>
                        <td class="px-4 py-3 font-semibold text-zinc-950">{{ c.name }}</td>
                        <td class="px-4 py-3 font-mono">{{ c.phone }}</td>
                        <td class="px-4 py-3 font-mono tabular-nums">{{ c.totalOrders }}</td>
                        <td class="px-4 py-3 font-mono font-semibold tabular-nums">৳{{ c.totalSpent | number }}</td>
                        <td class="px-4 py-3 text-right">
                          <a [href]="'https://wa.me/88' + c.phone" target="_blank" rel="noopener noreferrer" class="font-medium text-emerald-700 hover:underline">
                            WhatsApp
                          </a>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        }

        <!-- 11. NOTIFICATIONS -->
        @case ('notifications') {
          <div class="rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-100 text-xs">
            <div class="px-5 py-4 flex items-center justify-between">
              <h1 class="text-base font-bold text-zinc-950">Store Notifications</h1>
              <span class="font-mono text-zinc-500">{{ tenantAdmin.unreadNotificationCount() }} Unread</span>
            </div>
            @if (tenantAdmin.notifications().length === 0) {
              <p class="p-8 text-center text-zinc-500">No store notifications yet.</p>
            } @else {
              @for (n of tenantAdmin.notifications(); track n.id) {
                <div class="flex items-center justify-between gap-4 px-5 py-3.5" [class]="!n.isRead ? 'bg-zinc-50' : ''">
                  <div>
                    <p class="font-semibold text-zinc-950">{{ n.title }}</p>
                    <p class="mt-0.5 text-zinc-600">{{ n.body }}</p>
                  </div>
                  @if (!n.isRead) {
                    <button type="button" (click)="tenantAdmin.markNotificationRead(n)" class="rounded border border-zinc-200 bg-white px-2.5 py-1 font-medium text-zinc-800 hover:bg-zinc-100">
                      Mark Read
                    </button>
                  }
                </div>
              }
            }
          </div>
        }

        <!-- 12. SUPPORT TICKETS -->
        @case ('support') {
          <div class="grid gap-6 lg:grid-cols-2 text-xs">
            <form [formGroup]="supportForm" (ngSubmit)="submitSupport()" class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
              <h1 class="text-base font-bold text-zinc-950">Open SaaS Support Ticket</h1>
              <label class="block font-medium text-zinc-700">
                <span>Subject</span>
                <input formControlName="subject" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Priority</span>
                <select formControlName="priority" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2">
                  <option value="NORMAL">Normal</option>
                  <option value="URGENT">Urgent</option>
                  <option value="LOW">Low</option>
                </select>
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Message</span>
                <textarea formControlName="message" rows="4" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2"></textarea>
              </label>
              <button type="submit" [disabled]="supportForm.invalid" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
                Submit Ticket
              </button>
            </form>

            <div class="rounded-xl border border-zinc-200 bg-white p-6 space-y-3">
              <h2 class="text-sm font-semibold text-zinc-950">My Tickets ({{ myTickets().length }})</h2>
              @for (tkt of myTickets(); track tkt.id) {
                <div class="rounded-lg border border-zinc-200 p-3 space-y-1">
                  <div class="flex justify-between font-semibold text-zinc-950">
                    <span>{{ tkt.subject }}</span>
                    <span class="font-mono text-[11px]">{{ tkt.status }}</span>
                  </div>
                  <p class="text-zinc-600">{{ tkt.message }}</p>
                  @if (tkt.adminReply) {
                    <p class="mt-2 rounded bg-zinc-50 p-2 text-zinc-800"><strong>Platform Reply:</strong> {{ tkt.adminReply }}</p>
                  }
                </div>
              }
            </div>
          </div>
        }

        <!-- 13. STAFF RBAC -->
        @case ('staff') {
          <div class="grid gap-6 lg:grid-cols-2 text-xs">
            <form [formGroup]="staffForm" (ngSubmit)="addStaff()" class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
              <h1 class="text-base font-bold text-zinc-950">Add Team Member (RBAC)</h1>
              <input formControlName="uid" placeholder="Staff Firebase UID" class="w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              <input formControlName="displayName" placeholder="Full Name" class="w-full rounded-lg border border-zinc-200 px-3 py-2" />
              <input formControlName="email" placeholder="staff@email.com" class="w-full rounded-lg border border-zinc-200 px-3 py-2" />
              <select formControlName="role" class="w-full rounded-lg border border-zinc-200 px-3 py-2">
                <option value="MANAGER">Store Manager</option>
                <option value="ORDER_HANDLER">Order Handler</option>
                <option value="ACCOUNTANT">Accountant</option>
              </select>
              <button type="submit" [disabled]="staffForm.invalid" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
                Assign Staff Member
              </button>
            </form>

            <div class="rounded-xl border border-zinc-200 bg-white p-6 space-y-3">
              <h2 class="text-sm font-semibold text-zinc-950">Active Staff ({{ tenantAdmin.members().length }})</h2>
              @for (m of tenantAdmin.members(); track m.uid) {
                <div class="flex items-center justify-between rounded-lg border border-zinc-200 p-3">
                  <div>
                    <p class="font-semibold text-zinc-950">{{ m.displayName }}</p>
                    <p class="text-zinc-500">{{ m.email }}</p>
                  </div>
                  <span class="font-mono font-semibold text-zinc-800">{{ m.role }}</span>
                </div>
              }
            </div>
          </div>
        }

        <!-- 13b. SEPARATE OPTIONAL MODULE: STAFF & AGENT OFFICE APP -->
        @case ('staff-office') {
          <div class="space-y-6 text-xs">
            <div class="rounded-xl border border-zinc-200 bg-white p-6">
              <div class="flex flex-wrap items-start justify-between gap-4">
                <div class="max-w-2xl">
                  <span class="font-mono text-[11px] font-semibold text-zinc-500">SEPARATE OPTIONAL ADD-ON MODULE</span>
                  <h1 class="mt-1 text-lg font-bold text-zinc-950">Agent Attendance, Office Hours & Telesales Stock Desk</h1>
                  <p class="mt-1.5 text-zinc-600 leading-relaxed">
                    Designed as a standalone workspace separate from Store Accounts ERP so your call-center and office staff can punch daily attendance, check live multi-store stock on calls, and track 5-day future customer follow-ups without touching financial ledgers.
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <a
                    routerLink="/admin/staff"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 font-medium text-zinc-900 hover:bg-zinc-100"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">badge</mat-icon>
                    <span>Manage Staff Roles (RBAC)</span>
                  </a>
                </div>
              </div>
            </div>

            <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div class="rounded-xl border border-zinc-200 bg-white p-5 space-y-2">
                <mat-icon class="!text-[22px] text-zinc-900">fingerprint</mat-icon>
                <h2 class="text-sm font-semibold text-zinc-950">Daily Office Check-In / Out</h2>
                <p class="text-zinc-600">
                  One-tap office attendance punch-in & shift sign-out synced cleanly with your active store staff list.
                </p>
                <p class="pt-1 font-mono text-[11px] text-emerald-700">Planned Standalone Agent View</p>
              </div>

              <div class="rounded-xl border border-zinc-200 bg-white p-5 space-y-2">
                <mat-icon class="!text-[22px] text-zinc-900">schedule</mat-icon>
                <h2 class="text-sm font-semibold text-zinc-950">Monthly Hours & Shift Counter</h2>
                <p class="text-zinc-600">
                  Automatic daily & monthly working hour totals per office staff member ready for salary sheet export.
                </p>
                <p class="pt-1 font-mono text-[11px] text-emerald-700">Attendance Ledger Ready</p>
              </div>

              <div class="rounded-xl border border-zinc-200 bg-white p-5 space-y-2">
                <mat-icon class="!text-[22px] text-zinc-900">inventory</mat-icon>
                <h2 class="text-sm font-semibold text-zinc-950">Live Agent Stock Checker</h2>
                <p class="text-zinc-600">
                  Telesales agents instantly verify real-time SKU & variant availability while speaking with buyers on phone/WhatsApp.
                </p>
                <p class="pt-1 font-mono text-[11px] text-zinc-500">Reads tenantProducts live stockQty</p>
              </div>

              <div class="rounded-xl border border-zinc-200 bg-white p-5 space-y-2">
                <mat-icon class="!text-[22px] text-zinc-900">notifications_active</mat-icon>
                <h2 class="text-sm font-semibold text-zinc-950">5-Day Follow-Up Reminders</h2>
                <p class="text-zinc-600">
                  Log call notes when a buyer asks to order later and surface automatic follow-up alerts after 5 days.
                </p>
                <p class="pt-1 font-mono text-[11px] text-zinc-500">Future Order Pipeline</p>
              </div>
            </div>
          </div>
        }

        <!-- 14. TIKTOK PIXEL & EVENTS API -->
        @case ('tiktok-pixel') {
          <div class="space-y-6 text-xs max-w-3xl">
            <form [formGroup]="marketingForm" (ngSubmit)="saveMarketingSettings('TikTok Pixel configuration saved')" class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
              <div>
                <h1 class="text-base font-bold text-zinc-950">TikTok Pixel & Events API</h1>
                <p class="mt-0.5 text-zinc-600">Use both Pixel ID and Events API Access Token for deduplicated server + browser tracking.</p>
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <label class="block font-medium text-zinc-700">
                  <span>TikTok Pixel ID</span>
                  <input formControlName="tiktokPixelId" placeholder="C9A8B7D6E5F4" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
                </label>
                <label class="block font-medium text-zinc-700">
                  <span>TikTok Access Token (Vaulted)</span>
                  <input formControlName="tiktokAccessToken" type="password" placeholder="Paste Events API token" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
                </label>
              </div>
              <label class="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 font-medium text-zinc-800">
                <input type="checkbox" formControlName="tiktokTestMode" class="rounded border-zinc-300" />
                <span>Enable Test Event Mode (Verify pulses inside TikTok Events Manager)</span>
              </label>
              <button type="submit" [disabled]="saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
                {{ saving() ? 'Saving...' : 'Save TikTok Tracking' }}
              </button>
            </form>

            <div class="rounded-xl border border-zinc-200 bg-white p-6 space-y-3">
              <h2 class="text-sm font-semibold text-zinc-950">TikTok Setup Guideline</h2>
              <div class="rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-1">
                <p class="font-semibold text-zinc-900">1. Create a TikTok Pixel</p>
                <p class="text-zinc-600">Open TikTok Ads Manager -> Assets -> Events, create a Web Pixel, and paste the Pixel ID above.</p>
              </div>
              <div class="rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-1">
                <p class="font-semibold text-zinc-900">2. Generate Events API Token</p>
                <p class="text-zinc-600">Under your Pixel Settings tab, click Generate Access Token to keep conversion attribution accurate even with iOS blockers.</p>
              </div>
              <div class="rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-1">
                <p class="font-semibold text-zinc-900">3. Automatic Event Deduplication</p>
                <p class="text-zinc-600">Every checkout attaches a unique event_id to prevent double counting between browser Pixel and server Events API.</p>
              </div>
            </div>
          </div>
        }

        <!-- 15. GOOGLE TAG MANAGER & GA4 DATA LAYER -->
        @case ('google-tag-manager') {
          <div class="space-y-6 text-xs max-w-3xl">
            <form [formGroup]="marketingForm" (ngSubmit)="saveMarketingSettings('Google Tag Manager settings saved')" class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
              <div>
                <h1 class="text-base font-bold text-zinc-950">Google Tag Manager (GTM)</h1>
                <p class="mt-0.5 text-zinc-600">Enable enhanced GA4 ecommerce dataLayer telemetry across storefront product & checkout journeys.</p>
              </div>
              <label class="block font-medium text-zinc-700">
                <span>GTM Container ID</span>
                <input formControlName="gtmContainerId" placeholder="GTM-XXXXXXX" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 font-medium text-zinc-800">
                <input type="checkbox" formControlName="gtmManageMetaPixel" class="rounded border-zinc-300" />
                <span>Manage Meta Pixel inside GTM Container (avoids duplicate direct browser pixel triggers)</span>
              </label>
              <button type="submit" [disabled]="saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
                {{ saving() ? 'Updating...' : 'Update GTM Settings' }}
              </button>
            </form>

            <div class="rounded-xl border border-zinc-200 bg-white p-6 space-y-3">
              <h2 class="text-sm font-semibold text-zinc-950">Built-In Standard GA4 DataLayer Events</h2>
              <p class="text-zinc-600">Once your GTM Container ID is saved, your public storefront & campaign landing pages automatically push standard events:</p>
              <div class="flex flex-wrap gap-2 pt-1 font-mono text-[11px] text-zinc-800">
                <span class="rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1">view_item</span>
                <span class="rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1">add_to_cart</span>
                <span class="rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1">begin_checkout</span>
                <span class="rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1">purchase</span>
              </div>
            </div>
          </div>
        }

        <!-- 16. FACEBOOK CATALOG LIVE CSV FEED -->
        @case ('facebook-catalog') {
          <form [formGroup]="marketingForm" (ngSubmit)="saveMarketingSettings('Facebook Catalog feed settings saved')" class="max-w-2xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
            <div>
              <h1 class="text-base font-bold text-zinc-950">Facebook Catalog CSV Feed</h1>
              <p class="mt-0.5 text-zinc-600">Sync active storefront SKUs directly to Meta Commerce Manager using a live scheduled CSV data feed.</p>
            </div>
            <label class="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 font-medium text-zinc-800">
              <input type="checkbox" formControlName="facebookCatalogEnabled" class="rounded border-zinc-300" />
              <span>Enable Public Facebook Catalog CSV Endpoint</span>
            </label>

            <div class="space-y-2">
              <label class="block font-medium text-zinc-700">
                <span>Live Commerce Manager Feed URL</span>
                <div class="mt-1 flex gap-2">
                  <input [value]="facebookCatalogCsvUrl()" readonly class="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-zinc-800" />
                  <button
                    type="button"
                    (click)="copyCatalogCsvUrl()"
                    class="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 font-medium text-zinc-800 hover:bg-zinc-100 whitespace-nowrap shrink-0"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4">content_copy</mat-icon>
                    <span>Copy URL</span>
                  </button>
                </div>
              </label>
              <div class="flex flex-wrap items-center gap-3 pt-1">
                <a
                  [href]="facebookCatalogCsvUrl()"
                  target="_blank"
                  rel="noopener"
                  class="inline-flex items-center gap-1.5 font-medium text-zinc-800 underline decoration-zinc-300 hover:decoration-zinc-950"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">download</mat-icon>
                  <span>Open / Download Live CSV Feed</span>
                </a>
                <span class="text-zinc-500">·</span>
                <span class="text-zinc-500">Columns: id, title, description, availability, condition, price, link, image_link, brand</span>
              </div>
            </div>

            <button type="submit" [disabled]="saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
              {{ saving() ? 'Saving...' : 'Save Catalog Sync Settings' }}
            </button>
          </form>
        }

        <!-- 17. GOOGLE SEARCH CONSOLE -->
        @case ('google-console') {
          <form [formGroup]="marketingForm" (ngSubmit)="saveMarketingSettings('Google Search Console token saved')" class="max-w-2xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
            <div>
              <h1 class="text-base font-bold text-zinc-950">Google Search Console Verification</h1>
              <p class="mt-0.5 text-zinc-600">Verify storefront domain ownership with your HTML meta tag content token for indexing & rich search results.</p>
            </div>
            <label class="block font-medium text-zinc-700">
              <span>Google Site Verification Content Token</span>
              <input formControlName="googleSiteVerification" placeholder="e.g. aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
            </label>
            <button type="submit" [disabled]="saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
              {{ saving() ? 'Saving...' : 'Save Verification Token' }}
            </button>
          </form>
        }

        <!-- 18. SOCIAL LOGIN -->
        @case ('social-login') {
          <form [formGroup]="marketingForm" (ngSubmit)="saveMarketingSettings('Social login configuration saved')" class="max-w-2xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
            <div>
              <h1 class="text-base font-bold text-zinc-950">Customer Social Login (Google & Facebook)</h1>
              <p class="mt-0.5 text-zinc-600">Allow returning storefront shoppers to auto-fill their saved address & order history in one click.</p>
            </div>
            <label class="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 font-medium text-zinc-800">
              <input type="checkbox" formControlName="socialLoginGoogleEnabled" class="rounded border-zinc-300" />
              <span>Enable Google 1-Tap Customer Autofill on Storefront Checkout</span>
            </label>
            <label class="block font-medium text-zinc-700">
              <span>Facebook Login App ID (Optional)</span>
              <input formControlName="socialLoginFacebookAppId" placeholder="123456789012345" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
            </label>
            <button type="submit" [disabled]="saving()" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
              {{ saving() ? 'Saving...' : 'Save Social Login Settings' }}
            </button>
          </form>
        }

        <!-- 19. MANAGE OFFERS HUB -->
        @case ('manage-offer') {
          <div class="space-y-6 text-xs max-w-4xl">
            <div class="rounded-xl border border-zinc-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 class="text-base font-bold text-zinc-950">Offers, Promo Coupons & Campaign Funnels</h1>
                <p class="mt-0.5 text-zinc-600">Manage live storefront checkout coupon codes and launch single-product ad landing pages.</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <a
                  routerLink="/admin/marketing/offers"
                  class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 font-medium text-white hover:bg-zinc-800"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">local_offer</mat-icon>
                  <span>Open Offers & Coupons Manager</span>
                </a>
                <a
                  routerLink="/admin/landing-pages"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 font-medium text-zinc-900 hover:bg-zinc-100"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4">campaign</mat-icon>
                  <span>Landing Page Builder</span>
                </a>
              </div>
            </div>

            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <a
                routerLink="/admin/marketing/offers"
                class="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white p-6 text-center hover:border-zinc-900 hover:bg-zinc-50 transition-colors"
              >
                <mat-icon class="!text-[26px] text-zinc-800">add</mat-icon>
                <span class="mt-1 font-semibold text-zinc-950">Add New Offer / Coupon</span>
                <span class="mt-0.5 text-zinc-500">Percent or Flat BDT discounts</span>
              </a>

              @for (offer of marketing.offers(); track offer.id) {
                <div class="rounded-xl border border-zinc-200 bg-white p-5 flex flex-col justify-between space-y-3">
                  <div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-mono font-bold text-zinc-950">{{ offer.code }}</span>
                      <span [class]="offer.active ? 'text-emerald-700 font-medium' : 'text-zinc-500'">
                        {{ offer.active ? 'Active' : 'Paused' }}
                      </span>
                    </div>
                    <p class="mt-1 font-semibold text-zinc-900">{{ offer.title }}</p>
                    <p class="mt-0.5 text-zinc-600 tabular-nums">
                      @if (offer.discountType === 'PERCENT') {
                        {{ offer.discountValue }}% off · Min ৳{{ offer.minOrderBdt }}
                      } @else {
                        ৳{{ offer.discountValue }} flat off · Min ৳{{ offer.minOrderBdt }}
                      }
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="marketing.toggleOfferActive(offer)"
                    class="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-medium text-zinc-800 hover:bg-zinc-100"
                  >
                    {{ offer.active ? 'Pause Offer' : 'Activate Offer' }}
                  </button>
                </div>
              }
            </div>
          </div>
        }

        <!-- 20. PROFILE & GENERAL OPERATION SETTINGS -->
        @default {
          <form [formGroup]="generalForm" (ngSubmit)="saveGeneralSettings()" class="max-w-xl rounded-xl border border-zinc-200 bg-white p-6 space-y-4 text-xs">
            <h1 class="text-base font-bold text-zinc-950">{{ sectionTitle() }}</h1>
            <label class="block font-medium text-zinc-700">
              <span>Store Name</span>
              <input formControlName="name" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
            </label>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block font-medium text-zinc-700">
                <span>Currency Symbol</span>
                <input formControlName="currencySymbol" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Invoice Number Prefix</span>
                <input formControlName="invoicePrefix" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
            </div>
            <label class="block font-medium text-zinc-700">
              <span>Invoice Footer Note</span>
              <input formControlName="invoiceFooterNote" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2" />
            </label>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block font-medium text-zinc-700">
                <span>Duplicate Order Guard (Minutes)</span>
                <input formControlName="duplicateGuardMinutes" type="number" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
              <label class="block font-medium text-zinc-700">
                <span>Low Stock Alert Threshold</span>
                <input formControlName="defaultLowStockThreshold" type="number" class="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono" />
              </label>
            </div>
            <button type="submit" class="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white hover:bg-zinc-800">
              Save Operational Settings
            </button>
          </form>
        }
      }
      </div>
    </div>
  `,
})
export class AdminSettingDetailPage {
  readonly saas = inject(SaasStoreService);
  readonly tenantAdmin = inject(TenantAdminService);
  readonly marketing = inject(TenantMarketingService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  private readonly routeKey = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('settingKey') || '')),
    { initialValue: '' },
  );

  readonly activeSection = computed(
    () => this.route.snapshot.data['section'] || this.routeKey() || 'profile',
  );

  readonly sectionTitle = computed(() => {
    const sec = this.activeSection();
    const featKey = SETTING_TO_FEATURE_KEY[sec];
    const feat = featKey ? this.saas.features().find((f) => f.key === featKey) : undefined;
    if (feat) return feat.name;
    return sec.replace(/-/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
  });

  readonly requiredFeature = computed(() => {
    const key = SETTING_TO_FEATURE_KEY[this.activeSection()];
    return key ? this.saas.features().find((f) => f.key === key) : undefined;
  });

  readonly featureUnlocked = computed(() => {
    const key = SETTING_TO_FEATURE_KEY[this.activeSection()];
    return !key || this.saas.hasFeature(key);
  });

  readonly saving = signal(false);
  readonly fraudLoading = signal(false);
  readonly fraudTestResult = signal<FraudCheckResult | null>(null);

  readonly deliveryForm = this.fb.nonNullable.group({
    insideDhakaCharge: [60],
    outsideDhakaCharge: [120],
    freeDeliveryAbove: [2500],
    estimatedDaysInside: ['24–48 Hours'],
    estimatedDaysOutside: ['2–4 Days'],
  });

  readonly courierForm = this.fb.nonNullable.group({
    steadfastApiKey: [''],
    steadfastSecretKey: [''],
    pathaoClientId: [''],
    pathaoClientSecret: [''],
  });

  readonly paymentForm = this.fb.nonNullable.group({
    codEnabled: [true],
    bkashEnabled: [true],
    nagadEnabled: [true],
    advanceDeliveryOnlyOnHighRisk: [true],
    bkashAppKey: [''],
    nagadMerchantId: [''],
  });

  readonly fraudForm = this.fb.nonNullable.group({
    enabled: [true],
    autoCheckOnCheckout: [true],
    minSafeSuccessRate: [65],
    fraudApiKey: [''],
  });

  readonly fraudTestForm = this.fb.nonNullable.group({
    phone: ['01819556679', Validators.required],
  });

  readonly pixelForm = this.fb.nonNullable.group({
    pixelId: [''],
    isolateModeEnabled: [true],
    delayCapiUntil: ['order_confirm' as DelayCapiMilestone],
    metaCapiAccessToken: [''],
    metaTestEventCode: [''],
  });

  readonly smsForm = this.fb.nonNullable.group({
    smsApiKey: [''],
    smsSenderId: [''],
  });

  readonly chatForm = this.fb.nonNullable.group({
    whatsappNumber: [''],
    messengerPageId: [''],
    externalDeskUrl: [''],
  });

  readonly domainForm = this.fb.nonNullable.group({
    customDomain: [''],
  });

  readonly supportForm = this.fb.nonNullable.group({
    subject: ['', Validators.required],
    priority: ['NORMAL' as 'LOW' | 'NORMAL' | 'URGENT'],
    message: ['', Validators.required],
  });

  readonly staffForm = this.fb.nonNullable.group({
    uid: ['', Validators.required],
    displayName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    role: ['MANAGER' as TenantRole],
  });

  readonly generalForm = this.fb.nonNullable.group({
    name: [''],
    currencySymbol: ['৳'],
    invoicePrefix: ['INV'],
    invoiceFooterNote: [''],
    duplicateGuardMinutes: [15],
    defaultLowStockThreshold: [5],
  });

  readonly marketingForm = this.fb.nonNullable.group({
    tiktokPixelId: [''],
    tiktokAccessToken: [''],
    tiktokTestMode: [false],
    gtmContainerId: [''],
    gtmManageMetaPixel: [false],
    facebookCatalogEnabled: [false],
    googleSiteVerification: [''],
    socialLoginGoogleEnabled: [false],
    socialLoginFacebookAppId: [''],
  });

  readonly facebookCatalogCsvUrl = computed(() => {
    const slug = this.saas.activeTenant()?.slug || 'your-store';
    const origin = isPlatformBrowser(this.platformId)
      ? this.doc.location?.origin || 'https://ecomsentrix.app'
      : 'https://ecomsentrix.app';
    return `${origin}/api/v1/catalog/${slug}/feed.csv`;
  });

  readonly ledgerSummary = computed(() => {
    let deliveredSales = 0;
    let deliveredCogs = 0;
    for (const o of this.tenantAdmin.orders()) {
      if (o.orderStatus === 'DELIVERED' || o.orderStatus === 'CONFIRMED') {
        deliveredSales += o.subtotalSaleSnapshot;
        deliveredCogs += o.subtotalCostSnapshot;
      }
    }
    const stockValuation = this.tenantAdmin
      .products()
      .reduce((acc, p) => acc + p.stockQty * p.purchaseCost, 0);
    return {
      deliveredSales,
      deliveredCogs,
      grossProfit: deliveredSales - deliveredCogs,
      stockValuation,
    };
  });

  readonly derivedCustomers = computed(() => {
    const mapByPhone = new Map<string, { name: string; phone: string; totalOrders: number; totalSpent: number }>();
    for (const o of this.tenantAdmin.orders()) {
      const prev = mapByPhone.get(o.customerPhone);
      if (prev) {
        prev.totalOrders += 1;
        prev.totalSpent += o.grandTotal;
      } else {
        mapByPhone.set(o.customerPhone, {
          name: o.customerName,
          phone: o.customerPhone,
          totalOrders: 1,
          totalSpent: o.grandTotal,
        });
      }
    }
    return Array.from(mapByPhone.values());
  });

  readonly myTickets = computed(() => {
    const tid = this.saas.activeTenant()?.id;
    return this.saas.supportTickets().filter((t) => !tid || t.tenantId === tid);
  });

  constructor() {
    effect(() => {
      const t = this.saas.activeTenant();
      const s = this.tenantAdmin.secrets();
      if (!t) return;

      if (t.deliveryConfig) {
        this.deliveryForm.patchValue(t.deliveryConfig);
      }
      this.paymentForm.patchValue({
        codEnabled: t.paymentMethodsPublic?.codEnabled ?? true,
        bkashEnabled: t.paymentMethodsPublic?.bkashEnabled ?? true,
        nagadEnabled: t.paymentMethodsPublic?.nagadEnabled ?? true,
        advanceDeliveryOnlyOnHighRisk: t.paymentMethodsPublic?.advanceDeliveryOnlyOnHighRisk ?? true,
        bkashAppKey: s?.bkashAppKey ?? '',
        nagadMerchantId: s?.nagadMerchantId ?? '',
      });
      this.courierForm.patchValue({
        steadfastApiKey: s?.steadfastApiKey ?? '',
        steadfastSecretKey: s?.steadfastSecretKey ?? '',
        pathaoClientId: s?.pathaoClientId ?? '',
        pathaoClientSecret: s?.pathaoClientSecret ?? '',
      });
      this.fraudForm.patchValue({
        enabled: t.fraudPublicConfig?.enabled ?? true,
        autoCheckOnCheckout: t.fraudPublicConfig?.autoCheckOnCheckout ?? true,
        minSafeSuccessRate: t.fraudPublicConfig?.minSafeSuccessRate ?? 65,
        fraudApiKey: s?.fraudApiKey ?? '',
      });
      const pxSettings = this.tenantAdmin.pixelSettings();
      this.pixelForm.patchValue({
        pixelId: pxSettings?.pixelId || t.pixelPublicConfig?.pixelId || '',
        isolateModeEnabled: pxSettings?.isolationEnabled ?? t.pixelPublicConfig?.isolateModeEnabled ?? true,
        delayCapiUntil: pxSettings?.delayCapiUntil ?? t.pixelPublicConfig?.delayCapiUntil ?? 'order_confirm',
        metaCapiAccessToken: '',
        metaTestEventCode: pxSettings?.testEventCode || s?.metaTestEventCode || '',
      });
      this.smsForm.patchValue({
        smsApiKey: s?.smsApiKey ?? '',
        smsSenderId: s?.smsSenderId ?? '',
      });
      this.chatForm.patchValue({
        whatsappNumber: t.chatWidgetConfig?.whatsappNumber ?? '',
        messengerPageId: t.chatWidgetConfig?.messengerPageId ?? '',
        externalDeskUrl: t.chatWidgetConfig?.externalDeskUrl ?? '',
      });
      this.domainForm.patchValue({
        customDomain: t.customDomain ?? '',
      });
      this.generalForm.patchValue({
        name: t.name,
        currencySymbol: t.currencySymbol ?? '৳',
        invoicePrefix: t.invoiceSettings?.prefix ?? 'INV',
        invoiceFooterNote: t.invoiceSettings?.footerNote ?? '',
        duplicateGuardMinutes: t.orderSettings?.duplicateGuardMinutes ?? 15,
        defaultLowStockThreshold: t.productSettings?.defaultLowStockThreshold ?? 5,
      });
      this.marketingForm.patchValue({
        tiktokPixelId: t.marketingConfig?.tiktokPixelId ?? '',
        tiktokAccessToken: s?.tiktokAccessToken ?? '',
        tiktokTestMode: t.marketingConfig?.tiktokTestMode ?? false,
        gtmContainerId: t.marketingConfig?.gtmContainerId ?? '',
        gtmManageMetaPixel: t.marketingConfig?.gtmManageMetaPixel ?? false,
        facebookCatalogEnabled: t.marketingConfig?.facebookCatalogEnabled ?? false,
        googleSiteVerification: t.marketingConfig?.googleSiteVerification ?? '',
        socialLoginGoogleEnabled: t.marketingConfig?.socialLoginGoogleEnabled ?? false,
        socialLoginFacebookAppId: t.marketingConfig?.socialLoginFacebookAppId ?? '',
      });
    });
  }

  private guardUnlocked(): boolean {
    if (this.featureUnlocked()) return true;
    const feat = this.requiredFeature();
    this.toast.show(
      'Module Locked (Preview Only)',
      feat
        ? `Unlock ${feat.name} in Advance Feature Hub to save changes.`
        : 'Unlock this module in Advance Feature Hub to save changes.',
      'warning',
    );
    return false;
  }

  async saveDelivery(): Promise<void> {
    if (!this.guardUnlocked()) return;
    this.saving.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({ deliveryConfig: this.deliveryForm.getRawValue() });
      this.toast.show('Delivery tariff updated', undefined, 'success');
    } finally {
      this.saving.set(false);
    }
  }

  async saveCourierSecrets(): Promise<void> {
    if (!this.guardUnlocked()) return;
    this.saving.set(true);
    try {
      await this.tenantAdmin.updateTenantSecrets(this.courierForm.getRawValue());
      this.toast.show('Courier credentials vaulted', undefined, 'success');
    } finally {
      this.saving.set(false);
    }
  }

  async savePaymentSettings(): Promise<void> {
    if (!this.guardUnlocked()) return;
    const v = this.paymentForm.getRawValue();
    this.saving.set(true);
    try {
      const existingPm = this.saas.activeTenant()?.paymentMethodsPublic;
      await this.tenantAdmin.updateTenantSettings({
        paymentMethodsPublic: {
          ...(existingPm ?? {}),
          codEnabled: v.codEnabled,
          bkashEnabled: v.bkashEnabled,
          nagadEnabled: v.nagadEnabled,
          sslcommerzEnabled: existingPm?.sslcommerzEnabled ?? false,
          advanceDeliveryOnlyOnHighRisk: v.advanceDeliveryOnlyOnHighRisk,
        },
      });
      await this.tenantAdmin.updateTenantSecrets({
        bkashAppKey: v.bkashAppKey,
        nagadMerchantId: v.nagadMerchantId,
      });
      this.toast.show('Payment settings saved', undefined, 'success');
    } finally {
      this.saving.set(false);
    }
  }

  async saveFraudSettings(): Promise<void> {
    if (!this.guardUnlocked()) return;
    const v = this.fraudForm.getRawValue();
    await this.tenantAdmin.updateTenantSettings({
      fraudPublicConfig: {
        enabled: v.enabled,
        autoCheckOnCheckout: v.autoCheckOnCheckout,
        minSafeSuccessRate: Number(v.minSafeSuccessRate),
      },
    });
    await this.tenantAdmin.updateTenantSecrets({ fraudApiKey: v.fraudApiKey });
    this.toast.show('Fraud Shield settings saved', undefined, 'success');
  }

  async runFraudTest(): Promise<void> {
    if (!this.guardUnlocked()) return;
    this.fraudLoading.set(true);
    try {
      const res = await this.tenantAdmin.runFraudLookup(this.fraudTestForm.getRawValue().phone);
      this.fraudTestResult.set(res);
    } finally {
      this.fraudLoading.set(false);
    }
  }

  async savePixelSettings(): Promise<void> {
    if (!this.guardUnlocked()) return;
    const v = this.pixelForm.getRawValue();
    try {
      await this.tenantAdmin.savePixelConfiguration({
        pixelId: v.pixelId.trim(),
        isolationEnabled: v.isolateModeEnabled,
        delayCapiUntil: v.delayCapiUntil,
        testEventCode: v.metaTestEventCode.trim(),
        ...(v.metaCapiAccessToken.trim() ? { accessToken: v.metaCapiAccessToken.trim() } : {}),
      });
      this.pixelForm.controls.metaCapiAccessToken.setValue('');
      this.toast.show('Meta Pixel Isolate saved', undefined, 'success');
    } catch (err) {
      this.toast.show('Failed to save Pixel settings', err instanceof Error ? err.message : undefined, 'danger');
    }
  }

  async retryPixel(evt: PixelIsolateEvent): Promise<void> {
    if (!this.guardUnlocked()) return;
    await this.tenantAdmin.dispatchPixelEvent(evt);
    this.toast.show('Dispatch triggered', `Order ${evt.orderNumber || evt.orderId} processed.`, 'default');
  }

  async saveSmsSecrets(): Promise<void> {
    if (!this.guardUnlocked()) return;
    await this.tenantAdmin.updateTenantSecrets(this.smsForm.getRawValue());
    this.toast.show('SMS gateway saved', undefined, 'success');
  }

  async saveChatSettings(): Promise<void> {
    if (!this.guardUnlocked()) return;
    await this.tenantAdmin.updateTenantSettings({ chatWidgetConfig: this.chatForm.getRawValue() });
    this.toast.show('Chat desk updated', undefined, 'success');
  }

  async saveCustomDomain(): Promise<void> {
    if (!this.guardUnlocked()) return;
    await this.tenantAdmin.updateTenantSettings({ customDomain: this.domainForm.getRawValue().customDomain.trim() });
    this.toast.show('Custom domain saved', undefined, 'success');
  }

  async submitSupport(): Promise<void> {
    if (this.supportForm.invalid) return;
    const v = this.supportForm.getRawValue();
    await this.tenantAdmin.submitSupportTicket(v.subject, v.message, v.priority);
    this.supportForm.reset({ subject: '', priority: 'NORMAL', message: '' });
  }

  async addStaff(): Promise<void> {
    if (this.staffForm.invalid) return;
    const v = this.staffForm.getRawValue();
    await this.tenantAdmin.addStaffMember(v.uid, v.displayName, v.email, v.role);
    this.staffForm.reset({ uid: '', displayName: '', email: '', role: 'MANAGER' });
    this.toast.show('Staff added', v.displayName, 'success');
  }

  async saveGeneralSettings(): Promise<void> {
    if (!this.guardUnlocked()) return;
    const v = this.generalForm.getRawValue();
    const t = this.saas.activeTenant();
    await this.tenantAdmin.updateTenantSettings({
      name: v.name.trim() || t?.name,
      currencySymbol: v.currencySymbol || '৳',
      invoiceSettings: {
        prefix: v.invoicePrefix,
        footerNote: v.invoiceFooterNote,
      },
      orderSettings: {
        autoConfirm: t?.orderSettings?.autoConfirm ?? false,
        duplicateGuardMinutes: Number(v.duplicateGuardMinutes),
        preOrderEnabled: t?.orderSettings?.preOrderEnabled ?? true,
      },
      productSettings: {
        defaultLowStockThreshold: Number(v.defaultLowStockThreshold),
        allowOutOfStockOrder: t?.productSettings?.allowOutOfStockOrder ?? false,
      },
    });
    this.toast.show('Store settings updated', undefined, 'success');
  }

  async saveMarketingSettings(successMsg: string): Promise<void> {
    if (!this.guardUnlocked()) return;
    const v = this.marketingForm.getRawValue();
    this.saving.set(true);
    try {
      await this.tenantAdmin.updateTenantSettings({
        marketingConfig: {
          tiktokPixelId: v.tiktokPixelId.trim(),
          tiktokTestMode: v.tiktokTestMode,
          gtmContainerId: v.gtmContainerId.trim(),
          gtmManageMetaPixel: v.gtmManageMetaPixel,
          facebookCatalogEnabled: v.facebookCatalogEnabled,
          googleSiteVerification: v.googleSiteVerification.trim(),
          socialLoginGoogleEnabled: v.socialLoginGoogleEnabled,
          socialLoginFacebookAppId: v.socialLoginFacebookAppId.trim(),
        },
      });
      if (this.activeSection() === 'tiktok-pixel') {
        await this.tenantAdmin.updateTenantSecrets({
          tiktokAccessToken: v.tiktokAccessToken.trim(),
        });
      }
      this.toast.show(successMsg, undefined, 'success');
    } finally {
      this.saving.set(false);
    }
  }

  async copyCatalogCsvUrl(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    const url = this.facebookCatalogCsvUrl();
    try {
      await navigator.clipboard.writeText(url);
      this.toast.show('Feed URL copied', 'Paste this URL inside Meta Commerce Manager.', 'success');
    } catch {
      this.toast.show('Copy ready', url, 'default');
    }
  }
}
