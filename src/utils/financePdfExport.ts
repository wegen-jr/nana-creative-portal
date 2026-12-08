import { Company, ExpenseRecord, RevenueRecord } from "@/types/api.types";
import { formatEtb, pickMonetaryAmount, safeDate, safeString } from "@/utils/apiHelpers";
import { HydratedPayrollTaskItem } from "@/utils/payrollHydration";
import { formatEnumLabel, looksLikeInternalId } from "@/utils/workspaceHelpers";

export interface FinancialReportPdfInput {
  periodLabel: string;
  preparedByName: string;
  grossRevenueEtb: number;
  settledRevenueEtb: number;
  pendingReceivablesEtb: number;
  operationalExpensesEtb: number;
  payrollEtb: number;
  payrollApprovedCount: number;
  totalExpenditureEtb: number;
  netBalanceEtb: number;
  revenues: RevenueRecord[];
  expenses: ExpenseRecord[];
  payrollTasks: HydratedPayrollTaskItem[];
  resolveClientName: (rev: RevenueRecord) => string;
}

const BRAND_EMERALD: [number, number, number] = [11, 59, 36]; // #0B3B24
const BRAND_LIME: [number, number, number] = [140, 198, 63]; // #8CC63F
const SLATE_TEXT: [number, number, number] = [27, 38, 59]; // #1B263B
const MUTED_TEXT: [number, number, number] = [100, 116, 139];
const SOFT_BG: [number, number, number] = [247, 249, 248];

function sanitizeFilenamePart(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/(^-|-$)/g, "") || "document"
  );
}

function formatCleanDocRef(
  prefix: "RCP" | "VCH",
  referenceNo?: string | null,
  dateStr?: string | null,
  sequence = 1
): string {
  const ref = safeString(referenceNo).trim();
  if (ref && !looksLikeInternalId(ref)) {
    return ref;
  }
  const yearMatch = safeString(dateStr).match(/^(\d{4})/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const seq = String(Math.max(1, sequence)).padStart(3, "0");
  return `${prefix}-${year}-${seq}`;
}

function addCorporateLetterhead(
  doc: InstanceType<typeof import("jspdf").default>,
  docTitle: string,
  metaLines: string[]
) {
  doc.setFillColor(...BRAND_EMERALD);
  doc.rect(0, 0, 210, 36, "F");

  doc.setFillColor(...BRAND_LIME);
  doc.rect(0, 36, 210, 2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text("NANA CREATIVE", 14, 15);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(215, 235, 220);
  doc.text("Dire Dawa & Addis Ababa, Ethiopia", 14, 21.5);
  doc.text("Creative Production & Digital Studio", 14, 27);

  doc.setTextColor(...BRAND_LIME);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text(docTitle, 196, 14, { align: "right" });

  doc.setTextColor(235, 245, 238);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  metaLines.slice(0, 3).forEach((line, idx) => {
    doc.text(line, 196, 20.5 + idx * 5, { align: "right" });
  });
}

function addConfidentialPageFooters(
  doc: InstanceType<typeof import("jspdf").default>
) {
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(224, 230, 227);
    doc.line(14, 283, 196, 283);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED_TEXT);
    doc.text(
      `Confidential — Nana Creative Finance  •  Page ${i} of ${totalPages}`,
      105,
      289,
      { align: "center" }
    );
  }
}

