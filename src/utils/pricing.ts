import {
  Company,
  ServiceDepartment,
  ServiceTier,
  Task,
  TaskSubmission,
} from "@/types/api.types";

export interface LockedRateLookupMaps {
  tiersMap?: Record<string, ServiceTier>;
  servicesMap?: Record<string, ServiceDepartment>;
  companiesMap?: Record<string, Company>;
  payrollTasksMap?: Record<string, Record<string, unknown>>;
  payrollSubmissionsMap?: Record<string, Record<string, unknown>>;
  submission?: Partial<TaskSubmission> | Record<string, unknown> | null;
  payrollItem?: Record<string, unknown> | null;
}

const MONEY_CANDIDATE_KEYS = [
  "lockedRate",
  "rateLockedEtb",
  "rateEtb",
  "rateLocked",
  "payoutEtb",
  "payout",
  "amount",
  "price",
  "rate",
  "fee",
  "cost",
  "basePrice",
  "unitPrice",
  "totalAmount",
  "totalEtb",
  "total",
  "defaultRateEtb",
  "defaultRate",
  "rateLockedUsd",
  "defaultRateUsd",
  "rateUsd",
  "totalUsd",
] as const;

/**
 * Safely converts numbers, Prisma Decimal strings (e.g. "45.00", "1,200.50"),
 * or Decimal-like objects into a finite number.
 */
export function toFiniteNumber(val: unknown, fallback = 0): number {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : fallback;
  }
  if (typeof val === "string") {
    const cleaned = val.trim().replace(/,/g, "");
    if (!cleaned) return fallback;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  if (val && typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if ("value" in obj) {
      return toFiniteNumber(obj.value, fallback);
    }
    if (typeof obj.toString === "function") {
      const str = obj.toString();
      if (str && str !== "[object Object]") {
        return toFiniteNumber(str, fallback);
      }
    }
  }
  return fallback;
}

/**
 * Inspects an object for the first non-null, positive (> 0) finite numeric value
 * across all known Swagger / Prisma monetary field names.
 */
export function extractMoney(obj: unknown): number {
  if (!obj || typeof obj !== "object") return 0;
  const record = obj as Record<string, unknown>;

  for (const key of MONEY_CANDIDATE_KEYS) {
    const raw = record[key];
    if (raw === null || raw === undefined || raw === "") continue;
    const num = toFiniteNumber(raw, NaN);
    if (Number.isFinite(num) && num > 0) {
      return num;
    }
  }
  return 0;
}

function extractServiceRate(
  service: Partial<ServiceDepartment> | undefined,
  tierId?: string
): number {
  if (!service) return 0;
  const direct = extractMoney(service);
  if (direct > 0) return direct;

  const tiersList = Array.isArray(service.tiers)
    ? service.tiers
    : Array.isArray(service.pricingTiers)
    ? service.pricingTiers
    : [];

  if (tierId) {
    const matched = tiersList.find((t) => t?.id === tierId);
    const matchedRate = extractMoney(matched);
    if (matchedRate > 0) return matchedRate;
  }

  if (tiersList.length === 1) {
    return extractMoney(tiersList[0]);
  }

  return 0;
}

/**
 * 4-Layer Relational ETB Rate Resolver (zero USD conversion):
 * 1. Payroll Breakdown Match (by submissionId or taskId)
 * 2. Submission Level (submission & submission.task / submission.parentTask)
 * 3. Task Level (task, task.tier, task.pricingTier, task.service)
 * 4. Global Lookup Maps (tiersMap, servicesMap, and company.tierId / company.serviceId)
 */
