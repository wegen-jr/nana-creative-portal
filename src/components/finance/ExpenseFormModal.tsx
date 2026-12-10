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
} from "@/types/finance";
import financeService from "@/services/financeService";
import { useToast } from "@/contexts/ToastContext";
import { safeString } from "@/utils/apiHelpers";
import { sanitizeHttpUrl } from "@/utils/workspaceHelpers";
import { parsePositiveAmount } from "@/utils/financeMath";

interface ExpenseFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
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

const EXPENSE_CATEGORIES = [
  "Equipment",
  "Transport",
  "Software",
  "Studio Rent",
  "Salaries",
  "Marketing",
  "Other",
];

function getTodayDateString(): string {
  return new Date().toISOString().split("T")[0];
}

interface FieldErrors {
  title?: string;
  vendor?: string;
  amount?: string;
  expenseDate?: string;
  receiptUrl?: string;
}

export default function ExpenseFormModal({
  isOpen,
  onClose,
  onSuccess,
  expenseToEdit = null,
}: ExpenseFormModalProps) {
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
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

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
    setFieldErrors({});
  }, [isOpen, expenseToEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errors: FieldErrors = {};
    const trimmedTitle = title.trim();
    const trimmedVendor = vendor.trim();
    const parsedAmount = parsePositiveAmount(amount);

    if (!trimmedTitle) {
      errors.title = "Expense title is required.";
    }
    if (!trimmedVendor) {
      errors.vendor = "Vendor or payee is required.";
    }
    if (parsedAmount === null) {
      errors.amount = "Enter a valid ETB amount greater than 0 (max 2 decimals).";
    }
    if (!expenseDate || !/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
      errors.expenseDate = "Select a valid expense date.";
    }
    if (receiptUrl.trim() && !sanitizeHttpUrl(receiptUrl)) {
      errors.receiptUrl = "URL must start with https:// or http://.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});

    const dto: CreateExpenseDto = {
      title: trimmedTitle,
      vendor: trimmedVendor,
      amount: parsedAmount!,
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
      title={expenseToEdit ? "Edit Expense Record" : "Record Expense"}
      subtitle="Log operational costs, production gear, or software bills in ETB."
      widthClass="sm:max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
            Expense Title <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Camera Lens Rental"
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
              <Store className="w-3.5 h-3.5 text-[#8CC63F]" />
              Vendor / Payee <span className="text-red-500">*</span>
            </span>
          </label>
          <input
            type="text"
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
            placeholder="e.g. Addis Pro Gear Rentals"
            className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm text-text-primary outline-none focus:border-[#8CC63F]"
          />
          {fieldErrors.vendor && (
            <p className="text-[11px] text-red-500 mt-1 font-medium">
              {fieldErrors.vendor}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Banknote className="w-3.5 h-3.5 text-red-500" />
                Amount (ETB) <span className="text-red-500">*</span>
              </span>
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="4500.00"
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
                Expense Date <span className="text-red-500">*</span>
              </span>
            </label>
            <input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm text-text-primary outline-none focus:border-[#8CC63F]"
            />
            {fieldErrors.expenseDate && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">
                {fieldErrors.expenseDate}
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
              list="nana-expense-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Equipment"
              className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm text-text-primary outline-none focus:border-[#8CC63F]"
            />
            <datalist id="nana-expense-categories">
              {EXPENSE_CATEGORIES.map((cat) => (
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
              onChange={(e) => setStatus(e.target.value as ExpenseStatus)}
              className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm font-semibold text-text-primary outline-none focus:border-[#8CC63F] cursor-pointer"
            >
              {EXPENSE_STATUSES.map((st) => (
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
                Reference / Bill No
              </span>
            </label>
            <input
              type="text"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="REC-2026-0441"
              className="w-full h-11 px-3.5 rounded-xl border border-border-subtle bg-bg-app text-sm font-mono text-text-primary outline-none focus:border-[#8CC63F]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <LinkIcon className="w-3.5 h-3.5 text-gray-400" />
              Receipt / Bill URL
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
            placeholder="Optional expense details..."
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
            <span>{expenseToEdit ? "Save Changes" : "Record Expense"}</span>
          </button>
        </div>
      </form>
    </SlidingDrawer>
  );
}
