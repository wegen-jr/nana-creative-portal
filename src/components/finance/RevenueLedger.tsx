"use client";

import {
  Building2,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Plus,
  Receipt,
  RefreshCw,
  Tag,
  Trash2,
} from "lucide-react";
import { Company } from "@/types/api.types";
import { FinanceDetailsContext, RevenueRecord } from "@/types/finance";
import { formatETB } from "@/utils/financeMath";
import { safeDate, safeString } from "@/utils/apiHelpers";
import { formatEnumLabel, sanitizeHttpUrl } from "@/utils/workspaceHelpers";
import { getFinanceStatusBadgeClass } from "./FinanceRecordDrawer";

interface RevenueLedgerProps {
  revenues: RevenueRecord[];
  loading: boolean;
  hasActiveFilters: boolean;
  resolveRevenueCompany: (rev: RevenueRecord) => {
    name: string;
    company?: Company;
  };
  onCreateNew: () => void;
  onSelect: (ctx: FinanceDetailsContext) => void;
  onEdit: (rev: RevenueRecord) => void;
  onDelete: (ctx: FinanceDetailsContext) => void;
  onDownloadReceipt: (rev: RevenueRecord) => void;
  onMarkReceived: (rev: RevenueRecord) => void;
  updatingId?: string | number | null;
  isPeriodClosed?: boolean;
}

