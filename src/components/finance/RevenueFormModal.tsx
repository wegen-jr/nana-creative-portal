"use client";

import { useEffect, useState } from "react";
import {
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  Hash,
  Link as LinkIcon,
  Loader2,
  Tag,
} from "lucide-react";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import { Company } from "@/types/api.types";
import {
  CreateRevenueDto,
  FinancePaymentMethod,
  RevenueRecord,
  RevenueStatus,
} from "@/types/finance";
import financeService from "@/services/financeService";
import { useToast } from "@/contexts/ToastContext";
import { safeString } from "@/utils/apiHelpers";
import { sanitizeHttpUrl } from "@/utils/workspaceHelpers";
import { parsePositiveAmount } from "@/utils/financeMath";

interface RevenueFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
  revenueToEdit?: RevenueRecord | null;
  companies?: Company[];
}

const PAYMENT_METHODS: Array<{ value: FinancePaymentMethod; label: string }> = [
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CASH", label: "Cash" },
  { value: "MOBILE_MONEY", label: "Mobile Money (Telebirr / CBE Birr)" },
  { value: "CARD", label: "Card" },
  { value: "OTHER", label: "Other" },
];

const REVENUE_STATUSES: Array<{ value: RevenueStatus; label: string }> = [
  { value: "RECEIVED", label: "Received" },
  { value: "PENDING", label: "Pending" },
  { value: "CANCELLED", label: "Cancelled" },
];

const REVENUE_CATEGORIES = [
  "Retainer",
  "Project Fee",
  "Video Production",
  "Social Media",
  "Branding & Design",
  "Consulting",
  "Other",
];

function getTodayDateString(): string {
  return new Date().toISOString().split("T")[0];
}

interface FieldErrors {
  title?: string;
  source?: string;
  amount?: string;
  revenueDate?: string;
  receiptUrl?: string;
}

