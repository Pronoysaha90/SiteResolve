import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { calcBudgetTotal, makeAudit, makeId, nowStamp } from "../lib/api";
import type {
  Building,
  Invoice,
  MediaAttachment,
  Notice,
  Organization,
  PurchaseItem,
  PurchaseRequest,
  Resident,
  Snapshot,
  StateChange,
  SubscriptionPlan,
  Technician,
} from "../types";
import { CATEGORIES } from "../types";
import { EmptyState, Modal, StatusBadge, SvgIcon } from "./Icons";
import { Avatar, MediaGallery, MultiMediaPicker } from "./MediaWidgets";

type ApplyFn = (changes: StateChange[], message: string) => Promise<void>;

function SectionHead({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[24px] font-extrabold tracking-tight text-ink md:text-[27px]">{title}</h1>
        <p className="mt-1 text-[13px] text-muted">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

/* =========================== 1. RESIDENTS & APPROVALS =========================== */
export function ResidentsView({ snapshot, onApply }: { snapshot: Snapshot; onApply: ApplyFn }) {
  const { user, state } = snapshot;
  const canManage = user.role === "manager" || user.role === "super";
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Resident | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Resident | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const pending = state.residents.filter((r) => r.status === "Pending");
  const filtered = useMemo(
    () =>
      state.residents.filter((r) => {
        if (filter !== "All" && r.status !== filter) return false;
        if (!query.trim()) return true;
        return `${r.name} ${r.email ?? ""} ${r.unit ?? ""} ${r.phone ?? ""}`.toLowerCase().includes(query.toLowerCase());
      }),
    [state.residents, filter, query],
  );

  async function saveResident(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const id = editing?.id ?? makeId("RES");
    const rec: Resident = {
      id,
      name: String(form.get("name") ?? "").trim(),
      email: String(form.get("email") ?? "").trim(),
      phone: String(form.get("phone") ?? "").trim(),
      unit: String(form.get("unit") ?? "").trim(),
      buildingId: String(form.get("buildingId") ?? state.buildings[0]?.id ?? ""),
      status: editing?.status ?? "Approved",
      idDoc: editing?.idDoc ?? "verified-id.pdf",
      agreementDoc: editing?.agreementDoc ?? "rental-agreement.pdf",
      joinedAt: editing?.joinedAt ?? nowStamp().split(",")[0],
    };
    await onApply(
      [
        { collection: "residents", id, value: rec },
        makeAudit(user.name, `${editing ? "Updated" : "Added"} resident ${rec.name} (${rec.unit})`, "resident"),
      ],
      editing ? "Resident updated." : "Resident added.",
    );
    setModalOpen(false);
    setEditing(null);
  }

  return (
    <>
      <SectionHead
        title="Residents & Approvals"
        subtitle="Verify building signups, manage flat occupancy, and review resident profiles."
        action={
          canManage && (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-dark"
              onClick={() => { setEditing(null); setModalOpen(true); }}
              type="button"
            >
              <SvgIcon name="userPlus" className="h-4 w-4" />
              Add Resident
            </button>
          )
        }
      />

      {canManage && pending.length > 0 && (
        <section className="mb-5 rounded-2xl border border-[#efd9c0] bg-[#fff7eb] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[14px] font-extrabold text-wine">Pending Signup Approvals ({pending.length})</h2>
            <span className="text-[11px] font-semibold text-[#8c5a37]">Approve to activate login</span>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2">
            {pending.map((r) => {
              const b = state.buildings.find((item) => item.id === r.buildingId);
              return (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#efd9c0] bg-white p-3.5" key={r.id}>
                  <div className="min-w-0">
                    <strong className="block truncate text-[13.5px] font-bold text-ink">{r.name}</strong>
                    <small className="block text-[11.5px] text-muted">
                      {r.unit} {b ? `· ${b.name}` : ""} · {r.phone || r.email}
                    </small>
                    {(r.idDoc || r.agreementDoc) && (
                      <div className="mt-1 flex gap-1.5 text-[10px] font-semibold text-wine">
                        {r.idDoc && <span className="rounded bg-cream px-1.5 py-0.5">{r.idDoc}</span>}
                        {r.agreementDoc && <span className="rounded bg-cream px-1.5 py-0.5">{r.agreementDoc}</span>}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      className="rounded-lg bg-[#1f6246] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
                      onClick={() =>
                        void onApply(
                          [
                            { collection: "residents", id: r.id, value: { ...r, status: "Approved" } },
                            makeAudit(user.name, `Approved resident ${r.name} (${r.unit})`, "resident"),
                          ],
                          `${r.name} approved.`,
                        )
                      }
                      type="button"
                    >
                      Approve
                    </button>
                    <button
                      className="rounded-lg border border-[#e3b8b2] bg-white px-3 py-1.5 text-xs font-bold text-wine hover:bg-[#fae4e2]"
                      onClick={() => { setRejectTarget(r); setRejectReason(""); }}
                      type="button"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-white p-4 shadow-[0_3px_16px_rgba(56,23,17,0.04)] md:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {["All", "Approved", "Pending", "Inactive", "Rejected"].map((tab) => (
              <button
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  filter === tab ? "bg-wine text-white" : "bg-[#f5efe8] text-muted hover:text-ink"
                }`}
                key={tab}
                onClick={() => setFilter(tab)}
                type="button"
              >
                {tab}
              </button>
            ))}
          </div>
          <input
            className="field max-w-[240px] py-2 text-xs"
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, unit, phone…"
            value={query}
          />
        </div>

        {!filtered.length ? (
          <EmptyState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="bg-[#faf6f1] text-[10.5px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="rounded-l-lg px-3 py-3 font-bold">Resident</th>
                  <th className="px-3 py-3 font-bold">Building / Unit</th>
                  <th className="px-3 py-3 font-bold">Contact</th>
                  <th className="px-3 py-3 font-bold">Status</th>
                  {canManage && <th className="rounded-r-lg px-3 py-3 text-right font-bold">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => {
                  const b = state.buildings.find((item) => item.id === r.buildingId);
                  return (
                    <tr className="border-b border-[#f0e7e1] last:border-0" key={r.id}>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={r.name} size="sm" src={r.avatarUrl} />
                          <div>
                            <strong className="font-bold text-ink">{r.name}</strong>
                            <small className="block text-[11px] text-muted">{r.joinedAt ? `Joined ${r.joinedAt}` : r.id}</small>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-medium">
                        {r.unit ?? "—"}
                        {b && <small className="block text-[11px] text-muted">{b.name}</small>}
                      </td>
                      <td className="px-3 py-3 text-xs text-muted">
                        <span className="block">{r.email || "—"}</span>
                        <span className="block">{r.phone || ""}</span>
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge value={r.status ?? "Approved"} />
                        {r.rejectReason && <small className="mt-0.5 block text-[10.5px] text-wine">{r.rejectReason}</small>}
                      </td>
                      {canManage && (
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-bold text-ink hover:bg-cream hover:text-wine"
                              onClick={() => { setEditing(r); setModalOpen(true); }}
                              title="Edit"
                              type="button"
                            >
                              <SvgIcon name="edit" className="h-3.5 w-3.5" />
                            </button>
                            <button
                              className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-bold text-muted hover:bg-[#faf6f1] hover:text-ink"
                              onClick={() =>
                                void onApply(
                                  [
                                    {
                                      collection: "residents",
                                      id: r.id,
                                      value: { ...r, status: r.status === "Inactive" ? "Approved" : "Inactive" },
                                    },
                                    makeAudit(user.name, `${r.status === "Inactive" ? "Reactivated" : "Deactivated"} ${r.name}`, "resident"),
                                  ],
                                  r.status === "Inactive" ? "Resident reactivated." : "Resident deactivated (history kept).",
                                )
                              }
                              type="button"
                            >
                              {r.status === "Inactive" ? "Activate" : "Deactivate"}
                            </button>
                            <button
                              className="rounded-lg border border-[#efd0cc] px-2.5 py-1.5 text-[11px] font-bold text-wine hover:bg-[#fae4e2]"
                              onClick={() =>
                                void onApply(
                                  [
                                    { collection: "residents", id: r.id, op: "delete" },
                                    makeAudit(user.name, `Removed resident ${r.name}`, "resident"),
                                  ],
                                  "Resident removed.",
                                )
                              }
                              title="Delete"
                              type="button"
                            >
                              <SvgIcon name="trash" className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalOpen && (
        <Modal onClose={() => { setModalOpen(false); setEditing(null); }} title={editing ? "Edit Resident" : "Add Resident"}>
          <form className="grid gap-3" onSubmit={(e) => void saveResident(e)}>
            <label className="grid gap-1 text-xs font-semibold">Full Name<input className="field" defaultValue={editing?.name} name="name" required /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold">Email<input className="field" defaultValue={editing?.email} name="email" required type="email" /></label>
              <label className="grid gap-1 text-xs font-semibold">Phone<input className="field" defaultValue={editing?.phone} name="phone" required /></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold">
                Building
                <select className="field bg-white" defaultValue={editing?.buildingId ?? state.buildings[0]?.id} name="buildingId">
                  {state.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold">Flat / Unit<input className="field" defaultValue={editing?.unit} name="unit" placeholder="A-301" required /></label>
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <button className="rounded-xl border border-line px-4 py-2 text-xs font-bold text-ink" onClick={() => setModalOpen(false)} type="button">Cancel</button>
              <button className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark" type="submit">Save Resident</button>
            </div>
          </form>
        </Modal>
      )}

      {rejectTarget && (
        <Modal onClose={() => setRejectTarget(null)} title={`Reject ${rejectTarget.name}`}>
          <div className="grid gap-3">
            <label className="grid gap-1 text-xs font-semibold">
              Rejection reason (required)
              <textarea
                className="field min-h-[80px]"
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g., Rental agreement page missing or flat number mismatch…"
                value={rejectReason}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button className="rounded-xl border border-line px-4 py-2 text-xs font-bold" onClick={() => setRejectTarget(null)} type="button">Cancel</button>
              <button
                className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                disabled={!rejectReason.trim()}
                onClick={() => {
                  void onApply(
                    [
                      { collection: "residents", id: rejectTarget.id, value: { ...rejectTarget, status: "Rejected", rejectReason: rejectReason.trim() } },
                      makeAudit(user.name, `Rejected resident signup ${rejectTarget.name}`, "resident"),
                    ],
                    "Signup rejected.",
                  );
                  setRejectTarget(null);
                }}
                type="button"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

/* =========================== 2. BUILDINGS & UNITS =========================== */
export function BuildingsView({
  snapshot,
  onApply,
  onToast,
}: {
  snapshot: Snapshot;
  onApply: ApplyFn;
  onToast: (msg: string) => void;
}) {
  const { user, state } = snapshot;
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Building | null>(null);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const id = editing?.id ?? makeId("BLD");
    const defaultCode = `SR-${name.replace(/[^A-Za-z]/g, "").slice(0, 5).toUpperCase() || "BLD"}-${Math.floor(10 + Math.random() * 89)}`;
    const rec: Building = {
      id,
      name,
      code: String(form.get("code") ?? "").trim().toUpperCase() || editing?.code || defaultCode,
      address: String(form.get("address") ?? "").trim(),
      floors: Number(form.get("floors") ?? 4),
      units: Number(form.get("units") ?? 16),
      orgId: user.org,
    };
    await onApply(
      [
        { collection: "buildings", id, value: rec },
        makeAudit(user.name, `${editing ? "Updated" : "Added"} building ${rec.name} (${rec.code})`, "building"),
      ],
      editing ? "Building updated." : "Building created.",
    );
    setModalOpen(false);
    setEditing(null);
  }

  return (
    <>
      <SectionHead
        title="Buildings & Units"
        subtitle="Manage buildings and share each Building Code for resident signup verification."
        action={
          <button
            className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-dark"
            onClick={() => { setEditing(null); setModalOpen(true); }}
            type="button"
          >
            <SvgIcon name="plus" className="h-4 w-4" />
            Add Building
          </button>
        }
      />

      {!state.buildings.length ? (
        <EmptyState message="No buildings added yet." />
      ) : (
        <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {state.buildings.map((b) => {
            const ticketCount = state.tickets.filter((t) => t.buildingId === b.id).length;
            const residentCount = state.residents.filter((r) => r.buildingId === b.id && r.status === "Approved").length;
            return (
              <article className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-[0_3px_16px_rgba(56,23,17,0.04)]" key={b.id}>
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="grid h-10 w-10 place-items-center rounded-xl bg-cream text-wine">
                      <SvgIcon name="building" className="h-5 w-5" />
                    </div>
                    <div className="flex gap-1">
                      <button
                        aria-label="Edit building"
                        className="grid h-8 w-8 place-items-center rounded-lg border border-line text-muted hover:bg-cream hover:text-wine"
                        onClick={() => { setEditing(b); setModalOpen(true); }}
                        type="button"
                      >
                        <SvgIcon name="edit" className="h-3.5 w-3.5" />
                      </button>
                      <button
                        aria-label="Delete building"
                        className="grid h-8 w-8 place-items-center rounded-lg border border-[#efd0cc] text-wine hover:bg-[#fae4e2]"
                        onClick={() =>
                          void onApply(
                            [
                              { collection: "buildings", id: b.id, op: "delete" },
                              makeAudit(user.name, `Removed building ${b.name}`, "building"),
                            ],
                            "Building removed.",
                          )
                        }
                        type="button"
                      >
                        <SvgIcon name="trash" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <h2 className="mt-3 text-[17px] font-extrabold text-ink">{b.name}</h2>
                  <p className="mt-0.5 text-xs text-muted">{b.address || "Address not set"}</p>

                  <div className="mt-3 flex items-center justify-between rounded-xl border border-[#efe2d5] bg-[#faf7f3] px-3 py-2">
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">Building Code</span>
                      <code className="font-mono text-xs font-extrabold text-wine">{b.code || b.id}</code>
                    </div>
                    <button
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-wine ring-1 ring-line hover:bg-cream"
                      onClick={() => {
                        void navigator.clipboard?.writeText(b.code || b.id);
                        onToast(`Copied code ${b.code || b.id}`);
                      }}
                      type="button"
                    >
                      <SvgIcon name="copy" className="h-3 w-3" />
                      Copy
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#f0e7e1] pt-3 text-center text-xs">
                  <div><strong className="block text-ink">{b.units ?? 0}</strong><span className="text-[10.5px] text-muted">Units</span></div>
                  <div><strong className="block text-ink">{residentCount}</strong><span className="text-[10.5px] text-muted">Residents</span></div>
                  <div><strong className="block text-wine">{ticketCount}</strong><span className="text-[10.5px] text-muted">Tickets</span></div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <Modal onClose={() => { setModalOpen(false); setEditing(null); }} title={editing ? "Edit Building" : "Add Building"}>
          <form className="grid gap-3" onSubmit={(e) => void save(e)}>
            <label className="grid gap-1 text-xs font-semibold">Building Name<input className="field" defaultValue={editing?.name} name="name" placeholder="East Residency" required /></label>
            <label className="grid gap-1 text-xs font-semibold">Address<input className="field" defaultValue={editing?.address} name="address" placeholder="House, Road, Area" /></label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="grid gap-1 text-xs font-semibold">Building Code<input className="field uppercase" defaultValue={editing?.code} name="code" placeholder="Auto-generated" /></label>
              <label className="grid gap-1 text-xs font-semibold">Floors<input className="field" defaultValue={editing?.floors ?? 6} min={1} name="floors" type="number" /></label>
              <label className="grid gap-1 text-xs font-semibold">Total Units<input className="field" defaultValue={editing?.units ?? 24} min={1} name="units" type="number" /></label>
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <button className="rounded-xl border border-line px-4 py-2 text-xs font-bold" onClick={() => setModalOpen(false)} type="button">Cancel</button>
              <button className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark" type="submit">Save Building</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/* =========================== 3. TECHNICIAN DIRECTORY & BOARD =========================== */
export function TechniciansView({ snapshot, onApply }: { snapshot: Snapshot; onApply: ApplyFn }) {
  const { user, state } = snapshot;
  const canManage = user.role === "coordinator" || user.role === "manager" || user.role === "super";
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Technician | null>(null);
  const [skillsDraft, setSkillsDraft] = useState<string[]>([]);

  function openNew() {
    setEditing(null);
    setSkillsDraft(["Plumbing"]);
    setModalOpen(true);
  }

  function openEdit(t: Technician) {
    setEditing(t);
    setSkillsDraft(t.skills ?? (t.unit ? t.unit.split(",").map((s) => s.trim()) : []));
    setModalOpen(true);
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const id = editing?.id ?? makeId("TECH");
    const rec: Technician = {
      id,
      name: String(form.get("name") ?? "").trim(),
      phone: String(form.get("phone") ?? "").trim(),
      email: String(form.get("email") ?? "").trim(),
      skills: skillsDraft.length ? skillsDraft : ["General"],
      unit: skillsDraft.length ? skillsDraft.join(", ") : "General",
      status: String(form.get("status") ?? editing?.status ?? "Free"),
      rating: editing?.rating ?? 4.7,
      completedJobs: editing?.completedJobs ?? 0,
      buildingExp: editing?.buildingExp ?? state.buildings.map((b) => b.id).slice(0, 1),
    };
    await onApply(
      [
        { collection: "techs", id, value: rec },
        makeAudit(user.name, `${editing ? "Updated" : "Added"} technician ${rec.name}`, "team"),
      ],
      editing ? "Technician updated." : "Technician added.",
    );
    setModalOpen(false);
    setEditing(null);
  }

  return (
    <>
      <SectionHead
        title={user.role === "resident" ? "Available Specialists" : "Technician Directory & Duty Board"}
        subtitle={user.role === "resident" ? "Browse verified building specialists. Suggestions are confirmed by the Coordinator." : "Live Free / Busy / Off duty board with skill matching and workload counts."}
        action={
          canManage && (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-dark"
              onClick={openNew}
              type="button"
            >
              <SvgIcon name="userPlus" className="h-4 w-4" />
              Add Technician
            </button>
          )
        }
      />

      {!state.techs.length ? (
        <EmptyState />
      ) : (
        <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {state.techs.map((t) => {
            const activeJobs = state.tickets.filter(
              (tk) => tk.tech === t.id && !["Closed", "Rejected", "Completed", "Verified"].includes(tk.status),
            ).length;
            const skills = t.skills ?? (t.unit ? t.unit.split(",").map((s) => s.trim()) : ["General"]);
            return (
              <article className="rounded-2xl border border-line bg-white p-5 shadow-[0_3px_16px_rgba(56,23,17,0.04)]" key={t.id}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={t.name} size="md" src={t.avatarUrl} />
                    <div className="min-w-0">
                      <h2 className="truncate text-[16px] font-extrabold text-ink">{t.name}</h2>
                      <p className="mt-0.5 text-xs text-muted">{t.phone || t.email || "Staff specialist"}</p>
                    </div>
                  </div>
                  <StatusBadge value={t.status ?? "Free"} />
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {skills.map((skill) => (
                    <span className="rounded-lg bg-[#f6efe7] px-2 py-1 text-[11px] font-bold text-wine" key={skill}>{skill}</span>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#f0e7e1] pt-3 text-center text-xs">
                  <div><strong className="block text-wine">{activeJobs}</strong><span className="text-[10.5px] text-muted">Active</span></div>
                  <div><strong className="block text-ink">{t.completedJobs ?? 0}</strong><span className="text-[10.5px] text-muted">Done</span></div>
                  <div><strong className="block text-ink">{(t.rating ?? 4.7).toFixed(1)}★</strong><span className="text-[10.5px] text-muted">Rating</span></div>
                </div>

                {canManage && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0e7e1] pt-3">
                    <div className="flex gap-1">
                      {(["Free", "Busy", "Off duty"] as const).map((st) => (
                        <button
                          className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition ${
                            t.status === st ? "bg-wine text-white" : "bg-[#f5efe8] text-muted hover:text-ink"
                          }`}
                          key={st}
                          onClick={() =>
                            void onApply(
                              [
                                { collection: "techs", id: t.id, value: { ...t, status: st } },
                                makeAudit(user.name, `Set ${t.name} status to ${st}`, "team"),
                              ],
                              `${t.name} marked ${st}.`,
                            )
                          }
                          type="button"
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1">
                      <button className="rounded-lg border border-line p-1.5 text-muted hover:bg-cream hover:text-wine" onClick={() => openEdit(t)} type="button"><SvgIcon name="edit" className="h-3.5 w-3.5" /></button>
                      <button
                        className="rounded-lg border border-[#efd0cc] p-1.5 text-wine hover:bg-[#fae4e2]"
                        onClick={() =>
                          void onApply(
                            [
                              { collection: "techs", id: t.id, op: "delete" },
                              makeAudit(user.name, `Removed technician ${t.name}`, "team"),
                            ],
                            "Technician removed.",
                          )
                        }
                        type="button"
                      >
                        <SvgIcon name="trash" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <Modal onClose={() => setModalOpen(false)} title={editing ? "Edit Technician" : "Add Technician"}>
          <form className="grid gap-3" onSubmit={(e) => void save(e)}>
            <label className="grid gap-1 text-xs font-semibold">Full Name<input className="field" defaultValue={editing?.name} name="name" required /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold">Phone<input className="field" defaultValue={editing?.phone} name="phone" required /></label>
              <label className="grid gap-1 text-xs font-semibold">Email<input className="field" defaultValue={editing?.email} name="email" type="email" /></label>
            </div>
            <label className="grid gap-1 text-xs font-semibold">
              Duty Status
              <select className="field bg-white" defaultValue={editing?.status ?? "Free"} name="status">
                {["Free", "Busy", "Off duty"].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <div className="grid gap-1.5 text-xs font-semibold">
              <span>Skills</span>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.filter((c) => c !== "General").map((skill) => {
                  const on = skillsDraft.includes(skill);
                  return (
                    <button
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        on ? "border-wine bg-wine text-white" : "border-line bg-white text-muted hover:text-wine"
                      }`}
                      key={skill}
                      onClick={() => setSkillsDraft((prev) => (prev.includes(skill) ? prev.filter((x) => x !== skill) : [...prev, skill]))}
                      type="button"
                    >
                      {skill}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <button className="rounded-xl border border-line px-4 py-2 text-xs font-bold" onClick={() => setModalOpen(false)} type="button">Cancel</button>
              <button className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark" type="submit">Save Technician</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/* =========================== 4. PURCHASES & COST APPROVALS =========================== */
export function PurchasesView({
  snapshot,
  onApply,
  initialTicketId,
  onClearInitialTicket,
}: {
  snapshot: Snapshot;
  onApply: ApplyFn;
  initialTicketId?: string;
  onClearInitialTicket?: () => void;
}) {
  const { user, state } = snapshot;
  const [modalOpen, setModalOpen] = useState(Boolean(initialTicketId));
  const [ticketId, setTicketId] = useState(initialTicketId || state.tickets[0]?.id || "");
  const [memoRef, setMemoRef] = useState("");
  const [labor, setLabor] = useState(0);
  const [items, setItems] = useState<PurchaseItem[]>([{ name: "", qty: 1, price: 0 }]);

  const canCreate = ["technician", "coordinator", "manager", "super"].includes(user.role);
  const canDecide = ["manager", "coordinator", "resident", "super"].includes(user.role);

  function closeModal() {
    setModalOpen(false);
    onClearInitialTicket?.();
  }

  async function saveMemo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const id = makeId("PR");
    const rec: PurchaseRequest = {
      id,
      ticket: ticketId || state.tickets[0]?.id || "N/A",
      requestedBy: user.name,
      status: "Submitted",
      payer: "Unassigned",
      items: items.filter((it) => (it.name ?? "").trim() || it.price > 0),
      labor,
      memoRef: memoRef || `MEMO-${Math.floor(1000 + Math.random() * 8999)}`,
      paid: false,
      at: nowStamp(),
    };
    await onApply(
      [
        { collection: "budgets", id, value: rec },
        makeAudit(user.name, `Submitted purchase memo ${id} for ${rec.ticket}`, "purchase"),
      ],
      "Purchase memo submitted.",
    );
    closeModal();
    setItems([{ name: "", qty: 1, price: 0 }]);
    setLabor(0);
    setMemoRef("");
  }

  return (
    <>
      <SectionHead
        title="Cost Approvals & Purchases"
        subtitle="Itemized repair memos, owner/tenant responsibility tracking, and receipt records (no online payment in v1)."
        action={
          canCreate && (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-dark"
              onClick={() => setModalOpen(true)}
              type="button"
            >
              <SvgIcon name="plus" className="h-4 w-4" />
              New Purchase Memo
            </button>
          )
        }
      />

      {!state.budgets.length ? (
        <EmptyState message="No purchase memos submitted yet." />
      ) : (
        <div className="grid gap-3.5">
          {state.budgets.map((b) => {
            const total = calcBudgetTotal(b.items, b.labor);
            return (
              <article className="rounded-2xl border border-line bg-white p-4 shadow-[0_3px_16px_rgba(56,23,17,0.04)] md:p-5" key={b.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-wine">{b.id}</span>
                      <StatusBadge value={b.paid ? "Paid" : b.status} />
                      <span className="rounded-full bg-[#f5efe8] px-2.5 py-0.5 text-[11px] font-bold text-ink">
                        Payer: {b.payer ?? "Unassigned"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Ticket <strong className="text-ink">{b.ticket}</strong> · Memo: {b.memoRef || "—"}
                      {b.receiptRef ? ` · Receipt: ${b.receiptRef}` : ""} · By {b.requestedBy || "Staff"}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-extrabold text-wine">৳{total.toLocaleString("en-BD")}</div>
                    <small className="text-[11px] text-muted">Incl. ৳{Number(b.labor ?? 0).toLocaleString("en-BD")} labor</small>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2 border-t border-[#f0e7e1] pt-3 text-xs">
                  {b.items.map((it, idx) => (
                    <span className="rounded-lg bg-[#faf7f3] px-2.5 py-1 font-medium text-ink ring-1 ring-line" key={idx}>
                      {it.name || `Item ${idx + 1}`} · {it.qty} × ৳{it.price}
                    </span>
                  ))}
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0e7e1] pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(user.role === "manager" || user.role === "super") && !b.paid && (
                      <div className="flex items-center gap-1 rounded-xl border border-line bg-[#faf7f3] p-1">
                        {(["Owner", "Tenant"] as const).map((p) => (
                          <button
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${b.payer === p ? "bg-wine text-white" : "text-muted hover:text-ink"}`}
                            key={p}
                            onClick={() =>
                              void onApply(
                                [
                                  { collection: "budgets", id: b.id, value: { ...b, payer: p } },
                                  makeAudit(user.name, `Set ${b.id} payer to ${p}`, "purchase"),
                                ],
                                `Assigned payer: ${p}.`,
                              )
                            }
                            type="button"
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    )}

                    {canDecide && !b.paid && b.status !== "Approved" && b.status !== "Declined" && (
                      <>
                        <button
                          className="rounded-xl bg-[#1f6246] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
                          onClick={() =>
                            void onApply(
                              [
                                {
                                  collection: "budgets",
                                  id: b.id,
                                  value: { ...b, status: user.role === "coordinator" ? "Reviewed" : "Approved" },
                                },
                                makeAudit(user.name, `${user.role === "coordinator" ? "Reviewed" : "Approved"} memo ${b.id}`, "purchase"),
                              ],
                              user.role === "coordinator" ? "Memo forwarded for approval." : "Memo approved.",
                            )
                          }
                          type="button"
                        >
                          {user.role === "coordinator" ? "Verify & Forward" : "Approve"}
                        </button>
                        <button
                          className="rounded-xl border border-[#e3b8b2] bg-white px-3 py-1.5 text-xs font-bold text-wine hover:bg-[#fae4e2]"
                          onClick={() =>
                            void onApply(
                              [
                                { collection: "budgets", id: b.id, value: { ...b, status: "Declined" } },
                                makeAudit(user.name, `Declined memo ${b.id}`, "purchase"),
                              ],
                              "Memo declined.",
                            )
                          }
                          type="button"
                        >
                          Decline
                        </button>
                      </>
                    )}

                    {(user.role === "manager" || user.role === "super") && b.status === "Approved" && !b.paid && (
                      <button
                        className="rounded-xl bg-wine px-3 py-1.5 text-xs font-bold text-white hover:bg-dark"
                        onClick={() =>
                          void onApply(
                            [
                              {
                                collection: "budgets",
                                id: b.id,
                                value: { ...b, paid: true, status: "Paid", receiptRef: `RCPT-${Math.floor(1000 + Math.random() * 8999)}` },
                              },
                              makeAudit(user.name, `Recorded payment receipt for ${b.id}`, "purchase"),
                            ],
                            "Marked paid & receipt logged.",
                          )
                        }
                        type="button"
                      >
                        Record Paid + Receipt
                      </button>
                    )}
                  </div>

                  {canCreate && !b.paid && (
                    <button
                      className="inline-flex items-center gap-1 rounded-lg border border-[#efd0cc] px-2.5 py-1.5 text-[11px] font-bold text-wine hover:bg-[#fae4e2]"
                      onClick={() =>
                        void onApply(
                          [
                            { collection: "budgets", id: b.id, op: "delete" },
                            makeAudit(user.name, `Deleted purchase memo ${b.id}`, "purchase"),
                          ],
                          "Purchase memo removed.",
                        )
                      }
                      type="button"
                    >
                      <SvgIcon name="trash" className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <Modal onClose={closeModal} title="New Purchase Memo">
          <form className="grid gap-3" onSubmit={(e) => void saveMemo(e)}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold">
                Linked Ticket
                <select className="field bg-white" onChange={(e) => setTicketId(e.target.value)} value={ticketId}>
                  {state.tickets.map((t) => <option key={t.id} value={t.id}>{t.id} · {t.title}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Memo Reference
                <input className="field" onChange={(e) => setMemoRef(e.target.value)} placeholder="MEMO-4501" value={memoRef} />
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Materials / Parts</span>
                <button
                  className="text-wine hover:underline"
                  onClick={() => setItems((prev) => [...prev, { name: "", qty: 1, price: 0 }])}
                  type="button"
                >
                  + Add item
                </button>
              </div>
              {items.map((it, idx) => (
                <div className="grid grid-cols-[1fr_70px_100px_34px] gap-2" key={idx}>
                  <input
                    className="field py-2 text-xs"
                    onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                    placeholder="Item name"
                    required
                    value={it.name ?? ""}
                  />
                  <input
                    className="field py-2 text-xs"
                    min={1}
                    onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, qty: Number(e.target.value) } : x)))}
                    type="number"
                    value={it.qty}
                  />
                  <input
                    className="field py-2 text-xs"
                    min={0}
                    onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, price: Number(e.target.value) } : x)))}
                    placeholder="৳ price"
                    type="number"
                    value={it.price}
                  />
                  <button
                    className="grid place-items-center rounded-lg border border-line text-muted hover:text-wine"
                    onClick={() => setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))}
                    type="button"
                  >
                    <SvgIcon name="close" className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <label className="grid gap-1 text-xs font-semibold">
              Labor charge (৳)
              <input className="field" min={0} onChange={(e) => setLabor(Number(e.target.value))} type="number" value={labor} />
            </label>

            <div className="flex items-center justify-between rounded-xl bg-cream/70 px-3.5 py-2.5 text-sm font-extrabold text-wine">
              <span>Estimated Total</span>
              <span>৳{calcBudgetTotal(items, labor).toLocaleString("en-BD")}</span>
            </div>

            <div className="mt-1 flex justify-end gap-2">
              <button className="rounded-xl border border-line px-4 py-2 text-xs font-bold" onClick={closeModal} type="button">Cancel</button>
              <button className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark" type="submit">Submit Memo</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/* =========================== 5. SUPER ADMIN: ORGANIZATIONS =========================== */
export function OrganizationsView({ snapshot, onApply }: { snapshot: Snapshot; onApply: ApplyFn }) {
  const { user, state } = snapshot;
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Organization | null>(null);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const id = editing?.id ?? makeId("ORG");
    const rec: Organization = {
      id,
      name: String(form.get("name") ?? "").trim(),
      code: String(form.get("code") ?? "").trim() || editing?.code || `ORG-${Math.floor(100 + Math.random() * 899)}`,
      manager: String(form.get("manager") ?? "").trim(),
      units: Number(form.get("units") ?? 20),
      status: String(form.get("status") ?? "Active"),
    };
    await onApply(
      [
        { collection: "orgs", id, value: rec },
        makeAudit(user.name, `${editing ? "Updated" : "Added"} organization ${rec.name}`, "platform"),
      ],
      editing ? "Organization updated." : "Organization created.",
    );
    setModalOpen(false);
    setEditing(null);
  }

  return (
    <>
      <SectionHead
        title="Organizations"
        subtitle="Onboard property organizations, assign managers, and control workspace status."
        action={
          <button
            className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-dark"
            onClick={() => { setEditing(null); setModalOpen(true); }}
            type="button"
          >
            <SvgIcon name="plus" className="h-4 w-4" />
            Add Organization
          </button>
        }
      />

      <section className="overflow-x-auto rounded-2xl border border-line bg-white p-4 shadow-[0_3px_16px_rgba(56,23,17,0.04)] md:p-5">
        {!state.orgs.length ? (
          <EmptyState />
        ) : (
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-[#faf6f1] text-[10.5px] uppercase tracking-wider text-muted">
              <tr>
                <th className="rounded-l-lg px-3 py-3 font-bold">Organization</th>
                <th className="px-3 py-3 font-bold">Manager</th>
                <th className="px-3 py-3 font-bold">Units</th>
                <th className="px-3 py-3 font-bold">Status</th>
                <th className="rounded-r-lg px-3 py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {state.orgs.map((o) => (
                <tr className="border-b border-[#f0e7e1] last:border-0" key={o.id}>
                  <td className="px-3 py-3.5">
                    <strong className="font-bold text-ink">{o.name}</strong>
                    <small className="block font-mono text-[10.5px] text-muted">{o.code || o.id}</small>
                  </td>
                  <td className="px-3 py-3.5 text-muted">{o.manager || "—"}</td>
                  <td className="px-3 py-3.5 font-semibold">{o.units}</td>
                  <td className="px-3 py-3.5"><StatusBadge value={o.status} /></td>
                  <td className="px-3 py-3.5 text-right">
                    <div className="inline-flex gap-1.5">
                      <button className="rounded-lg border border-line px-2.5 py-1.5 text-muted hover:bg-cream hover:text-wine" onClick={() => { setEditing(o); setModalOpen(true); }} type="button"><SvgIcon name="edit" className="h-3.5 w-3.5" /></button>
                      <button
                        className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-bold text-ink hover:bg-[#faf6f1]"
                        onClick={() =>
                          void onApply(
                            [
                              { collection: "orgs", id: o.id, value: { ...o, status: o.status === "Suspended" ? "Active" : "Suspended" } },
                              makeAudit(user.name, `${o.status === "Suspended" ? "Activated" : "Suspended"} ${o.name}`, "platform"),
                            ],
                            o.status === "Suspended" ? "Organization activated." : "Organization suspended.",
                          )
                        }
                        type="button"
                      >
                        {o.status === "Suspended" ? "Activate" : "Suspend"}
                      </button>
                      <button
                        className="rounded-lg border border-[#efd0cc] px-2.5 py-1.5 text-wine hover:bg-[#fae4e2]"
                        onClick={() =>
                          void onApply(
                            [
                              { collection: "orgs", id: o.id, op: "delete" },
                              makeAudit(user.name, `Removed organization ${o.name}`, "platform"),
                            ],
                            "Organization removed.",
                          )
                        }
                        type="button"
                      >
                        <SvgIcon name="trash" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {modalOpen && (
        <Modal onClose={() => setModalOpen(false)} title={editing ? "Edit Organization" : "Add Organization"}>
          <form className="grid gap-3" onSubmit={(e) => void save(e)}>
            <label className="grid gap-1 text-xs font-semibold">Organization Name<input className="field" defaultValue={editing?.name} name="name" required /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold">Org Code<input className="field uppercase" defaultValue={editing?.code} name="code" placeholder="ORG-003" /></label>
              <label className="grid gap-1 text-xs font-semibold">Units<input className="field" defaultValue={editing?.units ?? 24} min={1} name="units" type="number" /></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold">Assigned Manager<input className="field" defaultValue={editing?.manager} name="manager" placeholder="Manager name" /></label>
              <label className="grid gap-1 text-xs font-semibold">
                Status
                <select className="field bg-white" defaultValue={editing?.status ?? "Active"} name="status">
                  {["Active", "Trial", "Suspended"].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <button className="rounded-xl border border-line px-4 py-2 text-xs font-bold" onClick={() => setModalOpen(false)} type="button">Cancel</button>
              <button className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark" type="submit">Save</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/* =========================== 6. SUPER ADMIN: SUBSCRIPTION PLANS =========================== */
export function PlansView({ snapshot, onApply }: { snapshot: Snapshot; onApply: ApplyFn }) {
  const { user, state } = snapshot;
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SubscriptionPlan | null>(null);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const id = editing?.id ?? makeId("PLN");
    const rec: SubscriptionPlan = {
      id,
      name: String(form.get("name") ?? "").trim(),
      price: Number(form.get("price") ?? 0),
      maxUnits: Number(form.get("maxUnits") ?? 50),
      status: String(form.get("status") ?? "Active"),
    };
    await onApply(
      [
        { collection: "plans", id, value: rec },
        makeAudit(user.name, `${editing ? "Updated" : "Created"} plan ${rec.name}`, "platform"),
      ],
      editing ? "Plan updated." : "Plan created.",
    );
    setModalOpen(false);
    setEditing(null);
  }

  return (
    <>
      <SectionHead
        title="Subscription Plans"
        subtitle="Create, edit, or retire SaaS tiers for property organizations."
        action={
          <button
            className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-dark"
            onClick={() => { setEditing(null); setModalOpen(true); }}
            type="button"
          >
            <SvgIcon name="plus" className="h-4 w-4" />
            Add Plan
          </button>
        }
      />

      <div className="grid gap-3.5 md:grid-cols-3">
        {state.plans.map((p) => (
          <article className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-[0_3px_16px_rgba(56,23,17,0.04)]" key={p.id}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[18px] font-extrabold text-ink">{p.name}</h2>
                <StatusBadge value={p.status} />
              </div>
              <div className="mt-3 text-[30px] font-extrabold tracking-tight text-wine">
                ৳{p.price.toLocaleString("en-BD")}
                <span className="text-xs font-semibold text-muted"> / month</span>
              </div>
              <p className="mt-1 text-xs font-medium text-muted">Up to {p.maxUnits ?? "∞"} units</p>
            </div>
            <div className="mt-5 flex gap-2 border-t border-[#f0e7e1] pt-3">
              <button className="flex-1 rounded-xl border border-line px-3 py-2 text-xs font-bold text-ink hover:bg-cream hover:text-wine" onClick={() => { setEditing(p); setModalOpen(true); }} type="button">Edit</button>
              <button
                className="rounded-xl border border-[#efd0cc] px-3 py-2 text-xs font-bold text-wine hover:bg-[#fae4e2]"
                onClick={() =>
                  void onApply(
                    [
                      { collection: "plans", id: p.id, op: "delete" },
                      makeAudit(user.name, `Deleted plan ${p.name}`, "platform"),
                    ],
                    "Plan deleted.",
                  )
                }
                type="button"
              >
                <SvgIcon name="trash" className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>

      {modalOpen && (
        <Modal onClose={() => setModalOpen(false)} title={editing ? "Edit Plan" : "Add Plan"}>
          <form className="grid gap-3" onSubmit={(e) => void save(e)}>
            <label className="grid gap-1 text-xs font-semibold">Plan Name<input className="field" defaultValue={editing?.name} name="name" required /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold">Monthly Price (৳)<input className="field" defaultValue={editing?.price ?? 2990} min={0} name="price" type="number" required /></label>
              <label className="grid gap-1 text-xs font-semibold">Max Units<input className="field" defaultValue={editing?.maxUnits ?? 50} min={1} name="maxUnits" type="number" /></label>
            </div>
            <label className="grid gap-1 text-xs font-semibold">
              Status
              <select className="field bg-white" defaultValue={editing?.status ?? "Active"} name="status">
                {["Active", "Inactive"].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <div className="mt-2 flex justify-end gap-2">
              <button className="rounded-xl border border-line px-4 py-2 text-xs font-bold" onClick={() => setModalOpen(false)} type="button">Cancel</button>
              <button className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark" type="submit">Save Plan</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/* =========================== 7. BILLING & INVOICES =========================== */
export function BillingView({ snapshot, onApply }: { snapshot: Snapshot; onApply: ApplyFn }) {
  const { user, state } = snapshot;
  const invoices = state.invoices ?? [];
  const [modalOpen, setModalOpen] = useState(false);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const id = makeId("INV");
    const rec: Invoice = {
      id,
      org: String(form.get("org") ?? ""),
      plan: String(form.get("plan") ?? ""),
      amount: Number(form.get("amount") ?? 0),
      period: String(form.get("period") ?? "Jan 2027"),
      status: "Pending",
    };
    await onApply(
      [
        { collection: "invoices", id, value: rec },
        makeAudit(user.name, `Created invoice ${id} for ${rec.org}`, "platform"),
      ],
      "Invoice created.",
    );
    setModalOpen(false);
  }

  return (
    <>
      <SectionHead
        title="Billing & Invoices"
        subtitle="Track manual subscription invoices (online gateway connects in a later phase)."
        action={
          <button
            className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-dark"
            onClick={() => setModalOpen(true)}
            type="button"
          >
            <SvgIcon name="plus" className="h-4 w-4" />
            New Invoice
          </button>
        }
      />

      <section className="overflow-x-auto rounded-2xl border border-line bg-white p-4 shadow-[0_3px_16px_rgba(56,23,17,0.04)] md:p-5">
        {!invoices.length ? (
          <EmptyState message="No invoices yet." />
        ) : (
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-[#faf6f1] text-[10.5px] uppercase tracking-wider text-muted">
              <tr>
                <th className="rounded-l-lg px-3 py-3 font-bold">Invoice</th>
                <th className="px-3 py-3 font-bold">Organization</th>
                <th className="px-3 py-3 font-bold">Plan</th>
                <th className="px-3 py-3 font-bold">Amount</th>
                <th className="px-3 py-3 font-bold">Status</th>
                <th className="rounded-r-lg px-3 py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr className="border-b border-[#f0e7e1] last:border-0" key={inv.id}>
                  <td className="px-3 py-3 font-mono text-xs font-bold text-wine">{inv.id}<span className="block font-sans font-normal text-muted">{inv.period}</span></td>
                  <td className="px-3 py-3 font-semibold">{inv.org}</td>
                  <td className="px-3 py-3 text-muted">{inv.plan}</td>
                  <td className="px-3 py-3 font-bold">৳{inv.amount.toLocaleString("en-BD")}</td>
                  <td className="px-3 py-3"><StatusBadge value={inv.status} /></td>
                  <td className="px-3 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      {inv.status !== "Paid" && (
                        <button
                          className="rounded-lg bg-[#1f6246] px-2.5 py-1 text-[11px] font-bold text-white"
                          onClick={() =>
                            void onApply(
                              [
                                { collection: "invoices", id: inv.id, value: { ...inv, status: "Paid" } },
                                makeAudit(user.name, `Marked invoice ${inv.id} paid`, "platform"),
                              ],
                              "Invoice marked paid.",
                            )
                          }
                          type="button"
                        >
                          Mark Paid
                        </button>
                      )}
                      <button
                        className="rounded-lg border border-[#efd0cc] px-2 py-1 text-wine hover:bg-[#fae4e2]"
                        onClick={() =>
                          void onApply(
                            [{ collection: "invoices", id: inv.id, op: "delete" }],
                            "Invoice deleted.",
                          )
                        }
                        type="button"
                      >
                        <SvgIcon name="trash" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {modalOpen && (
        <Modal onClose={() => setModalOpen(false)} title="Create Invoice">
          <form className="grid gap-3" onSubmit={(e) => void save(e)}>
            <label className="grid gap-1 text-xs font-semibold">
              Organization
              <select className="field bg-white" name="org">
                {state.orgs.map((o) => <option key={o.id} value={o.name}>{o.name}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="grid gap-1 text-xs font-semibold">
                Plan
                <select className="field bg-white" name="plan">
                  {state.plans.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold">Amount (৳)<input className="field" defaultValue={4990} min={0} name="amount" required type="number" /></label>
              <label className="grid gap-1 text-xs font-semibold">Period<input className="field" defaultValue="Jan 2027" name="period" required /></label>
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <button className="rounded-xl border border-line px-4 py-2 text-xs font-bold" onClick={() => setModalOpen(false)} type="button">Cancel</button>
              <button className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark" type="submit">Create</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/* =========================== 8. ANNOUNCEMENTS & NOTIFICATIONS (CLICKABLE POPUP + MEDIA) =========================== */
export function NoticesView({ snapshot, onApply }: { snapshot: Snapshot; onApply: ApplyFn }) {
  const { user, state } = snapshot;
  const canSend = ["manager", "super", "coordinator"].includes(user.role);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeNotice, setActiveNotice] = useState<Notice | null>(null);
  const [noticeMedia, setNoticeMedia] = useState<MediaAttachment[]>([]);

  async function sendNotice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const id = makeId("NTC");
    const rec: Notice = {
      id,
      title: String(form.get("title") ?? "").trim(),
      body: String(form.get("body") ?? "").trim(),
      channel: String(form.get("channel") ?? "In-app") as Notice["channel"],
      targets: [String(form.get("target") ?? "All residents")],
      at: nowStamp(),
      author: user.name,
      read: [],
      media: noticeMedia,
    };
    await onApply(
      [
        { collection: "notices", id, value: rec },
        makeAudit(user.name, `Sent announcement "${rec.title}" (${rec.channel})`, "notice"),
      ],
      "Announcement sent.",
    );
    setModalOpen(false);
    setNoticeMedia([]);
  }

  function openNoticePopup(n: Notice) {
    setActiveNotice(n);
    if (!n.read.includes(user.profile)) {
      void onApply(
        [{ collection: "notices", id: n.id, value: { ...n, read: [...n.read, user.profile] } }],
        "Marked as read.",
      );
    }
  }

  return (
    <>
      <SectionHead
        title="Notifications & Notices"
        subtitle="Click any notice to open full details, attached photos, and videos."
        action={
          canSend && (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-dark"
              onClick={() => setModalOpen(true)}
              type="button"
            >
              <SvgIcon name="send" className="h-4 w-4" />
              New Notice
            </button>
          )
        }
      />

      {!state.notices.length ? (
        <EmptyState message="No notices posted yet." />
      ) : (
        <div className="grid gap-3">
          {state.notices.map((n) => {
            const isRead = n.read.includes(user.profile);
            const mediaCount = n.media?.length ?? 0;
            return (
              <article
                className={`cursor-pointer rounded-2xl border p-4 transition hover:border-wine/40 hover:shadow-md md:p-5 ${
                  isRead ? "border-line bg-white" : "border-[#efd9c0] bg-[#fffaf2]"
                }`}
                key={n.id}
                onClick={() => openNoticePopup(n)}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {!isRead && <span className="h-2.5 w-2.5 rounded-full bg-wine" />}
                      <h2 className="text-[15.5px] font-bold text-ink">{n.title}</h2>
                      <span className="rounded-full bg-[#f5efe8] px-2 py-0.5 text-[10.5px] font-bold text-wine">{n.channel ?? "In-app"}</span>
                      {mediaCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2 py-0.5 text-[10.5px] font-bold text-wine">
                          <SvgIcon name="upload" className="h-3 w-3" />
                          {mediaCount} file{mediaCount === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>
                    <small className="mt-0.5 block text-[11px] text-muted">{n.at} · To: {n.targets.join(", ")}</small>
                  </div>
                  <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      className="rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-bold text-wine hover:bg-cream"
                      onClick={() => openNoticePopup(n)}
                      type="button"
                    >
                      Open
                    </button>
                    {canSend && (
                      <button
                        className="rounded-lg border border-[#efd0cc] bg-white p-1.5 text-wine hover:bg-[#fae4e2]"
                        onClick={() =>
                          void onApply(
                            [
                              { collection: "notices", id: n.id, op: "delete" },
                              makeAudit(user.name, `Deleted announcement "${n.title}"`, "notice"),
                            ],
                            "Notice deleted.",
                          )
                        }
                        type="button"
                      >
                        <SvgIcon name="trash" className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-ink/80">{n.body}</p>
              </article>
            );
          })}
        </div>
      )}

      {/* FULL NOTIFICATION POPUP MODAL (with Images & Videos) */}
      {activeNotice && (
        <Modal maxWidth="max-w-[660px]" onClose={() => setActiveNotice(null)} title={activeNotice.title}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span className="rounded-full bg-cream px-2.5 py-0.5 font-bold text-wine">{activeNotice.channel ?? "In-app"}</span>
              <span>{activeNotice.at}</span>
              <span>· To: <strong className="text-ink">{activeNotice.targets.join(", ")}</strong></span>
              {activeNotice.author && <span>· By <strong className="text-ink">{activeNotice.author}</strong></span>}
            </div>
            <p className="whitespace-pre-line rounded-2xl border border-line bg-[#fcfaf8] p-4 text-[14px] leading-relaxed text-ink">
              {activeNotice.body}
            </p>
            {activeNotice.media && activeNotice.media.length > 0 && (
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted">
                  Attached Media ({activeNotice.media.length})
                </h3>
                <MediaGallery files={activeNotice.media} />
              </div>
            )}
            <div className="flex justify-end pt-2">
              <button className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white" onClick={() => setActiveNotice(null)} type="button">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modalOpen && (
        <Modal maxWidth="max-w-[620px]" onClose={() => { setModalOpen(false); setNoticeMedia([]); }} title="Send Notice / Announcement">
          <form className="grid gap-3.5" onSubmit={(e) => void sendNotice(e)}>
            <label className="grid gap-1 text-xs font-semibold">Title<input className="field" name="title" placeholder="e.g., Lift maintenance notice" required /></label>
            <label className="grid gap-1 text-xs font-semibold">Message<textarea className="field min-h-[96px]" name="body" required /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold">
                Target Audience
                <select className="field bg-white" name="target">
                  <option>All residents</option>
                  <option>All technicians</option>
                  {state.buildings.map((b) => <option key={b.id}>{b.name}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Channel
                <select className="field bg-white" name="channel">
                  <option>In-app</option>
                  <option>SMS</option>
                  <option>Both</option>
                </select>
              </label>
            </div>
            <MultiMediaPicker
              files={noticeMedia}
              kind="notice"
              label="Attach photos / videos (optional)"
              onChange={setNoticeMedia}
            />
            <div className="mt-2 flex justify-end gap-2">
              <button className="rounded-xl border border-line px-4 py-2 text-xs font-bold" onClick={() => setModalOpen(false)} type="button">Cancel</button>
              <button className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark" type="submit">Send Now</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/* =========================== 9. HISTORY & AUDIT LOG (ROLE-SCOPED) =========================== */
export function ReportsView({ snapshot }: { snapshot: Snapshot }) {
  const { user, state } = snapshot;
  const [catFilter, setCatFilter] = useState("all");

  // Scope Resident/Technician strictly to their own visible activity
  const visibleTickets = useMemo(() => {
    if (user.role === "resident") return state.tickets.filter((t) => t.resident === user.profile);
    if (user.role === "technician") return state.tickets.filter((t) => t.tech === user.profile);
    return state.tickets;
  }, [state.tickets, user.profile, user.role]);

  const allowedIds = useMemo(() => new Set(visibleTickets.map((t) => t.id)), [visibleTickets]);

  const filteredAudit = state.audit.filter((a) => {
    if (catFilter !== "all" && (a.category ?? "ticket") !== catFilter) return false;
    if (user.role === "resident" || user.role === "technician") {
      if (a.by === user.name) return true;
      return Array.from(allowedIds).some((id) => a.text.includes(id));
    }
    return true;
  });

  function exportCsv() {
    const header = "ID,Title,Unit,Category,Status,Progress\n";
    const rows = visibleTickets
      .map((t) => [t.id, `"${t.title.replace(/"/g, '""')}"`, t.unit, t.category, t.status, `${t.progress}%`].join(","))
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "siteresolve-history.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <SectionHead
        title="History & Audit Log"
        subtitle="Chronological activity timeline scoped to your workspace permissions."
        action={
          <button
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-bold text-wine hover:bg-cream"
            onClick={exportCsv}
            type="button"
          >
            <SvgIcon name="download" className="h-4 w-4" />
            Export CSV
          </button>
        }
      />

      <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_3px_16px_rgba(56,23,17,0.04)]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15.5px] font-bold text-ink">Activity Timeline</h2>
          {user.role !== "resident" && (
            <div className="flex flex-wrap gap-1">
              {["all", "ticket", "resident", "purchase", "team", "platform"].map((c) => (
                <button
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize ${
                    catFilter === c ? "bg-wine text-white" : "bg-[#f5efe8] text-muted"
                  }`}
                  key={c}
                  onClick={() => setCatFilter(c)}
                  type="button"
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
        {!filteredAudit.length ? (
          <EmptyState message="No activity logs yet." />
        ) : (
          <div className="space-y-3">
            {filteredAudit.map((ev, i) => (
              <article className="border-l-2 border-[#e3c9b7] py-0.5 pl-4" key={`${ev.id}-${i}`}>
                <p className="text-[13.5px] font-medium text-ink">{ev.text}</p>
                <small className="text-[11px] text-muted">{ev.by} · {ev.at}</small>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
