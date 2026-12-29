import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import logoImg from "./assets/img/logo.png";
import { AnalyticsView } from "./components/AnalyticsView";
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
import { Avatar, MediaGallery, MultiMediaPicker } from "./components/MediaWidgets";
import { TicketDrawer } from "./components/TicketDrawer";
import {
  api,
  calcBudgetTotal,
  detectUrgentKeywords,
  fileToAvatarDataUrl,
  makeAudit,
  mutateState,
  nowStamp,
} from "./lib/api";
import type { MediaAttachment, Notice, PageKey, Role, Snapshot, StateChange, Ticket, WorkspaceState } from "./types";
import { CATEGORIES, PREFERRED_SLOTS, roleNames } from "./types";

type NavItem = { key: PageKey; label: string; icon: IconName };
type NavGroup = { label: string; items: NavItem[] };

const navigation: Record<Role, NavGroup[]> = {
  manager: [
    {
      label: "Operations",
      items: [
        { key: "dashboard", label: "Overview", icon: "overview" },
        { key: "tickets", label: "Requests", icon: "tickets" },
        { key: "residents", label: "Residents", icon: "users" },
        { key: "buildings", label: "Buildings", icon: "building" },
        { key: "purchases", label: "Expenses", icon: "wallet" },
        { key: "analytics", label: "Analytics", icon: "layers" },
      ],
    },
    {
      label: "Account",
      items: [
        { key: "alerts", label: "Notices", icon: "bell" },
        { key: "history", label: "History", icon: "history" },
        { key: "profile", label: "My Profile", icon: "users" },
      ],
    },
  ],
  coordinator: [
    {
      label: "Service Hub",
      items: [
        { key: "dashboard", label: "Overview", icon: "overview" },
        { key: "tickets", label: "Dispatch", icon: "tickets" },
        { key: "technicians", label: "Team Board", icon: "users" },
        { key: "verification", label: "Verification", icon: "check" },
        { key: "purchases", label: "Budgets", icon: "wallet" },
        { key: "schedule", label: "Schedule", icon: "calendar" },
        { key: "analytics", label: "Analytics", icon: "layers" },
      ],
    },
    {
      label: "Account",
      items: [
        { key: "alerts", label: "Notices", icon: "bell" },
        { key: "history", label: "History", icon: "history" },
        { key: "profile", label: "My Profile", icon: "users" },
      ],
    },
  ],
  technician: [
    {
      label: "My Work",
      items: [
        { key: "dashboard", label: "Overview", icon: "overview" },
        { key: "tickets", label: "Assignments", icon: "tickets" },
        { key: "schedule", label: "Schedule", icon: "calendar" },
        { key: "purchases", label: "Memos", icon: "wallet" },
        { key: "analytics", label: "Analytics", icon: "layers" },
      ],
    },
    {
      label: "Account",
      items: [
        { key: "alerts", label: "Notices", icon: "bell" },
        { key: "history", label: "History", icon: "history" },
        { key: "profile", label: "My Profile", icon: "users" },
      ],
    },
  ],
  resident: [
    {
      label: "My Home",
      items: [
        { key: "dashboard", label: "Overview", icon: "overview" },
        { key: "tickets", label: "My Requests", icon: "tickets" },
        { key: "technicians", label: "Specialists", icon: "users" },
        { key: "purchases", label: "Expenses", icon: "wallet" },
        { key: "analytics", label: "Analytics", icon: "layers" },
      ],
    },
    {
      label: "Account",
      items: [
        { key: "alerts", label: "Notices", icon: "bell" },
        { key: "history", label: "History", icon: "history" },
        { key: "profile", label: "My Profile", icon: "users" },
      ],
    },
  ],
  super: [
    {
      label: "Platform",
      items: [
        { key: "dashboard", label: "Overview", icon: "overview" },
        { key: "organizations", label: "Organizations", icon: "building" },
        { key: "buildings", label: "Buildings", icon: "layers" },
        { key: "plans", label: "Plans", icon: "layers" },
        { key: "billing", label: "Billing", icon: "wallet" },
        { key: "analytics", label: "Analytics", icon: "overview" },
      ],
    },
    {
      label: "Account",
      items: [
        { key: "alerts", label: "Notices", icon: "bell" },
        { key: "history", label: "History", icon: "history" },
        { key: "profile", label: "My Profile", icon: "users" },
      ],
    },
  ],
};