export default function RevenueFormModal({
  isOpen,
  onClose,
  onSuccess,
  revenueToEdit = null,
  companies = [],
}: RevenueFormModalProps) {
  const toast = useToast();

  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [amount, setAmount] = useState("");
  const [revenueDate, setRevenueDate] = useState(getTodayDateString());
  const [category, setCategory] = useState("Retainer");
  const [paymentMethod, setPaymentMethod] =
    useState<FinancePaymentMethod>("BANK_TRANSFER");
  const [status, setStatus] = useState<RevenueStatus>("RECEIVED");
  const [referenceNo, setReferenceNo] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!isOpen) return;
    if (revenueToEdit) {
      setTitle(safeString(revenueToEdit.title));
      setSource(safeString(revenueToEdit.source));
      setAmount(
        revenueToEdit.amount !== undefined && revenueToEdit.amount !== null
          ? String(revenueToEdit.amount)
          : ""
      );
      setRevenueDate(
        revenueToEdit.revenueDate
          ? String(revenueToEdit.revenueDate).slice(0, 10)
          : getTodayDateString()
      );
      setCategory(safeString(revenueToEdit.category, "Retainer"));
      setPaymentMethod(
        (safeString(
          revenueToEdit.paymentMethod,
          "BANK_TRANSFER"
        ).toUpperCase() as FinancePaymentMethod) || "BANK_TRANSFER"
      );
      setStatus(
        (safeString(
          revenueToEdit.status,
          "RECEIVED"
        ).toUpperCase() as RevenueStatus) || "RECEIVED"
      );
      setReferenceNo(safeString(revenueToEdit.referenceNo));
      setReceiptUrl(safeString(revenueToEdit.receiptUrl));
      setNotes(safeString(revenueToEdit.notes));
    } else {
      setTitle("");
      setSource("");
      setAmount("");
      setRevenueDate(getTodayDateString());
      setCategory("Retainer");
      setPaymentMethod("BANK_TRANSFER");
      setStatus("RECEIVED");
      setReferenceNo("");
      setReceiptUrl("");
      setNotes("");
    }
    setFieldErrors({});
  }, [isOpen, revenueToEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errors: FieldErrors = {};
    const trimmedTitle = title.trim();
    const trimmedSource = source.trim();
    const parsedAmount = parsePositiveAmount(amount);

    if (!trimmedTitle) {
      errors.title = "Revenue title is required.";
    }
    if (!trimmedSource) {
      errors.source = "Client or revenue source is required.";
    }
    if (parsedAmount === null) {
      errors.amount = "Enter a valid ETB amount greater than 0 (max 2 decimals).";
    }
    if (!revenueDate || !/^\d{4}-\d{2}-\d{2}$/.test(revenueDate)) {
      errors.revenueDate = "Select a valid revenue date.";
    }
    if (receiptUrl.trim() && !sanitizeHttpUrl(receiptUrl)) {
      errors.receiptUrl = "URL must start with https:// or http://.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});

    const dto: CreateRevenueDto = {
      title: trimmedTitle,
      source: trimmedSource,
      amount: parsedAmount!,
      currency: "ETB",
      revenueDate: `${revenueDate}T00:00:00.000Z`,
      category: category.trim() || undefined,
      paymentMethod,
      status,
      referenceNo: referenceNo.trim() || undefined,
      receiptUrl: receiptUrl.trim() || undefined,
      notes: notes.trim() || undefined,
    };

    setIsSubmitting(true);
    try {
      if (revenueToEdit) {
        await financeService.updateRevenue(revenueToEdit.id, dto);
        toast.success("Revenue record updated");
      } else {
        await financeService.createRevenue(dto);
        toast.success("Revenue recorded in ETB");
      }
      await onSuccess();
      onClose();
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SlidingDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={revenueToEdit ? "Edit Revenue Record" : "Record Revenue"}
      subtitle="Log client retainers, invoices, or project payments in ETB."
      widthClass="sm:max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
            Revenue Title <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Monthly Video Production Package"
            className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm text-text-primary outline-none focus:border-[#8CC63F]"
          />
          {fieldErrors.title && (
            <p className="text-[11px] text-red-500 mt-1 font-medium">
              {fieldErrors.title}
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#8CC63F]" />
              Client / Source <span className="text-red-500">*</span>
            </span>
          </label>
          {companies.length > 0 && (
            <select
              value={
                companies.some((c) => c.companyName === source) ? source : ""
              }
              onChange={(e) => {
                if (e.target.value) setSource(e.target.value);
              }}
              className="w-full h-10 px-3 mb-2 rounded-xl border border-border-subtle bg-bg-app text-xs text-text-primary outline-none focus:border-[#8CC63F] cursor-pointer"
            >
              <option value="">Select registered client company...</option>
              {companies.map((c) => (
                <option key={c.id} value={c.companyName}>
                  {c.companyName}
                </option>
              ))}
            </select>
          )}
          <input
            type="text"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="e.g. Nana Creatives Client A"
            className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm text-text-primary outline-none focus:border-[#8CC63F]"
          />
          {fieldErrors.source && (
            <p className="text-[11px] text-red-500 mt-1 font-medium">
              {fieldErrors.source}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Banknote className="w-3.5 h-3.5 text-emerald-500" />
                Amount (ETB) <span className="text-red-500">*</span>
              </span>
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="25000.00"
              className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm font-mono text-text-primary outline-none focus:border-[#8CC63F]"
            />
            {fieldErrors.amount && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">
                {fieldErrors.amount}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#8CC63F]" />
                Revenue Date <span className="text-red-500">*</span>
              </span>
            </label>
            <input
              type="date"
              value={revenueDate}
              onChange={(e) => setRevenueDate(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm text-text-primary outline-none focus:border-[#8CC63F]"
            />
            {fieldErrors.revenueDate && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">
                {fieldErrors.revenueDate}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#8CC63F]" />
                Category
              </span>
            </label>
            <input
              type="text"
              list="nana-revenue-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Retainer"
              className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm text-text-primary outline-none focus:border-[#8CC63F]"
            />
            <datalist id="nana-revenue-categories">
              {REVENUE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as RevenueStatus)}
              className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm font-semibold text-text-primary outline-none focus:border-[#8CC63F] cursor-pointer"
            >
              {REVENUE_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              Payment Method
            </label>
            <select
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as FinancePaymentMethod)
              }
              className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm font-semibold text-text-primary outline-none focus:border-[#8CC63F] cursor-pointer"
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm.value} value={pm.value}>
                  {pm.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-gray-400" />
                Reference / Invoice No
              </span>
            </label>
            <input
              type="text"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="FT2634190812"
              className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm font-mono text-text-primary outline-none focus:border-[#8CC63F]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <LinkIcon className="w-3.5 h-3.5 text-gray-400" />
              Receipt / Invoice URL
            </span>
          </label>
          <input
            type="url"
            value={receiptUrl}
            onChange={(e) => setReceiptUrl(e.target.value)}
            placeholder="https://..."
            className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm text-text-primary outline-none focus:border-[#8CC63F]"
          />
          {fieldErrors.receiptUrl && (
            <p className="text-[11px] text-red-500 mt-1 font-medium">
              {fieldErrors.receiptUrl}
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-gray-400" />
              Notes
            </span>
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional payment or invoice notes..."
            className="w-full p-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm text-text-primary outline-none focus:border-[#8CC63F] resize-none"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-border-subtle">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-border-subtle text-xs font-bold text-gray-500 hover:text-text-primary cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-[#8CC63F] hover:text-[#0B3B24] text-xs font-extrabold transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>{revenueToEdit ? "Save Changes" : "Record Revenue"}</span>
          </button>
        </div>
      </form>
    </SlidingDrawer>
  );
}
