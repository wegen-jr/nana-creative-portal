"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Loader2,
  Calendar,
  Clock,
  Building2,
  Briefcase,
  Tags,
  User,
  Link as LinkIcon,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Video,
  UploadCloud,
} from "lucide-react";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import {
  Company,
  CreateTaskDto,
  ServiceDepartment,
  ServiceTier,
  Task,
  UpdateTaskDto,
  UserResponseDto,
} from "@/types/api.types";
import companyService from "@/services/companyService";
import serviceDepartmentService from "@/services/serviceDepartmentService";
import userService from "@/services/userService";
import taskService from "@/services/taskService";
import { authService } from "@/services/authService";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/contexts/ToastContext";
import {
  formatEtb,
  isValidUuid,
  settledValue,
} from "@/utils/apiHelpers";
import { getServiceAssetProfile } from "@/utils/serviceAssetHelpers";
import { resolveTierRateEtb } from "@/utils/workspaceHelpers";

export interface TaskSaveResult {
  assignedToId: string;
  assignedUserName: string;
  isEdit: boolean;
  title: string;
}

interface TaskDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (result?: TaskSaveResult) => void;
  taskToEdit?: Task | null;
  onRequestCreateCompany?: () => void;
  onRequestCreateService?: () => void;
}

function getDefaultTomorrowDate(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return tomorrow.toISOString().split("T")[0];
}

