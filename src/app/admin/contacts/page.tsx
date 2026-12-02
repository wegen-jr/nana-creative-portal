"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Inbox,
  Search,
  RefreshCw,
  Phone,
  Trash2,
  Filter,
  Eye,
  Calendar,
  Building2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import ContactDrawer from "@/components/contacts/ContactDrawer";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import { contactService } from "@/services/contactService";
import { ContactRequest, ContactStatus } from "@/types/api.types";
import { useToast } from "@/contexts/ToastContext";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";
import {
  extractErrorMessage,
  safeDate,
  safeString,
} from "@/utils/apiHelpers";

const STATUS_STORAGE_KEY = "nana_contact_status_map";

export default function ContactRequestsPage() {
  const toast = useToast();
  const mountedRef = useRef(true);

  const [contacts, setContacts] = useState<ContactRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [serviceFilter, setServiceFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | ContactStatus>(
    "ALL"
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [statusMap, setStatusMap] = useState<Record<string, ContactStatus>>({});

  // Slide-over Drawer states
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedContact, setSelectedContact] = useState<ContactRequest | null>(
    null
  );

  // Delete confirmation modal
  const [contactToDelete, setContactToDelete] =
    useState<ContactRequest | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Load status map from localStorage strictly post-mount
  useEffect(() => {
    void Promise.resolve().then(() => {
      try {
        const saved = localStorage.getItem(STATUS_STORAGE_KEY);
        if (saved && mountedRef.current) {
          setStatusMap(JSON.parse(saved) as Record<string, ContactStatus>);
        }
      } catch {
        // Ignore storage errors
      }
    });
  }, []);

  const handleStatusChange = (id: string, newStatus: ContactStatus) => {
    setStatusMap((prev) => {
      const updated = { ...prev, [id]: newStatus };
      try {
        localStorage.setItem(STATUS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
      return updated;
    });
  };

  const fetchContacts = useCallback(
    async (showRefreshToast = false) => {
      setLoadError(null);
      try {
        const data = await contactService.getAllContacts();
        if (!mountedRef.current) return;
        setContacts(Array.isArray(data) ? data : []);
        if (showRefreshToast) {
          toast.success("Contact requests updated");
        }
      } catch (err: unknown) {
        if (!mountedRef.current) return;
        const msg = extractErrorMessage(
          err,
          "Unable to load contact inquiries."
        );
        setLoadError(msg);
        toast.error(msg);
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [toast]
  );

  useEffect(() => {
    mountedRef.current = true;
    void Promise.resolve().then(() => {
      if (mountedRef.current) {
        void fetchContacts(false);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [fetchContacts]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void fetchContacts(true);
  };

  const handleOpenDrawer = (contact: ContactRequest) => {
    setSelectedContact(contact);
    setIsDrawerOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!contactToDelete) return;
    setIsDeleting(true);
    try {
      await contactService.deleteContact(contactToDelete.id);
      toast.success(
        `Contact request from "${safeString(contactToDelete.name, "Client")}" removed`
      );
      setContactToDelete(null);
      void fetchContacts(false);
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsDeleting(false);
    }
  };

  const uniqueServices = useMemo(() => {
    const set = new Set<string>();
    contacts.forEach((c) => {
      if (c?.service) set.add(c.service);
    });
    return Array.from(set);
  }, [contacts]);

  const filteredContacts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return contacts.filter((c) => {
      if (!c) return false;
      const matchesSearch =
        !q ||
        safeString(c.name).toLowerCase().includes(q) ||
        safeString(c.companyName).toLowerCase().includes(q) ||
        safeString(c.phone).toLowerCase().includes(q) ||
        safeString(c.service).toLowerCase().includes(q) ||
        safeString(c.message).toLowerCase().includes(q);

      const matchesService =
        serviceFilter === "ALL" || c.service === serviceFilter;

      const currentStatus: ContactStatus =
        statusMap[c.id] || c.status || "pending";
      const matchesStatus =
        statusFilter === "ALL" || currentStatus === statusFilter;

      return matchesSearch && matchesService && matchesStatus;
    });
  }, [contacts, searchTerm, serviceFilter, statusFilter, statusMap]);

  const totalCount = contacts.length;
  const pendingCount = contacts.filter(
    (c) => (statusMap[c.id] || c.status || "pending") === "pending"
  ).length;
  const contactedCount = contacts.filter(
    (c) => (statusMap[c.id] || c.status) === "contacted"
  ).length;
  const resolvedCount = contacts.filter(
    (c) => (statusMap[c.id] || c.status) === "resolved"
  ).length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-pulse" />
            <span className="text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-wider">
              Client Communications
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            Contact Requests Inbox
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            View and respond to client project inquiries and service requests submitted from the public website.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="min-h-[44px] p-3 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 transition-colors flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            title="Refresh Inquiries"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? "animate-spin text-brand-accent" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span className="font-medium">{loadError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Metric Cards Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-bg-surface border border-border-subtle shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
            Total Requests
          </span>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-text-primary">
            {loading ? (
              <div className="h-8 w-14 bg-border-subtle animate-pulse rounded" />
            ) : (
              <AnimatedCounter value={totalCount} />
            )}
          </div>
          <span className="mt-2 text-[11px] text-gray-400">
            All submitted inquiries
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-bg-surface border border-border-subtle shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-bold text-amber-500 uppercase tracking-wider flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            Needs Attention
          </span>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-text-primary">
            {loading ? (
              <div className="h-8 w-14 bg-border-subtle animate-pulse rounded" />
            ) : (
              <AnimatedCounter value={pendingCount} />
            )}
          </div>
          <span className="mt-2 text-[11px] text-gray-400">
            Awaiting contact
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-bg-surface border border-border-subtle shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-bold text-blue-500 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-blue-500" />
            Contacted
          </span>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-text-primary">
            {loading ? (
              <div className="h-8 w-14 bg-border-subtle animate-pulse rounded" />
            ) : (
              <AnimatedCounter value={contactedCount} />
            )}
          </div>
          <span className="mt-2 text-[11px] text-gray-400">
            Outreach in progress
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-bg-surface border border-border-subtle shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-bold text-emerald-500 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            Resolved
          </span>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-text-primary">
            {loading ? (
              <div className="h-8 w-14 bg-border-subtle animate-pulse rounded" />
            ) : (
              <AnimatedCounter value={resolvedCount} />
            )}
          </div>
          <span className="mt-2 text-[11px] text-gray-400">
            Completed consultations
          </span>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5 bg-bg-surface p-4 rounded-2xl border border-border-subtle shadow-sm transition-colors">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search inquiries by client name, company, phone, service, or message..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs text-text-primary outline-none bg-bg-app transition-all placeholder:text-gray-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-bg-app border border-border-subtle text-xs">
            <Filter className="w-3.5 h-3.5 text-gray-400 ml-1.5" />
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className={`min-h-[36px] px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                statusFilter === "ALL"
                  ? "bg-bg-surface text-brand-accent shadow-sm"
                  : "text-gray-400 hover:text-text-primary"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("pending")}
              className={`min-h-[36px] px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                statusFilter === "pending"
                  ? "bg-bg-surface text-amber-500 shadow-sm"
                  : "text-gray-400 hover:text-text-primary"
              }`}
            >
              Pending
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("contacted")}
              className={`min-h-[36px] px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                statusFilter === "contacted"
                  ? "bg-bg-surface text-blue-500 shadow-sm"
                  : "text-gray-400 hover:text-text-primary"
              }`}
            >
              Contacted
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("resolved")}
              className={`min-h-[36px] px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                statusFilter === "resolved"
                  ? "bg-bg-surface text-emerald-500 shadow-sm"
                  : "text-gray-400 hover:text-text-primary"
              }`}
            >
              Resolved
            </button>
          </div>

          {uniqueServices.length > 0 && (
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-semibold text-text-primary focus:border-brand-accent outline-none cursor-pointer"
            >
              <option value="ALL" className="bg-bg-surface text-text-primary">
                All Services
              </option>
              {uniqueServices.map((svc) => (
                <option
                  key={svc}
                  value={svc}
                  className="bg-bg-surface text-text-primary"
                >
                  {svc}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* DESKTOP VIEW */}
      <div className="hidden lg:block bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden transition-colors">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead className="sticky top-0 bg-bg-surface z-10 border-b border-border-subtle">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="py-4 px-6">Client &amp; Company</th>
                <th className="py-4 px-6">Service</th>
                <th className="py-4 px-6">Phone Number</th>
                <th className="py-4 px-6">Inquiry Preview</th>
                <th className="py-4 px-6">Received</th>
                <th className="py-4 px-6">Status</th>
                <th className="py-4 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-gray-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-brand-accent" />
                      <span>Loading contact requests...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredContacts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-gray-400">
                    <div className="max-w-sm mx-auto space-y-3">
                      <Inbox className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
                      <p className="text-sm font-semibold text-text-primary">
                        No contact requests found
                      </p>
                      <p className="text-xs text-gray-500">
                        {searchTerm ||
                        serviceFilter !== "ALL" ||
                        statusFilter !== "ALL"
                          ? "No inquiries matched your current filter criteria."
                          : "New inquiries submitted from the public site will appear here."}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredContacts.map((contact) => {
                  const name = safeString(contact.name, "Client Inquiry");
                  const currentStatus =
                    statusMap[contact.id] || contact.status || "pending";
                  const initials =
                    name
                      .split(" ")
                      .filter(Boolean)
                      .map((n) => n[0])
                      .join("")
                      .toUpperCase()
                      .slice(0, 2) || "CL";

                  return (
                    <tr
                      key={contact.id}
                      onClick={() => handleOpenDrawer(contact)}
                      className="hover:bg-border-subtle/30 transition-colors group cursor-pointer"
                    >
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3.5">
                          <div className="w-10 h-10 rounded-full bg-brand-primary text-brand-accent font-bold text-xs flex items-center justify-center ring-2 ring-border-subtle shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-text-primary group-hover:text-brand-accent transition-colors truncate text-sm">
                              {name}
                            </p>
                            <p className="text-gray-400 text-[11px] truncate flex items-center gap-1 mt-0.5">
                              <Building2 className="w-3 h-3 text-brand-accent shrink-0" />
                              <span className="truncate">
                                {safeString(
                                  contact.companyName,
                                  "Individual Client"
                                )}
                              </span>
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-6 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold bg-brand-primary/10 dark:bg-brand-primary/40 text-brand-primary dark:text-brand-accent border border-brand-accent/20">
                          {safeString(contact.service, "Inquiry")}
                        </span>
                      </td>

                      <td className="py-4 px-6 whitespace-nowrap font-mono text-[11px] font-semibold text-text-primary">
                        {safeString(contact.phone, "—")}
                      </td>

                      <td className="py-4 px-6 max-w-xs">
                        <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-1">
                          {safeString(contact.message, "—")}
                        </p>
                      </td>

                      <td className="py-4 px-6 whitespace-nowrap text-gray-400 text-[11px]">
                        {safeDate(contact.createdAt)}
                      </td>

                      <td className="py-4 px-6 whitespace-nowrap">
                        {currentStatus === "resolved" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <CheckCircle2 className="w-3 h-3" />
                            Resolved
                          </span>
                        ) : currentStatus === "contacted" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                            <Sparkles className="w-3 h-3" />
                            Contacted
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                            Pending
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <a
                            href={`tel:${safeString(contact.phone)}`}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-brand-accent hover:bg-border-subtle/50 transition-colors"
                            title="Call Client"
                          >
                            <Phone className="w-4 h-4" />
                          </a>

                          <button
                            type="button"
                            onClick={() => handleOpenDrawer(contact)}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-brand-accent hover:bg-border-subtle/50 transition-colors cursor-pointer"
                            title="View Inquiry Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setContactToDelete(contact)}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                            title="Delete Contact Request"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MOBILE & TABLET VIEW */}
      <div className="block lg:hidden space-y-4">
        {loading ? (
          <div className="p-8 rounded-2xl bg-bg-surface border border-border-subtle text-center text-gray-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-brand-accent" />
            <span className="text-xs">Loading contact requests...</span>
          </div>
        ) : filteredContacts.length === 0 ? (
          <div className="p-8 rounded-2xl bg-bg-surface border border-border-subtle text-center text-gray-400 space-y-2">
            <Inbox className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
            <p className="text-sm font-semibold text-text-primary">
              No contact requests found
            </p>
            <p className="text-xs text-gray-500">
              {searchTerm || serviceFilter !== "ALL" || statusFilter !== "ALL"
                ? "Try adjusting your search query or filters."
                : "Incoming client inquiries will appear here."}
            </p>
          </div>
        ) : (
          filteredContacts.map((contact) => {
            const name = safeString(contact.name, "Client Inquiry");
            const currentStatus =
              statusMap[contact.id] || contact.status || "pending";
            const initials =
              name
                .split(" ")
                .filter(Boolean)
                .map((n) => n[0])
                .join("")
                .toUpperCase()
                .slice(0, 2) || "CL";

            return (
              <div
                key={contact.id}
                onClick={() => handleOpenDrawer(contact)}
                className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm space-y-4 hover:border-brand-accent/40 transition-all cursor-pointer active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-brand-primary text-brand-accent font-bold text-xs flex items-center justify-center ring-2 ring-border-subtle shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-text-primary truncate">
                        {name}
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate flex items-center gap-1 mt-0.5">
                        <Building2 className="w-3 h-3 text-brand-accent shrink-0" />
                        <span className="truncate">
                          {safeString(contact.companyName, "Individual Client")}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {currentStatus === "resolved" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        <CheckCircle2 className="w-3 h-3" />
                        Resolved
                      </span>
                    ) : currentStatus === "contacted" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                        <Sparkles className="w-3 h-3" />
                        Contacted
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                        Pending
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-1 border-t border-border-subtle/60">
                  <span className="px-2.5 py-0.5 rounded-md font-bold text-[11px] bg-brand-primary/10 text-brand-primary dark:text-brand-accent border border-brand-accent/20">
                    {safeString(contact.service, "Inquiry")}
                  </span>
                  <span className="text-[11px] text-gray-400 flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {safeDate(contact.createdAt, undefined, "Recent")}
                  </span>
                </div>

                <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2 bg-bg-app p-3 rounded-xl border border-border-subtle/50">
                  {safeString(contact.message, "—")}
                </p>

                <div
                  className="flex items-center justify-between pt-2 border-t border-border-subtle"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${safeString(contact.phone)}`}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-primary text-brand-accent font-bold text-xs flex items-center gap-1.5 shadow-sm"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => handleOpenDrawer(contact)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-bg-app hover:bg-border-subtle text-text-primary font-semibold text-xs border border-border-subtle flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-brand-accent" />
                      <span>Details</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setContactToDelete(contact)}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                    title="Delete Request"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Slide-over Detail Drawer */}
      <ContactDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSuccess={() => void fetchContacts(false)}
        contact={selectedContact}
        statusMap={statusMap}
        onStatusChange={handleStatusChange}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!contactToDelete}
        onClose={() => setContactToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Contact Request"
        message={`Are you sure you want to delete the contact inquiry from "${safeString(contactToDelete?.name, "this client")}"? This action cannot be undone.`}
        warningNote="The inquiry record will be permanently deleted."
        confirmText="Delete Inquiry"
        confirmVariant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
}
