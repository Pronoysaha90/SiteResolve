import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import logoImg from "./assets/img/logo.png";
import { EmptyState, Modal, PriorityBadge, StatusBadge, SvgIcon } from "./components/Icons";
import type { IconName } from "./components/Icons";
import { Login } from "./components/Login";
import {
  BillingView,
  BuildingsView,
  NoticesView,
  OrganizationsView,
  PlansView,
  PurchasesView,
  ReportsView,
  ResidentsView,
  TechniciansView,
} from "./components/ManagementViews";
import { TicketDrawer } from "./components/TicketDrawer";
import {
  api,
  calcBudgetTotal,
  detectUrgentKeywords,
  getInitials,
  makeAudit,
  makeId,
  mutateState,
  nowStamp,
} from "./lib/api";
import type { PageKey, Role, Snapshot, StateChange, Ticket, WorkspaceState } from "./types";
import { CATEGORIES, PREFERRED_SLOTS, roleNames } from "./types";

type NavItem = { key: PageKey; label: string; icon: IconName };
type NavGroup = { label: string; items: NavItem[] };

const navigation: Record<Role, NavGroup[]> = {
  manager: [
    {
      label: "Operations",
      items: [
        { key: "dashboard", label: "Overview", icon: "overview" },
        { key: "tickets", label: "Maintenance requests", icon: "tickets" },
        { key: "residents", label: "Residents & approvals", icon: "users" },
        { key: "buildings", label: "Buildings & units", icon: "building" },
        { key: "purchases", label: "Cost approvals", icon: "wallet" },
      ],
    },
    {
      label: "Communication",
      items: [
        { key: "alerts", label: "Announcements & SMS", icon: "bell" },
        { key: "history", label: "History & reports", icon: "history" },
      ],
    },
  ],
  coordinator: [
    {
      label: "Service Hub",
      items: [
        { key: "dashboard", label: "Service overview", icon: "overview" },
        { key: "tickets", label: "Dispatch & queue", icon: "tickets" },
        { key: "technicians", label: "Technician board", icon: "users" },
        { key: "verification", label: "Quality verification", icon: "check" },
        { key: "purchases", label: "Budget review", icon: "wallet" },
        { key: "schedule", label: "Team schedule", icon: "calendar" },
      ],
    },
    {
      label: "Records",
      items: [
        { key: "alerts", label: "Notifications", icon: "bell" },
        { key: "history", label: "History & reports", icon: "history" },
      ],
    },
  ],
  technician: [
    {
      label: "My work",
      items: [
        { key: "dashboard", label: "My overview", icon: "overview" },
        { key: "tickets", label: "My assignments", icon: "tickets" },
        { key: "schedule", label: "My schedule", icon: "calendar" },
        { key: "purchases", label: "Purchase memos", icon: "wallet" },
      ],
    },
    {
      label: "Account",
      items: [
        { key: "alerts", label: "Notifications", icon: "bell" },
        { key: "history", label: "Work history", icon: "history" },
        { key: "profile", label: "My profile", icon: "users" },
      ],
    },
  ],
  resident: [
    {
      label: "My home",
      items: [
        { key: "dashboard", label: "Home overview", icon: "overview" },
        { key: "tickets", label: "My requests", icon: "tickets" },
        { key: "technicians", label: "Specialists", icon: "users" },
        { key: "purchases", label: "Approvals & costs", icon: "wallet" },
      ],
    },
    {
      label: "Account",
      items: [
        { key: "alerts", label: "Announcements", icon: "bell" },
        { key: "history", label: "Service history", icon: "history" },
        { key: "profile", label: "My profile", icon: "users" },
      ],
    },
  ],
  super: [
    {
      label: "Platform",
      items: [
        { key: "dashboard", label: "Platform overview", icon: "overview" },
        { key: "organizations", label: "Organizations", icon: "building" },
        { key: "buildings", label: "Buildings & units", icon: "layers" },
        { key: "plans", label: "Subscription plans", icon: "layers" },
        { key: "billing", label: "Billing & invoices", icon: "wallet" },
        { key: "history", label: "History & audit", icon: "history" },
      ],
    },
    {
      label: "Account",
      items: [{ key: "alerts", label: "Notifications", icon: "bell" }],
    },
  ],
};

const emptyState: WorkspaceState = {
  tickets: [], residents: [], techs: [], budgets: [], notices: [], buildings: [],
  orgs: [], plans: [], invoices: [], platformNotices: [], audit: [],
};