export default function TaskDrawer({
  isOpen,
  onClose,
  onSuccess,
  taskToEdit = null,
  onRequestCreateCompany,
  onRequestCreateService,
}: TaskDrawerProps) {
  const toast = useToast();
  const { user } = useAuth();

  // Relational options loaded dynamically from live API
  const [companies, setCompanies] = useState<Company[]>([]);
  const [services, setServices] = useState<ServiceDepartment[]>([]);
  const [users, setUsers] = useState<UserResponseDto[]>([]);
  const [loadingLookups, setLoadingLookups] = useState(false);

  // Form states
  const [title, setTitle] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [tierId, setTierId] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [postingDate, setPostingDate] = useState("");
  const [postingTime, setPostingTime] = useState("14:00");
  const [rawAssetsUrl, setRawAssetsUrl] = useState("");
  const [brief, setBrief] = useState("");
  const [isUrgent, setIsUrgent] = useState(false);

  // Submission & Validation
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;

    const resetAndLoad = async () => {
      if (taskToEdit) {
        setTitle(taskToEdit.title || "");
        setCompanyId(taskToEdit.companyId || "");
        setServiceId(taskToEdit.serviceId || "");
        setTierId(taskToEdit.tierId || "");
        setAssignedToId(taskToEdit.assignedToId || "");
        setPostingDate(
          taskToEdit.postingDate
            ? String(taskToEdit.postingDate).slice(0, 10)
            : getDefaultTomorrowDate()
        );
        setPostingTime(taskToEdit.postingTime || "14:00");
        setRawAssetsUrl(taskToEdit.rawAssetsUrl || "");
        setBrief(taskToEdit.brief || "");
        setIsUrgent(Boolean(taskToEdit.isUrgent));
      } else {
        setTitle("");
        setCompanyId("");
        setServiceId("");
        setTierId("");
        setAssignedToId("");
        setPostingDate(getDefaultTomorrowDate());
        setPostingTime("14:00");
        setRawAssetsUrl("");
        setBrief("");
        setIsUrgent(false);
      }
      setFieldErrors({});
      setLoadingLookups(true);

      const results = await Promise.allSettled([
        companyService.getAllCompanies(),
        serviceDepartmentService.getAllServices(true),
        userService.getAllUsers(),
      ]);

      if (cancelled) return;

      const comps = settledValue(results[0], []);
      const servs = settledValue(results[1], []);
      const staff = settledValue(results[2], []);

      setCompanies(comps);
      setServices(servs);
      setUsers(staff);

      if (!taskToEdit) {
        if (comps.length > 0) setCompanyId(comps[0].id);
        if (servs.length > 0) {
          setServiceId(servs[0].id);
          const firstTiers = Array.isArray(servs[0].tiers)
            ? servs[0].tiers
            : Array.isArray(servs[0].pricingTiers)
            ? servs[0].pricingTiers
            : [];
          if (firstTiers.length > 0) setTierId(firstTiers[0].id);
        }
        if (staff.length > 0) setAssignedToId(staff[0].id);
      }

      if (
        results[0].status === "rejected" &&
        results[1].status === "rejected"
      ) {
        toast.handleApiError(results[0].reason);
      }

      setLoadingLookups(false);
    };

    void resetAndLoad();

    return () => {
      cancelled = true;
    };
  }, [isOpen, taskToEdit, toast]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === serviceId) || null,
    [services, serviceId]
  );

  const assetProfile = useMemo(
    () => getServiceAssetProfile(selectedService),
    [selectedService]
  );

  // Derived tiers list based on selected service
  const availableTiers: ServiceTier[] = (() => {
    if (!selectedService) return [];
    return Array.isArray(selectedService.tiers)
      ? selectedService.tiers
      : Array.isArray(selectedService.pricingTiers)
      ? selectedService.pricingTiers
      : [];
  })();

  const handleServiceChange = (newServiceId: string) => {
    setServiceId(newServiceId);
    const found = services.find((s) => s.id === newServiceId);
    const tiers = found
      ? Array.isArray(found.tiers)
        ? found.tiers
        : Array.isArray(found.pricingTiers)
        ? found.pricingTiers
        : []
      : [];
    if (tiers.length > 0) {
      setTierId(tiers[0].id);
    } else {
      setTierId("");
    }
  };

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!title.trim()) errors.title = "Task title is required.";
    if (!isValidUuid(companyId)) {
      errors.companyId = "Please select a valid client company.";
    }
    if (!isValidUuid(serviceId)) {
      errors.serviceId = "Please select a valid service department.";
    }
    if (!isValidUuid(tierId)) {
      errors.tierId = "Please select a valid deliverable pricing tier.";
    }
    if (!isValidUuid(assignedToId)) {
      errors.assignedToId = "Please assign a valid staff member.";
    }
    if (!postingDate) errors.postingDate = "Posting date is required.";
    if (!postingTime) errors.postingTime = "Posting time is required.";

    if (rawAssetsUrl.trim()) {
      try {
        new URL(rawAssetsUrl.trim());
      } catch {
        errors.rawAssetsUrl =
          "Please provide a valid URL (e.g. Google Drive link).";
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      if (taskToEdit) {
        const updatePayload: UpdateTaskDto = {
          title: title.trim(),
          companyId: companyId.trim(),
          serviceId: serviceId.trim(),
          tierId: tierId.trim(),
          assignedToId: assignedToId.trim(),
          postingDate,
          postingTime,
          rawAssetsUrl: rawAssetsUrl.trim() || undefined,
          brief: brief.trim() || undefined,
          isUrgent,
        };
        await taskService.updateTask(taskToEdit.id, updatePayload);
        toast.success(`Task "${title.trim()}" updated successfully`);
      } else {
        // Resolve valid UUID for createdById from JWT claims, user profile, or GET /user email lookup
        let createdByUuid = authService.getValidUserUuidFromSession(
          user,
          users
        );
        if (!createdByUuid) {
          createdByUuid = await authService.resolveCurrentUserUuid(users);
        }

        if (!isValidUuid(createdByUuid)) {
          toast.error(
            "Unable to verify your user UUID from session. Please sign out and sign in again."
          );
          setIsSubmitting(false);
          return;
        }

        const payload: CreateTaskDto = {
          title: title.trim(),
          companyId: companyId.trim(),
          serviceId: serviceId.trim(),
          tierId: tierId.trim(),
          assignedToId: assignedToId.trim(),
          createdById: createdByUuid.trim(),
          postingDate,
          postingTime,
          rawAssetsUrl: rawAssetsUrl.trim() || undefined,
          brief: brief.trim() || undefined,
          isUrgent,
        };
        await taskService.createTask(payload);
        toast.success(`Task "${title.trim()}" scheduled and rate locked`);
      }

      const assignedUser = users.find((u) => u?.id === assignedToId.trim());
      const assignedUserName =
        assignedUser?.name?.trim() ||
        assignedUser?.email?.trim() ||
        "";

      onSuccess({
        assignedToId: assignedToId.trim(),
        assignedUserName,
        isEdit: Boolean(taskToEdit),
        title: title.trim(),
      });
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
      title={taskToEdit ? "Edit Scheduled Task" : "Schedule & Assign Task"}
      subtitle={
        taskToEdit
          ? "Update deliverable details, assigned staff member, or posting schedule."
          : "Create an operational deliverable, assign staff, and lock compensation rates onto the production calendar."
      }
      widthClass="sm:max-w-xl lg:w-[48vw] lg:max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {loadingLookups && (
          <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle flex items-center gap-2.5 text-xs text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin text-brand-accent" />
            <span>Loading companies, services, and team members...</span>
          </div>
        )}

        {/* Task Title */}
        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2">
            Task Title <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <FileText className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (fieldErrors.title)
                  setFieldErrors((p) => ({ ...p, title: "" }));
              }}
              placeholder="Enter task title"
              className={`w-full h-11 pl-10 pr-4 rounded-xl border text-xs font-semibold outline-none bg-bg-app text-text-primary transition-all placeholder:text-gray-400 ${
                fieldErrors.title
                  ? "border-red-500 focus:ring-1 focus:ring-red-500"
                  : "border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
              }`}
            />
          </div>
          {fieldErrors.title && (
            <p className="text-[11px] text-red-500 mt-1.5 font-medium">
              {fieldErrors.title}
            </p>
          )}
        </div>

        {/* Client Company & Assignee Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Client Company */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-text-primary uppercase tracking-wider">
                Client Company <span className="text-red-500">*</span>
              </label>
              {companies.length === 0 && onRequestCreateCompany && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestCreateCompany();
                  }}
                  className="text-[11px] text-brand-accent font-bold hover:underline cursor-pointer"
                >
                  + Add Company
                </button>
              )}
            </div>
            <div className="relative">
              <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <select
                value={companyId}
                onChange={(e) => {
                  setCompanyId(e.target.value);
                  if (fieldErrors.companyId)
                    setFieldErrors((p) => ({ ...p, companyId: "" }));
                }}
                disabled={companies.length === 0}
                className="w-full h-11 pl-10 pr-8 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs font-semibold text-text-primary outline-none bg-bg-app transition-all appearance-none cursor-pointer"
              >
                {companies.length === 0 ? (
                  <option
                    value=""
                    className="bg-bg-surface text-text-primary"
                  >
                    No companies found
                  </option>
                ) : (
                  companies.map((c) => (
                    <option
                      key={c.id}
                      value={c.id}
                      className="bg-bg-surface text-text-primary"
                    >
                      {c.companyName || c.id}
                    </option>
                  ))
                )}
              </select>
            </div>
            {fieldErrors.companyId && (
              <p className="text-[11px] text-red-500 mt-1.5 font-medium">
                {fieldErrors.companyId}
              </p>
            )}
          </div>

          {/* Assigned Staff Member */}
          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2">
              Assigned Staff Member <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <select
                value={assignedToId}
                onChange={(e) => {
                  setAssignedToId(e.target.value);
                  if (fieldErrors.assignedToId)
                    setFieldErrors((p) => ({ ...p, assignedToId: "" }));
                }}
                disabled={users.length === 0}
                className="w-full h-11 pl-10 pr-8 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs font-semibold text-text-primary outline-none bg-bg-app transition-all appearance-none cursor-pointer"
              >
                {users.length === 0 ? (
                  <option
                    value=""
                    className="bg-bg-surface text-text-primary"
                  >
                    No users found
                  </option>
                ) : (
                  users.map((u) => (
                    <option
                      key={u.id}
                      value={u.id}
                      className="bg-bg-surface text-text-primary"
                    >
                      {u.name && u.email
                        ? `${u.name} — ${u.email}`
                        : u.name || u.email || u.id}
                      {u.role ? ` (${String(u.role).toUpperCase()})` : ""}
                    </option>
                  ))
                )}
              </select>
            </div>
            {fieldErrors.assignedToId && (
              <p className="text-[11px] text-red-500 mt-1.5 font-medium">
                {fieldErrors.assignedToId}
              </p>
            )}
          </div>
        </div>

        {/* Service Department & Deliverable Pricing Tier */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-bg-app border border-border-subtle">
          {/* Service Department */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Service Department <span className="text-red-500">*</span>
              </label>
              {services.length === 0 && onRequestCreateService && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestCreateService();
                  }}
                  className="text-[11px] text-brand-accent font-bold hover:underline cursor-pointer"
                >
                  + Add Service
                </button>
              )}
            </div>
            <div className="relative">
              <Briefcase className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <select
                value={serviceId}
                onChange={(e) => handleServiceChange(e.target.value)}
                disabled={services.length === 0}
                className="w-full h-11 pl-10 pr-8 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs font-semibold text-text-primary outline-none bg-bg-surface transition-all appearance-none cursor-pointer"
              >
                {services.length === 0 ? (
                  <option
                    value=""
                    className="bg-bg-surface text-text-primary"
                  >
                    No services found
                  </option>
                ) : (
                  services.map((s) => (
                    <option
                      key={s.id}
                      value={s.id}
                      className="bg-bg-surface text-text-primary"
                    >
                      {s.name} ({s.code})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Pricing Tier */}
          <div>
            <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
              Deliverable Pricing Tier <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Tags className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <select
                value={tierId}
                onChange={(e) => {
                  setTierId(e.target.value);
                  if (fieldErrors.tierId)
                    setFieldErrors((p) => ({ ...p, tierId: "" }));
                }}
                disabled={availableTiers.length === 0}
                className="w-full h-11 pl-10 pr-8 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs font-semibold text-text-primary outline-none bg-bg-surface transition-all appearance-none cursor-pointer"
              >
                {availableTiers.length === 0 ? (
                  <option
                    value=""
                    className="bg-bg-surface text-text-primary"
                  >
                    No tiers for this service
                  </option>
                ) : (
                  availableTiers.map((t) => (
                    <option
                      key={t.id}
                      value={t.id}
                      className="bg-bg-surface text-text-primary"
                    >
                      {t.name} — {formatEtb(resolveTierRateEtb(t))}
                    </option>
                  ))
                )}
              </select>
            </div>
            {fieldErrors.tierId && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">
                {fieldErrors.tierId}
              </p>
            )}
          </div>
        </div>

        {/* Posting Date & Time Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2">
              Posting Date <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="date"
                value={postingDate}
                onChange={(e) => {
                  setPostingDate(e.target.value);
                  if (fieldErrors.postingDate)
                    setFieldErrors((p) => ({ ...p, postingDate: "" }));
                }}
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs font-semibold text-text-primary outline-none bg-bg-app transition-all"
              />
            </div>
            <p className="text-[10px] text-gray-400 mt-1">
              Staff deadline is auto-calculated as 1 day prior.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2">
              Posting Time (24-hr) <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Clock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="time"
                value={postingTime}
                onChange={(e) => setPostingTime(e.target.value)}
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs font-semibold text-text-primary outline-none bg-bg-app transition-all"
              />
            </div>
          </div>
        </div>

        {/* Service-Department Adapted Source / Reference Section */}
        <div className="space-y-3">
          {/* Workflow Mode Indicator */}
          {selectedService && assetProfile.hasDepartment && (
            <div
              className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                assetProfile.defaultDeliverableMode === "DOCUMENT_FILE"
                  ? "bg-purple-500/10 border-purple-500/25 text-purple-700 dark:text-purple-300"
                  : "bg-blue-500/10 border-blue-500/25 text-blue-700 dark:text-blue-300"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {assetProfile.defaultDeliverableMode === "DOCUMENT_FILE" ? (
                  <FileText className="w-4 h-4 shrink-0" />
                ) : (
                  <Video className="w-4 h-4 shrink-0" />
                )}
                <span className="font-semibold truncate">
                  {assetProfile.defaultDeliverableMode === "DOCUMENT_FILE"
                    ? "Creator will submit a Downloadable File (DOCUMENT_FILE)"
                    : "Editor will submit a Video Link (VIDEO_LINK)"}
                </span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${assetProfile.badgeClass}`}
              >
                {assetProfile.departmentName}
              </span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2">
              {assetProfile.sourceAssetLabel}
            </label>
            <div className="relative">
              {assetProfile.defaultDeliverableMode === "DOCUMENT_FILE" ? (
                <UploadCloud className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              ) : (
                <LinkIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              )}
              <input
                type="url"
                value={rawAssetsUrl}
                onChange={(e) => {
                  setRawAssetsUrl(e.target.value);
                  if (fieldErrors.rawAssetsUrl)
                    setFieldErrors((p) => ({ ...p, rawAssetsUrl: "" }));
                }}
                placeholder={assetProfile.sourceAssetPlaceholder}
                className={`w-full h-11 pl-10 pr-4 rounded-xl border text-xs font-mono font-medium text-text-primary outline-none bg-bg-app transition-all placeholder:font-sans placeholder:text-gray-400 ${
                  fieldErrors.rawAssetsUrl
                    ? "border-red-500 focus:ring-1 focus:ring-red-500"
                    : "border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
                }`}
              />
            </div>
            {fieldErrors.rawAssetsUrl ? (
              <p className="text-[11px] text-red-500 mt-1 font-medium">
                {fieldErrors.rawAssetsUrl}
              </p>
            ) : (
              <p className="text-[11px] text-gray-400 mt-1">
                {assetProfile.sourceAssetHelper}
              </p>
            )}
          </div>
        </div>

        {/* Brief / Creative Instructions */}
        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2">
            Creative Brief &amp; Delivery Instructions
          </label>
          <textarea
            rows={3}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder={assetProfile.briefPlaceholder}
            className="w-full p-3.5 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs text-text-primary outline-none bg-bg-app transition-all placeholder:text-gray-400 resize-none"
          />
        </div>

        {/* Urgent Flag Toggle */}
        <div className="p-4 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                isUrgent
                  ? "bg-red-500/10 text-red-500 border border-red-500/20"
                  : "bg-gray-100 dark:bg-gray-800 text-gray-400"
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-text-primary">
                Urgent Priority Flag
              </p>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Highlights this deliverable as urgent across calendar and task feeds.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsUrgent(!isUrgent)}
            aria-label="Toggle urgent priority"
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              isUrgent ? "bg-red-500" : "bg-gray-300 dark:bg-gray-700"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                isUrgent ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="pt-6 border-t border-border-subtle flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-5 py-2.5 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 min-h-[44px]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              isSubmitting || companies.length === 0 || services.length === 0
            }
            className="px-6 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary font-bold text-xs tracking-wide shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 min-h-[44px]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{taskToEdit ? "Saving..." : "Scheduling Task..."}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{taskToEdit ? "Save Changes" : "Schedule Task"}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </SlidingDrawer>
  );
}
