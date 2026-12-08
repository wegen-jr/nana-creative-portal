"use client";

import { useEffect, useState } from "react";
import {
  Banknote,
  Calendar,
  CheckCircle2,
  FileText,
  Hash,
  Link as LinkIcon,
  Loader2,
  Store,
  Tag,
} from "lucide-react";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import {
  CreateExpenseDto,
  ExpenseRecord,
  ExpenseStatus,
  FinancePaymentMethod,
} from "@/types/api.types";
import financeService from "@/services/financeService";
import { useToast } from "@/contexts/ToastContext";
import { safeString } from "@/utils/apiHelpers";
import { sanitizeHttpUrl } from "@/utils/workspaceHelpers";

interface ExpenseDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  expenseToEdit?: ExpenseRecord | null;
}

const PAYMENT_METHODS: Array<{ value: FinancePaymentMethod; label: string }> = [
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CASH", label: "Cash" },
  { value: "MOBILE_MONEY", label: "Mobile Money (Telebirr / CBE Birr)" },
  { value: "CARD", label: "Card" },
  { value: "OTHER", label: "Other" },
];

const EXPENSE_STATUSES: Array<{ value: ExpenseStatus; label: string }> = [
  { value: "PAID", label: "Paid" },
  { value: "PENDING", label: "Pending" },
  { value: "CANCELLED", label: "Cancelled" },
];

function getTodayDateString(): string {
  return new Date().toISOString().split("T")[0];
}

export default function ExpenseDrawer({
  isOpen,
  onClose,
  onSuccess,
  expenseToEdit = null,
}: ExpenseDrawerProps) {
  const toast = useToast();

  const [title, setTitle] = useState("");
  const [vendor, setVendor] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(getTodayDateString());
  const [category, setCategory] = useState("Equipment");
  const [paymentMethod, setPaymentMethod] =
    useState<FinancePaymentMethod>("BANK_TRANSFER");
  const [status, setStatus] = useState<ExpenseStatus>("PAID");
  const [referenceNo, setReferenceNo] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (expenseToEdit) {
      setTitle(safeString(expenseToEdit.title));
      setVendor(safeString(expenseToEdit.vendor));
      setAmount(
        expenseToEdit.amount !== undefined && expenseToEdit.amount !== null
          ? String(expenseToEdit.amount)
          : ""
      );
      setExpenseDate(
        expenseToEdit.expenseDate
          ? String(expenseToEdit.expenseDate).slice(0, 10)
          : getTodayDateString()
      );
      setCategory(safeString(expenseToEdit.category, "Equipment"));
      setPaymentMethod(
        (safeString(
          expenseToEdit.paymentMethod,
          "BANK_TRANSFER"
        ).toUpperCase() as FinancePaymentMethod) || "BANK_TRANSFER"
      );
      setStatus(
        (safeString(
          expenseToEdit.status,
          "PAID"
        ).toUpperCase() as ExpenseStatus) || "PAID"
      );
      setReferenceNo(safeString(expenseToEdit.referenceNo));
      setReceiptUrl(safeString(expenseToEdit.receiptUrl));
      setNotes(safeString(expenseToEdit.notes));
    } else {
      setTitle("");
      setVendor("");
      setAmount("");
      setExpenseDate(getTodayDateString());
      setCategory("Equipment");
      setPaymentMethod("BANK_TRANSFER");
      setStatus("PAID");
      setReferenceNo("");
      setReceiptUrl("");
      setNotes("");
    }
    setFormError(null);
  }, [isOpen, expenseToEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    const trimmedVendor = vendor.trim();
    const numericAmount = Number(amount);

    if (!trimmedTitle) {
      setFormError("Please enter an expense title.");
      return;
    }
    if (!trimmedVendor) {
      setFormError("Please enter a vendor or payee.");
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError("Please enter a valid ETB amount greater than 0.");
      return;
    }
    if (!expenseDate) {
      setFormError("Please select an expense date.");
      return;
    }
    if (receiptUrl.trim() && !sanitizeHttpUrl(receiptUrl)) {
      setFormError("Receipt / Bill URL must start with https:// or http://.");
      return;
    }

    const dto: CreateExpenseDto = {
      title: trimmedTitle,
      vendor: trimmedVendor,
      amount: Math.round(numericAmount * 100) / 100,
      currency: "ETB",
      expenseDate: `${expenseDate}T00:00:00.000Z`,
      category: category.trim() || undefined,
      paymentMethod,
      status,
      referenceNo: referenceNo.trim() || undefined,
      receiptUrl: receiptUrl.trim() || undefined,
      notes: notes.trim() || undefined,
    };

    setIsSubmitting(true);
    try {
      if (expenseToEdit) {
        await financeService.updateExpense(expenseToEdit.id, dto);
        toast.success("Expense record updated");
      } else {
        await financeService.createExpense(dto);
        toast.success("Expense recorded in ETB");
      }
      onSuccess();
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
      title={expenseToEdit ? "Edit Expense Record" : "Record Expense"}
      subtitle="Log operational costs, production gear, or software bills in ETB."
      widthClass="sm:max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium">
            {formError}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
            Expense Title <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <FileText className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Camera Lens Rental"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border-subtle bg-bg-app text-xs sm:text-sm text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
            Vendor / Payee <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Store className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              required
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="e.g. Addis Pro Gear Rentals"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border-subtle bg-bg-app text-xs sm:text-sm text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              Amount (ETB) <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Banknote className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-500" />
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="4500.00"
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border-subtle bg-bg-app text-xs sm:text-sm font-mono font-bold text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              Expense Date <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border-subtle bg-bg-app text-xs sm:text-sm font-mono text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              Category
            </label>
            <div className="relative">
              <Tag className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Equipment, Transport, Software..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border-subtle bg-bg-app text-xs sm:text-sm text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ExpenseStatus)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-border-subtle bg-bg-app text-xs sm:text-sm font-semibold text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent cursor-pointer"
            >
              {EXPENSE_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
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
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-border-subtle bg-bg-app text-xs sm:text-sm font-semibold text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent cursor-pointer"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              Receipt / Reference No.
            </label>
            <div className="relative">
              <Hash className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="REC-2026-0441"
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border-subtle bg-bg-app text-xs sm:text-sm font-mono text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
            Receipt / Bill URL (Optional)
          </label>
          <div className="relative">
            <LinkIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="url"
              value={receiptUrl}
              onChange={(e) => setReceiptUrl(e.target.value)}
              placeholder="https://..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border-subtle bg-bg-app text-xs sm:text-sm font-mono text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
            Notes
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Additional expense context..."
            className="w-full p-3.5 rounded-xl border border-border-subtle bg-bg-app text-xs sm:text-sm text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent resize-none"
          />
        </div>

        <div className="pt-4 border-t border-border-subtle flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-border-subtle text-xs font-bold text-gray-500 hover:text-text-primary cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] text-xs font-extrabold tracking-wide shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>{expenseToEdit ? "Save Changes" : "Record Expense"}</span>
          </button>
        </div>
      </form>
    </SlidingDrawer>
  );
}
