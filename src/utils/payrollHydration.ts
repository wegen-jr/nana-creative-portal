import {
  Company,
  CurrentPayrollCycleResponse,
  PayrollClientGroup,
  PayrollCycle,
  PayrollStaffGroup,
  PayrollTaskItem,
  ServiceDepartment,
  ServiceTier,
  Task,
  UserResponseDto,
} from "@/types/api.types";
import { pickMonetaryAmount, safeNumber, safeString } from "@/utils/apiHelpers";
import {
  getServiceAssetProfile,
  ServiceAssetProfile,
} from "@/utils/serviceAssetHelpers";
import {
  isCleanDisplayName,
  resolveTaskRateEtb,
} from "@/utils/workspaceHelpers";

export interface PayrollHydrationLookups {
  tasks?: Task[];
  tasksMap?: Record<string, Task>;
  companiesMap?: Record<string, Company>;
  servicesMap?: Record<string, ServiceDepartment>;
  tiersMap?: Record<string, ServiceTier>;
  usersMap?: Record<string, UserResponseDto>;
  currentUser?: UserResponseDto | null;
}

export interface HydratedPayrollTaskItem extends PayrollTaskItem {
  rateEtb: number;
  companyName: string;
  staffName: string;
  staffEmail: string;
  serviceName: string;
  serviceCode: string;
  tierName: string;
  assetProfile: ServiceAssetProfile;
  parentTask?: Task;
}

export interface HydratedPayrollStaffGroup extends PayrollStaffGroup {
  staffName: string;
  staffEmail: string;
  totalEtb: number;
  tasks: HydratedPayrollTaskItem[];
}

export interface HydratedPayrollClientGroup extends PayrollClientGroup {
  companyName: string;
  totalEtb: number;
  tasks: HydratedPayrollTaskItem[];
}

export interface HydratedPayrollSummary {
  message?: string;
  periodLabel?: string;
  totalEtb: number;
  approvedCount: number;
  byStaff: HydratedPayrollStaffGroup[];
  byClient: HydratedPayrollClientGroup[];
  tasks: HydratedPayrollTaskItem[];
}

export interface HydratedArchivedCycle extends PayrollCycle {
  totalEtb: number;
  tasks: HydratedPayrollTaskItem[];
}

/**
 * Extracts the direct unmultiplied ETB amount from a backend payroll object.
 * Guards against legacy backend responses that multiplied the raw ETB rate by `etbRate` (e.g. 130).
 */
export function pickDirectEtbFromRecord(
  record: Record<string, unknown> | null | undefined,
  cycleEtbRateHint = 1
): number {
  if (!record) return 0;

  const explicitEtb = pickMonetaryAmount(
    record.totalAmount,
    record.amount,
    record.price,
    record.rate,
    record.rateLockedUsd
  );
  if (explicitEtb > 0) return explicitEtb;

  const usdField = pickMonetaryAmount(record.totalUsd, record.rateUsd);
  const etbField = pickMonetaryAmount(record.totalEtb, record.rateEtb);
  const effectiveRate = safeNumber(record.etbRate, cycleEtbRateHint);

  if (
    usdField > 0 &&
    etbField > 0 &&
    effectiveRate > 1.01 &&
    Math.abs(etbField - usdField * effectiveRate) <= Math.max(1, usdField * 0.05)
  ) {
    // Backend multiplied the already-ETB base field by etbRate (e.g. 130).
    return usdField;
  }

  return pickMonetaryAmount(usdField, etbField);
}

function buildTasksLookup(lookups: PayrollHydrationLookups): {
  byId: Record<string, Task>;
  byTitle: Record<string, Task>;
} {
  const byId: Record<string, Task> = { ...(lookups.tasksMap || {}) };
  const byTitle: Record<string, Task> = {};

  if (Array.isArray(lookups.tasks)) {
    for (const t of lookups.tasks) {
      if (t?.id) byId[t.id] = t;
    }
  }

  for (const t of Object.values(byId)) {
    const titleKey = safeString(t?.title).trim().toLowerCase();
    if (titleKey && !byTitle[titleKey]) {
      byTitle[titleKey] = t;
    }
  }

  return { byId, byTitle };
}