function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [checking, setChecking] = useState(window.location.pathname === "/portal");
  const [connectionError, setConnectionError] = useState("");
  const [page, setPage] = useState<PageKey>("dashboard");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newRequestOpen, setNewRequestOpen] = useState(false);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [purchaseTicketId, setPurchaseTicketId] = useState<string | undefined>(undefined);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftFile, setDraftFile] = useState("");
  const [toast, setToast] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refresh = useCallback(async () => {
    try {
      const state = await api<Snapshot>("state");
      setSnapshot(state);
      setConnectionError("");
    } catch (caught) {
      setConnectionError(caught instanceof Error ? caught.message : "Unable to connect");
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (window.location.pathname !== "/portal") return;
    let active = true;
    api<Snapshot>("state")
      .then((state) => {
        if (active) {
          setSnapshot(state);
          setConnectionError("");
        }
      })
      .catch((caught: unknown) => {
        if (active) setConnectionError(caught instanceof Error ? caught.message : "Unable to connect");
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/") return;
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const applyChanges = useCallback(
    async (changes: StateChange[], message: string) => {
      if (!snapshot) return;
      try {
        const next = await mutateState(snapshot, changes);
        setSnapshot(next);
        showToast(message);
      } catch (caught) {
        showToast(caught instanceof Error ? `Not saved: ${caught.message}` : "Update failed");
        await refresh();
      }
    },
    [snapshot, refresh, showToast],
  );

  const data = snapshot?.state ?? emptyState;
  const user = snapshot?.user;
  const role: Role = user?.role ?? "resident";

  const scopedTickets = useMemo(() => {
    if (!user) return [];
    if (role === "resident") return data.tickets.filter((t) => t.resident === user.profile);
    if (role === "technician") return data.tickets.filter((t) => t.tech === user.profile);
    return data.tickets;
  }, [data.tickets, role, user]);

  const filteredTickets = useMemo(
    () =>
      scopedTickets.filter((ticket) => {
        if (statusFilter !== "All" && ticket.status !== statusFilter) return false;
        if (!search.trim()) return true;
        return `${ticket.id} ${ticket.title} ${ticket.unit} ${ticket.status} ${ticket.category} ${ticket.priority}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      }),
    [scopedTickets, statusFilter, search],
  );

  const activeTicket = useMemo(
    () => data.tickets.find((t) => t.id === activeTicketId) ?? null,
    [data.tickets, activeTicketId],
  );

  const safetyHint = useMemo(() => detectUrgentKeywords(draftTitle, draftDesc), [draftTitle, draftDesc]);

  async function signOut() {
    try {
      await api("logout", "POST", {});
      setSnapshot(null);
      setPage("dashboard");
      setActiveTicketId(null);
      window.history.replaceState(null, "", "/");
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : "Unable to sign out");
    }
  }

  if (checking) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f6f2ec] text-center">
        <div>
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-[#e9dfd8] border-t-wine" />
          <h1 className="text-lg font-bold text-ink">Loading workspace…</h1>
          <p className="mt-1 text-sm text-muted">Connecting to your SiteResolve account.</p>
        </div>
      </div>
    );
  }

  if (!snapshot || !user) {
    return (
      <>
        <Login
          onLogin={(next) => {
            window.history.replaceState(null, "", "/portal");
            setSnapshot(next);
            setConnectionError("");
          }}
        />
        {connectionError && !connectionError.includes("Sign in required") && (
          <p className="fixed bottom-3 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#30211f] px-4 py-3 text-xs font-medium text-white shadow-lg">
            {connectionError}
          </p>
        )}
      </>
    );
  }

  const nav = navigation[role];
  const activeLabel = nav.flatMap((group) => group.items).find((item) => item.key === page)?.label ?? (page === "settings" ? "Settings" : "Overview");
  const openCount = scopedTickets.filter((t) => !["Closed", "Rejected"].includes(t.status)).length;
  const closedCount = scopedTickets.filter((t) => t.status === "Closed").length;
  const pendingResidents = data.residents.filter((r) => r.status === "Pending").length;
  const pendingBudgets = data.budgets.filter((b) => !b.paid && !["Declined", "Rejected"].includes(b.status)).length;
  const paidTotal = data.budgets
    .filter((b) => b.paid)
    .reduce((sum, b) => sum + calcBudgetTotal(b.items, b.labor), 0);
  const hasUnread = data.notices.some((notice) => !notice.read.includes(user.profile));

  function navigate(to: string) {
    setPage(to as PageKey);
    setMobileOpen(false);
    setSearch("");
    setStatusFilter("All");
  }

  async function createRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!snapshot || !user) return;
    const form = new FormData(event.currentTarget);
    const resident =
      role === "resident"
        ? data.residents.find((item) => item.id === user.profile)
        : data.residents.find((item) => item.id === String(form.get("resident")));
    const buildingId = String(form.get("buildingId") ?? resident?.buildingId ?? data.buildings[0]?.id ?? "");
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const safety = detectUrgentKeywords(title, description);

    // IMPORTANT: Customer / Resident NEVER sets priority manually.
    // Priority defaults to "Pending AI triage" until AI Agent or Staff triages it.
    const request: Ticket = {
      id: `SR-${Date.now().toString(36).slice(-4).toUpperCase()}${Math.floor(10 + Math.random() * 89)}`,
      buildingId,
      title,
      description,
      resident: resident?.id ?? (role === "resident" ? user.profile : ""),
      unit: resident?.unit ?? (String(form.get("unit") ?? "").trim() || "Common area"),
      category: String(form.get("category") ?? "General"),
      priority: "Pending AI triage",
      status: "Submitted",
      tech: "",
      preferred: String(form.get("preferred") ?? PREFERRED_SLOTS[0]),
      entryPermission: Boolean(form.get("entryPermission")),
      progress: 0,
      createdAt: nowStamp(),
      safetyFlag: safety.isUrgent,
      updates: [
        {
          at: nowStamp(),
          by: user.name,
          role,
          text: safety.isUrgent
            ? `Request submitted (keyword safety alert: "${safety.matched}"). Awaiting immediate review.`
            : "Request submitted. Awaiting AI triage & manager review.",
        },
      ],
      files: draftFile ? [{ id: makeId("MED"), name: draftFile, kind: "issue" }] : [],
    };

    await applyChanges(
      [
        { collection: "tickets", id: request.id, value: request },
        makeAudit(user.name, `Created ticket ${request.id}: ${request.title}`, "ticket"),
      ],
      safety.isUrgent ? "Urgent safety keyword flagged — ticket submitted!" : "Request submitted.",
    );
    setNewRequestOpen(false);
    setDraftTitle("");
    setDraftDesc("");
    setDraftFile("");
    setPage("tickets");
    setActiveTicketId(request.id);
  }

  async function deleteTicket(ticket: Ticket) {
    await applyChanges(
      [
        { collection: "tickets", id: ticket.id, op: "delete" },
        makeAudit(user!.name, `Deleted ticket ${ticket.id}`, "ticket"),
      ],
      "Ticket deleted.",
    );
    setActiveTicketId(null);
  }

  return (
    <div className="min-h-screen bg-[#f6f2ec] text-ink">
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] md:hidden"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}

      {/* SIDEBAR — bigger logo, NO "PLATFORM ADMINISTRATION" subtitle, bold eye-catching tabs */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(288px,86vw)] flex-col overflow-hidden bg-gradient-to-b from-[#7f0d15] via-[#680810] to-[#3f0409] px-4 pb-4 pt-6 text-white shadow-[8px_0_32px_rgba(45,4,8,0.22)] transition-transform duration-200 md:w-[270px] md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Clean Big Logo Only */}
        <div className="mb-6 flex items-center justify-between border-b border-white/15 px-1 pb-5">
          <img
            alt="SiteResolve"
            className="h-12 w-auto max-w-[215px] object-contain md:h-[52px]"
            src={logoImg}
          />
          <button
            aria-label="Close menu"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/20 text-cream hover:bg-white/10 md:hidden"
            onClick={() => setMobileOpen(false)}
            type="button"
          >
            <SvgIcon name="close" className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="sidebar-scroll min-h-0 flex-1 space-y-5 overflow-y-auto pr-0.5">
          {nav.map((group) => (
            <div key={group.label}>
              <div className="mb-2.5 px-3 text-[11px] font-bold uppercase tracking-[0.13em] text-[#f5cabd]/80">
                {group.label}
              </div>
              <div className="space-y-1.5">
                {group.items.map((item) => {
                  const active = page === item.key;
                  const badge =
                    item.key === "tickets" && openCount > 0
                      ? openCount
                      : item.key === "residents" && pendingResidents > 0
                        ? pendingResidents
                        : item.key === "alerts" && hasUnread
                          ? "!"
                          : null;
                  return (
                    <button
                      className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] leading-snug tracking-[0.01em] transition-all duration-150 ${
                        active
                          ? "bg-cream font-bold text-wine shadow-[0_8px_22px_rgba(25,2,5,0.28)]"
                          : "font-semibold text-[#fcebe6]/92 hover:translate-x-0.5 hover:bg-white/[0.12] hover:text-white"
                      }`}
                      key={item.key}
                      onClick={() => navigate(item.key)}
                      type="button"
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-1 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-wine"
                        />
                      )}
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${
                          active
                            ? "bg-wine/12 text-wine"
                            : "bg-white/[0.08] text-[#ffe0d4] group-hover:bg-white/[0.16] group-hover:text-white"
                        }`}
                      >
                        <SvgIcon name={item.icon} className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {badge !== null && (
                        <span
                          className={`grid min-w-[22px] shrink-0 place-items-center rounded-full px-1.5 py-0.5 text-[11px] font-extrabold ${
                            active ? "bg-wine text-white" : "bg-cream/20 text-cream"
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom User Card */}
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.09] p-2.5 backdrop-blur-sm">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-cream text-[12px] font-extrabold text-wine">
              {getInitials(user.name)}
            </span>
            <div className="min-w-0">
              <strong className="block truncate text-[12.5px] font-bold text-white">{user.name}</strong>
              <small className="block truncate text-[11px] font-medium text-[#f2c9bc]">{roleNames[role]}</small>
            </div>
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              aria-label="Settings"
              className="grid h-8 w-8 place-items-center rounded-lg border border-white/15 text-cream transition hover:bg-white/15"
              onClick={() => navigate("settings")}
              title="Settings"
              type="button"
            >
              <SvgIcon name="settings" className="h-4 w-4" />
            </button>
            <button
              aria-label="Sign out"
              className="grid h-8 w-8 place-items-center rounded-lg border border-white/15 text-cream transition hover:bg-white/15"
              onClick={() => void signOut()}
              title="Sign out"
              type="button"
            >
              <SvgIcon name="logout" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="min-h-screen md:ml-[270px]">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur-md">
          <div className="flex min-h-[68px] items-center justify-between gap-3 px-4 py-2.5 md:px-[28px]">
            <div className="flex min-w-0 items-center gap-3">
              <button
                aria-label="Open navigation"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-[#faf7f3] text-wine hover:bg-cream md:hidden"
                onClick={() => setMobileOpen(true)}
                type="button"
              >
                <SvgIcon name="menu" className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="hidden items-center gap-1.5 text-[11px] font-semibold text-muted sm:flex">
                  <span>{user.organization}</span>
                  <span aria-hidden="true" className="text-[#c8bbb2]">/</span>
                  <span className="text-wine">{roleNames[role]}</span>
                </div>
                <div className="truncate text-[16px] font-extrabold tracking-tight text-ink">{activeLabel}</div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <label className="hidden h-10 w-[220px] items-center gap-2 rounded-xl border border-line bg-[#faf7f3] px-3 transition focus-within:border-wine/50 focus-within:bg-white focus-within:ring-3 focus-within:ring-wine/[0.08] md:flex lg:w-[270px]">
                <SvgIcon name="search" className="h-4 w-4 text-muted" />
                <input
                  aria-label="Search requests"
                  className="w-full min-w-0 bg-transparent text-[13px] font-medium text-ink placeholder:font-normal placeholder:text-muted"
                  onChange={(event) => {
                    setSearch(event.target.value);
                    if (page !== "tickets") setPage("tickets");
                  }}
                  placeholder="Search requests…"
                  ref={searchInputRef}
                  value={search}
                />
                <kbd className="rounded-md border border-[#e3d8cf] bg-white px-1.5 py-0.5 text-[10px] font-bold text-muted">/</kbd>
              </label>

              <button
                aria-label="Notifications"
                className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-white text-ink transition hover:border-wine/30 hover:bg-[#faf6f1] hover:text-wine"
                onClick={() => navigate("alerts")}
                type="button"
              >
                <SvgIcon name="bell" className="h-[18px] w-[18px]" />
                {hasUnread && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-wine ring-2 ring-white" />}
              </button>

              <span aria-hidden="true" className="hidden h-6 w-px bg-line sm:block" />

              <button
                className="flex items-center gap-2.5 rounded-xl border border-line bg-[#fcfaf8] py-1.5 pl-1.5 pr-3 text-left transition hover:border-wine/30 hover:bg-white"
                onClick={() => navigate("settings")}
                type="button"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-wine text-[11px] font-extrabold text-cream">
                  {getInitials(user.name)}
                </span>
                <span className="hidden min-w-0 sm:block">
                  <strong className="block max-w-[130px] truncate text-[12.5px] font-bold leading-tight text-ink">{user.name}</strong>
                  <span className="mt-0.5 inline-flex items-center rounded-md bg-cream px-1.5 py-[1px] text-[10px] font-bold text-wine">
                    {roleNames[role]}
                  </span>
                </span>
              </button>
            </div>
          </div>

          <div className="border-t border-[#f0e8e1] px-4 py-2 md:hidden">
            <label className="flex h-9 items-center gap-2 rounded-xl border border-line bg-[#faf7f3] px-3 focus-within:border-wine/50 focus-within:bg-white">
              <SvgIcon name="search" className="h-4 w-4 text-muted" />
              <input
                aria-label="Search requests"
                className="w-full min-w-0 bg-transparent text-[13px] placeholder:text-muted"
                onChange={(event) => {
                  setSearch(event.target.value);
                  if (page !== "tickets") setPage("tickets");
                }}
                placeholder="Search requests…"
                value={search}
              />
            </label>
          </div>
        </header>

        {/* Page Body */}
        <div className="mx-auto max-w-[1540px] px-4 pb-24 pt-5 md:px-[30px] md:pt-[26px]">
          {page === "dashboard" && (
            <>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3.5">
                <div>
                  <h1 className="text-[24px] font-extrabold leading-tight tracking-tight md:text-[28px]">
                    Good to see you, {user.name.split(" ")[0]}.
                  </h1>
                  <p className="mt-1 text-[13px] text-muted">
                    {role === "manager"
                      ? "Approve signups, triage incoming issues, and track building maintenance."
                      : role === "coordinator"
                        ? "Dispatch technicians using AI-ready scoring and verify completed work."
                        : role === "technician"
                          ? "Manage your assigned jobs, post progress updates, and submit memos."
                          : role === "resident"
                            ? "Submit issues, track repairs live, and confirm when resolved."
                            : "Manage property organizations, buildings, plans, and billing."}
                  </p>
                </div>
                {(role === "resident" || role === "manager" || role === "super") && (
                  <button
                    className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-dark"
                    onClick={() => setNewRequestOpen(true)}
                    type="button"
                  >
                    <SvgIcon name="plus" className="h-4 w-4" />
                    New Request
                  </button>
                )}
              </div>

              {/* KPI Strip */}
              <div className="mb-5 grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3.5">
                {(role === "super"
                  ? [
                      ["Organizations", String(data.orgs.length), `${data.orgs.filter((o) => o.status === "Active").length} active`, "building"],
                      ["Buildings", String(data.buildings.length), "Across platform", "layers"],
                      ["Open tickets", String(openCount), "Currently active", "tickets"],
                      ["Monthly plans", String(data.plans.length), "Configured tiers", "wallet"],
                    ]
                  : [
                      ["Open requests", String(openCount), "Currently active", "tickets"],
                      ["Closed repairs", String(closedCount), "Confirmed & closed", "check"],
                      ["Pending memos", String(pendingBudgets), "Awaiting approval", "clock"],
                      ["Paid expenses", `৳${paidTotal.toLocaleString("en-BD")}`, "Recorded paid only", "wallet"],
                    ] as [string, string, string, IconName][]
                ).map(([label, value, note, icon]) => (
                  <div className="rounded-2xl border border-line bg-white p-4 shadow-[0_3px_16px_rgba(56,23,17,0.04)]" key={label}>
                    <div className="flex items-center justify-between gap-2 text-[12px] font-semibold text-muted">
                      <span>{label}</span>
                      <span className="grid h-8 w-8 place-items-center rounded-xl bg-cream text-wine">
                        <SvgIcon name={icon as IconName} className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="my-2 text-[24px] font-extrabold tracking-tight text-wine md:text-[28px]">{value}</div>
                    <small className="text-[11px] font-medium text-muted">{note}</small>
                  </div>
                ))}
              </div>

              {/* Pending Approval Alert Banner for Manager */}
              {role === "manager" && pendingResidents > 0 && (
                <button
                  className="mb-5 flex w-full items-center justify-between gap-3 rounded-2xl border border-[#efd9c0] bg-cream/80 px-5 py-3.5 text-left transition hover:bg-cream"
                  onClick={() => navigate("residents")}
                  type="button"
                >
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-wine text-white">
                      <SvgIcon name="userPlus" className="h-4 w-4" />
                    </span>
                    <div>
                      <strong className="block text-[13.5px] font-extrabold text-wine">
                        {pendingResidents} resident signup{pendingResidents === 1 ? "" : "s"} awaiting approval
                      </strong>
                      <small className="text-xs text-[#75524d]">Review ID and rental agreement before activating login.</small>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-xl bg-wine px-3 py-1.5 text-xs font-bold text-white">Review</span>
                </button>
              )}

              <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
                <section className="rounded-2xl border border-line bg-white p-4 shadow-[0_3px_16px_rgba(56,23,17,0.04)] md:p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-[16px] font-bold">Recent maintenance requests</h2>
                    <button className="inline-flex items-center gap-1 text-xs font-bold text-wine hover:underline" onClick={() => navigate("tickets")} type="button">
                      View all
                      <SvgIcon name="arrowRight" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <TicketTable items={scopedTickets.slice(0, 5)} onSelect={(id) => setActiveTicketId(id)} />
                </section>

                <section className="rounded-2xl border border-line bg-white p-4 shadow-[0_3px_16px_rgba(56,23,17,0.04)] md:p-5">
                  <h2 className="mb-3 text-[16px] font-bold">Action queue</h2>
                  {[
                    ["New submitted", scopedTickets.filter((t) => t.status === "Submitted").length, "tickets"],
                    ["Awaiting verification", scopedTickets.filter((t) => ["Completed", "Awaiting verification"].includes(t.status)).length, role === "coordinator" ? "verification" : "tickets"],
                    ["Purchase memos", pendingBudgets, "purchases"],
                    ...(role === "manager" ? [["Pending signups", pendingResidents, "residents"]] : [["Announcements", data.notices.length, "alerts"]]),
                  ].map(([label, count, target]) => (
                    <button
                      className="flex w-full items-center justify-between gap-3 border-t border-line py-3 text-left transition first:border-0 first:pt-1 hover:opacity-80"
                      key={String(label)}
                      onClick={() => navigate(String(target))}
                      type="button"
                    >
                      <span>
                        <b className="block text-[13.5px] font-bold text-ink">{label}</b>
                        <small className="text-muted">{count} item{count === 1 ? "" : "s"}</small>
                      </span>
                      <span className="rounded-lg border border-line bg-[#faf7f3] px-3 py-1.5 text-xs font-bold text-wine hover:bg-cream">
                        Open
                      </span>
                    </button>
                  ))}
                </section>
              </div>
            </>
          )}

          {page === "tickets" && (
            <>
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3.5">
                <div>
                  <h1 className="text-[25px] font-extrabold tracking-tight text-ink">
                    {role === "resident" ? "My Maintenance Requests" : role === "technician" ? "My Assignments" : "Maintenance Requests"}
                  </h1>
                  <p className="mt-1 text-[13px] text-muted">Click any ticket to inspect the full lifecycle, assign staff, post updates, or close.</p>
                </div>
                {(role === "resident" || role === "manager" || role === "super") && (
                  <button
                    className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-dark"
                    onClick={() => setNewRequestOpen(true)}
                    type="button"
                  >
                    <SvgIcon name="plus" className="h-4 w-4" />
                    New Request
                  </button>
                )}
              </div>

              <section className="rounded-2xl border border-line bg-white p-4 shadow-[0_3px_16px_rgba(56,23,17,0.04)] md:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {["All", "Submitted", "Triaged", "Assigned", "In progress", "Completed", "Verified", "Closed", "Reopened"].map((st) => (
                      <button
                        className={`rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold transition ${
                          statusFilter === st ? "bg-wine text-white" : "bg-[#f5efe8] text-muted hover:text-ink"
                        }`}
                        key={st}
                        onClick={() => setStatusFilter(st)}
                        type="button"
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <input
                    className="field max-w-[230px] py-2 text-xs"
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter tickets…"
                    value={search}
                  />
                </div>
                <TicketTable items={filteredTickets} onSelect={(id) => setActiveTicketId(id)} />
              </section>
            </>
          )}

          {page === "residents" && <ResidentsView onApply={applyChanges} snapshot={snapshot} />}
          {page === "buildings" && <BuildingsView onApply={applyChanges} onToast={showToast} snapshot={snapshot} />}
          {page === "technicians" && <TechniciansView onApply={applyChanges} snapshot={snapshot} />}
          {page === "purchases" && (
            <PurchasesView
              initialTicketId={purchaseTicketId}
              onApply={applyChanges}
              onClearInitialTicket={() => setPurchaseTicketId(undefined)}
              snapshot={snapshot}
            />
          )}
          {page === "organizations" && <OrganizationsView onApply={applyChanges} snapshot={snapshot} />}
          {page === "plans" && <PlansView onApply={applyChanges} snapshot={snapshot} />}
          {page === "billing" && <BillingView onApply={applyChanges} snapshot={snapshot} />}
          {page === "alerts" && <NoticesView onApply={applyChanges} snapshot={snapshot} />}
          {page === "history" && <ReportsView snapshot={snapshot} />}

          {page === "verification" && (
            <>
              <div className="mb-5">
                <h1 className="text-[25px] font-extrabold">Quality Verification</h1>
                <p className="mt-1 text-[13px] text-muted">Open any completed ticket to inspect photos and verify or request rework.</p>
              </div>
              <section className="rounded-2xl border border-line bg-white p-4 shadow-[0_3px_16px_rgba(56,23,17,0.04)] md:p-5">
                <TicketTable
                  items={data.tickets.filter((t) => ["Completed", "Awaiting verification"].includes(t.status))}
                  onSelect={(id) => setActiveTicketId(id)}
                />
              </section>
            </>
          )}

          {page === "schedule" && (
            <>
              <div className="mb-5">
                <h1 className="text-[25px] font-extrabold">Schedule &amp; Active Slots</h1>
                <p className="mt-1 text-[13px] text-muted">Upcoming jobs grouped by preferred resident time slot.</p>
              </div>
              <section className="rounded-2xl border border-line bg-white p-4 shadow-[0_3px_16px_rgba(56,23,17,0.04)] md:p-5">
                <TicketTable
                  items={scopedTickets.filter((t) => ["Assigned", "Accepted", "In progress", "Waiting for parts"].includes(t.status))}
                  onSelect={(id) => setActiveTicketId(id)}
                />
              </section>
            </>
          )}

          {page === "profile" && (
            <>
              <div className="mb-5"><h1 className="text-[25px] font-extrabold">My Profile</h1></div>
              <section className="max-w-[540px] rounded-2xl border border-line bg-white p-6 shadow-[0_3px_16px_rgba(56,23,17,0.04)]">
                <div className="flex items-center gap-3.5 border-b border-line pb-4">
                  <span className="grid h-14 w-14 place-items-center rounded-2xl bg-wine text-lg font-extrabold text-cream">
                    {getInitials(user.name)}
                  </span>
                  <div>
                    <h2 className="text-lg font-extrabold text-ink">{user.name}</h2>
                    <span className="rounded-full bg-cream px-2.5 py-0.5 text-[11px] font-bold text-wine">{roleNames[role]}</span>
                  </div>
                </div>
                <dl className="mt-4 grid gap-2.5 text-sm">
                  <div className="flex justify-between"><dt className="text-muted">Email</dt><dd className="font-semibold">{user.email}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Phone</dt><dd className="font-semibold">{user.phone || "—"}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Organization</dt><dd className="font-semibold">{user.organization}</dd></div>
                </dl>
              </section>
            </>
          )}

          {page === "settings" && (
            <>
              <div className="mb-5">
                <h1 className="text-[25px] font-extrabold">Settings</h1>
                <p className="mt-1 text-[13px] text-muted">Account info, security placeholder, and session controls.</p>
              </div>
              <section className="max-w-[580px] rounded-2xl border border-line bg-white p-6 shadow-[0_3px_16px_rgba(56,23,17,0.04)]">
                <h2 className="mb-4 text-[16px] font-bold">Signed-in Account</h2>
                <dl className="grid gap-2.5 text-sm">
                  <div className="flex justify-between"><dt className="text-muted">Name</dt><dd className="font-semibold">{user.name}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Email</dt><dd className="font-semibold">{user.email}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Role</dt><dd className="font-semibold">{roleNames[role]}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Organization</dt><dd className="font-semibold">{user.organization}</dd></div>
                </dl>
                <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">
                  <button
                    className="rounded-xl border border-line px-4 py-2 text-xs font-bold text-wine hover:bg-cream"
                    onClick={() => showToast("Password updates connect to Express /api/auth/password.")}
                    type="button"
                  >
                    Change password
                  </button>
                  <button
                    className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark"
                    onClick={() => void signOut()}
                    type="button"
                  >
                    <SvgIcon name="logout" className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              </section>
            </>
          )}
        </div>
      </main>

      {/* AI Assistant Ready Trigger */}
      <button
        aria-label="Open AI assistant"
        className="fixed bottom-4 right-4 z-30 inline-flex items-center gap-2 rounded-full bg-wine px-4 py-3 text-xs font-bold text-white shadow-[0_10px_28px_rgba(121,11,19,0.3)] transition hover:bg-dark md:bottom-6 md:right-6"
        onClick={() => setAssistantOpen(true)}
        type="button"
      >
        <SvgIcon name="sparkles" className="h-4 w-4" />
        <span className="hidden sm:inline">AI Assistant</span>
      </button>

      {/* NEW REQUEST MODAL — NO Priority selector for customers! AI Triage ready */}
      {newRequestOpen && (
        <Modal
          maxWidth="max-w-[660px]"
          onClose={() => {
            setNewRequestOpen(false);
            setDraftTitle("");
            setDraftDesc("");
            setDraftFile("");
          }}
          title="New Maintenance Request"
        >
          <form className="grid gap-3.5" onSubmit={(event) => void createRequest(event)}>
            <div className="flex items-center gap-2.5 rounded-xl border border-[#dfd7ff] bg-[#f7f5ff] px-3.5 py-2.5 text-xs font-medium text-[#4b2ea3]">
              <SvgIcon name="sparkles" className="h-4 w-4 shrink-0" />
              <span>
                Priority is <strong>automatically assessed by AI Triage</strong> (or reviewed by the Manager) after submission.
              </span>
            </div>

            {safetyHint.isUrgent && (
              <div className="flex items-center gap-2 rounded-xl border border-[#f2c9c4] bg-[#fdf1ef] px-3.5 py-2.5 text-xs font-bold text-wine">
                <SvgIcon name="alert" className="h-4 w-4 shrink-0" />
                Safety keyword detected (“{safetyHint.matched}”). This will be flagged for immediate attention!
              </div>
            )}

            <label className="grid gap-1 text-xs font-semibold text-ink">
              Issue Title
              <input
                className="field"
                name="title"
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="e.g., Kitchen sink pipe leaking"
                required
                value={draftTitle}
              />
            </label>

            <label className="grid gap-1 text-xs font-semibold text-ink">
              Description (English / বাংলা / Banglish)
              <textarea
                className="field min-h-[86px] resize-y"
                name="description"
                onChange={(e) => setDraftDesc(e.target.value)}
                placeholder="Describe what happened and exact location in the flat…"
                required
                value={draftDesc}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold text-ink">
                Building
                <select className="field bg-white" name="buildingId">
                  {data.buildings.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </label>

              {role !== "resident" ? (
                <label className="grid gap-1 text-xs font-semibold text-ink">
                  Resident / Flat
                  <select className="field bg-white" name="resident">
                    <option value="">Common area</option>
                    {data.residents.filter((r) => r.status === "Approved").map((r) => (
                      <option key={r.id} value={r.id}>{r.name} · {r.unit}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="grid gap-1 text-xs font-semibold text-ink">
                  Category Hint
                  <select className="field bg-white" name="category">
                    {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {role !== "resident" && (
                <label className="grid gap-1 text-xs font-semibold text-ink">
                  Category
                  <select className="field bg-white" name="category">
                    {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
              )}
              <label className={`grid gap-1 text-xs font-semibold text-ink ${role === "resident" ? "sm:col-span-2" : ""}`}>
                Preferred Visit Slot
                <select className="field bg-white" name="preferred">
                  {PREFERRED_SLOTS.map((slot) => <option key={slot}>{slot}</option>)}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
                <input className="h-4 w-4 accent-wine" defaultChecked name="entryPermission" type="checkbox" />
                Permission to enter if I&apos;m away
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-[#faf7f3] px-3 py-2 text-xs font-semibold text-ink hover:bg-cream">
                <SvgIcon name="upload" className="h-3.5 w-3.5 text-wine" />
                {draftFile || "Attach photo / video"}
                <input
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => setDraftFile(e.target.files?.[0]?.name ?? "")}
                  type="file"
                />
              </label>
            </div>

            <div className="mt-2 flex justify-end gap-2">
              <button
                className="rounded-xl border border-line px-4 py-2 text-xs font-bold text-ink hover:bg-[#f5efe8]"
                onClick={() => setNewRequestOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark"
                type="submit"
              >
                Submit Request
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* TICKET LIFECYCLE DRAWER */}
      {activeTicket && (
        <TicketDrawer
          onApply={applyChanges}
          onClose={() => setActiveTicketId(null)}
          onCreatePurchase={(ticketId) => {
            setActiveTicketId(null);
            setPurchaseTicketId(ticketId);
            setPage("purchases");
          }}
          onDelete={deleteTicket}
          snapshot={snapshot}
          ticket={activeTicket}
        />
      )}

      {/* AI ASSISTANT PLACEHOLDER MODAL (Ready for Udoy's Agent) */}
      {assistantOpen && (
        <Modal onClose={() => setAssistantOpen(false)} title="SiteResolve AI Assistant">
          <div className="space-y-3 text-[13.5px] leading-relaxed text-muted">
            <div className="flex items-center gap-2 rounded-xl bg-[#f7f5ff] p-3.5 text-[#4b2ea3]">
              <SvgIcon name="sparkles" className="h-5 w-5 shrink-0" />
              <strong className="text-xs font-bold">Ready for Backend / AI Agent integration</strong>
            </div>
            <p>
              This slot is prepared for the Bangla / Banglish AI assistant and triage service described in the project plan:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-[13px] text-ink">
              <li>Automatic category, priority &amp; safety flag detection on ticket submit</li>
              <li>Top-3 technician scoring explanation for the Service Hub</li>
              <li>Conversational ticket creation &amp; duplicate issue detection</li>
              <li>Safe preliminary guidance (never auto-assigning or approving payments)</li>
            </ul>
            <div className="flex justify-end pt-2">
              <button
                className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white"
                onClick={() => setAssistantOpen(false)}
                type="button"
              >
                Got it
              </button>
            </div>
          </div>
        </Modal>
      )}

      {toast && (
        <div
          className="fixed bottom-20 left-1/2 z-[80] max-w-[90vw] -translate-x-1/2 rounded-xl bg-[#2a1d1b] px-4 py-3 text-xs font-semibold text-white shadow-xl"
          role="status"
        >
          {toast}
          <button className="ml-3 font-bold text-cream" onClick={() => setToast("")} type="button">×</button>
        </div>
      )}
    </div>
  );
}

function TicketTable({ items, onSelect }: { items: Ticket[]; onSelect: (id: string) => void }) {
  if (!items.length) return <EmptyState message="No tickets match your filter." />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead className="hidden bg-[#faf6f1] text-[10.5px] font-bold uppercase tracking-wider text-muted md:table-header-group">
          <tr>
            {["Request", "Unit", "Priority", "Status", "Progress"].map((label) => (
              <th className="px-3 py-3 font-bold first:rounded-l-lg last:rounded-r-lg" key={label}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="block md:table-row-group">
          {items.map((ticket) => (
            <tr
              className="my-2 block cursor-pointer rounded-xl border border-line p-3 transition hover:bg-[#fcf8f3] md:table-row md:border-x-0 md:border-b md:border-t-0 md:border-[#f0e7e1] md:p-0 last:md:border-0"
              key={ticket.id}
              onClick={() => onSelect(ticket.id)}
            >
              <td className="block border-b border-[#f0e7e1] py-2 md:table-cell md:border-0 md:px-3 md:py-3.5">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-ink">{ticket.title}</span>
                  {ticket.safetyFlag && <SvgIcon name="alert" className="h-3.5 w-3.5 text-wine" />}
                </div>
                <small className="mt-0.5 block text-[11px] text-muted">
                  <span className="font-mono font-bold text-wine">{ticket.id}</span> · {ticket.category}
                </small>
              </td>
              <td className="flex justify-between gap-2 py-1.5 text-right font-semibold md:table-cell md:px-3 md:py-3.5 md:text-left">
                <span className="text-[10.5px] text-muted md:hidden">Unit</span>
                {ticket.unit}
              </td>
              <td className="flex justify-between gap-2 py-1.5 md:table-cell md:px-3 md:py-3.5">
                <span className="text-[10.5px] text-muted md:hidden">Priority</span>
                <PriorityBadge value={ticket.priority} />
              </td>
              <td className="flex justify-between gap-2 py-1.5 md:table-cell md:px-3 md:py-3.5">
                <span className="text-[10.5px] text-muted md:hidden">Status</span>
                <StatusBadge value={ticket.status} />
              </td>
              <td className="flex items-center justify-between gap-2 py-1.5 text-right md:table-cell md:px-3 md:py-3.5 md:text-left">
                <span className="text-[10.5px] text-muted md:hidden">Progress</span>
                <div className="flex min-w-24 items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#efe5dc]">
                    <span className="block h-full rounded-full bg-wine" style={{ width: `${ticket.progress}%` }} />
                  </div>
                  <small className="font-bold text-muted">{ticket.progress}%</small>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default App;
