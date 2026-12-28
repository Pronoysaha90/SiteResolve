import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

type Role = "manager" | "coordinator" | "technician" | "resident" | "super";
type User = {
  id: string;
  org: string;
  role: Role;
  profile: string;
  name: string;
  email: string;
  organization: string;
};
type Ticket = {
  id: string;
  title: string;
  description: string;
  resident: string;
  unit: string;
  category: string;
  priority: string;
  status: string;
  tech: string;
  preferred: string;
  progress: number;
  updates: { at: string; by: string; text: string }[];
  files: { name: string }[];
};
type Person = { id: string; name: string; unit?: string; status?: string };
type WorkspaceState = {
  tickets: Ticket[];
  residents: Person[];
  techs: Person[];
  budgets: { id: string; ticket: string; status: string; items: { qty: number; price: number }[]; labor?: number; paid?: boolean }[];
  notices: { id: string; title: string; body: string; at: string; targets: string[]; read: string[] }[];
  buildings: { id: string; name: string }[];
  orgs: { id: string; name: string; units: number; status: string }[];
  plans: { id: string; name: string; price: number; status: string }[];
  platformNotices: { id: string; title: string; body: string; at: string }[];
  audit: { id: string; at: string; by: string; text: string }[];
};
type Snapshot = { revision: number; user: User; state: WorkspaceState };
type NavItem = { key: string; label: string; icon: string };
type NavGroup = { label: string; items: NavItem[] };
type PageKey =
  | "dashboard" | "tickets" | "residents" | "buildings" | "purchases"
  | "alerts" | "history" | "technicians" | "verification" | "schedule"
  | "profile" | "organizations" | "plans" | "billing" | "settings";

const roleNames: Record<Role, string> = {
  manager: "Manager",
  coordinator: "Coordinator",
  technician: "Technician",
  resident: "Resident",
  super: "Super Admin",
};

const navigation: Record<Role, NavGroup[]> = {
  manager: [
    { label: "Operations", items: [
      { key: "dashboard", label: "Overview", icon: "◉" },
      { key: "tickets", label: "Maintenance requests", icon: "▤" },
      { key: "residents", label: "Residents & profiles", icon: "♙" },
      { key: "buildings", label: "Buildings & units", icon: "▥" },
      { key: "purchases", label: "Cost approvals & payments", icon: "৳" },
    ] },
    { label: "Communication", items: [
      { key: "alerts", label: "Announcements & SMS", icon: "♧" },
      { key: "history", label: "History & reports", icon: "≡" },
    ] },
  ],
  coordinator: [
    { label: "Service operations", items: [
      { key: "dashboard", label: "Service overview", icon: "◉" },
      { key: "tickets", label: "Dispatch & ticket queue", icon: "▤" },
      { key: "technicians", label: "Technician directory", icon: "♙" },
      { key: "verification", label: "Quality verification", icon: "✓" },
      { key: "purchases", label: "Budget review", icon: "৳" },
      { key: "schedule", label: "Team schedule", icon: "▦" },
    ] },
    { label: "Records", items: [
      { key: "alerts", label: "Notifications", icon: "♧" },
      { key: "history", label: "History & reports", icon: "≡" },
    ] },
  ],
  technician: [
    { label: "My work", items: [
      { key: "dashboard", label: "My overview", icon: "◉" },
      { key: "tickets", label: "My assignments", icon: "▤" },
      { key: "schedule", label: "My schedule", icon: "▦" },
      { key: "purchases", label: "My material budgets", icon: "৳" },
    ] },
    { label: "My account", items: [
      { key: "alerts", label: "Notifications", icon: "♧" },
      { key: "history", label: "My work history", icon: "≡" },
      { key: "profile", label: "My profile", icon: "♙" },
    ] },
  ],
  resident: [
    { label: "My home", items: [
      { key: "dashboard", label: "Home overview", icon: "◉" },
      { key: "tickets", label: "My maintenance requests", icon: "▤" },
      { key: "technicians", label: "Suggest a technician", icon: "♙" },
      { key: "purchases", label: "My approvals & payments", icon: "৳" },
    ] },
    { label: "My account", items: [
      { key: "alerts", label: "Building announcements", icon: "♧" },
      { key: "history", label: "My service history", icon: "≡" },
      { key: "profile", label: "My profile", icon: "♙" },
    ] },
  ],
  super: [
    { label: "Platform", items: [
      { key: "dashboard", label: "Platform overview", icon: "◉" },
      { key: "organizations", label: "Organizations", icon: "▥" },
      { key: "plans", label: "Subscription plans", icon: "▤" },
      { key: "billing", label: "Billing & invoices", icon: "৳" },
      { key: "history", label: "Platform history & audit", icon: "≡" },
    ] },
    { label: "Account", items: [{ key: "alerts", label: "Platform notifications", icon: "♧" }] },
  ],
};

