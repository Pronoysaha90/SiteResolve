import { useMemo, useState } from "react";
import { makeAudit, makeId, nowStamp, scoreTechniciansForTicket } from "../lib/api";
import type { Role, Snapshot, StateChange, Ticket, TicketPriority } from "../types";
import { CATEGORIES, roleNames } from "../types";
import { PriorityBadge, StatusBadge, SvgIcon } from "./Icons";

const STEPS = [
  "Submitted",
  "Triaged",
  "Assigned",
  "Accepted",
  "In progress",
  "Completed",
  "Verified",
  "Closed",
];

function stepIndex(status: string) {
  const s = status.toLowerCase();
  if (s === "submitted") return 0;
  if (s === "triaged") return 1;
  if (s === "assigned") return 2;
  if (s === "accepted") return 3;
  if (s === "in progress" || s.startsWith("waiting")) return 4;
  if (s === "completed" || s === "awaiting verification") return 5;
  if (s === "verified") return 6;
  if (s === "closed") return 7;
  return 0;
}

export function TicketDrawer({
  ticket,
  snapshot,
  onClose,
  onApply,
  onDelete,
  onCreatePurchase,
}: {
  ticket: Ticket;
  snapshot: Snapshot;
  onClose: () => void;
  onApply: (changes: StateChange[], message: string) => Promise<void>;
  onDelete: (ticket: Ticket) => Promise<void>;
  onCreatePurchase: (ticketId: string) => void;
}) {
  const role: Role = snapshot.user.role;
  const userName = snapshot.user.name;
  const data = snapshot.state;

  const [comment, setComment] = useState("");
  const [internalNote, setInternalNote] = useState(false);
  const [progress, setProgress] = useState(ticket.progress);
  const [triagePriority, setTriagePriority] = useState<Exclude<TicketPriority, "Pending AI triage">>(
    ticket.priority === "Pending AI triage" ? "Medium" : ticket.priority,
  );
  const [triageCategory, setTriageCategory] = useState(ticket.category);
  const [selectedTech, setSelectedTech] = useState(ticket.tech || "");
  const [overrideReason, setOverrideReason] = useState("");
  const [reasonInput, setReasonInput] = useState("");
  const [rating, setRating] = useState(ticket.rating ?? 5);
  const [afterFile, setAfterFile] = useState("");
  const [busy, setBusy] = useState(false);

  const isStaff = role === "manager" || role === "coordinator" || role === "technician" || role === "super";
  const building = data.buildings.find((b) => b.id === ticket.buildingId);
  const assignedTech = data.techs.find((t) => t.id === ticket.tech);
  const residentObj = data.residents.find((r) => r.id === ticket.resident);
  const ticketBudgets = data.budgets.filter((b) => b.ticket === ticket.id);

  const rankedTechs = useMemo(
    () => scoreTechniciansForTicket(ticket, data.techs, data.tickets),
    [ticket, data.techs, data.tickets],
  );

  const activeIdx = stepIndex(ticket.status);

  async function run(changes: StateChange[], msg: string) {
    setBusy(true);
    try {
      await onApply(changes, msg);
    } finally {
      setBusy(false);
    }
  }

  function appendUpdate(base: Ticket, text: string, internal = false): Ticket {
    return {
      ...base,
      updates: [...base.updates, { at: nowStamp(), by: userName, role, text, internal }],
    };
  }

  async function postComment() {
    const clean = comment.trim();
    if (!clean) return;
    const updated = appendUpdate(ticket, clean, isStaff && internalNote);
    await run(
      [
        { collection: "tickets", id: ticket.id, value: updated },
        makeAudit(userName, `${internalNote ? "Added internal note" : "Commented"} on ${ticket.id}`, "ticket"),
      ],
      internalNote ? "Internal staff note added." : "Comment posted.",
    );
    setComment("");
  }

  async function sendToServiceHub() {
    const updated = appendUpdate(
      {
        ...ticket,
        category: triageCategory,
        priority: triagePriority,
        status: "Triaged",
        progress: Math.max(ticket.progress, 15),
        aiTriage: ticket.aiTriage ?? {
          category: triageCategory,
          priority: triagePriority,
          summary: `Reviewed & sent to Service Hub as ${triagePriority} priority.`,
          safetyFlag: Boolean(ticket.safetyFlag),
          confidence: 0,
        },
      },
      `Triaged as ${triageCategory} (${triagePriority}) and forwarded to Service Hub.`,
      true,
    );
    await run(
      [
        { collection: "tickets", id: ticket.id, value: updated },
        makeAudit(userName, `Sent ${ticket.id} to Service Hub (${triagePriority})`, "ticket"),
      ],
      "Forwarded to Service Hub.",
    );
  }

  async function assignTechnician() {
    if (!selectedTech) return;
    const tech = data.techs.find((t) => t.id === selectedTech);
    const topSuggested = rankedTechs[0]?.tech.id;
    const isOverride = Boolean(topSuggested && selectedTech !== topSuggested);
    const noteText = isOverride && overrideReason.trim()
      ? `Assigned to ${tech?.name ?? selectedTech} (override: ${overrideReason.trim()}).`
      : `Assigned to ${tech?.name ?? selectedTech}.`;
    const updated = appendUpdate(
      {
        ...ticket,
        tech: selectedTech,
        status: "Assigned",
        progress: Math.max(ticket.progress, 25),
        overrideReason: isOverride ? overrideReason.trim() : ticket.overrideReason,
      },
      noteText,
    );
    const changes: StateChange[] = [
      { collection: "tickets", id: ticket.id, value: updated },
      makeAudit(userName, `Assigned ${ticket.id} to ${tech?.name ?? selectedTech}`, "ticket"),
    ];
    if (tech) {
      changes.push({ collection: "techs", id: tech.id, value: { ...tech, status: "Busy" } });
    }
    await run(changes, `Assigned to ${tech?.name ?? "technician"}.`);
    setOverrideReason("");
  }

  async function setWorkflowStatus(status: string, nextProgress: number, note: string, extra?: Partial<Ticket>) {
    const updated = appendUpdate(
      {
        ...ticket,
        ...extra,
        status,
        progress: nextProgress,
        files: afterFile
          ? [...ticket.files, { id: makeId("MED"), name: afterFile, kind: "after" }]
          : ticket.files,
      },
      note,
    );
    await run(
      [
        { collection: "tickets", id: ticket.id, value: updated },
        makeAudit(userName, `${ticket.id} → ${status}`, "ticket"),
      ],
      `Updated to ${status}.`,
    );
    setAfterFile("");
  }

  const visibleUpdates = ticket.updates.filter((u) => (isStaff ? true : !u.internal));

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-[680px] flex-col bg-white shadow-2xl">
        {/* Drawer Header */}
        <header className="flex items-start justify-between gap-3 border-b border-line bg-[#fcfaf8] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-wine">{ticket.id}</span>
              <StatusBadge value={ticket.status} />
              <PriorityBadge value={ticket.priority} />
              {ticket.safetyFlag && (
                <span className="inline-flex items-center gap-1 rounded-full bg-wine px-2 py-0.5 text-[10.5px] font-bold text-white">
                  <SvgIcon name="alert" className="h-3 w-3" />
                  Safety Flag
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-[19px] font-extrabold leading-snug text-ink">{ticket.title}</h2>
            <p className="mt-1 text-xs font-medium text-muted">
              {ticket.category} · Unit {ticket.unit}
              {building ? ` · ${building.name}` : ""}
              {residentObj ? ` · ${residentObj.name}` : ""}
            </p>
          </div>
          <button
            aria-label="Close details"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-white text-muted transition hover:bg-cream hover:text-wine"
            onClick={onClose}
            type="button"
          >
            <SvgIcon name="close" className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Lifecycle Stepper (Plan Section 4) */}
          <div className="rounded-2xl border border-line bg-[#faf7f3] p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted">
              <span>Repair Lifecycle</span>
              <span className="text-wine">{ticket.progress}%</span>
            </div>
            <div className="mt-2.5 grid grid-cols-4 gap-1.5 sm:grid-cols-8">
              {STEPS.map((label, idx) => {
                const done = idx <= activeIdx && ticket.status !== "Rejected";
                return (
                  <div className="text-center" key={label}>
                    <div className={`h-1.5 rounded-full ${done ? "bg-wine" : "bg-[#e3d9cf]"}`} />
                    <span className={`mt-1 block truncate text-[9.5px] font-semibold ${done ? "text-wine" : "text-muted"}`}>
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Issue Description & Meta */}
          <section className="rounded-2xl border border-line bg-white p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted">Issue Details</h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-ink">{ticket.description}</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-[#f0e8e1] pt-3 text-xs sm:grid-cols-3">
              <div>
                <span className="block text-[10.5px] font-semibold text-muted">Preferred slot</span>
                <strong className="text-ink">{ticket.preferred || "Anytime"}</strong>
              </div>
              <div>
                <span className="block text-[10.5px] font-semibold text-muted">Entry permission</span>
                <strong className="text-ink">{ticket.entryPermission === false ? "Resident must be home" : "Allowed if away"}</strong>
              </div>
              <div>
                <span className="block text-[10.5px] font-semibold text-muted">Assigned technician</span>
                <strong className="text-ink">{assignedTech?.name ?? "Unassigned"}</strong>
              </div>
            </div>
            {ticket.files.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#f0e8e1] pt-3">
                {ticket.files.map((f, i) => (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-[#faf7f3] px-2.5 py-1 text-[11px] font-semibold text-ink" key={`${f.name}-${i}`}>
                    <SvgIcon name="upload" className="h-3.5 w-3.5 text-wine" />
                    {f.name}
                    {f.kind && <span className="text-[10px] uppercase text-muted">({f.kind})</span>}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* AI Triage Placeholder Box (Ready for Udoy's AI Agent) */}
          <section className="rounded-2xl border border-[#dfd7ff] bg-[#f7f5ff] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#4b2ea3]">
                <SvgIcon name="sparkles" className="h-4 w-4" />
                AI Triage Assessment
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#5a3bb8] ring-1 ring-[#ded6fb]">
                {ticket.aiTriage ? `${ticket.aiTriage.confidence}% confidence` : "Agent Hook Ready"}
              </span>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#4f4370]">
              {ticket.aiTriage
                ? ticket.aiTriage.summary
                : "Priority is never selected by the resident. Once the AI Agent is connected, category, priority, safety flag, and summary will populate here automatically."}
            </p>
          </section>

          {/* ROLE-SPECIFIC WORKFLOW ACTIONS */}
          {/* Manager Triage / Reject */}
          {(role === "manager" || role === "super") && ["Submitted", "Reopened"].includes(ticket.status) && (
            <section className="rounded-2xl border border-[#efd9c0] bg-[#fff8ee] p-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-wine">Manager Review &amp; Triage</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-semibold text-ink">
                  Category
                  <select className="field bg-white" onChange={(e) => setTriageCategory(e.target.value)} value={triageCategory}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-semibold text-ink">
                  Priority (Staff / AI)
                  <select
                    className="field bg-white"
                    onChange={(e) => setTriagePriority(e.target.value as Exclude<TicketPriority, "Pending AI triage">)}
                    value={triagePriority}
                  >
                    {["Low", "Medium", "High", "Urgent"].map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white transition hover:bg-dark disabled:opacity-60"
                  disabled={busy}
                  onClick={() => void sendToServiceHub()}
                  type="button"
                >
                  <SvgIcon name="send" className="h-3.5 w-3.5" />
                  Send to Service Hub
                </button>
              </div>
              <div className="mt-3 flex gap-2 border-t border-[#eedbc4] pt-3">
                <input
                  className="field bg-white py-2 text-xs"
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="Optional rejection reason…"
                  value={reasonInput}
                />
                <button
                  className="shrink-0 rounded-xl border border-[#e3b8b2] bg-white px-3 py-2 text-xs font-bold text-wine hover:bg-[#fae4e2]"
                  disabled={busy}
                  onClick={() => void setWorkflowStatus("Rejected", 0, `Rejected: ${reasonInput || "Out of scope"}`, { rejectReason: reasonInput || "Out of scope" })}
                  type="button"
                >
                  Reject
                </button>
              </div>
            </section>
          )}

          {/* Coordinator Assignment (Top 3 AI-scored Technicians) */}
          {(role === "coordinator" || role === "manager" || role === "super") && ["Triaged", "Submitted", "Assigned", "Reopened"].includes(ticket.status) && (
            <section className="rounded-2xl border border-line bg-[#fcfaf8] p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">Assign Technician (Top 3 Scored)</h3>
                <span className="text-[10.5px] font-semibold text-muted">40% skill · 30% load · 20% rating · 10% exp</span>
              </div>
              <div className="mt-3 grid gap-2">
                {rankedTechs.map((entry, idx) => {
                  const chosen = selectedTech === entry.tech.id;
                  return (
                    <button
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                        chosen ? "border-wine bg-cream/60 ring-2 ring-wine/15" : "border-line bg-white hover:border-wine/40"
                      }`}
                      key={entry.tech.id}
                      onClick={() => setSelectedTech(entry.tech.id)}
                      type="button"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {idx === 0 && (
                            <span className="rounded bg-wine px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase text-white">Best</span>
                          )}
                          <strong className="truncate text-[13px] font-bold text-ink">{entry.tech.name}</strong>
                          <StatusBadge value={entry.tech.status ?? "Free"} />
                        </div>
                        <small className="mt-0.5 block text-[11px] text-muted">{entry.reason}</small>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="text-lg font-extrabold text-wine">{entry.score}</span>
                        <span className="block text-[9.5px] font-semibold text-muted">score</span>
                      </div>
                    </button>
                  );
                })}
              </div>
              {selectedTech && rankedTechs[0]?.tech.id !== selectedTech && (
                <input
                  className="field mt-2.5 bg-white text-xs"
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Reason for overriding top suggestion (saved for AI tuning)…"
                  value={overrideReason}
                />
              )}
              <button
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white transition hover:bg-dark disabled:opacity-50"
                disabled={!selectedTech || busy}
                onClick={() => void assignTechnician()}
                type="button"
              >
                <SvgIcon name="check" className="h-3.5 w-3.5" />
                Confirm Assignment
              </button>
            </section>
          )}

          {/* Technician Actions */}
          {(role === "technician" || role === "coordinator") && ["Assigned", "Accepted", "In progress", "Waiting for parts", "Reopened"].includes(ticket.status) && (
            <section className="rounded-2xl border border-[#d6e9dc] bg-[#f4fbf6] p-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#1f6246]">Technician Workflow</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {ticket.status === "Assigned" && (
                  <button
                    className="rounded-xl bg-[#1f6246] px-4 py-2 text-xs font-bold text-white hover:opacity-90"
                    disabled={busy}
                    onClick={() => void setWorkflowStatus("Accepted", 35, "Technician accepted assignment.")}
                    type="button"
                  >
                    Accept Job
                  </button>
                )}
                {["Assigned", "Accepted", "Waiting for parts", "Reopened"].includes(ticket.status) && (
                  <button
                    className="rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark"
                    disabled={busy}
                    onClick={() => void setWorkflowStatus("In progress", 55, "Repair work started on site.")}
                    type="button"
                  >
                    Start / Resume Work
                  </button>
                )}
                {ticket.status !== "Waiting for parts" && (
                  <button
                    className="rounded-xl border border-[#d8b88a] bg-white px-3.5 py-2 text-xs font-bold text-[#94510b] hover:bg-[#fff1dc]"
                    disabled={busy}
                    onClick={() => void setWorkflowStatus("Waiting for parts", ticket.progress, "Paused — waiting for replacement parts.")}
                    type="button"
                  >
                    Waiting for Parts
                  </button>
                )}
                <button
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-bold text-wine hover:bg-cream"
                  onClick={() => onCreatePurchase(ticket.id)}
                  type="button"
                >
                  <SvgIcon name="wallet" className="h-3.5 w-3.5" />
                  Submit Purchase Memo
                </button>
              </div>

              <div className="mt-3 grid gap-2.5 border-t border-[#d8eade] pt-3">
                <label className="grid gap-1 text-xs font-semibold text-ink">
                  Progress: {progress}%
                  <input
                    className="w-full accent-wine"
                    max={95}
                    min={0}
                    onChange={(e) => setProgress(Number(e.target.value))}
                    step={5}
                    type="range"
                    value={progress}
                  />
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-[#faf7f3]">
                    <SvgIcon name="upload" className="h-3.5 w-3.5 text-wine" />
                    {afterFile ? afterFile : "Attach 'after' photo"}
                    <input className="hidden" onChange={(e) => setAfterFile(e.target.files?.[0]?.name ?? "")} type="file" accept="image/*" />
                  </label>
                  <button
                    className="rounded-xl bg-[#1f6246] px-4 py-2 text-xs font-bold text-white hover:opacity-90"
                    disabled={busy}
                    onClick={() => void setWorkflowStatus("Completed", 90, `Marked completed (${progress}% work done${afterFile ? ", after photo attached" : ""}).`)}
                    type="button"
                  >
                    Mark Completed
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Coordinator Quality Verification */}
          {(role === "coordinator" || role === "manager" || role === "super") && ["Completed", "Awaiting verification"].includes(ticket.status) && (
            <section className="rounded-2xl border border-[#cfe0fa] bg-[#f3f7fe] p-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#2851a3]">Quality Verification</h3>
              <p className="mt-1 text-xs text-muted">Inspect completed repair details and after-photo before requesting resident confirmation.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2851a3] px-4 py-2 text-xs font-bold text-white hover:opacity-90"
                  disabled={busy}
                  onClick={() => void setWorkflowStatus("Verified", 95, "Work verified by Service Coordinator.")}
                  type="button"
                >
                  <SvgIcon name="check" className="h-3.5 w-3.5" />
                  Verify &amp; Send to Resident
                </button>
                <button
                  className="rounded-xl border border-[#e3b8b2] bg-white px-3.5 py-2 text-xs font-bold text-wine hover:bg-[#fae4e2]"
                  disabled={busy}
                  onClick={() => void setWorkflowStatus("Reopened", 40, "Sent back by Coordinator for rework.")}
                  type="button"
                >
                  Send Back (Rework)
                </button>
              </div>
            </section>
          )}

          {/* Resident Confirm / Rate / Reopen */}
          {(role === "resident" || role === "manager") && ["Verified", "Completed"].includes(ticket.status) && (
            <section className="rounded-2xl border border-[#efd9c0] bg-cream/60 p-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-wine">Confirm Repair &amp; Rate Technician</h3>
              <div className="mt-2.5 flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    aria-label={`Rate ${star} stars`}
                    className={`grid h-9 w-9 place-items-center rounded-xl border transition ${
                      star <= rating ? "border-wine bg-wine text-cream" : "border-line bg-white text-muted"
                    }`}
                    key={star}
                    onClick={() => setRating(star)}
                    type="button"
                  >
                    <SvgIcon name="star" className="h-4 w-4" />
                  </button>
                ))}
                <span className="ml-2 text-xs font-bold text-wine">{rating}/5</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  className="rounded-xl bg-[#1f6246] px-4 py-2 text-xs font-bold text-white hover:opacity-90"
                  disabled={busy}
                  onClick={() => void setWorkflowStatus("Closed", 100, `Confirmed & closed with ${rating}/5 rating.`, { rating })}
                  type="button"
                >
                  Confirm &amp; Close Ticket
                </button>
                <div className="flex flex-1 gap-2">
                  <input
                    className="field bg-white py-1.5 text-xs"
                    onChange={(e) => setReasonInput(e.target.value)}
                    placeholder="Issue not fixed? Reason to reopen…"
                    value={reasonInput}
                  />
                  <button
                    className="shrink-0 rounded-xl border border-[#e3b8b2] bg-white px-3 py-2 text-xs font-bold text-wine hover:bg-[#fae4e2]"
                    disabled={busy}
                    onClick={() => void setWorkflowStatus("Reopened", 35, `Reopened by resident: ${reasonInput || "Needs follow-up"}`, { reopenReason: reasonInput || "Needs follow-up" })}
                    type="button"
                  >
                    Reopen
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Linked Purchase Memos */}
          {ticketBudgets.length > 0 && (
            <section className="rounded-2xl border border-line bg-white p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted">Linked Cost Memos</h3>
              <div className="mt-2 space-y-2">
                {ticketBudgets.map((b) => {
                  const total = b.items.reduce((s, it) => s + it.qty * it.price, 0) + Number(b.labor ?? 0);
                  return (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-[#faf7f3] px-3 py-2.5 text-xs" key={b.id}>
                      <div>
                        <strong className="font-bold text-ink">{b.id}</strong>
                        <span className="ml-2 text-muted">Payer: {b.payer ?? "Unassigned"}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <strong className="text-wine">৳{total.toLocaleString("en-BD")}</strong>
                        <StatusBadge value={b.paid ? "Paid" : b.status} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Timeline & Comments (Public vs Internal Notes — Plan p.8) */}
          <section className="rounded-2xl border border-line bg-white p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">Activity &amp; Comments</h3>
            <div className="space-y-2.5">
              {visibleUpdates.map((u, idx) => (
                <article
                  className={`rounded-xl border p-3 text-[12.5px] ${
                    u.internal ? "border-[#f0dec6] bg-[#fffaf2]" : "border-[#efe8e2] bg-[#fcfaf8]"
                  }`}
                  key={`${u.at}-${idx}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-bold text-ink">
                      {u.by}
                      {u.role && <span className="rounded bg-[#f0e7df] px-1.5 py-0.5 text-[9.5px] font-bold text-wine">{roleNames[u.role]}</span>}
                      {u.internal && <span className="rounded bg-[#fff0dc] px-1.5 py-0.5 text-[9.5px] font-bold text-[#94510b]">Staff only</span>}
                    </span>
                    <small className="text-[10.5px] text-muted">{u.at}</small>
                  </div>
                  <p className="mt-1 leading-relaxed text-ink">{u.text}</p>
                </article>
              ))}
            </div>

            <div className="mt-3.5 grid gap-2 border-t border-line pt-3.5">
              <textarea
                className="field min-h-[70px] resize-y text-[13px]"
                onChange={(e) => setComment(e.target.value)}
                placeholder={internalNote ? "Write a private note for staff only…" : "Write an update visible to the resident…"}
                value={comment}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                {isStaff ? (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-muted">
                    <input
                      checked={internalNote}
                      className="h-4 w-4 accent-wine"
                      onChange={(e) => setInternalNote(e.target.checked)}
                      type="checkbox"
                    />
                    Staff-only internal note
                  </label>
                ) : (
                  <span />
                )}
                <button
                  className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-3.5 py-2 text-xs font-bold text-white hover:bg-dark disabled:opacity-50"
                  disabled={!comment.trim() || busy}
                  onClick={() => void postComment()}
                  type="button"
                >
                  <SvgIcon name="message" className="h-3.5 w-3.5" />
                  Post {internalNote ? "Note" : "Update"}
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Drawer Footer */}
        <footer className="flex items-center justify-between gap-2 border-t border-line bg-[#fcfaf8] px-5 py-3">
          {(role === "manager" || role === "super" || (role === "resident" && ticket.status === "Submitted")) ? (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e3b8b2] bg-white px-3 py-2 text-xs font-bold text-wine hover:bg-[#fae4e2]"
              disabled={busy}
              onClick={() => void onDelete(ticket)}
              type="button"
            >
              <SvgIcon name="trash" className="h-3.5 w-3.5" />
              Delete Ticket
            </button>
          ) : (
            <span />
          )}
          <button
            className="rounded-xl border border-line bg-white px-4 py-2 text-xs font-bold text-ink hover:bg-[#f3ede8]"
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        </footer>
      </aside>
    </div>
  );
}