const emptyState: WorkspaceState = {
  tickets: [], residents: [], techs: [], budgets: [], notices: [], buildings: [],
  orgs: [], plans: [], invoices: [], platformNotices: [], audit: [],
};

const AVATAR_STORE_KEY = "siteresolve_avatars_v1";

function loadAvatarMap(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(AVATAR_STORE_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function saveAvatarMap(map: Record<string, string>) {
  try {
    localStorage.setItem(AVATAR_STORE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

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
  const [bellOpen, setBellOpen] = useState(false);
  const [popupNotice, setPopupNotice] = useState<Notice | null>(null);
  const [avatarMap, setAvatarMap] = useState<Record<string, string>>(() => loadAvatarMap());

  // New request modal state
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftMedia, setDraftMedia] = useState<MediaAttachment[]>([]);
  const [slotChoice, setSlotChoice] = useState<string>(PREFERRED_SLOTS[0]);
  const [customDate, setCustomDate] = useState("");
  const [customTimeFrom, setCustomTimeFrom] = useState("10:00");
  const [customTimeTo, setCustomTimeTo] = useState("12:00");

  const [toast, setToast] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => setToast(msg), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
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
  const canSeePriority = role === "manager" || role === "coordinator" || role === "super";
  const currentAvatar = user ? avatarMap[user.id] : undefined;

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
        return `${ticket.id} ${ticket.title} ${ticket.unit} ${ticket.status} ${ticket.category}`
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

  async function handleAvatarUpload(file: File | undefined) {
    if (!file || !user) return;
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      const nextMap = { ...avatarMap, [user.id]: dataUrl };
      setAvatarMap(nextMap);
      saveAvatarMap(nextMap);

      // Sync avatar to resident or technician record so lists display it immediately
      if (role === "resident") {
        const res = data.residents.find((r) => r.id === user.profile);
        if (res) {
          await applyChanges([{ collection: "residents", id: res.id, value: { ...res, avatarUrl: dataUrl } }], "Profile photo updated.");
          return;
        }
      }
      if (role === "technician") {
        const tech = data.techs.find((t) => t.id === user.profile);
        if (tech) {
          await applyChanges([{ collection: "techs", id: tech.id, value: { ...tech, avatarUrl: dataUrl } }], "Profile photo updated.");
          return;
        }
      }
      showToast("Profile photo updated.");
    } catch {
      showToast("Could not load selected image.");
    }
  }

  function removeAvatar() {
    if (!user) return;
    const nextMap = { ...avatarMap };
    delete nextMap[user.id];
    setAvatarMap(nextMap);
    saveAvatarMap(nextMap);
    if (role === "resident") {
      const res = data.residents.find((r) => r.id === user.profile);
      if (res) void applyChanges([{ collection: "residents", id: res.id, value: { ...res, avatarUrl: undefined } }], "Profile photo removed.");
    } else if (role === "technician") {
      const tech = data.techs.find((t) => t.id === user.profile);
      if (tech) void applyChanges([{ collection: "techs", id: tech.id, value: { ...tech, avatarUrl: undefined } }], "Profile photo removed.");
    } else {
      showToast("Profile photo removed.");
    }
  }

  async function signOut() {
    try {
      await api("logout", "POST", {});
      setSnapshot(null);
      setPage("dashboard");
      setActiveTicketId(null);
      setBellOpen(false);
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
  const paidTotal = data.budgets.filter((b) => b.paid).reduce((sum, b) => sum + calcBudgetTotal(b.items, b.labor), 0);
  const unreadNotices = data.notices.filter((notice) => !notice.read.includes(user.profile));

  function navigate(to: PageKey, presetStatus = "All") {
    setPage(to);
    setMobileOpen(false);
    setBellOpen(false);
    setSearch("");
    setStatusFilter(presetStatus);
  }

  function openNoticeFromBell(n: Notice) {
    setBellOpen(false);
    setPopupNotice(n);
    if (!n.read.includes(user!.profile)) {
      void applyChanges([{ collection: "notices", id: n.id, value: { ...n, read: [...n.read, user!.profile] } }], "Marked as read.");
    }
  }

  function resetRequestModal() {
    setNewRequestOpen(false);
    setDraftTitle("");
    setDraftDesc("");
    setDraftMedia([]);
    setSlotChoice(PREFERRED_SLOTS[0]);
    setCustomDate("");
    setCustomTimeFrom("10:00");
    setCustomTimeTo("12:00");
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
    const title = draftTitle.trim();
    const description = draftDesc.trim();
    const safety = detectUrgentKeywords(title, description);

    const preferredValue =
      slotChoice === "Custom date & time"
        ? `${customDate || "Flexible date"} · ${customTimeFrom} – ${customTimeTo}`
        : slotChoice;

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
      preferred: preferredValue,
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
            ? `Request submitted (${draftMedia.length} file(s)). Flagged for immediate attention.`
            : `Request submitted${draftMedia.length ? ` with ${draftMedia.length} attachment(s)` : ""}.`,
        },
      ],
      files: draftMedia,
    };

    await applyChanges(
      [
        { collection: "tickets", id: request.id, value: request },
        makeAudit(user.name, `Created ticket ${request.id}: ${request.title}`, "ticket"),
      ],
      "Request submitted successfully.",
    );
    resetRequestModal();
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

  const kpiCards: { label: string; value: string; note: string; icon: IconName; onClick: () => void }[] =
    role === "super"
      ? [
          { label: "Organizations", value: String(data.orgs.length), note: `${data.orgs.filter((o) => o.status === "Active").length} active`, icon: "building", onClick: () => navigate("organizations") },
          { label: "Buildings", value: String(data.buildings.length), note: "Manage codes", icon: "layers", onClick: () => navigate("buildings") },
          { label: "Open requests", value: String(openCount), note: "View all active", icon: "tickets", onClick: () => navigate("tickets") },
          { label: "Active plans", value: String(data.plans.length), note: "Manage pricing", icon: "wallet", onClick: () => navigate("plans") },
        ]
      : [
          { label: "Open requests", value: String(openCount), note: "View active", icon: "tickets", onClick: () => navigate("tickets", "All") },
          { label: "Closed repairs", value: String(closedCount), note: "View closed", icon: "check", onClick: () => navigate("tickets", "Closed") },
          { label: "Pending memos", value: String(pendingBudgets), note: "Open expenses", icon: "clock", onClick: () => navigate("purchases") },
          { label: "Paid expenses", value: `৳${paidTotal.toLocaleString("en-BD")}`, note: "View history", icon: "wallet", onClick: () => navigate("purchases") },
        ];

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

      {/* SIDEBAR — clean short labels (ZERO truncation!), big crisp logo */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(276px,84vw)] flex-col overflow-hidden bg-gradient-to-b from-[#7f0d15] via-[#680810] to-[#3f0409] px-4 pb-4 pt-6 text-white shadow-[8px_0_32px_rgba(45,4,8,0.22)] transition-transform duration-200 md:w-[258px] md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-6 flex items-center justify-between border-b border-white/15 px-1 pb-5">
          <img alt="SiteResolve" className="h-12 w-auto max-w-[210px] object-contain md:h-[52px]" src={logoImg} />
          <button
            aria-label="Close menu"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/20 text-cream hover:bg-white/10 md:hidden"
            onClick={() => setMobileOpen(false)}
            type="button"
          >
            <SvgIcon name="close" className="h-4 w-4" />
          </button>
        </div>

        <nav className="sidebar-scroll min-h-0 flex-1 space-y-5 overflow-y-auto pr-0.5">
          {nav.map((group) => (
            <div key={group.label}>
              <div className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[0.13em] text-[#f5cabd]/80">
                {group.label}
              </div>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const active = page === item.key;
                  const badge =
                    item.key === "tickets" && openCount > 0
                      ? openCount
                      : item.key === "residents" && pendingResidents > 0
                        ? pendingResidents
                        : item.key === "alerts" && unreadNotices.length > 0
                          ? unreadNotices.length
                          : null;
                  return (
                    <button
                      className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] leading-snug transition-all duration-150 ${
                        active
                          ? "bg-cream font-bold text-wine shadow-[0_8px_22px_rgba(25,2,5,0.28)]"
                          : "font-semibold text-[#fcebe6]/92 hover:translate-x-0.5 hover:bg-white/[0.12] hover:text-white"
                      }`}
                      key={item.key}
                      onClick={() => navigate(item.key)}
                      type="button"
                    >
                      {active && <span aria-hidden="true" className="absolute left-1 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-wine" />}
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${
                          active ? "bg-wine/12 text-wine" : "bg-white/[0.08] text-[#ffe0d4] group-hover:bg-white/[0.16]"
                        }`}
                      >
                        <SvgIcon name={item.icon} className="h-[17px] w-[17px]" />
                      </span>
                      <span className="flex-1 whitespace-nowrap">{item.label}</span>
                      {badge !== null && (
                        <span className={`grid min-w-[22px] shrink-0 place-items-center rounded-full px-1.5 py-0.5 text-[11px] font-extrabold ${active ? "bg-wine text-white" : "bg-cream/20 text-cream"}`}>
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

        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.09] p-2.5 backdrop-blur-sm">
          <button
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            onClick={() => navigate("profile")}
            type="button"
          >
            <Avatar name={user.name} size="sm" src={currentAvatar} tone="cream" />
            <div className="min-w-0">
              <strong className="block truncate text-[12px] font-bold text-white">{user.name}</strong>
              <small className="block truncate text-[10.5px] font-medium text-[#f2c9bc]">{roleNames[role]}</small>
            </div>
          </button>
          <button
            aria-label="Sign out"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/15 text-cream transition hover:bg-white/15"
            onClick={() => void signOut()}
            title="Sign out"
            type="button"
          >
            <SvgIcon name="logout" className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* MAIN */}
      <main className="min-h-screen md:ml-[258px]">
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

            <div className="relative flex shrink-0 items-center gap-2.5">
              <label className="hidden h-10 w-[210px] items-center gap-2 rounded-xl border border-line bg-[#faf7f3] px-3 transition focus-within:border-wine/50 focus-within:bg-white focus-within:ring-3 focus-within:ring-wine/[0.08] md:flex lg:w-[260px]">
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

              {/* Notification Bell Dropdown */}
              <div className="relative">
                <button
                  aria-label="Notifications"
                  className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-white text-ink transition hover:border-wine/30 hover:bg-[#faf6f1] hover:text-wine"
                  onClick={() => setBellOpen((prev) => !prev)}
                  type="button"
                >
                  <SvgIcon name="bell" className="h-[18px] w-[18px]" />
                  {unreadNotices.length > 0 && (
                    <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-wine px-1 text-[10px] font-extrabold text-white ring-2 ring-white">
                      {unreadNotices.length}
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <>
                    <button aria-label="Close notifications" className="fixed inset-0 z-40 cursor-default" onClick={() => setBellOpen(false)} type="button" />
                    <div className="absolute right-0 top-12 z-50 w-[min(340px,88vw)] overflow-hidden rounded-2xl border border-line bg-white shadow-2xl">
                      <div className="flex items-center justify-between border-b border-line px-4 py-3">
                        <strong className="text-sm font-extrabold text-ink">Notifications</strong>
                        <button className="text-xs font-bold text-wine hover:underline" onClick={() => navigate("alerts")} type="button">
                          View all
                        </button>
                      </div>
                      <div className="max-h-[300px] divide-y divide-[#f2ebe4] overflow-y-auto">
                        {!data.notices.length ? (
                          <p className="p-4 text-center text-xs text-muted">No notifications yet.</p>
                        ) : (
                          data.notices.slice(0, 5).map((n) => {
                            const unread = !n.read.includes(user.profile);
                            return (
                              <button
                                className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-[#fcf8f3] ${unread ? "bg-[#fffaf2]" : ""}`}
                                key={n.id}
                                onClick={() => openNoticeFromBell(n)}
                                type="button"
                              >
                                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${unread ? "bg-wine" : "bg-transparent"}`} />
                                <span className="min-w-0 flex-1">
                                  <strong className="block truncate text-[13px] font-bold text-ink">{n.title}</strong>
                                  <span className="mt-0.5 line-clamp-1 block text-xs text-muted">{n.body}</span>
                                  <small className="mt-1 block text-[10.5px] text-muted">{n.at}</small>
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <span aria-hidden="true" className="hidden h-6 w-px bg-line sm:block" />

              <button
                className="flex items-center gap-2.5 rounded-xl border border-line bg-[#fcfaf8] py-1.5 pl-1.5 pr-3 text-left transition hover:border-wine/30 hover:bg-white"
                onClick={() => navigate("profile")}
                type="button"
              >
                <Avatar name={user.name} size="sm" src={currentAvatar} />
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

        <div className="mx-auto max-w-[1480px] px-4 pb-28 pt-6 md:px-[30px]">
          {page === "dashboard" && (
            <>
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3.5">
                <div>
                  <h1 className="text-[24px] font-extrabold leading-tight tracking-tight md:text-[28px]">
                    Good to see you, {user.name.split(" ")[0]}.
                  </h1>
                  <p className="mt-1 text-[13px] text-muted">
                    {role === "manager"
                      ? "Approve signups, oversee requests, and track building costs."
                      : role === "coordinator"
                        ? "Dispatch specialists and verify completed work."
                        : role === "technician"
                          ? "Manage your assignments, progress updates, and memos."
                          : role === "resident"
                            ? "Report home issues, track progress, and confirm repairs."
                            : "Manage organizations, buildings, plans, and billing."}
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

              {/* CLICKABLE KPI SUMMARY CARDS (Screenshot 3!) */}
              <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
                {kpiCards.map((card) => (
                  <button
                    className="group rounded-2xl border border-line bg-white p-4 text-left shadow-[0_3px_16px_rgba(56,23,17,0.04)] transition hover:-translate-y-0.5 hover:border-wine/40 hover:shadow-[0_10px_24px_rgba(121,11,19,0.08)]"
                    key={card.label}
                    onClick={card.onClick}
                    type="button"
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px] font-semibold text-muted">
                      <span>{card.label}</span>
                      <span className="grid h-8 w-8 place-items-center rounded-xl bg-cream text-wine transition group-hover:bg-wine group-hover:text-cream">
                        <SvgIcon name={card.icon} className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="my-2 text-[25px] font-extrabold tracking-tight text-wine md:text-[29px]">{card.value}</div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-muted group-hover:text-wine">
                      <span>{card.note}</span>
                      <SvgIcon name="arrowRight" className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </div>
                  </button>
                ))}
              </div>

              {role === "manager" && pendingResidents > 0 && (
                <button
                  className="mb-5 flex w-full items-center justify-between gap-3 rounded-2xl border border-[#efd9c0] bg-cream/85 px-5 py-3.5 text-left transition hover:bg-cream"
                  onClick={() => navigate("residents")}
                  type="button"
                >
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-wine text-white">
                      <SvgIcon name="userPlus" className="h-4 w-4" />
                    </span>
                    <div>
                      <strong className="block text-[13.5px] font-extrabold text-wine">
                        {pendingResidents} resident signup{pendingResidents === 1 ? "" : "s"} awaiting approval
                      </strong>
                      <small className="text-xs text-[#75524d]">Review documents before activating access.</small>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-xl bg-wine px-3.5 py-1.5 text-xs font-bold text-white">Review</span>
                </button>
              )}

              <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
                <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_3px_16px_rgba(56,23,17,0.04)]">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-[16px] font-extrabold text-ink">Recent Requests</h2>
                    <button className="inline-flex items-center gap-1 text-xs font-bold text-wine hover:underline" onClick={() => navigate("tickets")} type="button">
                      View all
                      <SvgIcon name="arrowRight" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <TicketTable items={scopedTickets.slice(0, 5)} onSelect={(id) => setActiveTicketId(id)} showPriority={canSeePriority} />
                </section>

                <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_3px_16px_rgba(56,23,17,0.04)]">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-[16px] font-extrabold text-ink">Quick Links</h2>
                    <button className="text-xs font-bold text-wine hover:underline" onClick={() => navigate("analytics")} type="button">
                      Charts →
                    </button>
                  </div>
                  {[
                    ["Submitted requests", scopedTickets.filter((t) => t.status === "Submitted").length, "tickets", "Submitted"],
                    ["Awaiting verification", scopedTickets.filter((t) => ["Completed", "Awaiting verification"].includes(t.status)).length, role === "coordinator" ? "verification" : "tickets", "Completed"],
                    ["Pending expenses", pendingBudgets, "purchases", "All"],
                    ["Unread notices", unreadNotices.length, "alerts", "All"],
                  ].map(([label, count, target, st]) => (
                    <button
                      className="flex w-full items-center justify-between gap-3 border-t border-[#f2ebe4] py-3 text-left transition first:border-0 first:pt-1 hover:opacity-80"
                      key={String(label)}
                      onClick={() => navigate(target as PageKey, String(st))}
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
                    {role === "resident" ? "My Requests" : role === "technician" ? "My Assignments" : "Maintenance Requests"}
                  </h1>
                  <p className="mt-1 text-[13px] text-muted">Click any request to view details, photos, videos, and updates.</p>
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
                <TicketTable items={filteredTickets} onSelect={(id) => setActiveTicketId(id)} showPriority={canSeePriority} />
              </section>
            </>
          )}

          {page === "analytics" && <AnalyticsView scopedTickets={scopedTickets} snapshot={snapshot} />}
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
                <p className="mt-1 text-[13px] text-muted">Inspect completed work and after-photos before sending to the resident.</p>
              </div>
              <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_3px_16px_rgba(56,23,17,0.04)]">
                <TicketTable
                  items={data.tickets.filter((t) => ["Completed", "Awaiting verification"].includes(t.status))}
                  onSelect={(id) => setActiveTicketId(id)}
                  showPriority={canSeePriority}
                />
              </section>
            </>
          )}

          {page === "schedule" && (
            <>
              <div className="mb-5">
                <h1 className="text-[25px] font-extrabold">Schedule</h1>
                <p className="mt-1 text-[13px] text-muted">Active repair jobs and visit slots.</p>
              </div>
              <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_3px_16px_rgba(56,23,17,0.04)]">
                <TicketTable
                  items={scopedTickets.filter((t) => ["Assigned", "Accepted", "In progress", "Waiting for parts"].includes(t.status))}
                  onSelect={(id) => setActiveTicketId(id)}
                  showPriority={canSeePriority}
                />
              </section>
            </>
          )}

          {/* PROFILE & AVATAR UPLOAD (Available for ALL 5 roles!) */}
          {(page === "profile" || page === "settings") && (
            <>
              <div className="mb-5">
                <h1 className="text-[25px] font-extrabold">My Profile</h1>
                <p className="mt-1 text-[13px] text-muted">Upload your profile picture and view account details.</p>
              </div>
              <div className="grid max-w-[820px] gap-4 md:grid-cols-[0.8fr_1.2fr]">
                <section className="flex flex-col items-center rounded-2xl border border-line bg-white p-6 text-center shadow-[0_3px_16px_rgba(56,23,17,0.04)]">
                  <Avatar name={user.name} size="xl" src={currentAvatar} />
                  <h2 className="mt-3 text-lg font-extrabold text-ink">{user.name}</h2>
                  <span className="mt-1 rounded-full bg-cream px-3 py-0.5 text-[11px] font-bold text-wine">
                    {roleNames[role]}
                  </span>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-wine px-3.5 py-2 text-xs font-bold text-white hover:bg-dark">
                      <SvgIcon name="upload" className="h-3.5 w-3.5" />
                      {currentAvatar ? "Change Photo" : "Upload Photo"}
                      <input
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
                        type="file"
                      />
                    </label>
                    {currentAvatar && (
                      <button
                        className="rounded-xl border border-line px-3 py-2 text-xs font-bold text-wine hover:bg-[#fae4e2]"
                        onClick={removeAvatar}
                        type="button"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </section>

                <section className="rounded-2xl border border-line bg-white p-6 shadow-[0_3px_16px_rgba(56,23,17,0.04)]">
                  <h2 className="mb-4 text-[16px] font-extrabold text-ink">Account Information</h2>
                  <dl className="grid gap-3 text-sm">
                    <div className="flex justify-between gap-2 border-b border-[#f3ece6] pb-2.5"><dt className="text-muted">Full Name</dt><dd className="font-bold text-ink">{user.name}</dd></div>
                    <div className="flex justify-between gap-2 border-b border-[#f3ece6] pb-2.5"><dt className="text-muted">Email</dt><dd className="font-semibold text-ink">{user.email}</dd></div>
                    <div className="flex justify-between gap-2 border-b border-[#f3ece6] pb-2.5"><dt className="text-muted">Phone</dt><dd className="font-semibold text-ink">{user.phone || "—"}</dd></div>
                    <div className="flex justify-between gap-2 border-b border-[#f3ece6] pb-2.5"><dt className="text-muted">Organization</dt><dd className="font-semibold text-ink">{user.organization}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-muted">Role</dt><dd className="font-bold text-wine">{roleNames[role]}</dd></div>
                  </dl>
                  <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">
                    <button
                      className="rounded-xl border border-line px-4 py-2 text-xs font-bold text-wine hover:bg-cream"
                      onClick={() => showToast("Password changes connect to Express /api/auth/password.")}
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
              </div>
            </>
          )}
        </div>
      </main>

      {/* AI Assistant Trigger (positioned cleanly with bottom page padding) */}
      <button
        aria-label="Open AI assistant"
        className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 rounded-full bg-wine px-4 py-3 text-xs font-bold text-white shadow-[0_10px_28px_rgba(121,11,19,0.28)] transition hover:bg-dark"
        onClick={() => setAssistantOpen(true)}
        type="button"
      >
        <SvgIcon name="sparkles" className="h-4 w-4" />
        <span className="hidden sm:inline">AI Help</span>
      </button>

      {/* FULL NOTIFICATION POPUP FROM HEADER BELL */}
      {popupNotice && (
        <Modal maxWidth="max-w-[660px]" onClose={() => setPopupNotice(null)} title={popupNotice.title}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span className="rounded-full bg-cream px-2.5 py-0.5 font-bold text-wine">{popupNotice.channel ?? "In-app"}</span>
              <span>{popupNotice.at}</span>
              <span>· To: <strong className="text-ink">{popupNotice.targets.join(", ")}</strong></span>
            </div>
            <p className="whitespace-pre-line rounded-2xl border border-line bg-[#fcfaf8] p-4 text-[14px] leading-relaxed text-ink">
              {popupNotice.body}
            </p>
            {popupNotice.media && popupNotice.media.length > 0 && (
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted">Attached Media</h3>
                <MediaGallery files={popupNotice.media} />
              </div>
            )}
            <div className="flex justify-end pt-1">
              <button className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white" onClick={() => setPopupNotice(null)} type="button">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* REDESIGNED NEW REQUEST MODAL — NO Priority notice, Multi-Media Upload, Custom Visit Slot */}
      {newRequestOpen && (
        <Modal maxWidth="max-w-[680px]" onClose={resetRequestModal} title="New Maintenance Request">
          <form className="grid gap-4" onSubmit={(event) => void createRequest(event)}>
            {safetyHint.isUrgent && canSeePriority && (
              <div className="flex items-center gap-2 rounded-xl border border-[#f2c9c4] bg-[#fdf1ef] px-3.5 py-2.5 text-xs font-bold text-wine">
                <SvgIcon name="alert" className="h-4 w-4 shrink-0" />
                Urgent safety keyword detected (“{safetyHint.matched}”).
              </div>
            )}

            <label className="grid gap-1.5 text-xs font-semibold text-ink">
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

            <label className="grid gap-1.5 text-xs font-semibold text-ink">
              Description (English / বাংলা / Banglish)
              <textarea
                className="field min-h-[90px] resize-y"
                name="description"
                onChange={(e) => setDraftDesc(e.target.value)}
                placeholder="Tell us what happened and where the issue is located…"
                required
                value={draftDesc}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs font-semibold text-ink">
                Building
                <select className="field bg-white" name="buildingId">
                  {data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>

              <label className="grid gap-1.5 text-xs font-semibold text-ink">
                Category
                <select className="field bg-white" name="category">
                  {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
            </div>

            {role !== "resident" && (
              <label className="grid gap-1.5 text-xs font-semibold text-ink">
                Resident / Flat
                <select className="field bg-white" name="resident">
                  <option value="">Common area</option>
                  {data.residents.filter((r) => r.status === "Approved").map((r) => (
                    <option key={r.id} value={r.id}>{r.name} · {r.unit}</option>
                  ))}
                </select>
              </label>
            )}

            {/* Preferred Visit Slot + Custom Option */}
            <div className="rounded-2xl border border-line bg-[#fcfaf8] p-3.5">
              <label className="grid gap-1.5 text-xs font-semibold text-ink">
                Preferred Visit Slot
                <select
                  className="field bg-white"
                  onChange={(e) => setSlotChoice(e.target.value)}
                  value={slotChoice}
                >
                  {PREFERRED_SLOTS.map((slot) => <option key={slot}>{slot}</option>)}
                </select>
              </label>

              {slotChoice === "Custom date & time" && (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  <label className="grid gap-1 text-[11px] font-semibold text-muted">
                    Date
                    <input className="field bg-white py-2 text-xs" onChange={(e) => setCustomDate(e.target.value)} required type="date" value={customDate} />
                  </label>
                  <label className="grid gap-1 text-[11px] font-semibold text-muted">
                    From
                    <input className="field bg-white py-2 text-xs" onChange={(e) => setCustomTimeFrom(e.target.value)} required type="time" value={customTimeFrom} />
                  </label>
                  <label className="grid gap-1 text-[11px] font-semibold text-muted">
                    To
                    <input className="field bg-white py-2 text-xs" onChange={(e) => setCustomTimeTo(e.target.value)} required type="time" value={customTimeTo} />
                  </label>
                </div>
              )}
            </div>

            {/* Multiple Image & Video Picker with Previews & Remove */}
            <div className="rounded-2xl border border-line bg-[#fcfaf8] p-3.5">
              <MultiMediaPicker
                files={draftMedia}
                kind="issue"
                label="Photos & Videos"
                onChange={setDraftMedia}
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
              <input className="h-4 w-4 accent-wine" defaultChecked name="entryPermission" type="checkbox" />
              Allow technician entry if I&apos;m away
            </label>

            <div className="mt-1 flex items-center justify-between gap-2 border-t border-line pt-4">
              <button
                className="inline-flex items-center gap-1.5 text-xs font-bold text-wine hover:underline"
                onClick={() => setAssistantOpen(true)}
                type="button"
              >
                <SvgIcon name="sparkles" className="h-3.5 w-3.5" />
                Need help? Ask AI
              </button>
              <div className="flex gap-2">
                <button className="rounded-xl border border-line px-4 py-2 text-xs font-bold text-ink hover:bg-[#f5efe8]" onClick={resetRequestModal} type="button">
                  Cancel
                </button>
                <button className="rounded-xl bg-wine px-5 py-2 text-xs font-bold text-white hover:bg-dark" type="submit">
                  Submit Request
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}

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

      {/* AI Help Modal (clean, resident-friendly — no internal priority jargon) */}
      {assistantOpen && (
        <Modal onClose={() => setAssistantOpen(false)} title="AI Help Assistant">
          <div className="space-y-3 text-[13.5px] leading-relaxed text-muted">
            <p>
              Ask anything about how to submit a request, prepare for a technician visit, understand your maintenance status, or troubleshoot basic safe questions in <strong className="text-ink">English, বাংলা, or Banglish</strong>.
            </p>
            <div className="rounded-xl border border-[#e3d9cf] bg-[#faf7f3] p-3.5 text-xs text-ink">
              Live AI chat will connect here once the backend agent endpoint is plugged in.
            </div>
            <div className="flex justify-end pt-1">
              <button className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white" onClick={() => setAssistantOpen(false)} type="button">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-[80] max-w-[90vw] -translate-x-1/2 rounded-xl bg-[#2a1d1b] px-4 py-3 text-xs font-semibold text-white shadow-xl" role="status">
          {toast}
          <button className="ml-3 font-bold text-cream" onClick={() => setToast("")} type="button">×</button>
        </div>
      )}
    </div>
  );
}

function TicketTable({
  items,
  onSelect,
  showPriority,
}: {
  items: Ticket[];
  onSelect: (id: string) => void;
  showPriority: boolean;
}) {
  if (!items.length) return <EmptyState message="No requests match your filter." />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead className="hidden bg-[#faf6f1] text-[10.5px] font-bold uppercase tracking-wider text-muted md:table-header-group">
          <tr>
            <th className="rounded-l-lg px-3 py-3 font-bold">Request</th>
            <th className="whitespace-nowrap px-3 py-3 font-bold">Unit</th>
            {showPriority && <th className="whitespace-nowrap px-3 py-3 font-bold">Priority</th>}
            <th className="whitespace-nowrap px-3 py-3 font-bold">Status</th>
            <th className="whitespace-nowrap rounded-r-lg px-3 py-3 font-bold">Progress</th>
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
                  {showPriority && ticket.safetyFlag && <SvgIcon name="alert" className="h-3.5 w-3.5 text-wine" />}
                </div>
                <small className="mt-0.5 block whitespace-nowrap text-[11px] text-muted">
                  <span className="font-mono font-bold text-wine">{ticket.id}</span> · {ticket.category}
                  {ticket.files.length > 0 && ` · ${ticket.files.length} file${ticket.files.length === 1 ? "" : "s"}`}
                </small>
              </td>
              <td className="flex justify-between gap-2 whitespace-nowrap py-1.5 text-right font-semibold md:table-cell md:px-3 md:py-3.5 md:text-left">
                <span className="text-[10.5px] text-muted md:hidden">Unit</span>
                {ticket.unit}
              </td>
              {showPriority && (
                <td className="flex justify-between gap-2 whitespace-nowrap py-1.5 md:table-cell md:px-3 md:py-3.5">
                  <span className="text-[10.5px] text-muted md:hidden">Priority</span>
                  <PriorityBadge value={ticket.priority} />
                </td>
              )}
              <td className="flex justify-between gap-2 whitespace-nowrap py-1.5 md:table-cell md:px-3 md:py-3.5">
                <span className="text-[10.5px] text-muted md:hidden">Status</span>
                <StatusBadge value={ticket.status} />
              </td>
              <td className="flex items-center justify-between gap-2 whitespace-nowrap py-1.5 text-right md:table-cell md:px-3 md:py-3.5 md:text-left">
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