const emptyState: WorkspaceState = {
  tickets: [], residents: [], techs: [], budgets: [], notices: [], buildings: [],
  orgs: [], plans: [], platformNotices: [], audit: [],
};

async function api<T>(route: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch(`/api/${route}`, {
    method,
    credentials: "same-origin",
    headers: method === "GET" ? {} : { "Content-Type": "application/json" },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const result = await response.json() as { error?: string };
    if (!response.ok) throw new Error(result.error || "Request failed");
    return result as T;
  }
  const result = await response.text();
  if (!response.ok) throw new Error(result || `Request failed (${response.status})`);
  throw new Error("The server returned a non-JSON response");
}

function Icon({ children, className = "" }: { children: string; className?: string }) {
  return <span aria-hidden="true" className={`inline-grid h-5 w-5 shrink-0 place-items-center text-base leading-none ${className}`}>{children}</span>;
}

function Login({ onLogin }: { onLogin: (snapshot: Snapshot) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("login", "POST", { email, password });
      onLogin(await api<Snapshot>("state"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#fbf8f4] md:grid md:grid-cols-[0.9fr_1.1fr]">
      <section className="flex flex-col justify-between gap-12 bg-wine px-5 py-5 text-white md:min-h-screen md:px-[52px] md:py-[52px]">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-cream text-xl font-extrabold text-wine">SR</span>
          <span className="font-brand text-2xl">SiteResolve</span>
        </div>
        <div className="hidden md:block">
          <h1 className="max-w-xl text-5xl font-bold leading-[1.05] tracking-tight text-cream lg:text-6xl">Property maintenance, resolved.</h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-[#f5dbd4]">Requests, repairs, costs and communication in one secure workspace.</p>
        </div>
        <small className="hidden text-[#f5cfc4] md:block">SiteResolve · Property maintenance</small>
      </section>
      <section className="grid place-items-center px-4 py-6 md:p-[26px]">
        <div className="w-full max-w-[430px] rounded-2xl border border-line bg-white p-5 shadow-[0_8px_35px_#790b1308] md:p-[29px]">
          <h1 className="text-[23px] font-bold tracking-tight text-ink md:text-[26px]">Sign in to your workspace</h1>
          <p className="mb-[22px] mt-2 text-xs leading-relaxed text-muted">Use the email and password assigned to your account.</p>
          <form className="grid gap-[13px]" onSubmit={submit}>
            <label className="grid gap-1.5 text-xs font-semibold text-ink">
              Email address
              <input autoComplete="username" className="h-[42px] rounded-lg border border-[#dfd4cd] px-2.5 font-normal outline-none focus-visible:ring-2 focus-visible:ring-[#cba18b]" onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required type="email" value={email} />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-ink">
              Password
              <input autoComplete="current-password" className="h-[42px] rounded-lg border border-[#dfd4cd] px-2.5 font-normal outline-none focus-visible:ring-2 focus-visible:ring-[#cba18b]" onChange={(e) => setPassword(e.target.value)} required type="password" value={password} />
            </label>
            {error && <p role="alert" className="rounded-lg border border-[#efd8bb] bg-[#fff5e6] p-3 text-sm text-[#6a4b37]">{error}</p>}
            <button className="rounded-lg bg-wine px-3.5 py-2.5 font-semibold text-white hover:bg-dark disabled:cursor-not-allowed disabled:opacity-50" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <details className="mt-[18px] border-t border-line pt-3.5 text-xs text-muted">
            <summary className="cursor-pointer font-semibold text-wine">Local demonstration accounts</summary>
            <p className="my-2 leading-relaxed">Use the password from the project README or SR_DEMO_PASSWORD setting.</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                ["admin@siteresolve.test", "Super Admin"],
                ["manager@siteresolve.test", "Manager"],
                ["coordinator@siteresolve.test", "Coordinator"],
                ["rahim@example.test", "Technician"],
                ["nadia@example.test", "Resident"],
              ].map(([account, label]) => <button className="rounded-md border border-line bg-white px-2 py-1.5 text-wine hover:bg-cream" key={account} onClick={() => { setEmail(account); setPassword(""); }} type="button">{label}</button>)}
            </div>
          </details>
        </div>
      </section>
    </main>
  );
}

function Status({ value }: { value: string }) {
  const stateClass = /Closed|Approved|Paid|Available|Active|Verified|Completed/.test(value)
    ? "bg-[#e8f2eb] text-[#27644d]"
    : /Awaiting|Submitted|Pending|Assigned|In progress|High|Partial/.test(value)
      ? "bg-[#fff0dc] text-[#97520c]"
      : /Rejected|Declined|Unavailable|Urgent|Disputed/.test(value)
        ? "bg-[#f8e3e1] text-wine"
        : "bg-[#f4eee9] text-[#66564f]";
  return <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-tight ${stateClass}`}><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />{value}</span>;
}

function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [checking, setChecking] = useState(window.location.pathname === "/portal");
  const [connectionError, setConnectionError] = useState("");
  const [page, setPage] = useState<PageKey>("dashboard");
  const [search, setSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newRequestOpen, setNewRequestOpen] = useState(false);
  const [toast, setToast] = useState("");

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

  const data = snapshot?.state ?? emptyState;
  const tickets = useMemo(() => data.tickets.filter((ticket) => {
    if (!search.trim()) return true;
    return `${ticket.id} ${ticket.title} ${ticket.unit} ${ticket.status} ${ticket.category}`.toLowerCase().includes(search.trim().toLowerCase());
  }), [data.tickets, search]);

  async function signOut() {
    try {
      await api("logout", "POST", {});
      setSnapshot(null);
      setPage("dashboard");
      window.history.replaceState(null, "", "/");
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : "Unable to sign out");
    }
  }

  if (checking) return <div className="grid min-h-screen place-items-center bg-[#fbf8f4] text-center"><div><div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-4 border-[#f0e7df] border-t-wine" /><h1 className="text-lg font-semibold">Loading workspace…</h1><p className="mt-1 text-sm text-muted">Connecting to your SiteResolve account.</p></div></div>;
  if (!snapshot) return <><Login onLogin={(next) => { window.history.replaceState(null, "", "/portal"); setSnapshot(next); setConnectionError(""); }} />{connectionError && <p className="fixed bottom-3 left-1/2 -translate-x-1/2 rounded-lg bg-[#30211f] px-4 py-3 text-xs text-white shadow-lg">{connectionError.includes("Sign in required") ? "" : connectionError}</p>}</>;

  const user = snapshot.user;
  const role = user.role;
  const nav = navigation[role];
  const activeLabel = nav.flatMap((group) => group.items).find((item) => item.key === page)?.label ?? "Settings";
  const openCount = data.tickets.filter((ticket) => !["Closed", "Rejected"].includes(ticket.status)).length;
  const closedCount = data.tickets.filter((ticket) => ticket.status === "Closed").length;
  const pendingBudgets = data.budgets.filter((budget) => !budget.paid && !["Declined", "Rejected"].includes(budget.status)).length;
  const paidTotal = data.budgets.filter((budget) => budget.paid).reduce((sum, budget) => sum + budget.items.reduce((amount, item) => amount + item.qty * item.price, 0) + Number(budget.labor ?? 0), 0);

  function navigate(to: string) {
    setPage(to as PageKey);
    setMobileOpen(false);
    setSearch("");
  }

  const createRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!snapshot) return;
    const form = new FormData(event.currentTarget);
    const resident = role === "resident" ? data.residents.find((item) => item.id === user.profile) : data.residents.find((item) => item.id === String(form.get("resident")));
    const request: Ticket = {
      id: `SR-${Date.now().toString(36).toUpperCase()}`,
      title: String(form.get("title") ?? ""),
      description: String(form.get("description") ?? ""),
      resident: resident?.id ?? "",
      unit: resident?.unit ?? "Common area",
      category: String(form.get("category") ?? "General"),
      priority: String(form.get("priority") ?? "Medium"),
      status: "Submitted",
      tech: "",
      preferred: String(form.get("preferred") ?? ""),
      progress: 0,
      updates: [{ at: new Date().toLocaleString("en-GB"), by: user.name, text: "Request submitted" }],
      files: [],
    };
    const before = data.tickets;
    const changes = [{ collection: "tickets", id: request.id, value: request }];
    try {
      const result = await api<Snapshot>("state", "POST", { revision: snapshot.revision, changes });
      setSnapshot(result);
      setNewRequestOpen(false);
      setPage("tickets");
      setToast("Request submitted.");
    } catch (caught) {
      setToast(caught instanceof Error ? `Not saved: ${caught.message}` : "Request was not saved");
      if (before !== data.tickets) await refresh();
    }
  };

  const pageHead = (title: string, description: string) => <div className="mb-5 flex flex-wrap items-end justify-between gap-3.5"><div><h1 className="text-[26px] font-bold leading-tight tracking-tight text-ink md:text-[28px]">{title}</h1><p className="mt-1.5 text-xs leading-relaxed text-muted md:text-[13px]">{description}</p></div>{(role === "resident" || role === "manager") && <button className="rounded-lg bg-wine px-3 py-2 text-xs font-semibold text-white hover:bg-dark" onClick={() => setNewRequestOpen(true)}>+ New request</button>}</div>;

  return (
    <div className="min-h-screen bg-[#fbf8f4] text-ink">
      {mobileOpen && <button aria-label="Close navigation" className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setMobileOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[min(280px,85vw)] flex-col overflow-hidden bg-wine px-3.5 pb-3 pt-5 text-white transition-transform md:w-[252px] md:translate-x-0 md:px-[15px] ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center gap-2.5 px-2 pb-5">
          <span className="grid h-[39px] w-[39px] shrink-0 place-items-center rounded-xl bg-cream text-xl font-extrabold text-wine">SR</span>
          <div><div className="font-brand text-[23px] tracking-tight">SiteResolve</div><small className="text-[#f5cfc4]">Property maintenance</small></div>
        </div>
        <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-white/20 bg-white/10 px-2.5 py-3">
          <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full bg-cream font-bold text-wine">OH</span>
          <div className="min-w-0"><strong className="block truncate text-[13px]">{user.organization}</strong><small className="text-[#f2cbbf]">{role === "super" ? "Platform administration" : "Organization workspace"}</small></div>
        </div>
        <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-0.5">
          {nav.map((group) => <div key={group.label}>
            <div className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-[.9px] text-[#f3bfb3]">{group.label}</div>
            <div className="space-y-0.5">{group.items.map((item) => <button className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-[13px] leading-tight transition ${page === item.key ? "bg-cream font-bold text-wine" : "text-[#f8dbd5] hover:bg-white/10"}`} key={item.key} onClick={() => navigate(item.key)}><Icon>{item.icon}</Icon><span className="min-w-0 flex-1">{item.label}</span></button>)}</div>
          </div>)}
        </nav>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/20 pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-cream text-[11px] font-bold text-wine">{user.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span>
            <div className="min-w-0"><strong className="block truncate text-[11px]">{user.name}</strong><small className="text-[#efc4b9]">{roleNames[role]}</small></div>
          </div>
          <button aria-label="Settings" className="grid h-9 w-9 place-items-center rounded-lg border border-white/20 text-lg hover:bg-white/10" onClick={() => navigate("settings")}>⚙</button>
        </div>
      </aside>

      <main className="min-h-screen md:ml-[252px]">
        <header className="sticky top-0 z-30 grid min-h-[60px] grid-cols-[36px_minmax(0,1fr)_36px_36px] items-center gap-2 border-b border-line bg-white px-3 py-2 md:flex md:gap-2.5 md:px-[26px]">
          <button aria-label="Open navigation" className="grid h-9 w-9 place-items-center rounded-lg border border-line text-wine md:hidden" onClick={() => setMobileOpen(true)}>☰</button>
          <div className="hidden flex-1 text-[11px] text-muted md:block">Workspace <b className="mt-0.5 block text-[13px] text-ink">{activeLabel}</b></div>
          <label className="col-span-1 order-3 flex h-[35px] min-w-0 items-center gap-1.5 rounded-lg border border-line bg-[#fbf8f4] px-2.5 md:order-none md:h-[34px] md:max-w-[240px] md:flex-1">
            <Icon className="text-muted">⌕</Icon>
            <input aria-label="Search this portal" className="w-full min-w-0 bg-transparent text-xs outline-none placeholder:text-muted" onChange={(event) => { setSearch(event.target.value); if (page !== "tickets") setPage("tickets"); }} placeholder="Search this portal…" value={search} />
            <span className="hidden rounded border border-line px-1 text-[10px] text-muted md:block">/</span>
          </label>
          <div className="order-2 min-w-0 md:order-none">
            <span className="hidden text-[10px] text-muted md:block">Signed-in role</span>
            <span className="block truncate text-xs font-semibold md:mt-1">{roleNames[role]}</span>
          </div>
          <button aria-label="Notifications" className="relative grid h-9 w-9 place-items-center rounded-lg border border-line text-wine" onClick={() => navigate("alerts")}>♧{data.notices.some((notice) => !notice.read.includes(user.profile)) && <span className="absolute -right-1 -top-1 rounded-full bg-wine px-1 text-[9px] text-white">!</span>}</button>
        </header>

        <div className="mx-auto max-w-[1540px] px-3 pb-24 pt-[17px] md:px-[30px] md:pt-[25px]">
          {page === "dashboard" && <>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3.5">
              <div><h1 className="text-[23px] font-bold leading-tight tracking-tight md:text-[28px]">Good to see you, {user.name.split(" ")[0]}.</h1><p className="mt-1.5 text-xs leading-relaxed text-muted">{role === "manager" ? "Your organization · Manage maintenance, residents and building expenses." : role === "coordinator" ? "Review jobs, dispatch specialists and verify repairs." : role === "technician" ? "Your private workspace for assigned repairs and progress updates." : role === "resident" ? "Your home, maintenance requests and payment history." : "Manage organizations and subscription activity."}</p></div>
              {(role === "resident" || role === "manager") && <button className="rounded-lg bg-wine px-3 py-2 text-xs font-semibold text-white hover:bg-dark" onClick={() => setNewRequestOpen(true)}>+ New request</button>}
            </div>
            <section className="mb-4 flex items-center justify-between gap-5 rounded-2xl border border-[#f0dcc4] bg-cream p-4 md:mb-5 md:px-6 md:py-[23px]">
              <div><h2 className="text-[17px] font-bold leading-snug text-wine md:text-[21px]">{role === "resident" ? "A better way to take care of home." : role === "technician" ? "Your next job is ready to review." : role === "coordinator" ? "Every repair, on the right track." : "Keep your building running smoothly."}</h2><p className="mt-1.5 max-w-[650px] text-xs leading-relaxed text-[#75524d]">{role === "resident" ? "Submit a request, suggest a specialist if you wish, and follow the work without unexpected charges." : role === "technician" ? "Accept assigned work, submit itemized estimates and document your progress." : role === "coordinator" ? "Choose a qualified technician only after manager approval. Verify the work before closing." : "Review incoming requests, approve responsibility and track costs from request to verified completion."}</p></div>
              <div className="shrink-0 text-right"><div className="text-[29px] font-bold tracking-tight text-wine md:text-[36px]">{openCount}</div><small className="text-[10px] text-muted md:text-xs">Open requests</small></div>
            </section>
            <div className="mb-3 grid grid-cols-2 gap-2 md:mb-5 md:grid-cols-4 md:gap-[13px]">
              {[
                ["Open requests", String(openCount), "Currently active", "▤"],
                ["Closed repairs", String(closedCount), "Verified & closed", "✓"],
                ["Pending budgets", String(pendingBudgets), "Awaiting decisions", "◷"],
                ["Paid expenses", `৳${paidTotal.toLocaleString("en-BD")}`, "Recorded paid only", "৳"],
              ].map(([label, value, note, icon]) => <div className="min-h-[100px] rounded-[14px] border border-line bg-white p-3 shadow-[0_3px_15px_#38171108] md:p-4" key={label}><div className="flex items-center justify-between gap-1 text-[11px] text-muted md:text-xs">{label}<span className="grid h-[22px] w-[22px] place-items-center rounded-lg bg-cream text-wine md:h-7 md:w-7">{icon}</span></div><div className="my-2 text-[21px] font-bold tracking-tight text-wine md:text-[27px]">{value}</div><small className="text-[10px] text-muted md:text-xs">{note}</small></div>)}
            </div>
            <div className="grid gap-3.5 lg:grid-cols-[1.4fr_1fr]">
              <section className="rounded-[14px] border border-line bg-white p-3.5 shadow-[0_3px_15px_#38171108] md:p-[19px]">
                <div className="mb-3 flex items-center justify-between"><h2 className="text-base font-bold">Recent maintenance</h2><button className="text-xs font-bold text-wine" onClick={() => navigate("tickets")}>All requests →</button></div>
                <TicketTable items={data.tickets.slice(0, 5)} />
              </section>
              <section className="rounded-[14px] border border-line bg-white p-3.5 shadow-[0_3px_15px_#38171108] md:p-[19px]">
                <h2 className="mb-3 text-base font-bold">Work requiring attention</h2>
                {[
                  ["New requests", data.tickets.filter((ticket) => ticket.status === "Submitted").length, "tickets"],
                  ["Awaiting verification", data.tickets.filter((ticket) => ticket.status === "Awaiting verification").length, "verification"],
                  ["Budgets to review", pendingBudgets, "purchases"],
                  ["Building messages", data.notices.length, "alerts"],
                ].map(([label, count, target]) => <button className="flex w-full items-center justify-between gap-3 border-t border-line py-3 text-left first:border-0 first:pt-1" key={String(label)} onClick={() => navigate(String(target))}><span><b className="block text-sm">{label}</b><small className="text-muted">{count} record{count === 1 ? "" : "s"}</small></span><span className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-wine">View</span></button>)}
              </section>
            </div>
          </>}

          {page === "tickets" && <>
            {pageHead(role === "resident" ? "My maintenance requests" : role === "technician" ? "My assignments" : "Maintenance requests", "Search, review and follow the entire repair lifecycle.")}
            <section className="rounded-[14px] border border-line bg-white p-3.5 shadow-[0_3px_15px_#38171108] md:p-[19px]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Requests</h2><input aria-label="Search requests" className="h-[34px] max-w-full rounded-lg border border-line px-2.5 text-xs" onChange={(event) => setSearch(event.target.value)} placeholder="Search records…" value={search} /></div>
              <TicketTable items={tickets} />
            </section>
          </>}
          {page === "residents" && <><div className="mb-5"><h1 className="text-2xl font-bold">Residents & profiles</h1><p className="mt-1.5 text-xs text-muted">Review resident accounts and request history.</p></div><SimpleTable headers={["Resident", "Unit", "Status"]} rows={data.residents.map((resident) => [resident.name, resident.unit ?? "—", resident.status ?? "Active"])} /></>}
          {page === "technicians" && <><div className="mb-5"><h1 className="text-2xl font-bold">Technician directory</h1><p className="mt-1.5 text-xs text-muted">Review available service specialists.</p></div><SimpleTable headers={["Technician", "Specialties", "Availability"]} rows={data.techs.map((tech) => [tech.name, tech.unit ?? "—", tech.status ?? "Available"])} /></>}
          {page === "purchases" && <><div className="mb-5"><h1 className="text-2xl font-bold">Cost approvals & payments</h1><p className="mt-1.5 text-xs text-muted">Review submitted budgets and recorded payment status.</p></div><SimpleTable headers={["Budget", "Request", "Status", "Total"]} rows={data.budgets.map((budget) => [budget.id, budget.ticket, budget.status, `৳${(budget.items.reduce((sum, item) => sum + item.qty * item.price, 0) + Number(budget.labor ?? 0)).toLocaleString("en-BD")}`])} /></>}
          {page === "alerts" && <><div className="mb-5"><h1 className="text-2xl font-bold">Notifications</h1><p className="mt-1.5 text-xs text-muted">Announcements and messages for your workspace.</p></div><div className="grid gap-3">{data.notices.map((notice) => <article className="rounded-xl border border-line bg-white p-4" key={notice.id}><div className="flex items-center justify-between gap-3"><h2 className="font-bold">{notice.title}</h2><small className="text-muted">{notice.at}</small></div><p className="mt-2 text-sm leading-relaxed text-muted">{notice.body}</p></article>)}{data.notices.length === 0 && <Empty />}</div></>}
          {page === "history" && <><div className="mb-5"><h1 className="text-2xl font-bold">History & reports</h1><p className="mt-1.5 text-xs text-muted">Recent activity across your authorized workspace.</p></div><div className="grid gap-3">{data.audit.map((event, index) => <article className="flex gap-3 border-l-2 border-[#ead9cc] py-1 pl-4" key={`${event.id}-${index}`}><div><p className="text-sm">{event.text}</p><small className="text-muted">{event.by} · {event.at}</small></div></article>)}{data.audit.length === 0 && <Empty />}</div></>}
          {page === "buildings" && <><div className="mb-5"><h1 className="text-2xl font-bold">Buildings & units</h1></div><SimpleTable headers={["Building", "Identifier"]} rows={data.buildings.map((building) => [building.name, building.id])} /></>}
          {page === "organizations" && <><div className="mb-5"><h1 className="text-2xl font-bold">Organizations</h1></div><SimpleTable headers={["Organization", "Units", "Status"]} rows={data.orgs.map((org) => [org.name, String(org.units), org.status])} /></>}
          {page === "plans" && <><div className="mb-5"><h1 className="text-2xl font-bold">Subscription plans</h1></div><SimpleTable headers={["Plan", "Monthly price", "Status"]} rows={data.plans.map((plan) => [plan.name, `৳${plan.price.toLocaleString("en-BD")}`, plan.status])} /></>}
          {page === "verification" && <><div className="mb-5"><h1 className="text-2xl font-bold">Quality verification</h1><p className="mt-1.5 text-xs text-muted">Review completed work before closing a request.</p></div><TicketTable items={data.tickets.filter((ticket) => ticket.status === "Awaiting verification")} /></>}
          {page === "schedule" && <><div className="mb-5"><h1 className="text-2xl font-bold">Team schedule</h1><p className="mt-1.5 text-xs text-muted">Upcoming work assignments.</p></div><TicketTable items={data.tickets.filter((ticket) => ticket.status === "Assigned" || ticket.status === "In progress")} /></>}
          {page === "billing" && <><div className="mb-5"><h1 className="text-2xl font-bold">Billing & invoices</h1><p className="mt-1.5 text-xs text-muted">Subscription billing is not connected to an invoice provider.</p></div><Empty /></>}
          {page === "profile" && <><div className="mb-5"><h1 className="text-2xl font-bold">My profile</h1></div><section className="rounded-[14px] border border-line bg-white p-5"><p><b>Name</b> · {user.name}</p><p className="mt-2"><b>Email</b> · {user.email}</p><p className="mt-2"><b>Role</b> · {roleNames[role]}</p></section></>}
          {page === "settings" && <><div className="mb-5"><h1 className="text-2xl font-bold">Settings</h1><p className="mt-1.5 text-xs text-muted">Manage your signed-in account and workspace preferences.</p></div><section className="rounded-[14px] border border-line bg-white p-5"><h2 className="mb-4 font-bold">Account</h2><p><b>Role</b> · {roleNames[role]}</p><p className="mt-2"><b>Name</b> · {user.name}</p><p className="mt-2"><b>Email</b> · {user.email}</p><p className="mt-2"><b>Organization</b> · {user.organization}</p><div className="mt-5 flex flex-wrap gap-2"><button className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-wine" onClick={() => setToast("Password changes are available in the connected API.")}>Change password</button><button className="rounded-lg bg-wine px-3 py-2 text-xs font-semibold text-white" onClick={() => void signOut()}>Sign out</button></div></section></>}
        </div>
      </main>

      <button aria-label="Open assistant" className="fixed bottom-3.5 right-3.5 z-30 rounded-full bg-wine px-4 py-3 text-xs font-bold text-white shadow-lg md:bottom-6 md:right-6">✧ <span className="hidden sm:inline">AI assistant</span></button>
      {newRequestOpen && <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 md:items-center md:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setNewRequestOpen(false); }}>
        <section aria-labelledby="request-title" aria-modal="true" className="max-h-[92dvh] w-full max-w-[730px] overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl md:rounded-2xl md:p-5" role="dialog">
          <div className="mb-4 flex items-center justify-between border-b border-line pb-3"><h2 className="text-lg font-bold" id="request-title">New maintenance request</h2><button aria-label="Close dialog" className="grid h-9 w-9 place-items-center rounded-lg border border-line text-wine" onClick={() => setNewRequestOpen(false)}>×</button></div>
          <form className="grid gap-3" onSubmit={(event) => void createRequest(event)}>
            <label className="grid gap-1.5 text-xs font-semibold">Issue title<input className="rounded-lg border border-[#dfd4cd] p-2.5 font-normal" name="title" required /></label>
            <label className="grid gap-1.5 text-xs font-semibold">Description<textarea className="min-h-[84px] resize-y rounded-lg border border-[#dfd4cd] p-2.5 font-normal" name="description" required /></label>
            {role === "manager" && <label className="grid gap-1.5 text-xs font-semibold">Location / resident<select className="rounded-lg border border-[#dfd4cd] bg-white p-2.5 font-normal" name="resident"><option value="">Common area</option>{data.residents.filter((resident) => resident.status === "Approved").map((resident) => <option key={resident.id} value={resident.id}>{resident.name} · {resident.unit}</option>)}</select></label>}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs font-semibold">Category<select className="rounded-lg border border-[#dfd4cd] bg-white p-2.5 font-normal" name="category">{["Plumbing", "Electrical", "AC / Appliance", "Carpentry", "General"].map((item) => <option key={item}>{item}</option>)}</select></label>
              <label className="grid gap-1.5 text-xs font-semibold">Priority<select className="rounded-lg border border-[#dfd4cd] bg-white p-2.5 font-normal" defaultValue="Medium" name="priority">{["Low", "Medium", "High", "Urgent"].map((item) => <option key={item}>{item}</option>)}</select></label>
            </div>
            <label className="grid gap-1.5 text-xs font-semibold">Preferred technician (optional)<select className="rounded-lg border border-[#dfd4cd] bg-white p-2.5 font-normal" name="preferred"><option value="">No preference</option>{data.techs.filter((tech) => tech.status !== "Inactive").map((tech) => <option key={tech.id} value={tech.id}>{tech.name}</option>)}</select></label>
            <p className="rounded-lg border border-[#efd8bb] bg-[#fff5e6] p-3 text-xs leading-relaxed text-[#6a4b37]">Your suggestion is not a booking. Manager reviews first, then Coordinator assigns.</p>
            <div className="mt-1 flex justify-end gap-2"><button className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-wine" onClick={() => setNewRequestOpen(false)} type="button">Cancel</button><button className="rounded-lg bg-wine px-3.5 py-2 text-xs font-semibold text-white" type="submit">Submit request</button></div>
          </form>
        </section>
      </div>}
      {toast && <div className="fixed bottom-20 left-1/2 z-[80] max-w-[90vw] -translate-x-1/2 rounded-lg bg-[#30211f] px-4 py-3 text-xs text-white shadow-lg" role="status">{toast}<button className="ml-3 font-bold" onClick={() => setToast("")}>×</button></div>}
    </div>
  );
}