function hydrateTaskItem(
  raw: Partial<PayrollTaskItem>,
  lookups: PayrollHydrationLookups,
  taskIndex: { byId: Record<string, Task>; byTitle: Record<string, Task> },
  cycleEtbRateHint: number
): HydratedPayrollTaskItem {
  const companiesMap = lookups.companiesMap || {};
  const servicesMap = lookups.servicesMap || {};
  const tiersMap = lookups.tiersMap || {};
  const usersMap = lookups.usersMap || {};
  const currentUser = lookups.currentUser || null;

  const rawTitle = safeString(raw.title).trim();
  const parentTask =
    (raw.taskId ? taskIndex.byId[raw.taskId] : undefined) ||
    (rawTitle ? taskIndex.byTitle[rawTitle.toLowerCase()] : undefined);

  const companyId = safeString(
    raw.companyId || parentTask?.companyId || parentTask?.company?.id
  ).trim();
  const company =
    parentTask?.company || (companyId ? companiesMap[companyId] : undefined);

  const staffId = safeString(
    raw.staffId ||
      parentTask?.assignedToId ||
      parentTask?.userId ||
      parentTask?.assignedTo?.id ||
      parentTask?.user?.id
  ).trim();
  const mappedStaff =
    parentTask?.assignedTo ||
    parentTask?.user ||
    (staffId ? usersMap[staffId] : undefined) ||
    (currentUser && (!staffId || currentUser.id === staffId)
      ? currentUser
      : undefined);

  const serviceId = safeString(
    raw.serviceId || parentTask?.serviceId || parentTask?.service?.id
  ).trim();
  const service =
    parentTask?.service || (serviceId ? servicesMap[serviceId] : undefined);

  const tierId = safeString(
    raw.tierId || parentTask?.tierId || parentTask?.tier?.id
  ).trim();
  const tier = parentTask?.tier || (tierId ? tiersMap[tierId] : undefined);

  const companyName = isCleanDisplayName(company?.companyName)
    ? company.companyName.trim()
    : isCleanDisplayName(raw.companyName)
    ? raw.companyName.trim()
    : "—";

  const staffNameCandidate = isCleanDisplayName(mappedStaff?.name)
    ? mappedStaff.name.trim()
    : isCleanDisplayName(raw.staffName)
    ? raw.staffName.trim()
    : "";
  const staffEmail =
    safeString(mappedStaff?.email).trim() ||
    safeString(raw.staffEmail).trim();
  const staffName = staffNameCandidate || staffEmail || "—";

  const serviceName = isCleanDisplayName(service?.name)
    ? service.name.trim()
    : isCleanDisplayName(raw.serviceName)
    ? raw.serviceName.trim()
    : "—";
  const serviceCode = safeString(service?.code || raw.serviceCode)
    .trim()
    .toUpperCase();
  const tierName = isCleanDisplayName(tier?.name)
    ? tier.name.trim()
    : isCleanDisplayName(raw.tierName)
    ? raw.tierName.trim()
    : "—";

  const assetProfile = getServiceAssetProfile(
    service,
    serviceName !== "—" ? serviceName : undefined
  );

  const itemDirectEtb = pickDirectEtbFromRecord(
    raw as Record<string, unknown>,
    cycleEtbRateHint
  );
  const taskRateEtb = parentTask ? resolveTaskRateEtb(parentTask, tiersMap) : 0;
  const tierRateEtb = tier
    ? pickMonetaryAmount(
        tier.defaultRateEtb,
        tier.rateEtb,
        tier.defaultRate,
        tier.rate,
        tier.price,
        tier.amount,
        tier.defaultRateUsd
      )
    : 0;

  const rateEtb = pickMonetaryAmount(itemDirectEtb, taskRateEtb, tierRateEtb);

  return {
    taskId: safeString(raw.taskId || parentTask?.id),
    title:
      (isCleanDisplayName(rawTitle) ? rawTitle : "") ||
      safeString(parentTask?.title, "Approved Deliverable"),
    companyId: companyId || undefined,
    companyName,
    staffId: staffId || undefined,
    staffName,
    staffEmail,
    serviceId: serviceId || undefined,
    serviceName,
    serviceCode,
    tierId: tierId || undefined,
    tierName,
    rateUsd: rateEtb,
    rateEtb,
    approvedAt: raw.approvedAt || parentTask?.approvedAt || undefined,
    status: raw.status || parentTask?.status || "APPROVED",
    brief: raw.brief || parentTask?.brief,
    postingDate: raw.postingDate || parentTask?.postingDate,
    postingTime: raw.postingTime || parentTask?.postingTime,
    rawAssetsUrl: raw.rawAssetsUrl || parentTask?.rawAssetsUrl,
    isUrgent: raw.isUrgent ?? parentTask?.isUrgent,
    assetProfile,
    parentTask,
  };
}