export default function RevenueLedger({
  revenues,
  loading,
  hasActiveFilters,
  resolveRevenueCompany,
  onCreateNew,
  onSelect,
  onEdit,
  onDelete,
  onDownloadReceipt,
  onMarkReceived,
  updatingId = null,
  isPeriodClosed = false,
}: RevenueLedgerProps) {
  return (
    <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden transition-colors">
      {/* Desktop Table */}
      <div className="hidden lg:block w-full overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-bg-surface z-10 border-b border-border-subtle">
            <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              <th className="py-3.5 px-4 xl:px-5">Title &amp; Reference</th>
              <th className="py-3.5 px-4 xl:px-5">Client / Source</th>
              <th className="py-3.5 px-4 xl:px-5">Category</th>
              <th className="py-3.5 px-4 xl:px-5">Date</th>
              <th className="py-3.5 px-4 xl:px-5">Method</th>
              <th className="py-3.5 px-4 xl:px-5">Amount (ETB)</th>
              <th className="py-3.5 px-4 xl:px-5">Status</th>
              <th className="py-3.5 px-4 xl:px-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle text-xs">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-16 text-center text-gray-400">
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#8CC63F]" />
                    <span>Loading revenue ledger...</span>
                  </div>
                </td>
              </tr>
            ) : revenues.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-16 text-center text-gray-400">
                  <div className="max-w-sm mx-auto space-y-3">
                    <p className="text-sm font-semibold text-text-primary">
                      No revenue records found
                    </p>
                    <p className="text-xs text-gray-500">
                      {hasActiveFilters
                        ? "No revenue entries match your active filters."
                        : "Record client retainers, production invoices, or project payments in ETB."}
                    </p>
                    {!hasActiveFilters && !isPeriodClosed && (
                      <button
                        type="button"
                        onClick={onCreateNew}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B3B24] text-[#8CC63F] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Record Revenue</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              revenues.map((rev) => {
                const { name: clientName } = resolveRevenueCompany(rev);
                const receiptHref = sanitizeHttpUrl(rev.receiptUrl);
                const statusUpper = safeString(rev.status).toUpperCase();
                const canMarkReceived =
                  !isPeriodClosed &&
                  (statusUpper === "PENDING" || statusUpper === "UNPAID");
                const isUpdating =
                  updatingId !== null && String(updatingId) === String(rev.id);

                return (
                  <tr
                    key={String(rev.id)}
                    onClick={() =>
                      onSelect({ kind: "revenue", record: rev, clientName })
                    }
                    className="hover:bg-border-subtle/30 transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 px-4 xl:px-5">
                      <div className="min-w-0 max-w-xs">
                        <p className="font-bold text-text-primary group-hover:text-[#8CC63F] transition-colors truncate">
                          {safeString(rev.title, "—")}
                        </p>
                        <p className="text-[11px] font-mono text-gray-400 truncate">
                          {safeString(rev.referenceNo, "No ref")}
                        </p>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 xl:px-5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 font-medium text-text-primary">
                        <Building2 className="w-3.5 h-3.5 text-[#8CC63F]" />
                        <span>{clientName}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 xl:px-5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-bg-app border border-border-subtle text-[11px] font-medium text-text-primary">
                        <Tag className="w-3 h-3 text-[#8CC63F]" />
                        <span>{safeString(rev.category, "General")}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 xl:px-5 whitespace-nowrap font-mono text-[11px] text-gray-500 dark:text-gray-400">
                      {safeDate(rev.revenueDate)}
                    </td>
                    <td className="py-3.5 px-4 xl:px-5 whitespace-nowrap text-gray-500 dark:text-gray-400">
                      {formatEnumLabel(rev.paymentMethod || "BANK_TRANSFER")}
                    </td>
                    <td className="py-3.5 px-4 xl:px-5 whitespace-nowrap">
                      <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                        +{formatETB(rev.amount)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 xl:px-5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getFinanceStatusBadgeClass(
                          rev.status
                        )}`}
                      >
                        {formatEnumLabel(rev.status)}
                      </span>
                    </td>
                    <td
                      className="py-3.5 px-4 xl:px-5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        {canMarkReceived && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => onMarkReceived(rev)}
                            title="Mark as Received"
                            className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark Received</span>
                          </button>
                        )}
                        {receiptHref && (
                          <a
                            href={receiptHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open Receipt URL"
                            className="min-h-[36px] min-w-[36px] rounded-lg text-gray-400 hover:text-blue-500 hover:bg-blue-500/10 inline-flex items-center justify-center"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onDownloadReceipt(rev)}
                          title="Download Official Receipt PDF"
                          className="min-h-[36px] min-w-[36px] rounded-lg text-gray-400 hover:text-[#8CC63F] hover:bg-[#0B3B24]/15 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </button>
                        {!isPeriodClosed && (
                          <>
                            <button
                              type="button"
                              onClick={() => onEdit(rev)}
                              title="Edit Revenue"
                              className="min-h-[36px] min-w-[36px] rounded-lg text-gray-400 hover:text-text-primary hover:bg-border-subtle inline-flex items-center justify-center cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onDelete({
                                  kind: "revenue",
                                  record: rev,
                                  clientName,
                                })
                              }
                              title="Delete Revenue"
                              className="min-h-[36px] min-w-[36px] rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile & Tablet Cards */}
      <div className="lg:hidden divide-y divide-border-subtle">
        {loading ? (
          <div className="p-8 text-center text-gray-400 text-xs">
            Loading revenue records...
          </div>
        ) : revenues.length === 0 ? (
          <div className="p-8 text-center text-gray-400 text-xs space-y-3">
            <p className="font-semibold text-text-primary">
              No revenue records found
            </p>
            {!hasActiveFilters && !isPeriodClosed && (
              <button
                type="button"
                onClick={onCreateNew}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B3B24] text-[#8CC63F] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record Revenue</span>
              </button>
            )}
          </div>
        ) : (
          revenues.map((rev) => {
            const { name: clientName } = resolveRevenueCompany(rev);
            const statusUpper = safeString(rev.status).toUpperCase();
            const canMarkReceived =
              !isPeriodClosed &&
              (statusUpper === "PENDING" || statusUpper === "UNPAID");

            return (
              <div
                key={String(rev.id)}
                onClick={() =>
                  onSelect({ kind: "revenue", record: rev, clientName })
                }
                className="p-4 sm:p-5 space-y-2.5 cursor-pointer hover:bg-border-subtle/20"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-text-primary text-sm truncate">
                      {safeString(rev.title, "—")}
                    </p>
                    <p className="text-xs text-gray-400 truncate">
                      {clientName} • {safeString(rev.category, "General")}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-extrabold text-sm text-emerald-600 dark:text-emerald-400">
                      +{formatETB(rev.amount)}
                    </p>
                    <span
                      className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full mt-0.5 ${getFinanceStatusBadgeClass(
                        rev.status
                      )}`}
                    >
                      {formatEnumLabel(rev.status)}
                    </span>
                  </div>
                </div>
                <div
                  className="flex items-center justify-between pt-2 border-t border-border-subtle/50 text-xs"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="font-mono text-[11px] text-gray-400">
                    {safeDate(rev.revenueDate)}
                  </span>
                  <div className="flex items-center gap-2">
                    {canMarkReceived && (
                      <button
                        type="button"
                        onClick={() => onMarkReceived(rev)}
                        className="min-h-[36px] px-2.5 text-emerald-600 dark:text-emerald-400 font-bold cursor-pointer"
                      >
                        Mark Received
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDownloadReceipt(rev)}
                      className="min-h-[36px] px-2 text-[#8CC63F] font-bold cursor-pointer"
                    >
                      Receipt PDF
                    </button>
                    {!isPeriodClosed && (
                      <>
                        <button
                          type="button"
                          onClick={() => onEdit(rev)}
                          className="min-h-[36px] px-2 text-text-primary font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onDelete({
                              kind: "revenue",
                              record: rev,
                              clientName,
                            })
                          }
                          className="min-h-[36px] px-2 text-red-500 font-semibold cursor-pointer"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