export function resolveLockedRateEtb(
  record?: Partial<Task> | Partial<TaskSubmission> | Record<string, unknown> | null,
  maps: LockedRateLookupMaps = {}
): number {
  if (!record && !maps.payrollItem && !maps.submission) return 0;

  const rec = (record || {}) as Record<string, unknown>;
  const sub = (maps.submission || {}) as Record<string, unknown>;

  const nestedTask = (rec.parentTask ||
    rec.task ||
    sub.parentTask ||
    sub.task ||
    (rec.title !== undefined || rec.tierId !== undefined || rec.serviceId !== undefined
      ? rec
      : undefined)) as Record<string, unknown> | undefined;

  const submissionId = String(
    rec.submissionId || sub.id || (rec.url !== undefined || rec.fileUrl !== undefined ? rec.id || "" : "")
  ).trim();
  const taskId = String(
    rec.taskId || sub.taskId || nestedTask?.id || ""
  ).trim();

  // 1. Payroll Breakdown Match
  const payrollMatch =
    maps.payrollItem ||
    (submissionId && maps.payrollSubmissionsMap?.[submissionId]) ||
    (taskId && maps.payrollTasksMap?.[taskId]);

  if (payrollMatch) {
    const payrollEtb = extractMoney(payrollMatch);
    if (payrollEtb > 0) return payrollEtb;
  }

  // 2. Submission Level
  const subEtb = extractMoney(sub);
  if (subEtb > 0) return subEtb;
  const subTaskEtb = extractMoney(sub.task) || extractMoney(sub.parentTask);
  if (subTaskEtb > 0) return subTaskEtb;

  // 3. Task Level (direct + embedded tier / pricingTier / service)
  const directRecEtb = extractMoney(rec);
  if (directRecEtb > 0) return directRecEtb;

  const directTaskEtb = extractMoney(nestedTask);
  if (directTaskEtb > 0) return directTaskEtb;

  const embeddedTierEtb =
    extractMoney(nestedTask?.tier) ||
    extractMoney(nestedTask?.pricingTier) ||
    extractMoney(rec.tier) ||
    extractMoney(rec.pricingTier);
  if (embeddedTierEtb > 0) return embeddedTierEtb;

  const tierId = String(
    nestedTask?.tierId ||
      (nestedTask?.tier as Record<string, unknown> | undefined)?.id ||
      (nestedTask?.pricingTier as Record<string, unknown> | undefined)?.id ||
      rec.tierId ||
      ""
  ).trim();

  const embeddedService = (nestedTask?.service || rec.service) as
    | Partial<ServiceDepartment>
    | undefined;
  const embeddedServiceEtb = extractServiceRate(embeddedService, tierId || undefined);
  if (embeddedServiceEtb > 0) return embeddedServiceEtb;

  // 4. Global Lookup Maps (tiersMap, servicesMap, and company fallback)
  const tiersMap = maps.tiersMap || {};
  const servicesMap = maps.servicesMap || {};
  const companiesMap = maps.companiesMap || {};

  if (tierId && tiersMap[tierId]) {
    const mapTierEtb = extractMoney(tiersMap[tierId]);
    if (mapTierEtb > 0) return mapTierEtb;
  }

  const serviceId = String(
    nestedTask?.serviceId ||
      (nestedTask?.service as Record<string, unknown> | undefined)?.id ||
      rec.serviceId ||
      ""
  ).trim();

  if (serviceId && servicesMap[serviceId]) {
    const mapServiceEtb = extractServiceRate(
      servicesMap[serviceId],
      tierId || undefined
    );
    if (mapServiceEtb > 0) return mapServiceEtb;
  }

  // Company-inherited tier/service fallback if task inherits pricing from client company
  const companyId = String(
    nestedTask?.companyId ||
      (nestedTask?.company as Record<string, unknown> | undefined)?.id ||
      rec.companyId ||
      ""
  ).trim();
  const company = (nestedTask?.company ||
    rec.company ||
    (companyId ? companiesMap[companyId] : undefined)) as
    | (Record<string, unknown> & Partial<Company>)
    | undefined;

  if (company) {
    const companyTierId = String(company.tierId || "").trim();
    if (companyTierId && tiersMap[companyTierId]) {
      const cTierEtb = extractMoney(tiersMap[companyTierId]);
      if (cTierEtb > 0) return cTierEtb;
    }
    const companyServiceId = String(company.serviceId || "").trim();
    if (companyServiceId && servicesMap[companyServiceId]) {
      const cServiceEtb = extractServiceRate(
        servicesMap[companyServiceId],
        companyTierId || tierId || undefined
      );
      if (cServiceEtb > 0) return cServiceEtb;
    }
    const companyDirectEtb = extractMoney(company);
    if (companyDirectEtb > 0) return companyDirectEtb;
  }

  return 0;
}

export function formatEtbAmount(amount: unknown): string {
  const num = toFiniteNumber(amount, 0);
  const formatted = num.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${formatted} ETB`;
}
