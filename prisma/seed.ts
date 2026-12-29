/**
 * SiteResolve Production-Grade Idempotent Seed Script
 * Matches Project Plan p.7 demo dataset:
 *   - 2 Buildings (North Tower + South Courtyard)
 *   - 40 Flats (20 per building)
 *   - 30 Residents (28 Approved + 2 Pending for approval queue testing)
 *   - 10 Technicians (FREE / BUSY / OFF_DUTY with skills, ratings & building exp)
 *   - 62 Tickets (Oct 19 + Nov 21 + Dec 22, 2026) matching exact category & status counts
 *   - Purchase memos, notices, notifications, vendors, inventory & maintenance schedules
 *
 * Run:
 *   npm run db:seed
 */
import crypto from "node:crypto";
import { PrismaClient, type AvailabilityStatus, type TicketPriority, type TicketStatus } from "@prisma/client";

const prisma = new PrismaClient();
const demoPassword = process.env.SR_DEMO_PASSWORD ?? "SiteResolve2026";

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function addHours(base: Date, hours: number) {
  return new Date(base.getTime() + hours * 3600_000);
}

const SLA_HOURS: Record<Exclude<TicketPriority, "PENDING_AI_TRIAGE">, { response: number; resolve: number }> = {
  URGENT: { response: 0.25, resolve: 4 },
  HIGH: { response: 1, resolve: 24 },
  MEDIUM: { response: 4, resolve: 72 },
  LOW: { response: 24, resolve: 168 },
};

