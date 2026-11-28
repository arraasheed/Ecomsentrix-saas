import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AdminI18nService } from '../../../../core/services/admin-i18n.service';
import { ToastService } from '../../../../core/services/toast.service';
import { BtnBubbles } from '../../../../shared/ui/btn-bubbles';
import {
  DetectionRule,
  FraudDecisionAction,
  FraudRiskLevel,
  FraudShieldService,
} from '../../services/fraud-shield.service';

@Component({
  selector: 'app-fraud-shield-rules-tab',
  imports: [ReactiveFormsModule, MatIconModule, BtnBubbles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5 text-xs">
      <!-- Sub-header -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/12 dark:bg-orange-500/20 text-[#ea580c] dark:text-orange-300 shrink-0">
            <mat-icon class="!text-[20px] !w-5 !h-5">verified_user</mat-icon>
          </span>
          <div>
            <h2 class="text-base font-bold tracking-tight text-slate-950 dark:text-white">
              {{ i18n.bi('Shield Rules', 'শিল্ড রুলস') }}
            </h2>
            <p class="text-[11px] text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Define detection rules, risk thresholds and automated actions for fraud protection.', 'ফ্রড সুরক্ষার জন্য ডিটেকশন রুল, রিস্ক থ্রেশহোল্ড ও অটোমেটেড অ্যাকশন সেট করুন।') }}
            </p>
          </div>
        </div>

        <button
          type="button"
          (click)="saveConfig()"
          [disabled]="savingConfig()"
          class="custom-curved-btn gradient-brand min-h-[36px] px-4 text-xs disabled:opacity-50"
        >
          <app-btn-bubbles />
          <span class="btn-content">
            <mat-icon class="!text-[16px] !w-4 !h-4">save</mat-icon>
            <span>{{ savingConfig() ? i18n.bi('Saving...', 'সেভ হচ্ছে...') : i18n.bi('Save Shield Config', 'শিল্ড কনফিগ সেভ করুন') }}</span>
          </span>
        </button>
      </div>

      <!-- 4 KPI Summary Cards -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex items-center gap-3.5">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-500/15 text-[#032679] dark:text-blue-300 shrink-0">
            <mat-icon class="!text-[20px] !w-5 !h-5">layers</mat-icon>
          </span>
          <div>
            <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">
              {{ shield.activeRulesCount() }}
            </p>
            <p class="mt-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              {{ i18n.bi('Active Rules', 'সক্রিয় রুল') }}
            </p>
          </div>
        </div>

        <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex items-center gap-3.5">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0">
            <mat-icon class="!text-[20px] !w-5 !h-5">pause_circle_outline</mat-icon>
          </span>
          <div>
            <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">
              {{ shield.pausedRulesCount() }}
            </p>
            <p class="mt-1 text-[11px] font-medium text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Paused Rules', 'বন্ধ রুল') }}
            </p>
          </div>
        </div>

        <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex items-center gap-3.5">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-500/15 text-[#ea580c] dark:text-orange-300 shrink-0">
            <mat-icon class="!text-[20px] !w-5 !h-5">auto_fix_high</mat-icon>
          </span>
          <div>
            <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">
              {{ configForm.controls.minSafeCourierRatePct.value }}%
            </p>
            <p class="mt-1 text-[11px] font-medium text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Min Safe Courier Rate', 'ন্যূনতম কুরিয়ার হার') }}
            </p>
          </div>
        </div>

        <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-4 flex items-center gap-3.5">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
            <mat-icon class="!text-[20px] !w-5 !h-5">shield</mat-icon>
          </span>
          <div>
            <p class="font-mono text-xl font-extrabold text-slate-950 dark:text-white tabular-nums leading-none">
              {{ configForm.controls.highRiskThresholdPct.value }}
            </p>
            <p class="mt-1 text-[11px] font-medium text-slate-500 dark:text-neutral-400">
              {{ i18n.bi('Auto-Block Threshold', 'অটো-ব্লক থ্রেশহোল্ড') }}
            </p>
          </div>
        </div>
      </div>

      <!-- 3-Column Risk Engine + Automated Actions + Rule Controls -->
      <form [formGroup]="configForm" class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <!-- Col 1: Risk Engine Configuration -->
        <div class="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-3.5">
          <div class="flex items-start gap-2.5">
            <mat-icon class="!text-[19px] !w-5 !h-5 text-[#032679] dark:text-orange-400 mt-0.5 shrink-0">settings</mat-icon>
            <div>
              <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Risk Engine Configuration', 'রিস্ক ইঞ্জিন কনফিগারেশন') }}
              </h3>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Set global thresholds and automated decision rules.', 'গ্লোবাল থ্রেশহোল্ড ও সিদ্ধান্তের মাত্রা নির্ধারণ করুন।') }}
              </p>
            </div>
          </div>

          <div class="divide-y divide-slate-200/70 dark:divide-white/10">
            <div class="flex items-center justify-between gap-3 py-2.5">
              <span class="font-medium text-slate-700 dark:text-neutral-200">Min Safe Courier Rate (%)</span>
              <div class="flex items-center rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] overflow-hidden w-28">
                <input
                  type="number"
                  formControlName="minSafeCourierRatePct"
                  min="10"
                  max="100"
                  class="w-full bg-transparent px-2.5 py-1.5 font-mono font-bold text-slate-950 dark:text-white focus:outline-none tabular-nums"
                />
                <span class="px-2 text-[11px] text-slate-400 dark:text-neutral-400">%</span>
              </div>
            </div>

            <div class="flex items-center justify-between gap-3 py-2.5">
              <span class="font-medium text-slate-700 dark:text-neutral-200">High Risk Threshold (%)</span>
              <div class="flex items-center rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] overflow-hidden w-28">
                <input
                  type="number"
                  formControlName="highRiskThresholdPct"
                  min="50"
                  max="100"
                  class="w-full bg-transparent px-2.5 py-1.5 font-mono font-bold text-slate-950 dark:text-white focus:outline-none tabular-nums"
                />
                <span class="px-2 text-[11px] text-slate-400 dark:text-neutral-400">%</span>
              </div>
            </div>

            <div class="flex items-center justify-between gap-3 py-2.5">
              <span class="font-medium text-slate-700 dark:text-neutral-200">Medium Risk Threshold (%)</span>
              <div class="flex items-center rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] overflow-hidden w-28">
                <input
                  type="number"
                  formControlName="mediumRiskThresholdPct"
                  min="20"
                  max="85"
                  class="w-full bg-transparent px-2.5 py-1.5 font-mono font-bold text-slate-950 dark:text-white focus:outline-none tabular-nums"
                />
                <span class="px-2 text-[11px] text-slate-400 dark:text-neutral-400">%</span>
              </div>
            </div>

            <div class="flex items-center justify-between gap-3 py-2.5">
              <span class="font-medium text-slate-700 dark:text-neutral-200">Duplicate Cooldown (minutes)</span>
              <div class="flex items-center rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] overflow-hidden w-28">
                <input
                  type="number"
                  formControlName="duplicateCooldownMin"
                  min="1"
                  max="1440"
                  class="w-full bg-transparent px-2.5 py-1.5 font-mono font-bold text-slate-950 dark:text-white focus:outline-none tabular-nums"
                />
                <span class="px-2 text-[11px] text-slate-400 dark:text-neutral-400">min</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Col 2: Automated Actions -->
        <div class="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-3.5">
          <div class="flex items-start gap-2.5">
            <mat-icon class="!text-[19px] !w-5 !h-5 text-[#ea580c] dark:text-orange-400 mt-0.5 shrink-0">bolt</mat-icon>
            <div>
              <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Automated Actions', 'অটোমেটেড অ্যাকশন') }}
              </h3>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Define what happens when a risk is detected.', 'ঝুঁকি শনাক্ত হলে কী পদক্ষেপ নেওয়া হবে তা ঠিক করুন।') }}
              </p>
            </div>
          </div>

          <div class="space-y-2.5">
            <div class="flex items-center justify-between gap-2 rounded-xl border border-red-200/70 dark:border-red-500/25 bg-red-50/65 dark:bg-red-500/10 px-3 py-2.5">
              <div class="flex items-center gap-2 min-w-0">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-red-600 dark:text-red-400 shrink-0">gpp_bad</mat-icon>
                <span class="font-bold text-red-700 dark:text-red-300 truncate">High Risk (≥ {{ configForm.controls.highRiskThresholdPct.value }}%)</span>
              </div>
              <select
                formControlName="highRiskAction"
                class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-900 dark:text-white"
              >
                <option value="BLOCK">Block Order</option>
                <option value="REVIEW">Send to Review</option>
              </select>
            </div>

            <div class="flex items-center justify-between gap-2 rounded-xl border border-amber-200/70 dark:border-amber-500/25 bg-amber-50/65 dark:bg-amber-500/10 px-3 py-2.5">
              <div class="flex items-center gap-2 min-w-0">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-amber-600 dark:text-amber-400 shrink-0">warning_amber</mat-icon>
                <span class="font-bold text-amber-800 dark:text-amber-300 truncate">Medium Risk ({{ configForm.controls.mediumRiskThresholdPct.value }}%–{{ configForm.controls.highRiskThresholdPct.value - 1 }}%)</span>
              </div>
              <select
                formControlName="mediumRiskAction"
                class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-900 dark:text-white"
              >
                <option value="REVIEW">Send to Review</option>
                <option value="ALLOW">Allow Order</option>
              </select>
            </div>

            <div class="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/70 dark:border-emerald-500/25 bg-emerald-50/65 dark:bg-emerald-500/10 px-3 py-2.5">
              <div class="flex items-center gap-2 min-w-0">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-emerald-600 dark:text-emerald-400 shrink-0">check_circle_outline</mat-icon>
                <span class="font-bold text-emerald-800 dark:text-emerald-300 truncate">Low Risk (&lt; {{ configForm.controls.mediumRiskThresholdPct.value }}%)</span>
              </div>
              <select
                formControlName="lowRiskAction"
                class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-900 dark:text-white"
              >
                <option value="ALLOW">Allow Order</option>
                <option value="REVIEW">Send to Review</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Col 3: Rule Controls -->
        <div class="lg:col-span-3 rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md p-5 space-y-3.5">
          <div class="flex items-center gap-2">
            <mat-icon class="!text-[19px] !w-5 !h-5 text-[#032679] dark:text-orange-400 shrink-0">tune</mat-icon>
            <h3 class="text-sm font-bold text-slate-950 dark:text-white">
              {{ i18n.bi('Rule Controls', 'রুল কন্ট্রোল') }}
            </h3>
          </div>

          <div class="space-y-3">
            @for (ctrl of ruleControlItems; track ctrl.key) {
              <div class="flex items-center justify-between gap-2.5">
                <span class="font-medium text-slate-700 dark:text-neutral-200 leading-tight">{{ ctrl.label }}</span>
                <button
                  type="button"
                  role="switch"
                  [attr.aria-checked]="getBoolControl(ctrl.key)"
                  (click)="toggleBoolControl(ctrl.key)"
                  class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
                  [class]="getBoolControl(ctrl.key) ? 'bg-[#ea580c] dark:bg-orange-500' : 'bg-slate-300 dark:bg-white/20'"
                >
                  <span
                    class="inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform"
                    [class]="getBoolControl(ctrl.key) ? 'translate-x-4.5' : 'translate-x-1'"
                  ></span>
                </button>
              </div>
            }
          </div>
        </div>
      </form>

      <!-- Detection Rules Table Card -->
      <div class="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-white/10">
          <div class="flex items-center gap-2.5">
            <mat-icon class="!text-[19px] !w-5 !h-5 text-[#032679] dark:text-orange-400">layers</mat-icon>
            <div>
              <h3 class="text-sm font-bold text-slate-950 dark:text-white">
                {{ i18n.bi('Detection Rules', 'ডিটেকশন রুলস') }} ({{ filteredRules().length }})
              </h3>
              <p class="text-[11px] text-slate-500 dark:text-neutral-400">
                {{ i18n.bi('Individual rules for different fraud signals.', 'বিভিন্ন ফ্রড সিগন্যালের জন্য আলাদা রুল।') }}
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="relative">
              <mat-icon class="!text-[16px] !w-4 !h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">search</mat-icon>
              <input
                type="text"
                [value]="searchQuery()"
                (input)="searchQuery.set($any($event.target).value)"
                placeholder="Search rules..."
                class="w-44 sm:w-52 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#ea580c] focus:outline-none"
              />
            </div>

            <select
              [value]="signalTypeFilter()"
              (change)="signalTypeFilter.set($any($event.target).value)"
              class="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-neutral-200"
            >
              <option value="ALL">All Types</option>
              <option value="Courier">Courier</option>
              <option value="Network">Network</option>
              <option value="IP / Network">IP / Network</option>
              <option value="Device">Device</option>
              <option value="Email">Email</option>
              <option value="Identity">Identity</option>
            </select>

            <button
              type="button"
              (click)="showAddRule.set(!showAddRule())"
              class="custom-curved-btn gradient-brand min-h-[34px] px-3.5 text-xs"
            >
              <app-btn-bubbles />
              <span class="btn-content">
                <mat-icon class="!text-[16px] !w-4 !h-4">add</mat-icon>
                <span>{{ i18n.bi('Add Rule', 'নতুন রুল') }}</span>
              </span>
            </button>
          </div>
        </div>

        <!-- Inline Add Rule Form -->
        @if (showAddRule()) {
          <form
            [formGroup]="newRuleForm"
            (ngSubmit)="createRule()"
            class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 p-4 bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/10"
          >
            <input
              formControlName="name"
              placeholder="Rule Name (e.g. High COD Return)"
              class="lg:col-span-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <select
              formControlName="signalType"
              class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="Courier">Courier</option>
              <option value="Network">Network</option>
              <option value="IP / Network">IP / Network</option>
              <option value="Device">Device</option>
              <option value="Email">Email</option>
              <option value="Identity">Identity</option>
            </select>
            <input
              formControlName="condition"
              placeholder="Condition (e.g. Rate < 35%)"
              class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <select
              formControlName="riskImpact"
              class="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="HIGH">High Impact</option>
              <option value="MEDIUM">Medium Impact</option>
              <option value="LOW">Low Impact</option>
            </select>
            <div class="flex items-center gap-1.5">
              <select
                formControlName="action"
                class="flex-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111722] px-2 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="BLOCK">Block</option>
                <option value="REVIEW">Review</option>
                <option value="ALLOW">Allow</option>
              </select>
              <button
                type="submit"
                [disabled]="newRuleForm.invalid"
                class="rounded-lg bg-[#032679] dark:bg-orange-500 px-3 py-2 font-semibold text-white hover:opacity-90 disabled:opacity-45"
              >
                Save
              </button>
            </div>
          </form>
        }

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.03] text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                <th class="px-4 py-3 w-10">#</th>
                <th class="px-4 py-3">Rule Name</th>
                <th class="px-4 py-3">Signal Type</th>
                <th class="px-4 py-3">Condition</th>
                <th class="px-4 py-3">Risk Impact</th>
                <th class="px-4 py-3">Action</th>
                <th class="px-4 py-3">Status</th>
                <th class="px-4 py-3">Updated</th>
                <th class="px-4 py-3 text-right">Manage</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200/70 dark:divide-white/10 text-[12px]">
              @for (rule of filteredRules(); track rule.id; let idx = $index) {
                <tr class="hover:bg-slate-50/75 dark:hover:bg-white/[0.03] transition-colors">
                  <td class="px-4 py-3 font-mono text-slate-400 dark:text-neutral-500 tabular-nums">{{ idx + 1 }}</td>
                  <td class="px-4 py-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">{{ rule.name }}</td>
                  <td class="px-4 py-3 text-slate-600 dark:text-neutral-300 whitespace-nowrap">{{ rule.signalType }}</td>
                  <td class="px-4 py-3 text-slate-700 dark:text-neutral-200">{{ rule.condition }}</td>
                  <td class="px-4 py-3 whitespace-nowrap">
                    <span
                      class="font-bold text-[11.5px]"
                      [class]="
                        rule.riskImpact === 'HIGH'
                          ? 'text-red-600 dark:text-red-400'
                          : rule.riskImpact === 'MEDIUM'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-sky-600 dark:text-sky-400'
                      "
                    >
                      {{ rule.riskImpact === 'HIGH' ? 'High' : rule.riskImpact === 'MEDIUM' ? 'Medium' : 'Low' }}
                    </span>
                  </td>
                  <td class="px-4 py-3 whitespace-nowrap">
                    <span
                      class="inline-flex items-center gap-1 font-semibold text-[11.5px]"
                      [class]="
                        rule.action === 'BLOCK'
                          ? 'text-red-600 dark:text-red-400'
                          : rule.action === 'REVIEW'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      "
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">
                        {{ rule.action === 'BLOCK' ? 'block' : rule.action === 'REVIEW' ? 'visibility' : 'check' }}
                      </mat-icon>
                      {{ rule.action === 'BLOCK' ? 'Block' : rule.action === 'REVIEW' ? 'Review' : 'Allow' }}
                    </span>
                  </td>
                  <td class="px-4 py-3 whitespace-nowrap">
                    <span
                      class="font-semibold text-[11.5px]"
                      [class]="rule.status === 'Active' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'"
                    >
                      {{ rule.status }}
                    </span>
                  </td>
                  <td class="px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                    {{ rule.updatedAtLabel }}
                  </td>
                  <td class="px-4 py-3 text-right whitespace-nowrap">
                    <div class="inline-flex items-center gap-1">
                      <button
                        type="button"
                        (click)="toggleRule(rule)"
                        class="rounded-lg border border-slate-200 dark:border-white/15 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-neutral-200 hover:border-[#ea580c] hover:text-[#ea580c] transition-colors"
                      >
                        {{ rule.status === 'Active' ? 'Pause' : 'Resume' }}
                      </button>
                      <button
                        type="button"
                        (click)="removeRule(rule)"
                        aria-label="Delete rule"
                        class="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-white/15 text-slate-400 hover:text-red-600 hover:border-red-300 transition-colors"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete_outline</mat-icon>
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="9" class="px-4 py-8 text-center text-slate-500 dark:text-neutral-400">
                    No detection rules match your current search filter.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class FraudShieldRulesTab {
  readonly shield = inject(FraudShieldService);
  readonly i18n = inject(AdminI18nService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly savingConfig = signal(false);
  readonly showAddRule = signal(false);
  readonly searchQuery = signal('');
  readonly signalTypeFilter = signal('ALL');

  readonly ruleControlItems: {
    key:
      | 'enableAutomatedShield'
      | 'liveCourierCheckOnCheckout'
      | 'autoBlockCodBelowThreshold'
      | 'checkSharedFraudNetwork'
      | 'logAllRiskDecisions';
    label: string;
  }[] = [
    { key: 'enableAutomatedShield', label: 'Enable Automated Shield' },
    { key: 'liveCourierCheckOnCheckout', label: 'Live Courier Check on Checkout' },
    { key: 'autoBlockCodBelowThreshold', label: 'Auto-Block COD (below threshold)' },
    { key: 'checkSharedFraudNetwork', label: 'Check Shared Fraud Network' },
    { key: 'logAllRiskDecisions', label: 'Log All Risk Decisions' },
  ];

  readonly configForm = this.fb.nonNullable.group({
    minSafeCourierRatePct: [65, [Validators.required, Validators.min(10), Validators.max(100)]],
    highRiskThresholdPct: [80, [Validators.required, Validators.min(50), Validators.max(100)]],
    mediumRiskThresholdPct: [50, [Validators.required, Validators.min(20), Validators.max(85)]],
    duplicateCooldownMin: [15, [Validators.required, Validators.min(1), Validators.max(1440)]],
    highRiskAction: ['BLOCK' as 'BLOCK' | 'REVIEW'],
    mediumRiskAction: ['REVIEW' as 'REVIEW' | 'ALLOW'],
    lowRiskAction: ['ALLOW' as 'ALLOW' | 'REVIEW'],
    enableAutomatedShield: [true],
    liveCourierCheckOnCheckout: [true],
    autoBlockCodBelowThreshold: [false],
    checkSharedFraudNetwork: [true],
    logAllRiskDecisions: [true],
  });

  readonly newRuleForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    signalType: ['Courier' as DetectionRule['signalType']],
    condition: ['', [Validators.required]],
    riskImpact: ['HIGH' as FraudRiskLevel],
    action: ['REVIEW' as FraudDecisionAction],
  });

  readonly filteredRules = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const type = this.signalTypeFilter();
    return this.shield.detectionRules().filter((r) => {
      if (type !== 'ALL' && r.signalType !== type) return false;
      if (q && !r.name.toLowerCase().includes(q) && !r.condition.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  constructor() {
    effect(() => {
      const cfg = this.shield.engineConfig();
      this.configForm.patchValue(cfg, { emitEvent: false });
    });
  }

  getBoolControl(
    key:
      | 'enableAutomatedShield'
      | 'liveCourierCheckOnCheckout'
      | 'autoBlockCodBelowThreshold'
      | 'checkSharedFraudNetwork'
      | 'logAllRiskDecisions',
  ): boolean {
    return Boolean(this.configForm.controls[key].value);
  }

  toggleBoolControl(
    key:
      | 'enableAutomatedShield'
      | 'liveCourierCheckOnCheckout'
      | 'autoBlockCodBelowThreshold'
      | 'checkSharedFraudNetwork'
      | 'logAllRiskDecisions',
  ): void {
    const ctrl = this.configForm.controls[key];
    ctrl.setValue(!ctrl.value);
  }

  async saveConfig(): Promise<void> {
    if (this.configForm.invalid || this.savingConfig()) return;
    this.savingConfig.set(true);
    try {
      await this.shield.saveEngineConfig(this.configForm.getRawValue());
      this.toast.show(
        this.i18n.bi('Shield configuration saved', 'শিল্ড কনফিগারেশন সেভ হয়েছে'),
        `Min courier rate ${this.configForm.controls.minSafeCourierRatePct.value}% · High risk ≥ ${this.configForm.controls.highRiskThresholdPct.value}%`,
        'success',
      );
    } finally {
      this.savingConfig.set(false);
    }
  }

  createRule(): void {
    if (this.newRuleForm.invalid) return;
    const v = this.newRuleForm.getRawValue();
    this.shield.addDetectionRule({
      name: v.name.trim(),
      signalType: v.signalType,
      condition: v.condition.trim(),
      riskImpact: v.riskImpact,
      action: v.action,
      status: 'Active',
    });
    this.newRuleForm.reset({
      name: '',
      signalType: 'Courier',
      condition: '',
      riskImpact: 'HIGH',
      action: 'REVIEW',
    });
    this.showAddRule.set(false);
    this.toast.show('Detection rule added', v.name.trim(), 'success');
  }

  toggleRule(rule: DetectionRule): void {
    this.shield.toggleRuleStatus(rule.id);
    this.toast.show(
      rule.status === 'Active' ? 'Rule paused' : 'Rule resumed',
      rule.name,
      'default',
    );
  }

  removeRule(rule: DetectionRule): void {
    this.shield.deleteDetectionRule(rule.id);
    this.toast.show('Rule removed', rule.name, 'warning');
  }
}
