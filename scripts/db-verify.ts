/**
 * SiteResolve Database Verification Script
 * Connects to active DATABASE_URL and prints table counts + sanity checks.
 * Run: npm run db:verify
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const [
    orgs,
    plans,
    invoices,
    buildings,
    flats,
    users,
    pendingUsers,
    techProfiles,
    tickets,
    closedTickets,
    ticketUpdates,
    assignments,
    purchaseReqs,
    notices,
    inventory,
    vendors,
    schedules,
    audits,
  ] = await Promise.all([
    prisma.organization.count(),
    prisma.subscriptionPlan.count(),
    prisma.invoice.count(),
    prisma.building.count(),
    prisma.flat.count(),
    prisma.user.count(),
    prisma.user.count({ where: { status: "PENDING" } }),
    prisma.technicianProfile.count(),
    prisma.ticket.count(),
    prisma.ticket.count({ where: { status: "CLOSED" } }),
    prisma.ticketUpdate.count(),
    prisma.assignment.count(),
    prisma.purchaseRequest.count(),
    prisma.notice.count(),
    prisma.inventoryItem.count(),
    prisma.vendor.count(),
    prisma.maintenanceSchedule.count(),
    prisma.auditLog.count(),
  ]);

  console.log("SiteResolve Database Status — CONNECTED");
  console.table([
    { table: "Organization", rows: orgs },
    { table: "SubscriptionPlan", rows: plans },
    { table: "Invoice", rows: invoices },
    { table: "Building", rows: buildings },
    { table: "Flat", rows: flats },
    { table: "User (total)", rows: users },
    { table: "User (PENDING signup)", rows: pendingUsers },
    { table: "TechnicianProfile", rows: techProfiles },
    { table: "Ticket (total)", rows: tickets },
    { table: "Ticket (CLOSED)", rows: closedTickets },
    { table: "TicketUpdate", rows: ticketUpdates },
    { table: "Assignment", rows: assignments },
    { table: "PurchaseRequest", rows: purchaseReqs },
    { table: "Notice", rows: notices },
    { table: "InventoryItem", rows: inventory },
    { table: "Vendor", rows: vendors },
    { table: "MaintenanceSchedule", rows: schedules },
    { table: "AuditLog", rows: audits },
  ]);
}

main()
  .catch((err) => {
    console.error("Database connection FAILED:", err.message ?? err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
