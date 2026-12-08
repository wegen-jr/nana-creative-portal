"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Plus,
  RefreshCw,
  CheckSquare,
  Clock,
  Building2,
  Inbox,
  ArrowRight,
  Wallet,
  ChevronRight,
  User,
  AlertCircle,
  Calendar,
  Landmark,
} from "lucide-react";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";
import GreetingHero from "@/components/dashboard/GreetingHero";
import { useAuth } from "@/hooks/useAuth";
import {
  Company,
  ContactRequest,
  CurrentPayrollCycleResponse,
  ProfitLossReport,
  ServiceDepartment,
  ServiceTier,
  Task,
  UserResponseDto,
} from "@/types/api.types";
import taskService from "@/services/taskService";
import companyService from "@/services/companyService";
import contactService from "@/services/contactService";
import payrollService from "@/services/payrollService";
import serviceDepartmentService from "@/services/serviceDepartmentService";
import userService from "@/services/userService";
import financeService from "@/services/financeService";
import { useToast } from "@/contexts/ToastContext";
import TaskDrawer from "@/components/tasks/TaskDrawer";
import TaskSubmissionDrawer from "@/components/tasks/TaskSubmissionDrawer";
import {
  extractErrorMessage,
  formatEtb,
  pickMonetaryAmount,
  safeDate,
  safeString,
  settledValue,
} from "@/utils/apiHelpers";
import {
  getTaskStatusMeta,
  resolveTaskDetails,
} from "@/utils/workspaceHelpers";
import { hydratePayrollData } from "@/utils/payrollHydration";