function TicketTable({ items }: { items: Ticket[] }) {
  if (!items.length) return <Empty />;
  return <div className="overflow-x-auto"><table className="w-full border-collapse text-left text-[13px]"><thead className="hidden bg-[#faf6f1] text-[10px] uppercase tracking-wide text-muted md:table-header-group"><tr>{["Request", "Location", "Status", "Progress"].map((label) => <th className="px-2.5 py-3 font-bold" key={label}>{label}</th>)}</tr></thead><tbody className="block md:table-row-group">{items.map((ticket) => <tr className="my-2 block rounded-lg border border-line p-2.5 md:table-row md:border-0 md:p-0" key={ticket.id}><td className="block border-b border-[#f0e7e1] py-2 md:table-cell md:px-2.5 md:py-3"><span className="font-semibold">{ticket.title}</span><small className="mt-1 block text-muted">{ticket.id} · {ticket.category}</small></td><td className="flex justify-between gap-2 py-2 text-right md:table-cell md:px-2.5 md:py-3 md:text-left"><span className="text-[10px] font-semibold text-muted md:hidden">Location</span>{ticket.unit}</td><td className="flex justify-between gap-2 py-2 md:table-cell md:px-2.5 md:py-3"><span className="text-[10px] font-semibold text-muted md:hidden">Status</span><Status value={ticket.status} /></td><td className="flex items-center justify-between gap-2 py-2 text-right md:table-cell md:px-2.5 md:py-3 md:text-left"><span className="text-[10px] font-semibold text-muted md:hidden">Progress</span><div className="flex min-w-24 items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-[#f0e7df]"><span className="block h-full rounded-full bg-wine" style={{ width: `${ticket.progress}%` }} /></div><small className="text-muted">{ticket.progress}%</small></div></td></tr>)}</tbody></table></div>;
}

function SimpleTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  if (!rows.length) return <Empty />;
  return <div className="overflow-x-auto rounded-[14px] border border-line bg-white p-3.5 shadow-[0_3px_15px_#38171108] md:p-[19px]"><table className="w-full border-collapse text-left text-[13px]"><thead className="bg-[#faf6f1] text-[10px] uppercase tracking-wide text-muted"><tr>{headers.map((header) => <th className="px-2.5 py-3" key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr className="border-b border-[#f0e7e1] last:border-0" key={`${row[0]}-${index}`}>{row.map((cell, cellIndex) => <td className="px-2.5 py-3" key={`${cellIndex}-${cell}`}>{cellIndex === 2 ? <Status value={cell} /> : cell}</td>)}</tr>)}</tbody></table></div>;
}

function Empty() {
  return <div className="rounded-lg bg-[#faf6f1] p-6 text-center text-sm text-muted">No matching records.</div>;
}

export default App;
