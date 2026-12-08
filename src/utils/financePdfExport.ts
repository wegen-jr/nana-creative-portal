import { Company, ExpenseRecord, RevenueRecord } from "@/types/api.types";
import { formatEtb, pickMonetaryAmount, safeDate, safeString } from "@/utils/apiHelpers";
import { HydratedPayrollTaskItem } from "@/utils/payrollHydration";
import { formatEnumLabel } from "@/utils/workspaceHelpers";

export interface FinancialReportPdfInput {
  periodLabel: string;
  totalRevenueEtb: number;
  operationalExpensesEtb: number;
  payrollEtb: number;
  payrollApprovedCount: number;
  totalExpensesEtb: number;
  netBalanceEtb: number;
  pendingReceivablesEtb: number;
  revenues: RevenueRecord[];
  expenses: ExpenseRecord[];
  payrollTasks: HydratedPayrollTaskItem[];
  resolveClientName: (rev: RevenueRecord) => string;
}

const BRAND_EMERALD: [number, number, number] = [11, 59, 36]; // #0B3B24
const BRAND_LIME: [number, number, number] = [140, 198, 63]; // #8CC63F
const SLATE_TEXT: [number, number, number] = [27, 38, 59]; // #1B263B
const MUTED_TEXT: [number, number, number] = [100, 116, 139];

function sanitizeFilenamePart(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/(^-|-$)/g, "") || "record";
}

