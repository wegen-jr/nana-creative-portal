/**
 * TypeScript interfaces strictly generated from the Nana Creative Swagger OpenAPI contract.
 */

// ==========================================
// 1. AUTHENTICATION & USER PROFILE PAYLOADS
// ==========================================

export const USER_ROLE_VALUES = ["ADMIN", "USER"] as const;
export type UserRole = "admin" | "user" | "ADMIN" | "USER" | (string & {});

export interface LoginDto {
  email: string;
  password: string;
}

export interface AuthResponse {
  access_token: string;
  accessToken?: string; // fallback mapping
  token_type?: string;
  user?: UserResponseDto;
}

export interface UserResponseDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserDto {
  name: string;
  email: string;
  password: string;
  role?: "ADMIN" | "USER";
}

export interface UpdateUserDto {
  name?: string;
  email?: string;
  password?: string;
  role?: "ADMIN" | "USER";
}

export interface UserProfile extends UserResponseDto {
  bio?: string;
  department?: string;
  avatarUrl?: string;
  phone?: string;
}

export interface UpdateProfileDto {
  name?: string;
  email?: string;
  password?: string;
  bio?: string;
  department?: string;
  avatarUrl?: string;
}

// ==========================================
// 2. BLOG & POSTS PAYLOADS
// ==========================================

export interface Post {
  id: string;
  title: string;
  description: string;
  imageUrl?: string;
  imageKey?: string;
  signedImageUrl?: string;
  createdAt: string;
  updatedAt: string;
  published?: boolean;
  category?: string;
  authorName?: string;
  views?: number;
}

export interface CreatePostDto {
  title: string;
  description: string;
  file?: File | Blob | null;
}

export interface UpdatePostDto {
  title?: string;
  description?: string;
  file?: File | Blob | null;
}

// ==========================================
// 3. PARTNERS PAYLOADS
// ==========================================

export type PartnerTier = "Platinum" | "Gold" | "Silver" | "Creator";
export type PartnerStatus = "Active" | "Pending" | "Archived" | "Review";

export interface Partner {
  id: string;
  name: string;
  contactEmail: string;
  tier: PartnerTier;
  status: PartnerStatus;
  totalViews: number;
  campaignCount: number;
  tiktokHandle?: string;
  instagramHandle?: string;
  avatarUrl?: string;
  joinedAt: string;
  lastActive?: string;
}

export interface CreatePartnerDto {
  name: string;
  contactEmail: string;
  tier: PartnerTier;
  status: PartnerStatus;
  totalViews?: number;
  campaignCount?: number;
  tiktokHandle?: string;
  instagramHandle?: string;
  avatarUrl?: string;
}

export type UpdatePartnerDto = Partial<CreatePartnerDto>;

// ==========================================
// 4. ANALYTICS & OVERVIEW PAYLOADS
// ==========================================

export interface StatsOverview {
  activeCampaigns: number;
  publishedBlogs: number;
  totalPartnerViews: number;
  engagementRate: number;
  activeCampaignsChange: string;
  publishedBlogsChange: string;
  totalPartnerViewsChange: string;
  engagementRateChange: string;
}

export interface TikTokMetricPoint {
  date: string;
  views: number;
  engagements: number;
  likes: number;
  shares: number;
}

export interface CreatorLeaderboardItem {
  id: string;
  name: string;
  handle: string;
  views: number;
  engagements: number;
  growth: string;
  avatar: string;
  tier: PartnerTier;
}

export interface DemographicSegment {
  label: string;
  percentage: number;
  color: string;
}

export interface TikTokAnalytics {
  totalViews: number;
  viewsGrowthPercent: number;
  totalFollowers: number;
  followersGrowthPercent: number;
  engagementRate: number;
  viralScore: number;
  chartData: TikTokMetricPoint[];
  creators: CreatorLeaderboardItem[];
  demographics: DemographicSegment[];
}

// ==========================================
// 5. COMMON API RESPONSES & ERROR SHAPES
// ==========================================

export interface ApiError {
  statusCode?: number;
  message: string | string[];
  error?: string;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
  statusCode?: number;
}

// ==========================================
// 6. CONTACT REQUESTS PAYLOADS (SWAGGER SPEC)
// ==========================================

export type ContactStatus = "pending" | "contacted" | "resolved";

export interface ContactRequest {
  id: string;
  name: string;
  phone: string;
  companyName: string;
  service: string;
  message: string;
  createdAt: string;
  email?: string;
  status?: ContactStatus;
  updatedAt?: string;
}