export async function exportFinancialStatementPdf(
  input: FinancialReportPdfInput
): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const issueDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const preparer = safeString(input.preparedByName).trim() || "Finance Officer";
  const netMarginPct =
    input.grossRevenueEtb > 0
      ? ((input.netBalanceEtb / input.grossRevenueEtb) * 100).toFixed(1)
      : "0.0";

  addCorporateLetterhead(doc, "STATEMENT OF FINANCIAL PERFORMANCE (P&L)", [
    `Reporting Period: ${input.periodLabel}  |  Currency: ETB`,
    `Issue Date: ${issueDate}`,
    `Prepared By: ${preparer}`,
  ]);

  let yPos = 46;

  // 1. Executive Financial Summary
  doc.setTextColor(...SLATE_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("1. Executive Financial Summary", 14, yPos);

  autoTable(doc, {
    startY: yPos + 3,
    head: [["Financial Line Item", "Notes / Volume", "Amount (ETB)"]],
    body: [
      [
        "Gross Revenue",
        `${input.revenues.length} active revenue ${input.revenues.length === 1 ? "entry" : "entries"}`,
        formatEtb(input.grossRevenueEtb),
      ],
      [
        "Settled / Received Revenue",
        "Confirmed client inflows",
        formatEtb(input.settledRevenueEtb),
      ],
      [
        "Pending Receivables",
        "Outstanding client invoices",
        formatEtb(input.pendingReceivablesEtb),
      ],
      [
        "Direct Production Payroll",
        `${input.payrollApprovedCount} approved creator deliverables`,
        formatEtb(input.payrollEtb),
      ],
      [
        "Operational Expenses",
        `${input.expenses.length} operational ${input.expenses.length === 1 ? "bill" : "bills"}`,
        formatEtb(input.operationalExpensesEtb),
      ],
      [
        "Total Expenditure",
        "Operational Expenses + Direct Payroll",
        formatEtb(input.totalExpenditureEtb),
      ],
      [
        "Net Operating Profit / Loss",
        "Gross Revenue minus Total Expenditure",
        formatEtb(input.netBalanceEtb),
      ],
      [
        "Net Operating Margin",
        "Net Operating Profit / Gross Revenue",
        `${netMarginPct}%`,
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
      ?.finalY ?? yPos + 55) + 10;

  // 2. Revenue Schedule
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...SLATE_TEXT);
  doc.text("2. Revenue Schedule", 14, yPos);

  autoTable(doc, {
    startY: yPos + 3,
    head: [
      [
        "Date",
        "Client Company",
        "Project / Service Description",
        "Category",
        "Status",
        "Amount (ETB)",
      ],
    ],
    body:
      input.revenues.length > 0
        ? input.revenues.map((r) => [
            safeDate(r.revenueDate),
            input.resolveClientName(r),
            safeString(r.title, "—"),
            safeString(r.category, "General"),
            formatEnumLabel(r.status),
            formatEtb(pickMonetaryAmount(r.amount)),
          ])
        : [["—", "—", "No revenue recorded for this period", "—", "—", "0.00 ETB"]],
    foot: [
      [
        "",
        "",
        "",
        "",
        "Total Revenue",
        formatEtb(input.grossRevenueEtb),
      ],
    ],
    theme: "striped",
    headStyles: { fillColor: BRAND_EMERALD, textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { textColor: SLATE_TEXT, fontSize: 8 },
    footStyles: {
      fillColor: BRAND_EMERALD,
      textColor: BRAND_LIME,
      fontStyle: "bold",
      fontSize: 8.5,
    },
    columnStyles: { 5: { halign: "right", fontStyle: "bold" } },
    margin: { left: 14, right: 14 },
  });

  yPos =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? yPos + 35) + 10;

  // 3. Expenditure & Payroll Schedule
  if (yPos > 235) {
    doc.addPage();
    yPos = 20;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...SLATE_TEXT);
  doc.text("3. Expenditure & Payroll Schedule", 14, yPos);

  const expenditureRows: string[][] = [
    ...input.expenses.map((e) => [
      safeDate(e.expenseDate),
      safeString(e.vendor, "—"),
      safeString(e.title, "—"),
      "Operational Expense",
      formatEtb(pickMonetaryAmount(e.amount)),
    ]),
    ...input.payrollTasks.map((p) => [
      safeDate(p.approvedAt || p.postingDate),
      safeString(p.staffName, "Production Staff"),
      safeString(p.title, "Production Deliverable"),
      "Approved Payroll",
      formatEtb(pickMonetaryAmount(p.rateEtb)),
    ]),
  ];

  autoTable(doc, {
    startY: yPos + 3,
    head: [
      [
        "Date",
        "Payee / Department",
        "Description",
        "Classification",
        "Amount (ETB)",
      ],
    ],
    body:
      expenditureRows.length > 0
        ? expenditureRows
        : [["—", "—", "No operational expenses or payroll for this period", "—", "0.00 ETB"]],
    foot: [
      [
        "",
        "",
        "",
        "Total Expenditure",
        formatEtb(input.totalExpenditureEtb),
      ],
    ],
    theme: "striped",
    headStyles: { fillColor: BRAND_EMERALD, textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { textColor: SLATE_TEXT, fontSize: 8 },
    footStyles: {
      fillColor: BRAND_EMERALD,
      textColor: BRAND_LIME,
      fontStyle: "bold",
      fontSize: 8.5,
    },
    columnStyles: { 4: { halign: "right", fontStyle: "bold" } },
    margin: { left: 14, right: 14 },
  });

  yPos =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? yPos + 35) + 18;

  if (yPos > 260) {
    doc.addPage();
    yPos = 28;
  }

  // Authorization Signatures
  doc.setDrawColor(200, 210, 205);
  doc.line(14, yPos, 88, yPos);
  doc.line(122, yPos, 196, yPos);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_TEXT);
  doc.text(`Prepared By: ${preparer}`, 14, yPos + 5);
  doc.text("Approved By: Executive Management", 122, yPos + 5);

  addConfidentialPageFooters(doc);

  const periodSlug = sanitizeFilenamePart(input.periodLabel);
  doc.save(`Nana-Creative-Financial-Report-${periodSlug}.pdf`);
}

export async function exportRevenueReceiptPdf(
  revenue: RevenueRecord,
  clientName: string,
  company?: Company,
  sequence = 1
): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const receiptNo = formatCleanDocRef(
    "RCP",
    revenue.referenceNo,
    revenue.revenueDate,
    sequence
  );
  const statusLabel = safeString(revenue.status, "RECEIVED").toUpperCase();
  const amountVal = pickMonetaryAmount(revenue.amount);

  addCorporateLetterhead(doc, "OFFICIAL PAYMENT RECEIPT", [
    `Receipt No: ${receiptNo}`,
    `Transaction Date: ${safeDate(revenue.revenueDate)}`,
    `Status: ${statusLabel}`,
  ]);

  // Billed To Block
  doc.setFillColor(...SOFT_BG);
  doc.roundedRect(14, 46, 182, 32, 3, 3, "F");

  doc.setTextColor(...MUTED_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("BILLED TO", 18, 53);

  doc.setTextColor(...SLATE_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(clientName || "Client Account", 18, 60);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_TEXT);
  const contactLine = [
    company?.managerName ? `Attention: ${company.managerName}` : null,
    company?.managerPhone ? `Tel: ${company.managerPhone}` : null,
  ]
    .filter(Boolean)
    .join("   •   ");

  if (contactLine) {
    doc.text(contactLine, 18, 66.5);
    doc.text(
      `Payment Method: ${formatEnumLabel(revenue.paymentMethod || "BANK_TRANSFER")}`,
      18,
      72.5
    );
  } else {
    doc.text(
      `Payment Method: ${formatEnumLabel(revenue.paymentMethod || "BANK_TRANSFER")}`,
      18,
      67
    );
  }

  // Status Badge
  doc.setFillColor(
    ...(statusLabel === "RECEIVED"
      ? BRAND_EMERALD
      : ([217, 119, 6] as [number, number, number]))
  );
  doc.roundedRect(156, 51, 34, 8.5, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(statusLabel, 173, 56.8, { align: "center" });

  // Itemized Table
  autoTable(doc, {
    startY: 86,
    head: [["Description", "Category", "Billing Period / Notes", "Amount (ETB)"]],
    body: [
      [
        safeString(revenue.title, "Creative Production Service"),
        safeString(revenue.category, "General"),
        safeString(revenue.notes).trim() || safeDate(revenue.revenueDate),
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
      ?.finalY ?? 116) + 10;

  // Right-Aligned Summary Box
  doc.setFillColor(...SOFT_BG);
  doc.roundedRect(114, finalY, 82, 12, 2, 2, "F");
  doc.setTextColor(...MUTED_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("Subtotal (ETB)", 120, finalY + 7.5);
  doc.setTextColor(...SLATE_TEXT);
  doc.text(formatEtb(amountVal), 190, finalY + 7.5, { align: "right" });

  doc.setFillColor(...BRAND_EMERALD);
  doc.roundedRect(114, finalY + 14, 82, 16, 2.5, 2.5, "F");
  doc.setTextColor(215, 235, 220);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(
    statusLabel === "RECEIVED" ? "TOTAL AMOUNT PAID (ETB)" : "TOTAL AMOUNT DUE (ETB)",
    120,
    finalY + 20.5
  );
  doc.setTextColor(...BRAND_LIME);
  doc.setFontSize(13);
  doc.text(formatEtb(amountVal), 190, finalY + 27, { align: "right" });

  // Signature & Stamp
  doc.setDrawColor(200, 210, 205);
  doc.line(14, finalY + 46, 94, finalY + 46);
  doc.setTextColor(...SLATE_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("Authorized Finance Signature & Stamp", 14, finalY + 51.5);

  addConfidentialPageFooters(doc);

  doc.save(`Nana-Creative-Receipt-${sanitizeFilenamePart(receiptNo)}.pdf`);
}

export async function exportExpenseVoucherPdf(
  expense: ExpenseRecord,
  sequence = 1
): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const voucherNo = formatCleanDocRef(
    "VCH",
    expense.referenceNo,
    expense.expenseDate,
    sequence
  );
  const statusLabel = safeString(expense.status, "PAID").toUpperCase();
  const amountVal = pickMonetaryAmount(expense.amount);

  addCorporateLetterhead(doc, "EXPENSE DISBURSEMENT VOUCHER", [
    `Voucher No: ${voucherNo}`,
    `Disbursement Date: ${safeDate(expense.expenseDate)}`,
    `Status: ${statusLabel}`,
  ]);

  doc.setFillColor(...SOFT_BG);
  doc.roundedRect(14, 46, 182, 26, 3, 3, "F");

  doc.setTextColor(...MUTED_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("PAYEE / VENDOR", 18, 53);

  doc.setTextColor(...SLATE_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(safeString(expense.vendor, "Vendor"), 18, 60);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(
    `Category: ${safeString(expense.category, "Operations")}   •   Payment Method: ${formatEnumLabel(expense.paymentMethod || "BANK_TRANSFER")}`,
    18,
    67
  );

  doc.setFillColor(
    ...(statusLabel === "PAID"
      ? BRAND_EMERALD
      : ([217, 119, 6] as [number, number, number]))
  );
  doc.roundedRect(156, 51, 34, 8.5, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(statusLabel, 173, 56.8, { align: "center" });

  autoTable(doc, {
    startY: 80,
    head: [["Expense Title", "Category", "Description / Notes", "Approved Amount (ETB)"]],
    body: [
      [
        safeString(expense.title, "Operational Expense"),
        safeString(expense.category, "Operations"),
        safeString(expense.notes).trim() || "—",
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
  doc.roundedRect(114, finalY, 82, 18, 2.5, 2.5, "F");
  doc.setTextColor(215, 235, 220);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("APPROVED DISBURSEMENT (ETB)", 120, finalY + 6.5);
  doc.setTextColor(...BRAND_LIME);
  doc.setFontSize(13);
  doc.text(formatEtb(amountVal), 190, finalY + 14, { align: "right" });

  doc.setDrawColor(200, 210, 205);
  doc.line(14, finalY + 34, 94, finalY + 34);
  doc.setTextColor(...SLATE_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("Authorized By — Nana Creative Finance", 14, finalY + 39.5);

  addConfidentialPageFooters(doc);

  doc.save(`Nana-Creative-Expense-Voucher-${sanitizeFilenamePart(voucherNo)}.pdf`);
}
