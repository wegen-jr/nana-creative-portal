"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  Landmark,
  TrendingUp,
} from "lucide-react";
import { FinanceKpis } from "@/types/finance";
import { formatETB } from "@/utils/financeMath";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";

interface FinanceKpiCardsProps {
  kpis: FinanceKpis;
  loading: boolean;
}

export default function FinanceKpiCards({
  kpis,
  loading,
}: FinanceKpiCardsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
      {/* Card 1: Gross Revenue & Realized Cash */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm hover:-translate-y-0.5 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            Total Revenue
          </span>
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <ArrowUpRight className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-extrabold text-text-primary font-mono tracking-tight mt-2">
          {loading ? (
            <div className="h-7 w-28 bg-border-subtle animate-pulse rounded" />
          ) : (
            <AnimatedCounter value={kpis.totalRevenueEtb} suffix=" ETB" />
          )}
        </div>
        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
          Realized cash: {formatETB(kpis.settledRevenueEtb)}
        </p>
      </div>

      {/* Card 2: Pending Receivables */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm hover:-translate-y-0.5 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            Pending Receivables
          </span>
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <Clock className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-extrabold text-amber-500 font-mono tracking-tight mt-2">
          {loading ? (
            <div className="h-7 w-28 bg-border-subtle animate-pulse rounded" />
          ) : (
            <AnimatedCounter value={kpis.pendingReceivablesEtb} suffix=" ETB" />
          )}
        </div>
        <p className="text-[11px] text-gray-400 mt-1">
          Excluded from realized cash until settled
        </p>
      </div>

      {/* Card 3: Total Outflow (Operating + Approved Payroll, never double-counted) */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm hover:-translate-y-0.5 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            Total Outflow
          </span>
          <div className="w-9 h-9 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center">
            <ArrowDownRight className="w-4 h-4" />
          </div>
        </div>
        <div className="text-2xl font-extrabold text-text-primary font-mono tracking-tight mt-2">
          {loading ? (
            <div className="h-7 w-28 bg-border-subtle animate-pulse rounded" />
          ) : (
            <AnimatedCounter value={kpis.totalOutflowEtb} suffix=" ETB" />
          )}
        </div>
        <p className="text-[11px] text-gray-400 mt-1">
          Ops: {formatETB(kpis.operationalExpensesEtb)} •{" "}
          {kpis.paidPayrollEtb > 0
            ? `Paid Payroll: ${formatETB(kpis.paidPayrollEtb)}`
            : `Pending Payroll: ${formatETB(kpis.pendingPayrollEtb)}`}
        </p>
      </div>

      {/* Card 4: Net Operating Balance & Realized Cashflow */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm hover:-translate-y-0.5 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            Net Operating Balance
          </span>
          <div className="w-9 h-9 rounded-xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center">
            {kpis.netOperatingBalanceEtb >= 0 ? (
              <TrendingUp className="w-4 h-4" />
            ) : (
              <Landmark className="w-4 h-4" />
            )}
          </div>
        </div>
        <div
          className={`text-2xl font-extrabold font-mono tracking-tight mt-2 ${
            kpis.netOperatingBalanceEtb >= 0
              ? "text-emerald-600 dark:text-[#8CC63F]"
              : "text-red-500"
          }`}
        >
          {loading ? (
            <div className="h-7 w-28 bg-border-subtle animate-pulse rounded" />
          ) : (
            <AnimatedCounter value={kpis.netOperatingBalanceEtb} suffix=" ETB" />
          )}
        </div>
        <p className="text-[11px] text-gray-400 mt-1">
          Realized cashflow: {formatETB(kpis.realizedCashflowEtb)}
        </p>
      </div>
    </div>
  );
}
