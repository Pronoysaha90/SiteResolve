export type Role = "manager" | "coordinator" | "technician" | "resident" | "super";

export type User = {
  id: string;
  org: string;
  role: Role;
  profile: string;
  name: string;
  email: string;
  organization: string;
  phone?: string;
  avatarUrl?: string;
};

export type TicketStatus =
  | "Submitted"
  | "Triaged"
  | "Assigned"
  | "Accepted"
  | "In progress"
  | "Waiting for parts"
  | "Waiting for payment approval"
  | "Completed"
  | "Verified"
  | "Closed"
  | "Reopened"
  | "Rejected";

export type TicketPriority = "Pending AI triage" | "Low" | "Medium" | "High" | "Urgent";

export type TicketUpdate = {
  at: string;
  by: string;
  role?: Role;
  text: string;
  internal?: boolean;
};

export type MediaAttachment = {
  id: string;
  name: string;
  type: "image" | "video";
  url?: string; // data URL or object URL for live preview
  kind?: "issue" | "before" | "after" | "notice";
  size?: number;
};

export type AiTriageSuggestion = {
  category: string;
  priority: Exclude<TicketPriority, "Pending AI triage">;
  summary: string;
  safetyFlag: boolean;
  confidence: number;
};

export type Ticket = {
  id: string;
  buildingId?: string;
  title: string;
  description: string;
  resident: string;
  unit: string;
  category: string;
  priority: TicketPriority;
  status: TicketStatus | string;
  tech: string;
  preferred: string;
  entryPermission?: boolean;
  progress: number;
  createdAt?: string;
  safetyFlag?: boolean;
  aiTriage?: AiTriageSuggestion;
  overrideReason?: string;
  rejectReason?: string;
  reopenReason?: string;
  rating?: number;
  ratingNote?: string;
  updates: TicketUpdate[];
  files: MediaAttachment[];
};

export type Resident = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  unit?: string;
  buildingId?: string;
  status?: "Pending" | "Approved" | "Rejected" | "Inactive" | string;
  rejectReason?: string;
  idDoc?: string;
  agreementDoc?: string;
  joinedAt?: string;
  avatarUrl?: string;
};

export type Technician = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  unit?: string;
  skills?: string[];
  status?: "Free" | "Busy" | "Off duty" | "Available" | "Inactive" | string;
  rating?: number;
  completedJobs?: number;
  buildingExp?: string[];
  avatarUrl?: string;
};

export type PurchaseItem = {
  name?: string;
  qty: number;
  price: number;
};

export type PurchaseRequest = {
  id: string;
  ticket: string;
  requestedBy?: string;
  status: "Submitted" | "Reviewed" | "Approved" | "Declined" | "Paid" | string;
  payer?: "Owner" | "Tenant" | "Unassigned";
  items: PurchaseItem[];
  labor?: number;
  memoRef?: string;
  receiptRef?: string;
  paid?: boolean;
  at?: string;
};

export type Notice = {
  id: string;
  title: string;
  body: string;
  at: string;
  channel?: "In-app" | "SMS" | "Both";
  targets: string[];
  read: string[];
  author?: string;
  media?: MediaAttachment[];
};

export type Building = {
  id: string;
  name: string;
  code?: string;
  address?: string;
  floors?: number;
  units?: number;
  orgId?: string;
};

export type Organization = {
  id: string;
  name: string;
  code?: string;
  manager?: string;
  units: number;
  status: "Active" | "Trial" | "Suspended" | string;
};

export type SubscriptionPlan = {
  id: string;
  name: string;
  price: number;
  maxUnits?: number;
  status: "Active" | "Inactive" | string;
};

export type Invoice = {
  id: string;
  org: string;
  plan: string;
  amount: number;
  period: string;
  status: "Paid" | "Pending" | "Overdue" | string;
};

export type AuditLog = {
  id: string;
  at: string;
  by: string;
  text: string;
  ticketId?: string;
  category?: "ticket" | "resident" | "building" | "purchase" | "team" | "platform" | "notice";
};

export type WorkspaceState = {
  tickets: Ticket[];
  residents: Resident[];
  techs: Technician[];
  budgets: PurchaseRequest[];
  notices: Notice[];
  buildings: Building[];
  orgs: Organization[];
  plans: SubscriptionPlan[];
  invoices?: Invoice[];
  platformNotices: Notice[];
  audit: AuditLog[];
};

export type Snapshot = {
  revision: number;
  user: User;
  state: WorkspaceState;
};

export type StateChange = {
  collection: keyof WorkspaceState;
  id: string;
  value?: unknown;
  op?: "upsert" | "delete";
};

export type PageKey =
  | "dashboard"
  | "tickets"
  | "residents"
  | "buildings"
  | "purchases"
  | "alerts"
  | "analytics"
  | "history"
  | "technicians"
  | "verification"
  | "schedule"
  | "profile"
  | "organizations"
  | "plans"
  | "billing"
  | "settings";

export const roleNames: Record<Role, string> = {
  manager: "Manager",
  coordinator: "Coordinator",
  technician: "Technician",
  resident: "Resident",
  super: "Super Admin",
};

export const CATEGORIES = [
  "Plumbing",
  "Electrical",
  "Gas",
  "Carpentry",
  "AC & Appliance",
  "Water Supply",
  "Painting & Wall",
  "Lift & Common Area",
  "Pest & Cleaning",
  "Internet & Security",
  "General",
] as const;

export const PREFERRED_SLOTS = [
  "Morning (9 AM – 12 PM)",
  "Afternoon (12 PM – 4 PM)",
  "Evening (4 PM – 8 PM)",
  "Anytime",
  "Custom date & time",
] as const;