export function hydratePayrollData(
  rawPayroll: CurrentPayrollCycleResponse | null,
  lookups: PayrollHydrationLookups
): HydratedPayrollSummary {
  const companiesMap = lookups.companiesMap || {};
  const usersMap = lookups.usersMap || {};
  const currentUser = lookups.currentUser || null;
  const taskIndex = buildTasksLookup(lookups);
  const cycleEtbRateHint = safeNumber(rawPayroll?.etbRate, 1);

  const rawByStaff = Array.isArray(rawPayroll?.byStaff)
    ? rawPayroll.byStaff
    : [];
  const rawByClient = Array.isArray(rawPayroll?.byClient)
    ? rawPayroll.byClient
    : [];
  const rawTopTasks = Array.isArray(rawPayroll?.tasks) ? rawPayroll.tasks : [];

  // Collect & merge itemized tasks across top-level tasks, byStaff, and byClient
  const mergedRawByKey = new Map<string, Partial<PayrollTaskItem>>();

  const mergeIn = (
    item: Partial<PayrollTaskItem>,
    extra?: Partial<PayrollTaskItem>
  ) => {
    const merged: Partial<PayrollTaskItem> = {
      ...item,
      ...extra,
      companyName: isCleanDisplayName(item.companyName)
        ? item.companyName
        : extra?.companyName,
      staffName: isCleanDisplayName(item.staffName)
        ? item.staffName
        : extra?.staffName,
      staffEmail: item.staffEmail || extra?.staffEmail,
    };
    const key =
      safeString(merged.taskId).trim() ||
      `${safeString(merged.title).trim().toLowerCase()}::${safeString(
        merged.approvedAt
      )}`;
    const existing = mergedRawByKey.get(key);
    if (!existing) {
      mergedRawByKey.set(key, merged);
    } else {
      mergedRawByKey.set(key, {
        ...existing,
        ...merged,
        companyId: merged.companyId || existing.companyId,
        companyName: isCleanDisplayName(merged.companyName)
          ? merged.companyName
          : existing.companyName,
        staffId: merged.staffId || existing.staffId,
        staffName: isCleanDisplayName(merged.staffName)
          ? merged.staffName
          : existing.staffName,
        staffEmail: merged.staffEmail || existing.staffEmail,
        rateUsd: pickMonetaryAmount(merged.rateUsd, existing.rateUsd),
        rateEtb: pickMonetaryAmount(merged.rateEtb, existing.rateEtb),
      });
    }
  };

  rawTopTasks.forEach((t) => mergeIn(t));
  rawByStaff.forEach((s) => {
    (Array.isArray(s.tasks) ? s.tasks : []).forEach((t) =>
      mergeIn(t, {
        staffId: t.staffId || s.staffId,
        staffName: t.staffName || s.staffName,
        staffEmail: t.staffEmail || s.staffEmail,
      })
    );
  });
  rawByClient.forEach((c) => {
    (Array.isArray(c.tasks) ? c.tasks : []).forEach((t) =>
      mergeIn(t, {
        companyId: t.companyId || c.companyId,
        companyName: t.companyName || c.companyName,
      })
    );
  });

  const hydratedTasks: HydratedPayrollTaskItem[] = Array.from(
    mergedRawByKey.values()
  ).map((item) => hydrateTaskItem(item, lookups, taskIndex, cycleEtbRateHint));

  // Hydrate or construct byStaff
  let byStaff: HydratedPayrollStaffGroup[] = [];
  if (rawByStaff.length > 0) {
    byStaff = rawByStaff.map((group) => {
      const gid = safeString(group.staffId).trim();
      const userObj =
        (gid && usersMap[gid]) ||
        (currentUser && (!gid || currentUser.id === gid)
          ? currentUser
          : undefined);
      const groupTasks = hydratedTasks.filter((t) =>
        gid
          ? t.staffId === gid
          : isCleanDisplayName(group.staffName) &&
            t.staffName === group.staffName
      );
      const fallbackTasks =
        groupTasks.length > 0
          ? groupTasks
          : (Array.isArray(group.tasks) ? group.tasks : []).map((t) =>
              hydrateTaskItem(
                {
                  ...t,
                  staffId: t.staffId || group.staffId,
                  staffName: t.staffName || group.staffName,
                  staffEmail: t.staffEmail || group.staffEmail,
                },
                lookups,
                taskIndex,
                cycleEtbRateHint
              )
            );
      const taskSum = fallbackTasks.reduce((acc, item) => acc + item.rateEtb, 0);
      const directGroupEtb = pickDirectEtbFromRecord(
        group as unknown as Record<string, unknown>,
        cycleEtbRateHint
      );
      const totalEtb =
        fallbackTasks.length > 0 && taskSum > 0 ? taskSum : directGroupEtb;

      const resolvedName = isCleanDisplayName(userObj?.name)
        ? userObj.name.trim()
        : isCleanDisplayName(group.staffName)
        ? group.staffName.trim()
        : fallbackTasks[0]?.staffName && fallbackTasks[0].staffName !== "—"
        ? fallbackTasks[0].staffName
        : safeString(userObj?.email || group.staffEmail).trim() || "—";

      const resolvedEmail =
        safeString(userObj?.email).trim() ||
        safeString(group.staffEmail).trim() ||
        fallbackTasks[0]?.staffEmail ||
        "";

      return {
        ...group,
        staffId: gid || resolvedName,
        staffName: resolvedName,
        staffEmail: resolvedEmail,
        taskCount:
          fallbackTasks.length > 0
            ? fallbackTasks.length
            : safeNumber(group.taskCount, 0),
        totalUsd: totalEtb,
        totalEtb,
        tasks: fallbackTasks,
      };
    });
  } else if (hydratedTasks.length > 0) {
    const grouped = new Map<string, HydratedPayrollTaskItem[]>();
    hydratedTasks.forEach((t) => {
      const key = t.staffId || t.staffName || "staff";
      const list = grouped.get(key) || [];
      list.push(t);
      grouped.set(key, list);
    });
    byStaff = Array.from(grouped.entries()).map(([key, list]) => {
      const sum = list.reduce((acc, item) => acc + item.rateEtb, 0);
      return {
        staffId: key,
        staffName: list[0]?.staffName || "—",
        staffEmail: list[0]?.staffEmail || "",
        taskCount: list.length,
        totalUsd: sum,
        totalEtb: sum,
        tasks: list,
      };
    });
  }

  // Hydrate or construct byClient
  let byClient: HydratedPayrollClientGroup[] = [];
  if (rawByClient.length > 0) {
    byClient = rawByClient.map((group) => {
      const cid = safeString(group.companyId).trim();
      const compObj = cid ? companiesMap[cid] : undefined;
      const groupTasks = hydratedTasks.filter((t) =>
        cid
          ? t.companyId === cid
          : isCleanDisplayName(group.companyName) &&
            t.companyName === group.companyName
      );
      const fallbackTasks =
        groupTasks.length > 0
          ? groupTasks
          : (Array.isArray(group.tasks) ? group.tasks : []).map((t) =>
              hydrateTaskItem(
                {
                  ...t,
                  companyId: t.companyId || group.companyId,
                  companyName: t.companyName || group.companyName,
                },
                lookups,
                taskIndex,
                cycleEtbRateHint
              )
            );
      const taskSum = fallbackTasks.reduce((acc, item) => acc + item.rateEtb, 0);
      const directGroupEtb = pickDirectEtbFromRecord(
        group as unknown as Record<string, unknown>,
        cycleEtbRateHint
      );
      const totalEtb =
        fallbackTasks.length > 0 && taskSum > 0 ? taskSum : directGroupEtb;

      const resolvedCompanyName = isCleanDisplayName(compObj?.companyName)
        ? compObj.companyName.trim()
        : isCleanDisplayName(group.companyName)
        ? group.companyName.trim()
        : fallbackTasks[0]?.companyName &&
          fallbackTasks[0].companyName !== "—"
        ? fallbackTasks[0].companyName
        : "—";

      return {
        ...group,
        companyId: cid || resolvedCompanyName,
        companyName: resolvedCompanyName,
        taskCount:
          fallbackTasks.length > 0
            ? fallbackTasks.length
            : safeNumber(group.taskCount, 0),
        totalUsd: totalEtb,
        totalEtb,
        tasks: fallbackTasks,
      };
    });
  } else if (hydratedTasks.length > 0) {
    const grouped = new Map<string, HydratedPayrollTaskItem[]>();
    hydratedTasks.forEach((t) => {
      const key = t.companyId || t.companyName || "client";
      const list = grouped.get(key) || [];
      list.push(t);
      grouped.set(key, list);
    });
    byClient = Array.from(grouped.entries()).map(([key, list]) => {
      const sum = list.reduce((acc, item) => acc + item.rateEtb, 0);
      return {
        companyId: key,
        companyName: list[0]?.companyName || "—",
        taskCount: list.length,
        totalUsd: sum,
        totalEtb: sum,
        tasks: list,
      };
    });
  }

  const tasksSum = hydratedTasks.reduce((acc, t) => acc + t.rateEtb, 0);
  const staffSum = byStaff.reduce((acc, s) => acc + s.totalEtb, 0);
  const rawTotalEtb = pickDirectEtbFromRecord(
    rawPayroll as Record<string, unknown> | null,
    cycleEtbRateHint
  );

  const totalEtb =
    hydratedTasks.length > 0 && tasksSum > 0
      ? tasksSum
      : byStaff.length > 0 && staffSum > 0
      ? staffSum
      : rawTotalEtb;

  const approvedCount =
    hydratedTasks.length > 0
      ? hydratedTasks.length
      : safeNumber(
          rawPayroll?.totalApprovedTasks,
          byStaff.reduce((sum, g) => sum + safeNumber(g.taskCount, 0), 0)
        );

  return {
    message:
      typeof rawPayroll?.message === "string" ? rawPayroll.message : undefined,
    periodLabel:
      typeof rawPayroll?.periodLabel === "string"
        ? rawPayroll.periodLabel
        : undefined,
    totalEtb,
    approvedCount,
    byStaff,
    byClient,
    tasks: hydratedTasks,
  };
}

export function hydrateArchivedCycle(
  cycle: PayrollCycle,
  lookups: PayrollHydrationLookups
): HydratedArchivedCycle {
  const taskIndex = buildTasksLookup(lookups);
  const cycleRateHint = safeNumber(cycle.etbRate, 1);
  const hydratedTasks = (Array.isArray(cycle.tasks) ? cycle.tasks : []).map(
    (item) => hydrateTaskItem(item, lookups, taskIndex, cycleRateHint)
  );
  const taskSum = hydratedTasks.reduce((acc, t) => acc + t.rateEtb, 0);
  const directCycleEtb = pickDirectEtbFromRecord(
    cycle as unknown as Record<string, unknown>,
    cycleRateHint
  );
  const totalEtb =
    hydratedTasks.length > 0 && taskSum > 0 ? taskSum : directCycleEtb;

  return {
    ...cycle,
    totalUsd: totalEtb,
    totalEtb,
    tasks: hydratedTasks,
  };
}