export default function AdminOverviewPage() {
  const { user } = useAuth();
  const toast = useToast();
  const mountedRef = useRef(true);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [contacts, setContacts] = useState<ContactRequest[]>([]);
  const [payroll, setPayroll] = useState<CurrentPayrollCycleResponse | null>(
    null
  );
  const [profitLoss, setProfitLoss] = useState<ProfitLossReport | null>(null);
  const [usersMap, setUsersMap] = useState<Record<string, UserResponseDto>>({});
  const [companiesMap, setCompaniesMap] = useState<Record<string, Company>>({});
  const [servicesMap, setServicesMap] = useState<
    Record<string, ServiceDepartment>
  >({});
  const [tiersMap, setTiersMap] = useState<Record<string, ServiceTier>>({});

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Quick Action Drawers
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [selectedTaskForReview, setSelectedTaskForReview] =
    useState<Task | null>(null);

  const loadExecutiveData = useCallback(
    async (showRefreshToast = false) => {
      setLoadError(null);
      const results = await Promise.allSettled([
        taskService.getAllTasks(),
        companyService.getAllCompanies(),
        contactService.getAllContacts(),
        payrollService.getCurrentCycle(),
        userService.getAllUsers(),
        serviceDepartmentService.getAllServices(true),
        financeService.getProfitLoss(),
      ]);

      if (!mountedRef.current) return;

      const allFailed = results.every((r) => r.status === "rejected");
      if (allFailed) {
        const firstErr =
          results[0].status === "rejected" ? results[0].reason : null;
        const msg = extractErrorMessage(
          firstErr,
          "Unable to reach portal services right now."
        );
        setLoadError(msg);
        toast.error(msg);
      } else if (showRefreshToast) {
        toast.success("Executive dashboard updated");
      }

      const fetchedTasks = settledValue(results[0], []);
      const fetchedCompanies = settledValue(results[1], []);
      const fetchedContacts = settledValue(results[2], []);
      const fetchedPayroll =
        results[3].status === "fulfilled" ? results[3].value : null;
      const fetchedUsers = settledValue(results[4], []);
      const fetchedServices = settledValue(results[5], []);
      const fetchedProfitLoss =
        results[6].status === "fulfilled" ? results[6].value : null;

      setTasks(Array.isArray(fetchedTasks) ? fetchedTasks : []);
      setCompanies(Array.isArray(fetchedCompanies) ? fetchedCompanies : []);
      setContacts(Array.isArray(fetchedContacts) ? fetchedContacts : []);
      setPayroll(fetchedPayroll);
      setProfitLoss(fetchedProfitLoss);

      const uMap: Record<string, UserResponseDto> = {};
      if (Array.isArray(fetchedUsers)) {
        fetchedUsers.forEach((u) => {
          if (u?.id) uMap[u.id] = u;
        });
      }
      setUsersMap(uMap);

      const cMap: Record<string, Company> = {};
      if (Array.isArray(fetchedCompanies)) {
        fetchedCompanies.forEach((c) => {
          if (c?.id) cMap[c.id] = c;
        });
      }
      setCompaniesMap(cMap);

      const sMap: Record<string, ServiceDepartment> = {};
      const tMap: Record<string, ServiceTier> = {};
      if (Array.isArray(fetchedServices)) {
        fetchedServices.forEach((s) => {
          if (!s?.id) return;
          sMap[s.id] = s;
          const tiers = Array.isArray(s.tiers)
            ? s.tiers
            : Array.isArray(s.pricingTiers)
            ? s.pricingTiers
            : [];
          tiers.forEach((t) => {
            if (t?.id) tMap[t.id] = t;
          });
        });
      }
      setServicesMap(sMap);
      setTiersMap(tMap);

      setLoading(false);
      setIsRefreshing(false);
    },
    [toast]
  );

  useEffect(() => {
    mountedRef.current = true;
    void Promise.resolve().then(() => {
      if (mountedRef.current) {
        void loadExecutiveData(false);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [loadExecutiveData]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void loadExecutiveData(true);
  };

  const hydratedPayroll = hydratePayrollData(payroll, {
    tasks,
    companiesMap,
    servicesMap,
    tiersMap,
    usersMap,
  });
  const payrollEtb = hydratedPayroll.totalEtb;
  const totalRevenueEtb = pickMonetaryAmount(
    profitLoss?.totalRevenue,
    profitLoss?.totalRevenues,
    profitLoss?.receivedRevenue
  );
  const totalExpensesEtb = pickMonetaryAmount(
    profitLoss?.totalExpenses,
    profitLoss?.totalExpense,
    profitLoss?.paidExpenses
  );
  const netProfitEtb =
    profitLoss &&
    (profitLoss.netProfit !== undefined ||
      profitLoss.netBalance !== undefined ||
      profitLoss.profit !== undefined)
      ? pickMonetaryAmount(
          profitLoss.netProfit,
          profitLoss.netBalance,
          profitLoss.profit
        )
      : totalRevenueEtb - totalExpensesEtb;

  const payrollTasksMap = hydratedPayroll.tasks.reduce<
    Record<string, { rateEtb?: number; rateUsd?: number }>
  >((acc, item) => {
    if (item.taskId) acc[item.taskId] = item;
    return acc;
  }, {});

  const resolveNames = (t: Task) =>
    resolveTaskDetails(
      t,
      companiesMap,
      servicesMap,
      tiersMap,
      usersMap,
      payrollTasksMap
    );

  // Metrics
  const activeTasksCount = tasks.filter((t) => t?.status !== "APPROVED").length;
  const readyForReviewCount = tasks.filter(
    (t) => t?.status === "SUBMITTED"
  ).length;
  const companiesCount = companies.length;
  const pendingInquiriesCount = contacts.length;

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.08 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.35, ease: "easeOut" as const },
    },
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 sm:space-y-10">
      {/* Luxury Greeting Hero */}
      <GreetingHero
        user={user}
        roleBadge="Executive Command"
        subtitle="Live pulse across active production tasks, deliverable submissions, partner accounts, and financial payroll status."
        summaryPills={[
          {
            label: "Pending Review",
            value: readyForReviewCount,
            tone: readyForReviewCount > 0 ? "amber" : "default",
          },
          {
            label: "Active Pipeline",
            value: activeTasksCount,
            tone: "emerald",
          },
        ]}
        isRefreshing={isRefreshing}
        onRefresh={handleRefresh}
        primaryActionLabel="+ Schedule Shoot"
        primaryActionIcon={<Calendar className="w-4 h-4" />}
        primaryActionHref="/admin/schedule"
      />

      {/* Non-blocking Error Banner */}
      {loadError && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-amber-700 dark:text-amber-300">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span className="font-medium">{loadError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* Tier 1 — KPI Strip */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6"
      >
        {/* Card 1: Active Tasks */}
        <motion.div
          variants={itemVariants}
          className="group relative bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-7 shadow-[0_4px_20px_-4px_rgba(27,38,59,0.05)] hover:shadow-md transition-all duration-300 hover:-translate-y-1 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Active Tasks
              </span>
              <div className="w-10 h-10 rounded-xl bg-surface-mint dark:bg-brand-primary text-brand-accent flex items-center justify-center transition-transform group-hover:scale-105 duration-200">
                <CheckSquare className="w-5 h-5" />
              </div>
            </div>

            <div className="text-3xl font-semibold tracking-tight tabular-nums text-text-primary">
              {loading ? (
                <div className="h-9 w-20 bg-border-subtle animate-pulse rounded-lg" />
              ) : (
                <AnimatedCounter value={activeTasksCount} />
              )}
            </div>
          </div>

          <div className="mt-5 pt-3.5 border-t border-border-subtle flex items-center justify-between text-xs">
            <span className="text-gray-400 text-xs">Scheduled in pipeline</span>
            <Link
              href="/admin/tasks"
              className="text-[11px] font-bold text-brand-primary dark:text-brand-accent hover:underline flex items-center gap-1 min-h-[32px]"
            >
              <span>Manage</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </motion.div>

        {/* Card 2: Ready for Review */}
        <motion.div
          variants={itemVariants}
          className="group relative bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-7 shadow-[0_4px_20px_-4px_rgba(27,38,59,0.05)] hover:shadow-md transition-all duration-300 hover:-translate-y-1 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Ready for Review
              </span>
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center transition-transform group-hover:scale-105 duration-200">
                <Clock className="w-5 h-5" />
              </div>
            </div>

            <div className="text-3xl font-semibold tracking-tight tabular-nums text-blue-500">
              {loading ? (
                <div className="h-9 w-20 bg-border-subtle animate-pulse rounded-lg" />
              ) : (
                <AnimatedCounter value={readyForReviewCount} />
              )}
            </div>
          </div>

          <div className="mt-5 pt-3.5 border-t border-border-subtle flex items-center justify-between text-xs">
            <span className="text-gray-400 text-xs">Pending approval</span>
            <Link
              href="/admin/task-submissions"
              className="text-[11px] font-bold text-blue-500 hover:underline flex items-center gap-1 min-h-[32px]"
            >
              <span>Audit Submissions</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </motion.div>

        {/* Card 3: Client Companies */}
        <motion.div
          variants={itemVariants}
          className="group relative bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-7 shadow-[0_4px_20px_-4px_rgba(27,38,59,0.05)] hover:shadow-md transition-all duration-300 hover:-translate-y-1 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Client Companies
              </span>
              <div className="w-10 h-10 rounded-xl bg-surface-mint dark:bg-brand-primary text-brand-accent flex items-center justify-center transition-transform group-hover:scale-105 duration-200">
                <Building2 className="w-5 h-5" />
              </div>
            </div>

            <div className="text-3xl font-semibold tracking-tight tabular-nums text-text-primary">
              {loading ? (
                <div className="h-9 w-20 bg-border-subtle animate-pulse rounded-lg" />
              ) : (
                <AnimatedCounter value={companiesCount} />
              )}
            </div>
          </div>

          <div className="mt-5 pt-3.5 border-t border-border-subtle flex items-center justify-between text-xs">
            <span className="text-gray-400 text-xs">Registered directory</span>
            <Link
              href="/admin/companies"
              className="text-[11px] font-bold text-brand-primary dark:text-brand-accent hover:underline flex items-center gap-1 min-h-[32px]"
            >
              <span>Directory</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </motion.div>

        {/* Card 4: Client Inquiries */}
        <motion.div
          variants={itemVariants}
          className="group relative bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-7 shadow-[0_4px_20px_-4px_rgba(27,38,59,0.05)] hover:shadow-md transition-all duration-300 hover:-translate-y-1 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Contact Inquiries
              </span>
              <div className="w-10 h-10 rounded-xl bg-surface-mint dark:bg-brand-primary text-brand-accent flex items-center justify-center transition-transform group-hover:scale-105 duration-200">
                <Inbox className="w-5 h-5" />
              </div>
            </div>

            <div className="text-3xl font-semibold tracking-tight tabular-nums text-text-primary">
              {loading ? (
                <div className="h-9 w-20 bg-border-subtle animate-pulse rounded-lg" />
              ) : (
                <AnimatedCounter value={pendingInquiriesCount} />
              )}
            </div>
          </div>

          <div className="mt-5 pt-3.5 border-t border-border-subtle flex items-center justify-between text-xs">
            <span className="text-gray-400 text-xs">From public portal</span>
            <Link
              href="/admin/contacts"
              className="text-[11px] font-bold text-brand-primary dark:text-brand-accent hover:underline flex items-center gap-1 min-h-[32px]"
            >
              <span>View Inbox</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </motion.div>
      </motion.div>

      {/* Tier 2 — Operational Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Primary Panel */}
        <div className="lg:col-span-7 xl:col-span-8 bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-[0_4px_20px_-4px_rgba(27,38,59,0.05)] space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-border-subtle gap-3">
            <div>
              <h2 className="text-lg font-bold text-text-primary tracking-tight">
                Live Production Pipeline
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Latest scheduled tasks, submission deliveries, and reviewer milestones.
              </p>
            </div>

            <Link
              href="/admin/tasks"
              className="text-xs font-bold text-brand-primary dark:text-brand-accent hover:underline transition-colors flex items-center gap-1 group shrink-0 min-h-[36px]"
            >
              <span>View All Tasks</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          <div className="divide-y divide-border-subtle">
            {loading ? (
              <div className="py-16 text-center text-gray-400 flex items-center justify-center gap-2 text-xs">
                <RefreshCw className="w-4 h-4 animate-spin text-brand-accent" />
                <span>Loading live operational tasks...</span>
              </div>
            ) : tasks.length === 0 ? (
              <div className="py-16 text-center text-gray-400 space-y-3">
                <CheckSquare className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
                <p className="text-sm font-semibold text-text-primary">
                  No tasks scheduled yet
                </p>
                <p className="text-xs text-gray-500">
                  Assign tasks to team members to start tracking deliverables on the calendar.
                </p>
                <button
                  type="button"
                  onClick={() => setIsCreateTaskOpen(true)}
                  className="mt-2 min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Schedule Task</span>
                </button>
              </div>
            ) : (
              tasks.slice(0, 6).map((task) => {
                const resolved = resolveNames(task);
                const statusMeta = getTaskStatusMeta(task.status);

                return (
                  <div
                    key={task.id}
                    onClick={() => setSelectedTaskForReview(task)}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group cursor-pointer hover:bg-border-subtle/20 -mx-2 px-2 rounded-xl transition-all"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-center text-text-primary shrink-0 mt-0.5">
                        <CheckSquare className="w-4 h-4 text-brand-accent" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                          <span className="text-[11px] font-bold text-brand-accent truncate">
                            {resolved.companyName}
                          </span>
                          <span className="text-gray-300 dark:text-gray-600">
                            •
                          </span>
                          <span className="text-[11px] text-gray-400 font-mono">
                            Due {resolved.deadlineDisplay}
                          </span>
                        </div>

                        <h3 className="text-sm font-bold text-text-primary group-hover:text-brand-accent transition-colors truncate">
                          {safeString(task.title, "—")}
                        </h3>

                        <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                          <User className="w-3 h-3" />
                          <span>{resolved.assigneeName}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="text-right">
                        <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-lg inline-block">
                          {formatEtb(resolved.rateEtb)}
                        </span>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${statusMeta.pillClass}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}
                        />
                        <span>{statusMeta.label}</span>
                      </span>

                      <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-text-primary transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Secondary Panel */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-6">
          {/* Revenue & Cashflow Summary Card */}
          <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-7 shadow-[0_4px_20px_-4px_rgba(27,38,59,0.05)] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center">
                  <Landmark className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-text-primary tracking-tight">
                    Revenue &amp; Cashflow
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    Live Profit &amp; Loss (ETB)
                  </p>
                </div>
              </div>

              <Link
                href="/admin/finance"
                className="text-xs font-bold text-brand-primary dark:text-brand-accent hover:underline flex items-center gap-1 min-h-[36px]"
              >
                <span>Open</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] text-gray-400 uppercase tracking-wider block font-bold">
                  Revenue
                </span>
                <span className="text-sm font-extrabold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5 block truncate">
                  {formatEtb(totalRevenueEtb)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] text-gray-400 uppercase tracking-wider block font-bold">
                  Expenses
                </span>
                <span className="text-sm font-extrabold font-mono text-amber-600 dark:text-amber-400 mt-0.5 block truncate">
                  {formatEtb(totalExpensesEtb)}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-500 dark:text-gray-400 uppercase tracking-wider font-bold">
                Net Profit
              </span>
              <span
                className={`text-base font-extrabold font-mono ${
                  netProfitEtb >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-red-500"
                }`}
              >
                {formatEtb(netProfitEtb)}
              </span>
            </div>
          </div>

          {/* Payroll Open Cycle Card */}
          <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-7 shadow-[0_4px_20px_-4px_rgba(27,38,59,0.05)] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-text-primary tracking-tight">
                    Payroll (10th-of-Month)
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    Live open payout summary
                  </p>
                </div>
              </div>

              <Link
                href="/admin/payroll"
                className="text-xs font-bold text-brand-primary dark:text-brand-accent hover:underline flex items-center gap-1 min-h-[36px]"
              >
                <span>Details</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] text-gray-400 uppercase tracking-wider block font-bold">
                    Active Approved Total
                  </span>
                  <span className="text-2xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                    {formatEtb(payrollEtb)}
                  </span>
                </div>

                <div className="text-right">
                  <span className="text-[10px] text-gray-400 uppercase tracking-wider block font-bold">
                    Deliverables
                  </span>
                  <span className="text-sm font-bold font-mono text-text-primary mt-0.5 block">
                    {hydratedPayroll.approvedCount} Approved
                  </span>
                </div>
              </div>

              {hydratedPayroll.message &&
                !/\bUSD\b/i.test(hydratedPayroll.message) &&
                !/1\s*USD/i.test(hydratedPayroll.message) && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed italic px-1">
                    &ldquo;{hydratedPayroll.message}&rdquo;
                  </p>
                )}
            </div>
          </div>

          {/* Recent Client Inquiries Card */}
          <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-7 shadow-[0_4px_20px_-4px_rgba(27,38,59,0.05)] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-surface-mint dark:bg-brand-primary text-brand-accent flex items-center justify-center">
                  <Inbox className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-text-primary tracking-tight">
                    Client Inquiries
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    Latest leads from website
                  </p>
                </div>
              </div>

              <Link
                href="/admin/contacts"
                className="text-xs font-bold text-brand-primary dark:text-brand-accent hover:underline flex items-center gap-1 min-h-[36px]"
              >
                <span>View All</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="divide-y divide-border-subtle">
              {loading ? (
                <div className="py-8 text-center text-gray-400 text-xs">
                  Loading inquiries...
                </div>
              ) : contacts.length === 0 ? (
                <div className="py-8 text-center text-gray-400 text-xs">
                  No client inquiries received yet.
                </div>
              ) : (
                contacts.slice(0, 4).map((c) => (
                  <div key={c.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-text-primary truncate">
                        {safeString(c.name, "—")}
                      </span>
                      <span className="text-[10px] font-mono text-gray-400 shrink-0">
                        {safeDate(c.createdAt)}
                      </span>
                    </div>

                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                      {safeString(c.companyName, "—")} •{" "}
                      {safeString(c.service, "—")}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Task Creation Drawer */}
      <TaskDrawer
        isOpen={isCreateTaskOpen}
        onClose={() => setIsCreateTaskOpen(false)}
        onSuccess={() => void loadExecutiveData(false)}
      />

      {/* Task Submissions Review Drawer */}
      <TaskSubmissionDrawer
        isOpen={!!selectedTaskForReview}
        onClose={() => setSelectedTaskForReview(null)}
        task={selectedTaskForReview}
        onSuccess={() => void loadExecutiveData(false)}
        resolvedNames={
          selectedTaskForReview ? resolveNames(selectedTaskForReview) : undefined
        }
      />
    </div>
  );
}