export type ContactResponseDto = ContactRequest;

export interface CreateContactDto {
  name: string;
  phone: string;
  companyName: string;
  service: string;
  message: string;
}

export interface UpdateContactDto {
  name?: string;
  phone?: string;
  companyName?: string;
  service?: string;
  message?: string;
}

// ==========================================
// 7. COMPANIES PAYLOADS (SWAGGER SPEC)
// ==========================================

export interface Company {
  id: string;
  companyName: string;
  managerName: string;
  managerPhone: string;
  date?: string;
  documentUrl?: string | null;
  documentKey?: string | null;
  isArchived?: boolean;
  createdAt?: string;
  updatedAt?: string;
  // Relational mappings if enriched via tasks or selected tier/services
  tierId?: string;
  serviceId?: string;
  tierName?: string;
  serviceNames?: string[];
}

export interface CreateCompanyDto {
  companyName: string;
  managerName: string;
  managerPhone: string;
  date?: string;
  document?: File | Blob | null;
}

export interface UpdateCompanyDto {
  companyName?: string;
  managerName?: string;
  managerPhone?: string;
  date?: string;
  document?: File | Blob | null;
}

// ==========================================
// 8. SERVICES & PRICING TIERS (SWAGGER SPEC)
// ==========================================

export interface ServiceTier {
  id: string;
  name: string;
  defaultRateUsd: number;
  rateUsd?: number;
  defaultRateEtb?: number;
  rateEtb?: number;
  defaultRate?: number;
  rate?: number;
  price?: number;
  amount?: number;
  isActive: boolean;
  serviceId?: string;
  serviceCode?: string;
  serviceName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ServiceDepartment {
  id: string;
  code: string;
  name: string;
  category?: string;
  department?: string;
  departmentName?: string;
  description?: string;
  deliverableType?: DeliverableType | string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  tiers?: ServiceTier[];
  pricingTiers?: ServiceTier[];
}

export interface CreateServiceDto {
  code: string;
  name: string;
}

export interface UpdateServiceDto {
  code?: string;
  name?: string;
  isActive?: boolean;
}

export interface CreateServiceTierDto {
  name: string;
  defaultRateUsd: number;
}

// ==========================================
// 9. TASKS & CALENDAR WORKFLOW (SWAGGER SPEC)
// ==========================================

export const TASK_STATUS_VALUES = [
  "PENDING",
  "SUBMITTED",
  "REVISION",
  "APPROVED",
] as const;
export type TaskStatus = (typeof TASK_STATUS_VALUES)[number];

export interface TaskMetadata {
  durationSec?: number;
  platform?: string;
  [key: string]: unknown;
}

export interface Task {
  id: string;
  companyId: string;
  serviceId: string;
  tierId: string;
  assignedToId: string;
  createdById?: string;
  userId?: string;
  title: string;
  postingDate: string;
  postingTime: string;
  rawAssetsUrl?: string;
  brief?: string;
  metadata?: TaskMetadata;
  isUrgent?: boolean;
  status: TaskStatus;
  deadline?: string;
  approvedAt?: string | null;
  rateLockedUsd?: number;
  rateLockedEtb?: number;
  rateLocked?: number;
  defaultRateUsd?: number;
  rateEtb?: number;
  rate?: number;
  price?: number;
  amount?: number;
  createdAt: string;
  updatedAt: string;
  // Populated or resolved relation bindings
  company?: Company;
  service?: ServiceDepartment;
  tier?: ServiceTier;
  assignedTo?: UserResponseDto;
  createdBy?: UserResponseDto;
  user?: UserResponseDto;
  submissions?: TaskSubmission[];
}

export interface CreateTaskDto {
  companyId: string;
  serviceId: string;
  tierId: string;
  assignedToId: string;
  createdById: string;
  title: string;
  postingDate: string;
  postingTime: string;
  rawAssetsUrl?: string;
  brief?: string;
  metadata?: Record<string, unknown>;
  isUrgent?: boolean;
}

export type UpdateTaskDto = Partial<CreateTaskDto>;

export interface CreateLinkSubmissionDto {
  url: string;
  notes?: string;
}

export interface CreateFileSubmissionDto {
  fileKey: string;
  fileUrl: string;
  originalName: string;
  notes?: string;
}

export interface RejectSubmissionDto {
  adminFeedback: string;
}

export type SubmitLinkDto = CreateLinkSubmissionDto;
export type RejectTaskDto = RejectSubmissionDto;

// ==========================================
// 10. TASK SUBMISSIONS
// ==========================================

export const SUBMISSION_DELIVERABLE_TYPES = [
  "VIDEO_LINK",
  "DOCUMENT_FILE",
] as const;
export type DeliverableType = (typeof SUBMISSION_DELIVERABLE_TYPES)[number];

export interface TaskSubmission {
  id: string;
  taskId: string;
  userId?: string;
  version?: number;
  deliverableType?: DeliverableType;
  url?: string;
  videoUrl?: string;
  fileUrl?: string;
  deliverableUrls?: string | string[];
  fileKey?: string;
  originalName?: string;
  notes?: string;
  adminFeedback?: string;
  status?: TaskStatus | string;
  createdAt: string;
  updatedAt?: string;
  task?: Task;
  user?: UserResponseDto;
  submittedBy?: UserResponseDto;
}

export interface CreateTaskSubmissionDto {
  taskId: string;
  file?: File | Blob | null;
  videoUrl?: string;
  notes?: string;
}

export interface AddSubmissionFeedbackDto {
  adminFeedback: string;
}

// ==========================================
// 11. PAYROLL & FINANCIAL CYCLES (SWAGGER SPEC)
// ==========================================

export interface PayrollTaskItem {
  taskId: string;
  title: string;
  companyId?: string;
  companyName?: string;
  staffId?: string;
  staffName?: string;
  staffEmail?: string;
  serviceId?: string;
  serviceName?: string;
  serviceCode?: string;
  tierId?: string;
  tierName?: string;
  rateUsd: number;
  rateEtb?: number;
  rate?: number;
  amount?: number;
  price?: number;
  rateLockedUsd?: number;
  approvedAt?: string;
  status?: string;
  brief?: string;
  postingDate?: string;
  postingTime?: string;
  rawAssetsUrl?: string;
  isUrgent?: boolean;
}

export interface PayrollStaffGroup {
  staffId: string;
  staffName: string;
  staffEmail?: string;
  role?: string;
  taskCount: number;
  totalUsd: number;
  totalEtb: number;
  totalAmount?: number;
  amount?: number;
  tasks?: PayrollTaskItem[];
}

export interface PayrollClientGroup {
  companyId: string;
  companyName: string;
  taskCount: number;
  totalUsd: number;
  totalEtb: number;
  totalAmount?: number;
  amount?: number;
  tasks?: PayrollTaskItem[];
}

export interface CurrentPayrollCycleResponse {
  message?: string;
  periodLabel?: string;
  etbRate: number;
  totalUsd: number;
  totalEtb: number;
  totalAmount?: number;
  amount?: number;
  totalApprovedTasks?: number;
  byStaff?: PayrollStaffGroup[];
  byClient?: PayrollClientGroup[];
  tasks?: PayrollTaskItem[];
  [key: string]: unknown;
}

export interface ClosePayrollCycleDto {
  periodLabel: string;
  etbRate?: number;
  paidOn?: string;
}

export interface PayrollCycle {
  id: string;
  periodLabel: string;
  etbRate: number;
  totalUsd: number;
  totalEtb: number;
  totalAmount?: number;
  amount?: number;
  paidOn: string;
  closedAt?: string;
  tasks?: PayrollTaskItem[];
  createdAt?: string;
}

// ==========================================
// Production Scheduling (/schedule-video)
// ==========================================

export type ScheduleTimeSlot = "Morning" | "Afternoon";

export type ScheduleCity = "Dire Dawa" | "Addis Ababa";

export type ScheduleStatus =
  | "Scheduled"
  | "Confirmed"
  | "Shot / Raw Uploaded"
  | "Rescheduled";

export interface ScheduleCrewMember {
  id: string;
  name: string;
  email?: string;
  role?: string;
}

export interface ScheduleVideo {
  id: string | number;
  clientName: string;
  companyId?: string;
  videoCount: number;
  date: string; // ISO 8601 date string
  timeSlot: string; // e.g. "Morning (2:00 - 6:00 LT)" or "Morning" | "Afternoon"
  exactTime: string; // e.g. "2:30 LT" or "10:30"
  city: string; // "Dire Dawa" | "Addis Ababa"
  location: string;
  status?: ScheduleStatus | string;
  notes?: string;
  assignedCrew?: (ScheduleCrewMember | Record<string, unknown> | string)[];
  assignedCrewIds?: string[];
  crew?: (ScheduleCrewMember | Record<string, unknown> | string)[];
  crewIds?: string[];
  userIds?: string[];
  assignedUserIds?: string[];
  users?: (ScheduleCrewMember | Record<string, unknown> | string)[];
  confirmedBy?: string[];
  confirmedUserIds?: string[];
  confirmedCrewIds?: string[];
  crewConfirmed?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateScheduleVideoDto {
  clientName: string;
  videoCount: number;
  date: string;
  timeSlot: string;
  exactTime: string;
  city: string;
  location: string;
  status?: ScheduleStatus | string;
  notes?: string;
  assignedCrew?: ScheduleCrewMember[];
  assignedCrewIds?: string[];
  crew?: ScheduleCrewMember[];
  crewIds?: string[];
  userIds?: string[];
  assignedUserIds?: string[];
  confirmedBy?: string[];
  confirmedUserIds?: string[];
  crewConfirmed?: boolean;
}

export type UpdateScheduleVideoDto = Partial<CreateScheduleVideoDto>;

// ==========================================
// 13. FINANCE & ACCOUNTING (SWAGGER SPEC)
// ==========================================

export type FinancePaymentMethod =
  | "CASH"
  | "BANK_TRANSFER"
  | "MOBILE_MONEY"
  | "CARD"
  | "OTHER";

export type RevenueStatus = "RECEIVED" | "PENDING" | "CANCELLED";

export type ExpenseStatus = "PAID" | "PENDING" | "CANCELLED";

export interface RevenueRecord {
  id: string | number;
  title: string;
  source: string;
  amount: number;
  currency?: string;
  revenueDate: string;
  category?: string;
  paymentMethod?: FinancePaymentMethod | string;
  status: RevenueStatus | string;
  referenceNo?: string;
  receiptUrl?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateRevenueDto {
  title: string;
  source: string;
  amount: number;
  currency?: string;
  revenueDate: string;
  category?: string;
  paymentMethod?: FinancePaymentMethod;
  status?: RevenueStatus;
  referenceNo?: string;
  receiptUrl?: string;
  notes?: string;
}

export type UpdateRevenueDto = Partial<CreateRevenueDto>;

export interface RevenueFilterParams {
  status?: RevenueStatus | string;
  category?: string;
  startDate?: string;
  endDate?: string;
}

export interface ExpenseRecord {
  id: string | number;
  title: string;
  vendor: string;
  amount: number;
  currency?: string;
  expenseDate: string;
  category?: string;
  paymentMethod?: FinancePaymentMethod | string;
  status: ExpenseStatus | string;
  referenceNo?: string;
  receiptUrl?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateExpenseDto {
  title: string;
  vendor: string;
  amount: number;
  currency?: string;
  expenseDate: string;
  category?: string;
  paymentMethod?: FinancePaymentMethod;
  status?: ExpenseStatus;
  referenceNo?: string;
  receiptUrl?: string;
  notes?: string;
}

export type UpdateExpenseDto = Partial<CreateExpenseDto>;

export interface ExpenseFilterParams {
  status?: ExpenseStatus | string;
  category?: string;
  vendor?: string;
  startDate?: string;
  endDate?: string;
}

export interface MonthlyFinanceSummary {
  year?: number;
  month?: number;
  totalAmount?: number;
  totalRevenue?: number;
  totalExpense?: number;
  totalExpenses?: number;
  receivedAmount?: number;
  paidAmount?: number;
  pendingAmount?: number;
  count?: number;
  byCategory?: Record<string, number> | Array<{ category: string; total: number; count?: number }>;
  byStatus?: Record<string, number> | Array<{ status: string; total: number; count?: number }>;
  [key: string]: unknown;
}

export interface ProfitLossReport {
  year?: number;
  month?: number;
  totalRevenue?: number;
  totalRevenues?: number;
  receivedRevenue?: number;
  pendingRevenue?: number;
  totalExpense?: number;
  totalExpenses?: number;
  paidExpenses?: number;
  pendingExpenses?: number;
  netProfit?: number;
  netBalance?: number;
  profit?: number;
  profitMargin?: number;
  revenueCount?: number;
  expenseCount?: number;
  revenueByCategory?: Record<string, number> | Array<{ category: string; total: number }>;
  expenseByCategory?: Record<string, number> | Array<{ category: string; total: number }>;
  [key: string]: unknown;
}