async function main() {
  const passwordHash = hashPassword(demoPassword);

  // 1. Organization & Plans
  const org = await prisma.organization.upsert({
    where: { code: "ORG-001" },
    update: {},
    create: {
      code: "ORG-001",
      name: "SiteResolve Properties",
      managerName: "Property Manager",
      unitsCount: 40,
      status: "ACTIVE",
    },
  });

  await prisma.organization.upsert({
    where: { code: "ORG-002" },
    update: {},
    create: {
      code: "ORG-002",
      name: "Greenview Estates",
      managerName: "Arif Chowdhury",
      unitsCount: 32,
      status: "TRIAL",
    },
  });

  const starter = await prisma.subscriptionPlan.upsert({
    where: { name: "Starter" },
    update: {},
    create: { name: "Starter", priceBdt: 1990, maxUnits: 20, isActive: true },
  });
  const business = await prisma.subscriptionPlan.upsert({
    where: { name: "Business" },
    update: {},
    create: { name: "Business", priceBdt: 4990, maxUnits: 80, isActive: true },
  });
  await prisma.subscriptionPlan.upsert({
    where: { name: "Enterprise" },
    update: {},
    create: { name: "Enterprise", priceBdt: 9900, maxUnits: 250, isActive: true },
  });

  // 2. Two Buildings
  const north = await prisma.building.upsert({
    where: { code: "SR-NORTH-26" },
    update: {},
    create: {
      organizationId: org.id,
      code: "SR-NORTH-26",
      name: "North Tower",
      address: "House 14, Road 7, Dhanmondi, Dhaka",
      floors: 5,
      totalUnits: 20,
    },
  });
  const south = await prisma.building.upsert({
    where: { code: "SR-SOUTH-26" },
    update: {},
    create: {
      organizationId: org.id,
      code: "SR-SOUTH-26",
      name: "South Courtyard",
      address: "House 28, Road 12, Banani, Dhaka",
      floors: 5,
      totalUnits: 20,
    },
  });

  // 3. 40 Flats (20 in North Tower A-101..A-504, 20 in South Courtyard B-101..B-504)
  const northFlats = [];
  const southFlats = [];
  for (let floor = 1; floor <= 5; floor++) {
    for (let unit = 1; unit <= 4; unit++) {
      const unitA = `A-${floor}0${unit}`;
      const fA = await prisma.flat.upsert({
        where: { buildingId_unitNumber: { buildingId: north.id, unitNumber: unitA } },
        update: {},
        create: { buildingId: north.id, unitNumber: unitA, floor },
      });
      northFlats.push(fA);

      const unitB = `B-${floor}0${unit}`;
      const fB = await prisma.flat.upsert({
        where: { buildingId_unitNumber: { buildingId: south.id, unitNumber: unitB } },
        update: {},
        create: { buildingId: south.id, unitNumber: unitB, floor },
      });
      southFlats.push(fB);
    }
  }
  const allFlats = [...northFlats, ...southFlats];

  // 4. Core Staff Accounts
  await prisma.user.upsert({
    where: { email: "admin@siteresolve.test" },
    update: {},
    create: {
      organizationId: org.id,
      name: "SiteResolve Admin",
      email: "admin@siteresolve.test",
      phone: "01700-000001",
      passwordHash,
      role: "SUPER_ADMIN",
      status: "APPROVED",
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: "manager@siteresolve.test" },
    update: {},
    create: {
      organizationId: org.id,
      buildingId: north.id,
      name: "Property Manager",
      email: "manager@siteresolve.test",
      phone: "01700-000002",
      passwordHash,
      role: "MANAGER",
      status: "APPROVED",
    },
  });

  const coordinator = await prisma.user.upsert({
    where: { email: "coordinator@siteresolve.test" },
    update: {},
    create: {
      organizationId: org.id,
      buildingId: north.id,
      name: "Service Coordinator",
      email: "coordinator@siteresolve.test",
      phone: "01700-000003",
      passwordHash,
      role: "COORDINATOR",
      status: "APPROVED",
    },
  });

  // 5. 10 Technicians
  const techSeeds: {
    email: string;
    name: string;
    phone: string;
    skills: string[];
    status: AvailabilityStatus;
    rating: number;
    done: number;
    buildings: string[];
    onCall?: boolean;
  }[] = [
    { email: "rahim@example.test", name: "Rahim Hasan", phone: "01711-223344", skills: ["Plumbing", "Water Supply", "Carpentry"], status: "BUSY", rating: 4.8, done: 19, buildings: [north.id, south.id], onCall: true },
    { email: "sajib@example.test", name: "Sajib Mia", phone: "01733-445566", skills: ["Electrical", "Gas", "Internet & Security"], status: "FREE", rating: 4.9, done: 14, buildings: [north.id], onCall: true },
    { email: "kamal@example.test", name: "Kamal Hossain", phone: "01755-667788", skills: ["AC & Appliance", "Electrical", "Lift & Common Area"], status: "FREE", rating: 4.6, done: 22, buildings: [south.id] },
    { email: "faruk@example.test", name: "Faruk Ahmed", phone: "01712-100004", skills: ["Plumbing", "Water Supply"], status: "FREE", rating: 4.7, done: 16, buildings: [north.id, south.id] },
    { email: "masud@example.test", name: "Masud Rana", phone: "01712-100005", skills: ["Carpentry", "Painting & Wall"], status: "BUSY", rating: 4.5, done: 11, buildings: [north.id] },
    { email: "rubel@example.test", name: "Rubel Islam", phone: "01712-100006", skills: ["Electrical", "Lift & Common Area"], status: "FREE", rating: 4.4, done: 9, buildings: [south.id] },
    { email: "sohel@example.test", name: "Sohel Mahmud", phone: "01712-100007", skills: ["AC & Appliance", "Water Supply"], status: "OFF_DUTY", rating: 4.6, done: 13, buildings: [north.id] },
    { email: "jamal@example.test", name: "Jamal Uddin", phone: "01712-100008", skills: ["Pest & Cleaning", "Painting & Wall"], status: "FREE", rating: 4.3, done: 8, buildings: [north.id, south.id] },
    { email: "imon@example.test", name: "Imon Kabir", phone: "01712-100009", skills: ["Internet & Security", "Electrical"], status: "BUSY", rating: 4.8, done: 12, buildings: [south.id] },
    { email: "nazmul@example.test", name: "Nazmul Haque", phone: "01712-100010", skills: ["Plumbing", "Carpentry", "Gas"], status: "FREE", rating: 4.5, done: 10, buildings: [north.id, south.id] },
  ];

  const techUsers = [];
  const techProfiles = [];
  for (const t of techSeeds) {
    const user = await prisma.user.upsert({
      where: { email: t.email },
      update: {},
      create: {
        organizationId: org.id,
        buildingId: t.buildings[0],
        name: t.name,
        email: t.email,
        phone: t.phone,
        passwordHash,
        role: "TECHNICIAN",
        status: "APPROVED",
      },
    });
    const profile = await prisma.technicianProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        skills: t.skills,
        availability: t.status,
        ratingAvg: t.rating,
        completedJobs: t.done,
        buildingExpIds: t.buildings,
        isOnCall: Boolean(t.onCall),
      },
    });
    techUsers.push(user);
    techProfiles.push(profile);
  }

  // 6. 30 Residents (first = demo login nadia@example.test; last 2 = PENDING)
  const residentNames = [
    "Nadia Rahman", "Tanvir Ahmed", "Farhana Islam", "Mahfuz Chowdhury", "Samira Akter",
    "Rakibul Hasan", "Nusrat Jahan", "Imran Hossain", "Maliha Tabassum", "Arifuzzaman Khan",
    "Sadia Afrin", "Shafiqul Islam", "Tasnim Sultana", "Ashikur Rahman", "Lamia Karim",
    "Hasibul Haque", "Mitu Begum", "Zahin Morshed", "Faria Nawar", "Kawsar Mahmud",
    "Raisa Siddique", "Tarek Aziz", "Jannatul Ferdous", "Mehedi Hasan", "Anika Tabassum",
    "Shahriar Kabir", "Rupa Khatun", "Sabbir Ahmed", "Ishrat Jahan", "Saiful Islam",
  ];

  const residents = [];
  for (let i = 0; i < 30; i++) {
    const email = i === 0 ? "nadia@example.test" : `resident${i + 1}@example.test`;
    const flat = allFlats[i];
    const isPending = i >= 28;
    const u = await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        organizationId: org.id,
        buildingId: flat.buildingId,
        name: residentNames[i],
        email,
        phone: `01811-${String(100000 + i * 111).slice(0, 6)}`,
        passwordHash,
        role: "RESIDENT",
        status: isPending ? "PENDING" : "APPROVED",
        unitLabel: flat.unitNumber,
      },
    });
    residents.push(u);

    const existingOcc = await prisma.occupancy.findFirst({ where: { userId: u.id, flatId: flat.id } });
    if (!existingOcc && !isPending) {
      await prisma.occupancy.create({
        data: { buildingId: flat.buildingId, flatId: flat.id, userId: u.id, isActive: true },
      });
    }
  }

  // 7. Invoices
  await prisma.invoice.upsert({
    where: { invoiceNo: "INV-301" },
    update: {},
    create: {
      invoiceNo: "INV-301",
      organizationId: org.id,
      planId: business.id,
      planName: business.name,
      amountBdt: business.priceBdt,
      period: "Dec 2026",
      status: "PAID",
      paidAt: new Date("2026-12-03T10:00:00Z"),
    },
  });
  const greenOrg = await prisma.organization.findUnique({ where: { code: "ORG-002" } });
  if (greenOrg) {
    await prisma.invoice.upsert({
      where: { invoiceNo: "INV-302" },
      update: {},
      create: {
        invoiceNo: "INV-302",
        organizationId: greenOrg.id,
        planId: starter.id,
        planName: starter.name,
        amountBdt: starter.priceBdt,
        period: "Dec 2026",
        status: "PENDING",
      },
    });
  }

  // 8. 62 Tickets (Oct 19 + Nov 21 + Dec 22, 2026) — exact Plan p.7 breakdown
  const existingTickets = await prisma.ticket.count();
  if (existingTickets === 0) {
    const categoryPool: { category: string; titles: string[]; priority: Exclude<TicketPriority, "PENDING_AI_TRIAGE"> }[] = [
      ...Array(16).fill({ category: "Plumbing", titles: ["Bathroom sink leaking", "Kitchen drain blocked", "Flush tank overflowing", "Pipe joint dripping"], priority: "HIGH" }),
      ...Array(14).fill({ category: "Electrical", titles: ["Switchboard sparking", "Ceiling fan regulator dead", "Corridor LED flickering", "Socket power lost"], priority: "HIGH" }),
      ...Array(8).fill({ category: "Carpentry", titles: ["Main door lock jammed", "Balcony window hinge loose", "Cabinet shutter misaligned"], priority: "MEDIUM" }),
      ...Array(6).fill({ category: "AC & Appliance", titles: ["AC not cooling", "Geyser thermostat issue", "AC indoor unit water drip"], priority: "MEDIUM" }),
      ...Array(5).fill({ category: "Water Supply", titles: ["Low water pressure", "Overhead tank float valve stuck", "Pump noisy on startup"], priority: "HIGH" }),
      ...Array(4).fill({ category: "Painting & Wall", titles: ["Bedroom wall dampness", "Ceiling paint peeling", "Hairline plaster crack"], priority: "LOW" }),
      ...Array(4).fill({ category: "Lift & Common Area", titles: ["Lift button panel unresponsive", "Stairwell light out", "Main gate closer loose"], priority: "HIGH" }),
      ...Array(3).fill({ category: "Pest & Cleaning", titles: ["Ant trail in kitchen", "Garbage chute odor", "Cockroach spray needed"], priority: "LOW" }),
      { category: "Gas", titles: ["Gas riser line faint smell"], priority: "URGENT" },
      { category: "Internet & Security", titles: ["Intercom audio distortion"], priority: "MEDIUM" },
    ];

    // Exact status counts: Closed 50, In Progress 4, Assigned 3, Waiting 2, Submitted 2, Reopened 1
    const statuses: TicketStatus[] = [
      ...Array(50).fill("CLOSED"),
      ...Array(4).fill("IN_PROGRESS"),
      ...Array(3).fill("ASSIGNED"),
      "WAITING_FOR_PARTS",
      "WAITING_FOR_PAYMENT_APPROVAL",
      "SUBMITTED",
      "SUBMITTED",
      "REOPENED",
    ];

    const slots = ["Morning (9 AM – 12 PM)", "Afternoon (12 PM – 4 PM)", "Evening (4 PM – 8 PM)", "Anytime"];

    for (let i = 0; i < 62; i++) {
      const month = i < 19 ? 10 : i < 40 ? 11 : 12;
      const day = Math.min(28, ((i * 7) % 27) + 1);
      const createdAt = new Date(`2026-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T0${(i % 8) + 1}:15:00Z`);
      const spec = categoryPool[i];
      const status = statuses[i];
      const resident = residents[i % 28];
      const flat = allFlats[i % 28];
      const techIdx = i % techUsers.length;
      const assignTech = !["SUBMITTED"].includes(status);
      const priority: TicketPriority = status === "SUBMITTED" ? "PENDING_AI_TRIAGE" : spec.priority;
      const sla = SLA_HOURS[spec.priority];
      const code = `SR-${1001 + i}`;
      const isClosed = status === "CLOSED";
      const progress = isClosed ? 100 : status === "IN_PROGRESS" ? 55 : status.startsWith("WAITING") ? 60 : status === "ASSIGNED" ? 25 : status === "REOPENED" ? 35 : 0;

      const created = await prisma.ticket.create({
        data: {
          code,
          buildingId: flat.buildingId,
          flatId: flat.id,
          unitLabel: flat.unitNumber,
          residentId: resident.id,
          assignedTechId: assignTech ? techUsers[techIdx].id : null,
          title: spec.titles[i % spec.titles.length],
          description: `Reported in unit ${flat.unitNumber}: ${spec.titles[i % spec.titles.length].toLowerCase()}. Please inspect during preferred visit slot.`,
          category: spec.category,
          priority,
          status,
          preferredSlot: slots[i % slots.length],
          entryPermission: i % 4 !== 0,
          progress,
          safetyFlag: spec.priority === "URGENT" || (spec.category === "Electrical" && i % 5 === 0),
          aiCategory: status === "SUBMITTED" ? null : spec.category,
          aiPriority: status === "SUBMITTED" ? null : spec.priority,
          aiSummary: status === "SUBMITTED" ? null : `Auto-classified as ${spec.category} (${spec.priority}).`,
          aiConfidence: status === "SUBMITTED" ? null : 82 + (i % 15),
          slaResponseDueAt: addHours(createdAt, sla.response),
          slaResolveDueAt: addHours(createdAt, sla.resolve),
          firstResponseAt: status === "SUBMITTED" ? null : addHours(createdAt, sla.response * 0.6),
          resolvedAt: isClosed ? addHours(createdAt, sla.resolve * (i % 9 === 0 ? 1.3 : 0.7)) : null,
          closedAt: isClosed ? addHours(createdAt, sla.resolve * 0.85 + 6) : null,
          rating: isClosed ? (i % 5 === 0 ? 4 : 5) : null,
          reopenReason: status === "REOPENED" ? "Minor seepage returned after rain." : null,
          createdAt,
          updates: {
            create: [
              {
                authorId: resident.id,
                authorName: resident.name,
                authorRole: "RESIDENT",
                text: "Issue reported via SiteResolve portal.",
                createdAt,
              },
              ...(assignTech
                ? [
                    {
                      authorId: coordinator.id,
                      authorName: coordinator.name,
                      authorRole: "COORDINATOR" as const,
                      text: `Assigned to ${techUsers[techIdx].name}.`,
                      isInternal: true,
                      createdAt: addHours(createdAt, 1),
                    },
                  ]
                : []),
            ],
          },
        },
      });

      if (assignTech) {
        await prisma.assignment.create({
          data: {
            ticketId: created.id,
            techProfileId: techProfiles[techIdx].id,
            assignedById: coordinator.id,
            score: 80 + (i % 18),
            acceptedAt: isClosed || status === "IN_PROGRESS" ? addHours(createdAt, 1.2) : null,
          },
        });
      }
    }
  }

  // 9. Sample Purchase Memos
  const firstActiveTicket = await prisma.ticket.findFirst({ where: { code: "SR-1001" } });
  const waitingTicket = await prisma.ticket.findFirst({ where: { status: "WAITING_FOR_PAYMENT_APPROVAL" } });
  if (firstActiveTicket) {
    await prisma.purchaseRequest.upsert({
      where: { code: "PR-201" },
      update: {},
      create: {
        code: "PR-201",
        ticketId: firstActiveTicket.id,
        requestedById: techUsers[0].id,
        status: "PAID",
        payer: "OWNER",
        laborBdt: 500,
        memoRef: "MEMO-4412",
        receiptRef: "RCPT-8821",
        isPaid: true,
        paidAt: new Date("2026-10-08T12:00:00Z"),
        items: {
          create: [
            { name: "Brass P-Trap Gasket Set", qty: 1, unitPriceBdt: 650 },
            { name: "PTFE Seal Tape", qty: 2, unitPriceBdt: 80 },
          ],
        },
      },
    });
  }
  if (waitingTicket) {
    await prisma.purchaseRequest.upsert({
      where: { code: "PR-202" },
      update: {},
      create: {
        code: "PR-202",
        ticketId: waitingTicket.id,
        requestedById: techUsers[1].id,
        status: "SUBMITTED",
        payer: "TENANT",
        laborBdt: 400,
        memoRef: "MEMO-4520",
        items: {
          create: [{ name: "Circuit Breaker 32A", qty: 1, unitPriceBdt: 1150 }],
        },
      },
    });
  }

  // 10. Notices, Inventory, Vendors & Maintenance Schedules
  if ((await prisma.notice.count()) === 0) {
    await prisma.notice.create({
      data: {
        buildingId: north.id,
        authorId: manager.id,
        title: "Overhead water tank cleaning",
        body: "Water supply in North Tower will pause briefly on Friday from 9:00 AM to 11:30 AM for routine maintenance.",
        channel: "BOTH",
        targets: ["All residents"],
      },
    });
  }

  if ((await prisma.inventoryItem.count()) === 0) {
    await prisma.inventoryItem.createMany({
      data: [
        { buildingId: north.id, name: "LED Bulb 12W", category: "Electrical", qtyInStock: 24, minQtyAlert: 6, unitCostBdt: 180 },
        { buildingId: north.id, name: "Angle Stop Valve", category: "Plumbing", qtyInStock: 10, minQtyAlert: 3, unitCostBdt: 420 },
        { buildingId: south.id, name: "Door Lock Cylinder 70mm", category: "Carpentry", qtyInStock: 4, minQtyAlert: 2, unitCostBdt: 1350 },
      ],
    });
  }

  if ((await prisma.vendor.count()) === 0) {
    await prisma.vendor.createMany({
      data: [
        { buildingId: north.id, companyName: "Dhaka Lift Services", specialty: "Lift", phone: "01799-111222", email: "support@dhakalift.example" },
        { buildingId: south.id, companyName: "PowerGen Care BD", specialty: "Generator", phone: "01788-333444", email: "service@powergencare.example" },
      ],
    });
  }

  if ((await prisma.maintenanceSchedule.count()) === 0) {
    await prisma.maintenanceSchedule.createMany({
      data: [
        { buildingId: north.id, title: "Quarterly Lift Safety Inspection", assetType: "Lift", intervalDays: 90, nextDueAt: new Date("2027-01-15T06:00:00Z") },
        { buildingId: north.id, title: "Overhead Water Tank Cleaning", assetType: "Water Tank", intervalDays: 120, nextDueAt: new Date("2027-01-03T03:00:00Z") },
        { buildingId: south.id, title: "Fire Extinguisher Pressure Check", assetType: "Fire Safety", intervalDays: 180, nextDueAt: new Date("2027-02-20T06:00:00Z") },
      ],
    });
  }

  if ((await prisma.auditLog.count()) === 0) {
    await prisma.auditLog.createMany({
      data: [
        { organizationId: org.id, buildingId: north.id, actorId: manager.id, actorName: manager.name, category: "SYSTEM", actionText: "Initial demo dataset seeded (2 buildings, 40 flats, 30 residents, 10 technicians, 62 tickets)." },
      ],
    });
  }

  console.log("SiteResolve seed complete:");
  console.log("  Buildings: 2 | Flats: 40 | Residents: 30 (2 Pending) | Techs: 10 | Tickets: 62");
  console.log("  Demo password:", demoPassword);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
