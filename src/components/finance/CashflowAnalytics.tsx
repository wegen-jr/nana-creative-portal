"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Landmark,
  Wallet,
} from "lucide-react";
import { FinanceBreakdownEntry, FinanceKpis } from "@/types/finance";
import { formatETB } from "@/utils/financeMath";

interface CashflowAnalyticsProps {
  periodLabel: string;
  kpis: FinanceKpis;
  revBreakdown: FinanceBreakdownEntry[];
  expBreakdown: FinanceBreakdownEntry[];
  monthlyRevTotal: number;
  monthlyExpTotal: number;
}

export default function CashflowAnalytics({
  periodLabel,
  kpis,
  revBreakdown,
  expBreakdown,
  monthlyRevTotal,
  monthlyExpTotal,
}: CashflowAnalyticsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Revenue Breakdown */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-text-primary uppercase tracking-wider">
              Revenue by Category
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">{periodLabel}</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <ArrowUpRight className="w-4 h-4" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
            Monthly Revenue Total
          </span>
          <p className="text-xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {formatETB(monthlyRevTotal)}
          </p>
        </div>

        {revBreakdown.length === 0 ? (
          <p className="text-xs text-gray-400 py-4 text-center">
            No category breakdown returned for this period.
          </p>
        ) : (
          <div className="space-y-2.5">
            {revBreakdown.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-bg-app border border-border-subtle"
              >
                <span className="font-semibold text-text-primary">
                  {item.label}
                </span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {formatETB(item.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Expense Breakdown */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-text-primary uppercase tracking-wider">
              Expenses by Category
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">{periodLabel}</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center">
            <ArrowDownRight className="w-4 h-4" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
            Monthly Operating Expenses
          </span>
          <p className="text-xl font-extrabold font-mono text-red-500 mt-1">
            {formatETB(monthlyExpTotal)}
          </p>
        </div>

        {expBreakdown.length === 0 ? (
          <p className="text-xs text-gray-400 py-4 text-center">
            No expense category breakdown returned for this period.
          </p>
        ) : (
          <div className="space-y-2.5">
            {expBreakdown.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-bg-app border border-border-subtle"
              >
                <span className="font-semibold text-text-primary">
                  {item.label}
                </span>
                <span className="font-mono font-bold text-red-500">
                  {formatETB(item.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Financing, Payroll & Cashflow Reconciliation */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-text-primary uppercase tracking-wider">
              Cashflow &amp; Payroll Summary
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              10th-of-Month Cycle &amp; Net Position
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center">
            <Wallet className="w-4 h-4" />
          </div>
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-gray-500 dark:text-gray-400 font-medium">
              Realized Cash Received
            </span>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
              {formatETB(kpis.settledRevenueEtb)}
            </span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-gray-500 dark:text-gray-400 font-medium">
              Pending Receivables
            </span>
            <span className="font-mono font-bold text-amber-500">
              {formatETB(kpis.pendingReceivablesEtb)}
            </span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-gray-500 dark:text-gray-400 font-medium">
              Operating Expenses
            </span>
            <span className="font-mono font-bold text-red-500">
              {formatETB(kpis.operationalExpensesEtb)}
            </span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-gray-500 dark:text-gray-400 font-medium">
              Paid Payroll ({kpis.isMonthClosed ? `${kpis.payrollCount} tasks` : "Settled"})
            </span>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
              {formatETB(kpis.paidPayrollEtb)}
            </span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-gray-500 dark:text-gray-400 font-medium">
              Pending Payroll Obligation ({!kpis.isMonthClosed ? `${kpis.payrollCount} tasks` : "0 tasks"})
            </span>
            <span className="font-mono font-bold text-amber-500">
              {formatETB(kpis.pendingPayrollEtb)}
            </span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-gray-500 dark:text-gray-400 font-semibold">
              Total Outflow
            </span>
            <span className="font-mono font-extrabold text-text-primary">
              {formatETB(kpis.totalOutflowEtb)}
            </span>
          </div>

          <div className="flex items-center justify-between p-4 rounded-xl bg-[#0B3B24]/10 dark:bg-[#0B3B24]/40 border border-[#8CC63F]/30">
            <div className="flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#8CC63F]" />
              <span className="font-extrabold text-text-primary">
                Net Operating Balance
              </span>
            </div>
            <span
              className={`font-mono font-extrabold text-sm ${
                kpis.netOperatingBalanceEtb >= 0
                  ? "text-emerald-600 dark:text-[#8CC63F]"
                  : "text-red-500"
              }`}
            >
              {formatETB(kpis.netOperatingBalanceEtb)}
            </span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-bg-app border border-border-subtle">
            <div className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400 font-medium">
              <Banknote className="w-3.5 h-3.5 text-emerald-500" />
              <span>Realized Cashflow (Cash In - Paid Out)</span>
            </div>
            <span
              className={`font-mono font-bold ${
                kpis.realizedCashflowEtb >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-red-500"
              }`}
            >
              {formatETB(kpis.realizedCashflowEtb)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