function addBrandHeader(
  doc: InstanceType<typeof import("jspdf").default>,
  title: string,
  subtitle: string
) {
  doc.setFillColor(...BRAND_EMERALD);
  doc.rect(0, 0, 210, 32, "F");

  doc.setFillColor(...BRAND_LIME);
  doc.rect(0, 32, 210, 2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("NANA CREATIVE", 14, 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(215, 235, 220);
  doc.text("Dire Dawa & Addis Ababa, Ethiopia  |  Currency: ETB", 14, 21);

  doc.setTextColor(...BRAND_LIME);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(title, 196, 14, { align: "right" });

  doc.setTextColor(235, 245, 238);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(subtitle, 196, 21, { align: "right" });
}

export async function exportFinancialStatementPdf(
  input: FinancialReportPdfInput
): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const generatedAt = new Date().toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  addBrandHeader(
    doc,
    "EXECUTIVE FINANCIAL STATEMENT",
    `Period: ${input.periodLabel}  |  Generated: ${generatedAt}`
  );

  let yPos = 42;

  // Section 1: Executive P&L Summary
  doc.setTextColor(...SLATE_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("1. Executive Profit & Loss Summary (ETB)", 14, yPos);

  autoTable(doc, {
    startY: yPos + 3,
    head: [["Metric", "Details", "Amount (ETB)"]],
    body: [
      [
        "Total Revenue",
        `${input.revenues.length} live revenue entries`,
        formatEtb(input.totalRevenueEtb),
      ],
      [
        "Operational Expenses",
        `${input.expenses.length} live expense entries`,
        formatEtb(input.operationalExpensesEtb),
      ],
      [
        "Approved Payroll Obligations",
        `${input.payrollApprovedCount} approved deliverables`,
        formatEtb(input.payrollEtb),
      ],
      [
        "Total Expenses (Ops + Payroll)",
        "Combined outflow & obligations",
        formatEtb(input.totalExpensesEtb),
      ],
      [
        "Net Operating Balance",
        "Total Revenue minus Total Expenses",
        formatEtb(input.netBalanceEtb),
      ],
      [
        "Pending Receivables",
        "Unsettled / Pending client invoices",
        formatEtb(input.pendingReceivablesEtb),
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: BRAND_EMERALD, textColor: [255, 255, 255], fontSize: 9 },
    bodyStyles: { textColor: SLATE_TEXT, fontSize: 9 },
    columnStyles: { 2: { halign: "right", fontStyle: "bold" } },
    margin: { left: 14, right: 14 },
  });

  yPos =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? yPos + 45) + 10;

  // Section 2: Itemized Revenue Ledger
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...SLATE_TEXT);
  doc.text("2. Itemized Revenue Ledger", 14, yPos);

  autoTable(doc, {
    startY: yPos + 3,
    head: [["Date", "Reference / Title", "Client Company", "Category", "Status", "Amount (ETB)"]],
    body:
      input.revenues.length > 0
        ? input.revenues.map((r) => [
            safeDate(r.revenueDate),
            r.referenceNo ? `${r.referenceNo} — ${r.title}` : safeString(r.title, "—"),
            input.resolveClientName(r),
            safeString(r.category, "—"),
            formatEnumLabel(r.status),
            formatEtb(pickMonetaryAmount(r.amount)),
          ])
        : [["—", "No revenue records for this period", "—", "—", "—", "0.00 ETB"]],
    theme: "striped",
    headStyles: { fillColor: BRAND_EMERALD, textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { textColor: SLATE_TEXT, fontSize: 8 },
    columnStyles: { 5: { halign: "right", fontStyle: "bold" } },
    margin: { left: 14, right: 14 },
  });

  yPos =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? yPos + 30) + 10;

  // Section 3: Itemized Expenses & Approved Payroll
  if (yPos > 245) {
    doc.addPage();
    yPos = 20;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...SLATE_TEXT);
  doc.text("3. Itemized Expenses & Approved Payroll", 14, yPos);

  const combinedOutflowRows: string[][] = [
    ...input.expenses.map((e) => [
      safeDate(e.expenseDate),
      safeString(e.title, "—"),
      `${safeString(e.category, "Expense")} (${safeString(e.vendor, "—")})`,
      formatEnumLabel(e.status),
      formatEtb(pickMonetaryAmount(e.amount)),
    ]),
    ...input.payrollTasks.map((p) => [
      safeDate(p.approvedAt || p.postingDate),
      `Payroll: ${safeString(p.title, "Approved Deliverable")}`,
      `Creator: ${safeString(p.staffName, "Assigned Creator")}`,
      "Approved Payroll",
      formatEtb(pickMonetaryAmount(p.rateEtb)),
    ]),
  ];

  autoTable(doc, {
    startY: yPos + 3,
    head: [["Date", "Expense / Deliverable Title", "Category / Payee", "Status", "Amount (ETB)"]],
    body:
      combinedOutflowRows.length > 0
        ? combinedOutflowRows
        : [["—", "No expenses or approved payroll for this period", "—", "—", "0.00 ETB"]],
    theme: "striped",
    headStyles: { fillColor: BRAND_EMERALD, textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { textColor: SLATE_TEXT, fontSize: 8 },
    columnStyles: { 4: { halign: "right", fontStyle: "bold" } },
    margin: { left: 14, right: 14 },
  });

  const periodSlug = sanitizeFilenamePart(input.periodLabel);
  doc.save(`Nana-Creative-Financial-Report-${periodSlug}.pdf`);
}

export async function exportRevenueReceiptPdf(
  revenue: RevenueRecord,
  clientName: string,
  company?: Company
): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const receiptNo = safeString(revenue.referenceNo).trim() || `RCP-${revenue.id}`;
  const statusLabel = safeString(revenue.status, "RECEIVED").toUpperCase();
  const amountVal = pickMonetaryAmount(revenue.amount);

  addBrandHeader(
    doc,
    "OFFICIAL PAYMENT RECEIPT",
    `Receipt #: ${receiptNo}  |  Date: ${safeDate(revenue.revenueDate)}`
  );

  // Status & Billed To Block
  doc.setFillColor(247, 249, 248);
  doc.roundedRect(14, 42, 182, 34, 3, 3, "F");

  doc.setTextColor(...MUTED_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("BILLED TO (CLIENT COMPANY)", 18, 49);

  doc.setTextColor(...SLATE_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(clientName || "—", 18, 56);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_TEXT);
  const companyDetails = [
    company?.managerName ? `Contact: ${company.managerName}` : null,
    company?.managerPhone ? `Phone: ${company.managerPhone}` : null,
  ]
    .filter(Boolean)
    .join("  •  ");
  if (companyDetails) {
    doc.text(companyDetails, 18, 63);
  }
  doc.text(
    `Payment Method: ${formatEnumLabel(revenue.paymentMethod || "BANK_TRANSFER")}`,
    18,
    70
  );

  // Status pill on right
  doc.setFillColor(
    ...(statusLabel === "RECEIVED" ? BRAND_EMERALD : ([217, 119, 6] as [number, number, number]))
  );
  doc.roundedRect(154, 47, 36, 9, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(statusLabel, 172, 53, { align: "center" });

  // Line-item table
  autoTable(doc, {
    startY: 84,
    head: [["Service / Project Title", "Category", "Description / Notes", "Amount (ETB)"]],
    body: [
      [
        safeString(revenue.title, "—"),
        safeString(revenue.category, "Production"),
        safeString(revenue.notes, "—"),
        formatEtb(amountVal),
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: BRAND_EMERALD, textColor: [255, 255, 255], fontSize: 9 },
    bodyStyles: { textColor: SLATE_TEXT, fontSize: 9 },
    columnStyles: { 3: { halign: "right", fontStyle: "bold" } },
    margin: { left: 14, right: 14 },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 115) + 10;

  // Total Paid / Due Summary Box
  doc.setFillColor(...BRAND_EMERALD);
  doc.roundedRect(116, finalY, 80, 20, 3, 3, "F");
  doc.setTextColor(215, 235, 220);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(
    statusLabel === "RECEIVED" ? "TOTAL PAID (ETB)" : "TOTAL DUE (ETB)",
    122,
    finalY + 7
  );
  doc.setTextColor(...BRAND_LIME);
  doc.setFontSize(14);
  doc.text(formatEtb(amountVal), 190, finalY + 15, { align: "right" });

  // Signatory Footer
  doc.setDrawColor(220, 226, 232);
  doc.line(14, finalY + 34, 90, finalY + 34);
  doc.setTextColor(...MUTED_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Authorized Finance Signatory — Nana Creative", 14, finalY + 40);

  doc.save(`Nana-Creative-Receipt-${sanitizeFilenamePart(receiptNo)}.pdf`);
}

export async function exportExpenseVoucherPdf(
  expense: ExpenseRecord
): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const voucherNo = safeString(expense.referenceNo).trim() || `VCH-${expense.id}`;
  const statusLabel = safeString(expense.status, "PAID").toUpperCase();
  const amountVal = pickMonetaryAmount(expense.amount);

  addBrandHeader(
    doc,
    "EXPENSE DISBURSEMENT VOUCHER",
    `Voucher #: ${voucherNo}  |  Date: ${safeDate(expense.expenseDate)}`
  );

  doc.setFillColor(247, 249, 248);
  doc.roundedRect(14, 42, 182, 28, 3, 3, "F");

  doc.setTextColor(...MUTED_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("PAYEE / VENDOR", 18, 49);

  doc.setTextColor(...SLATE_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(safeString(expense.vendor, "—"), 18, 56);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(
    `Payment Method: ${formatEnumLabel(expense.paymentMethod || "BANK_TRANSFER")}  •  Category: ${safeString(expense.category, "Operations")}`,
    18,
    64
  );

  doc.setFillColor(
    ...(statusLabel === "PAID" ? BRAND_EMERALD : ([217, 119, 6] as [number, number, number]))
  );
  doc.roundedRect(154, 47, 36, 9, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(statusLabel, 172, 53, { align: "center" });

  autoTable(doc, {
    startY: 78,
    head: [["Expense Title", "Category", "Notes / Justification", "Approved Amount (ETB)"]],
    body: [
      [
        safeString(expense.title, "—"),
        safeString(expense.category, "Operations"),
        safeString(expense.notes, "—"),
        formatEtb(amountVal),
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: BRAND_EMERALD, textColor: [255, 255, 255], fontSize: 9 },
    bodyStyles: { textColor: SLATE_TEXT, fontSize: 9 },
    columnStyles: { 3: { halign: "right", fontStyle: "bold" } },
    margin: { left: 14, right: 14 },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 110) + 10;

  doc.setFillColor(...BRAND_EMERALD);
  doc.roundedRect(116, finalY, 80, 20, 3, 3, "F");
  doc.setTextColor(215, 235, 220);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("DISBURSED AMOUNT (ETB)", 122, finalY + 7);
  doc.setTextColor(...BRAND_LIME);
  doc.setFontSize(14);
  doc.text(formatEtb(amountVal), 190, finalY + 15, { align: "right" });

  doc.setDrawColor(220, 226, 232);
  doc.line(14, finalY + 34, 90, finalY + 34);
  doc.setTextColor(...MUTED_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Authorized Finance Signatory — Nana Creative", 14, finalY + 40);

  doc.save(`Nana-Creative-Expense-Voucher-${sanitizeFilenamePart(voucherNo)}.pdf`);
}
