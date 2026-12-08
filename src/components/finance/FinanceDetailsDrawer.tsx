"use client";

import {
  Banknote,
  Building2,
  Calendar,
  CreditCard,
  Edit3,
  ExternalLink,
  FileDown,
  Hash,
  Receipt,
  Store,
  Tag,
  Trash2,
} from "lucide-react";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import { ExpenseRecord, RevenueRecord } from "@/types/api.types";
import { formatEtb, safeDate, safeString } from "@/utils/apiHelpers";
import { formatEnumLabel, sanitizeHttpUrl } from "@/utils/workspaceHelpers";

export type FinanceDetailsContext =
  | { kind: "revenue"; record: RevenueRecord }
  | { kind: "expense"; record: ExpenseRecord };

interface FinanceDetailsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  context: FinanceDetailsContext | null;
  resolvedClientName?: string;
  onDownloadPdf?: (ctx: FinanceDetailsContext) => void;
  onEdit: (ctx: FinanceDetailsContext) => void;
  onDelete: (ctx: FinanceDetailsContext) => void;
}

export function getFinanceStatusBadgeClass(status?: string): string {
  const s = safeString(status).toUpperCase();
  if (s === "RECEIVED" || s === "PAID") {
    return "bg-[#0B3B24] text-[#8CC63F] border border-[#8CC63F]/30";
  }
  if (s === "PENDING") {
    return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25";
  }
  if (s === "CANCELLED") {
    return "bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25";
  }
  return "bg-bg-app border border-border-subtle text-gray-500";
}

export default function FinanceDetailsDrawer({
  isOpen,
  onClose,
  context,
  resolvedClientName,
  onDownloadPdf,
  onEdit,
  onDelete,
}: FinanceDetailsDrawerProps) {
  if (!context) {
    return (
      <SlidingDrawer
        isOpen={isOpen}
        onClose={onClose}
        title="Transaction Details"
        widthClass="sm:max-w-lg"
      >
        <div className="py-10 text-center text-xs text-gray-400">
          Select a revenue or expense entry to view details.
        </div>
      </SlidingDrawer>
    );
  }

  const isRevenue = context.kind === "revenue";
  const record = context.record;
  const counterpartyLabel = isRevenue ? "Client / Source" : "Vendor / Payee";
  const counterpartyValue = isRevenue
    ? resolvedClientName || (record as RevenueRecord).source
    : (record as ExpenseRecord).vendor;
  const dateValue = isRevenue
    ? (record as RevenueRecord).revenueDate
    : (record as ExpenseRecord).expenseDate;
  const receiptHref = sanitizeHttpUrl(record.receiptUrl);

  return (
    <SlidingDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={safeString(record.title, "Transaction Details")}
      subtitle={isRevenue ? "Revenue Ledger Entry" : "Expense Ledger Entry"}
      widthClass="sm:max-w-lg"
    >
      <div className="space-y-5">
        {/* Amount & Status Ribbon */}
        <div className="p-4 rounded-2xl bg-bg-app border border-border-subtle flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${getFinanceStatusBadgeClass(
                record.status
              )}`}
            >
              {formatEnumLabel(record.status)}
            </span>
            {record.category && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-bg-surface border border-border-subtle text-[11px] font-bold text-text-primary">
                <Tag className="w-3 h-3 text-[#8CC63F]" />
                <span>{record.category}</span>
              </span>
            )}
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-mono font-extrabold text-sm ${
              isRevenue
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
            }`}
          >
            <Banknote className="w-4 h-4" />
            <span>{formatEtb(record.amount)}</span>
          </div>
        </div>

        {/* Structured Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              {counterpartyLabel}
            </span>
            <p className="font-bold text-text-primary mt-1 flex items-center gap-1.5 truncate">
              {isRevenue ? (
                <Building2 className="w-3.5 h-3.5 text-[#8CC63F] shrink-0" />
              ) : (
                <Store className="w-3.5 h-3.5 text-[#8CC63F] shrink-0" />
              )}
              <span className="truncate">{safeString(counterpartyValue, "—")}</span>
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Transaction Date
            </span>
            <p className="font-mono font-bold text-text-primary mt-1 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#8CC63F] shrink-0" />
              <span>{safeDate(dateValue)}</span>
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Payment Method
            </span>
            <p className="font-bold text-text-primary mt-1 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-[#8CC63F] shrink-0" />
              <span>{formatEnumLabel(record.paymentMethod || "BANK_TRANSFER")}</span>
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Reference / Invoice No.
            </span>
            <p className="font-mono font-semibold text-text-primary mt-1 flex items-center gap-1.5 truncate">
              <Hash className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span className="truncate">{safeString(record.referenceNo, "—")}</span>
            </p>
          </div>
        </div>

        {/* Receipt / Invoice Link */}
        {receiptHref && (
          <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Receipt className="w-4 h-4 text-[#8CC63F] shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                  Receipt / Invoice
                </span>
                <p className="text-xs font-mono text-text-primary truncate">
                  {receiptHref}
                </p>
              </div>
            </div>
            <a
              href={receiptHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0"
            >
              <span>Open</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* Notes */}
        <div className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
            Notes
          </span>
          <p className="text-xs sm:text-sm text-text-primary leading-relaxed whitespace-pre-wrap">
            {safeString(record.notes).trim() || "No additional notes recorded."}
          </p>
        </div>

        {/* Official PDF Receipt / Voucher Download */}
        {onDownloadPdf && (
          <button
            type="button"
            onClick={() => onDownloadPdf(context)}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#8CC63F]/50 bg-[#8CC63F]/10 hover:bg-[#8CC63F]/20 text-[#0B3B24] dark:text-[#8CC63F] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <FileDown className="w-4 h-4" />
            <span>
              {isRevenue ? "Download Receipt PDF" : "Download Voucher PDF"}
            </span>
          </button>
        )}

        {/* Actions */}
        <div className="pt-4 border-t border-border-subtle flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onDelete(context);
            }}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(context);
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Edit3 className="w-4 h-4" />
            <span>Edit Entry</span>
          </button>
        </div>
      </div>
    </SlidingDrawer>
  );
}
