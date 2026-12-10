"use client";

import {
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileDown,
  FileText,
  Hash,
  Loader2,
  Store,
  Tag,
  Trash2,
  Wallet,
} from "lucide-react";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import { FinanceDetailsContext } from "@/types/finance";
import { formatETB } from "@/utils/financeMath";
import { safeDate, safeDateTime, safeString } from "@/utils/apiHelpers";
import { formatEnumLabel, sanitizeHttpUrl } from "@/utils/workspaceHelpers";

interface FinanceRecordDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  context: FinanceDetailsContext | null;
  onEdit: (context: FinanceDetailsContext) => void;
  onDelete: (context: FinanceDetailsContext) => void;
  onDownloadDocument: (context: FinanceDetailsContext) => void;
  onMarkSettled?: (context: FinanceDetailsContext) => Promise<void> | void;
  isUpdatingStatus?: boolean;
  isPeriodClosed?: boolean;
}

export function getFinanceStatusBadgeClass(status: string): string {
  const upper = safeString(status).toUpperCase();
  if (upper === "RECEIVED" || upper === "PAID") {
    return "bg-[#0B3B24] text-[#8CC63F]";
  }
  if (upper === "PENDING" || upper === "UNPAID") {
    return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20";
  }
  return "bg-red-500/10 text-red-500 border border-red-500/20";
}

export default function FinanceRecordDrawer({
  isOpen,
  onClose,
  context,
  onEdit,
  onDelete,
  onDownloadDocument,
  onMarkSettled,
  isUpdatingStatus = false,
  isPeriodClosed = false,
}: FinanceRecordDrawerProps) {
  if (!context) {
    return (
      <SlidingDrawer
        isOpen={isOpen}
        onClose={onClose}
        title="Financial Record"
        subtitle="Audit transaction details and download official PDF."
        widthClass="sm:max-w-lg"
      >
        <div className="py-12 text-center text-xs text-gray-400">
          Select a transaction row to view details.
        </div>
      </SlidingDrawer>
    );
  }

  const isRevenue = context.kind === "revenue";
  const record = context.record;
  const dateValue = isRevenue
    ? context.record.revenueDate
    : context.record.expenseDate;
  const receiptHref = sanitizeHttpUrl(record.receiptUrl);
  const partyLabel = isRevenue ? "Client / Source" : "Vendor / Payee";
  const partyValue =
    context.kind === "revenue"
      ? context.clientName || safeString(context.record.source, "—")
      : safeString(context.record.vendor, "—");
  const statusUpper = safeString(record.status).toUpperCase();
  const canMarkSettled =
    !isPeriodClosed &&
    Boolean(onMarkSettled) &&
    statusUpper !== "CANCELLED" &&
    ((isRevenue && statusUpper !== "RECEIVED") ||
      (!isRevenue && statusUpper !== "PAID"));

  return (
    <SlidingDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={safeString(record.title, "Transaction Record")}
      subtitle={
        isRevenue
          ? "Official Revenue & Client Payment Record"
          : "Official Operational Expense & Disbursement Record"
      }
      widthClass="sm:max-w-xl"
    >
      <div className="space-y-5">
        {/* Amount & Status Banner */}
        <div className="p-4 sm:p-5 rounded-2xl bg-bg-app border border-border-subtle flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              {isRevenue ? "Revenue Amount" : "Expense Amount"}
            </span>
            <p
              className={`text-2xl font-extrabold font-mono mt-0.5 ${
                isRevenue
                  ? "text-emerald-600 dark:text-[#8CC63F]"
                  : "text-red-500"
              }`}
            >
              {isRevenue ? "+" : "-"}
              {formatETB(record.amount)}
            </p>
          </div>

          <span
            className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${getFinanceStatusBadgeClass(
              record.status
            )}`}
          >
            {formatEnumLabel(record.status)}
          </span>
        </div>

        {/* Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              {partyLabel}
            </span>
            <p className="font-bold text-text-primary text-sm flex items-center gap-1.5">
              {isRevenue ? (
                <Building2 className="w-4 h-4 text-[#8CC63F] shrink-0" />
              ) : (
                <Store className="w-4 h-4 text-[#8CC63F] shrink-0" />
              )}
              <span className="truncate">{partyValue}</span>
            </p>
          </div>

          <div className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Transaction Date
            </span>
            <p className="font-bold text-text-primary text-sm flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#8CC63F] shrink-0" />
              <span>{safeDate(dateValue)}</span>
            </p>
          </div>

          <div className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Category
            </span>
            <p className="font-semibold text-text-primary flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[#8CC63F] shrink-0" />
              <span>{safeString(record.category, "General")}</span>
            </p>
          </div>

          <div className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Payment Method
            </span>
            <p className="font-semibold text-text-primary flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-[#8CC63F] shrink-0" />
              <span>{formatEnumLabel(record.paymentMethod || "BANK_TRANSFER")}</span>
            </p>
          </div>

          <div className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-1 sm:col-span-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Reference / Invoice No
            </span>
            <p className="font-mono font-semibold text-text-primary flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span>{safeString(record.referenceNo, "—")}</span>
            </p>
          </div>
        </div>

        {/* Receipt Link */}
        {receiptHref && (
          <a
            href={receiptHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 p-4 rounded-xl bg-bg-app border border-border-subtle hover:border-[#8CC63F]/60 transition-colors text-xs font-semibold text-brand-primary dark:text-brand-accent"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Banknote className="w-4 h-4 shrink-0" />
              <span className="truncate">Open Attached Receipt / Document</span>
            </span>
            <ExternalLink className="w-4 h-4 shrink-0" />
          </a>
        )}

        {/* Notes */}
        <div className="p-4 rounded-2xl bg-bg-app border border-border-subtle space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            <span>Transaction Notes</span>
          </span>
          <p className="text-xs text-text-primary leading-relaxed whitespace-pre-wrap">
            {safeString(record.notes).trim() || "No additional notes recorded."}
          </p>
        </div>

        {record.createdAt && (
          <p className="text-[11px] font-mono text-gray-400 px-1">
            Logged: {safeDateTime(record.createdAt)}
          </p>
        )}

        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-border-subtle">
          <div className="flex flex-wrap items-center gap-2">
            {canMarkSettled && onMarkSettled && (
              <button
                type="button"
                disabled={isUpdatingStatus}
                onClick={() => void onMarkSettled(context)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isUpdatingStatus ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>{isRevenue ? "Mark Received" : "Mark Paid"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onDownloadDocument(context)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-[#8CC63F] hover:text-[#0B3B24] text-xs font-extrabold transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>
                {isRevenue ? "Download Receipt PDF" : "Download Voucher PDF"}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {!isPeriodClosed && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(context);
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-border-subtle text-xs font-bold text-text-primary hover:border-[#8CC63F] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDelete(context);
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-red-500/30 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </SlidingDrawer>
  );
}
