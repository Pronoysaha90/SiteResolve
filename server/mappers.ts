import type {
  AvailabilityStatus,
  NoticeChannel,
  PayerType,
  PurchaseStatus,
  Role as PrismaRole,
  TicketPriority as PrismaPriority,
  TicketStatus as PrismaStatus,
  UserStatus,
} from "@prisma/client";

export type UiRole = "manager" | "coordinator" | "technician" | "resident" | "super";

export const roleToUi: Record<PrismaRole, UiRole> = {
  SUPER_ADMIN: "super",
  MANAGER: "manager",
  COORDINATOR: "coordinator",
  TECHNICIAN: "technician",
  RESIDENT: "resident",
};

export const uiToRole: Record<UiRole, PrismaRole> = {
  super: "SUPER_ADMIN",
  manager: "MANAGER",
  coordinator: "COORDINATOR",
  technician: "TECHNICIAN",
  resident: "RESIDENT",
};

export const statusToUi: Record<PrismaStatus, string> = {
  SUBMITTED: "Submitted",
  TRIAGED: "Triaged",
  ASSIGNED: "Assigned",
  ACCEPTED: "Accepted",
  IN_PROGRESS: "In progress",
  WAITING_FOR_PARTS: "Waiting for parts",
  WAITING_FOR_PAYMENT_APPROVAL: "Waiting for payment approval",
  COMPLETED: "Completed",
  VERIFIED: "Verified",
  CLOSED: "Closed",
  REOPENED: "Reopened",
  REJECTED: "Rejected",
};

export function uiToStatus(label: string): PrismaStatus {
  const s = label.trim().toLowerCase();
  const map: Record<string, PrismaStatus> = {
    submitted: "SUBMITTED",
    triaged: "TRIAGED",
    assigned: "ASSIGNED",
    accepted: "ACCEPTED",
    "in progress": "IN_PROGRESS",
    "waiting for parts": "WAITING_FOR_PARTS",
    "waiting for payment approval": "WAITING_FOR_PAYMENT_APPROVAL",
    "awaiting verification": "COMPLETED",
    completed: "COMPLETED",
    verified: "VERIFIED",
    closed: "CLOSED",
    reopened: "REOPENED",
    rejected: "REJECTED",
  };
  return map[s] ?? "SUBMITTED";
}

export const priorityToUi: Record<PrismaPriority, string> = {
  PENDING_AI_TRIAGE: "Pending AI triage",
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

export function uiToPriority(label: string): PrismaPriority {
  const p = label.trim().toLowerCase();
  if (p === "low") return "LOW";
  if (p === "medium") return "MEDIUM";
  if (p === "high") return "HIGH";
  if (p === "urgent") return "URGENT";
  return "PENDING_AI_TRIAGE";
}

export const userStatusToUi: Record<UserStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  INACTIVE: "Inactive",
};

export function uiToUserStatus(label?: string): UserStatus {
  const s = (label ?? "Approved").toLowerCase();
  if (s === "pending") return "PENDING";
  if (s === "rejected") return "REJECTED";
  if (s === "inactive") return "INACTIVE";
  return "APPROVED";
}

export const availToUi: Record<AvailabilityStatus, string> = {
  FREE: "Free",
  BUSY: "Busy",
  OFF_DUTY: "Off duty",
};

export function uiToAvail(label?: string): AvailabilityStatus {
  const s = (label ?? "Free").toLowerCase();
  if (s === "busy") return "BUSY";
  if (s === "off duty") return "OFF_DUTY";
  return "FREE";
}

export const purchaseStatusToUi: Record<PurchaseStatus, string> = {
  SUBMITTED: "Submitted",
  REVIEWED: "Reviewed",
  APPROVED: "Approved",
  DECLINED: "Declined",
  PAID: "Paid",
};

export function uiToPurchaseStatus(label?: string): PurchaseStatus {
  const s = (label ?? "Submitted").toLowerCase();
  if (s === "reviewed") return "REVIEWED";
  if (s === "approved") return "APPROVED";
  if (s === "declined" || s === "rejected") return "DECLINED";
  if (s === "paid") return "PAID";
  return "SUBMITTED";
}

export const payerToUi: Record<PayerType, string> = {
  OWNER: "Owner",
  TENANT: "Tenant",
  UNASSIGNED: "Unassigned",
};

export function uiToPayer(label?: string): PayerType {
  const s = (label ?? "").toLowerCase();
  if (s === "owner") return "OWNER";
  if (s === "tenant") return "TENANT";
  return "UNASSIGNED";
}

export const channelToUi: Record<NoticeChannel, "In-app" | "SMS" | "Both"> = {
  IN_APP: "In-app",
  SMS: "SMS",
  BOTH: "Both",
};

export function uiToChannel(label?: string): NoticeChannel {
  const s = (label ?? "").toLowerCase();
  if (s === "sms") return "SMS";
  if (s === "both") return "BOTH";
  return "IN_APP";
}

export function formatStamp(date: Date): string {
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function optimizeUrlIfCloudinary(url: string): string {
  if (url.includes("res.cloudinary.com") && url.includes("/upload/") && !url.includes("f_auto")) {
    return url.replace("/upload/", "/upload/f_auto,q_auto,w_800/");
  }
  return url;
}
