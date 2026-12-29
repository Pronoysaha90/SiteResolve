import { useMemo, useState } from "react";
import { makeAudit, nowStamp, scoreTechniciansForTicket } from "../lib/api";
import type { MediaAttachment, Role, Snapshot, StateChange, Ticket, TicketPriority } from "../types";
import { CATEGORIES, roleNames } from "../types";
import { EmptyState, PriorityBadge, StatusBadge, SvgIcon } from "./Icons";
import { MediaGallery, MultiMediaPicker } from "./MediaWidgets";

const STEPS = ["Submitted", "Triaged", "Assigned", "Accepted", "In progress", "Completed", "Verified", "Closed"];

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

type DrawerTab = "overview" | "actions" | "activity" | "costs";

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
  const isStaff = role === "manager" || role === "coordinator" || role === "technician" || role === "super";
  const canSeePriority = role === "manager" || role === "coordinator" || role === "super";

  const [tab, setTab] = useState<DrawerTab>("overview");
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
  const [afterMedia, setAfterMedia] = useState<MediaAttachment[]>([]);
  const [busy, setBusy] = useState(false);

  const building = data.buildings.find((b) => b.id === ticket.buildingId);
  const assignedTech = data.techs.find((t) => t.id === ticket.tech);
  const residentObj = data.residents.find((r) => r.id === ticket.resident);
  const ticketBudgets = data.budgets.filter((b) => b.ticket === ticket.id);

  const rankedTechs = useMemo(
    () => scoreTechniciansForTicket(ticket, data.techs, data.tickets),
    [ticket, data.techs, data.tickets],
  );

  const activeIdx = stepIndex(ticket.status);
  const visibleUpdates = ticket.updates.filter((u) => (isStaff ? true : !u.internal));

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
      internalNote ? "Internal note saved." : "Comment posted.",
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
          summary: `Reviewed & sent to Service Hub (${triagePriority}).`,
          safetyFlag: Boolean(ticket.safetyFlag),
          confidence: 0,
        },
      },
      `Forwarded to Service Hub as ${triageCategory} (${triagePriority}).`,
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
    if (tech) changes.push({ collection: "techs", id: tech.id, value: { ...tech, status: "Busy" } });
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
        files: afterMedia.length ? [...ticket.files, ...afterMedia] : ticket.files,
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
    setAfterMedia([]);
  }

  const tabs: { key: DrawerTab; label: string; count?: number }[] = [
    { key: "overview", label: "Overview" },
    { key: "actions", label: "Actions" },
    { key: "activity", label: "Activity", count: visibleUpdates.length },
    { key: "costs", label: "Costs", count: ticketBudgets.length || undefined },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end bg-black/45 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-[660px] flex-col bg-white shadow-2xl">
        {/* Clean Compact Header */}
        <header className="border-b border-line bg-[#fcfaf8] px-5 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-extrabold text-wine">{ticket.id}</span>
                <StatusBadge value={ticket.status} />
                {canSeePriority && <PriorityBadge value={ticket.priority} />}
                {canSeePriority && ticket.safetyFlag && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-wine px-2 py-0.5 text-[10.5px] font-bold text-white">
                    <SvgIcon name="alert" className="h-3 w-3" />
                    Safety Alert
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 text-[19px] font-extrabold leading-snug text-ink">{ticket.title}</h2>
              <p className="mt-0.5 text-xs font-medium text-muted">
                {ticket.category} · Unit {ticket.unit}
                {building ? ` · ${building.name}` : ""}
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
          </div>

          {/* Compact Progress Stepper */}
          <div className="mt-4 grid grid-cols-8 gap-1">
            {STEPS.map((label, idx) => {
              const done = idx <= activeIdx && ticket.status !== "Rejected";
              return (
                <div key={label} title={label}>
                  <div className={`h-1.5 rounded-full ${done ? "bg-wine" : "bg-[#e7ddd4]"}`} />
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10.5px] font-semibold text-muted">
            <span>{STEPS[activeIdx]}</span>
            <span className="text-wine">{ticket.progress}% complete</span>
          </div>

          {/* Clean Structured Tabs */}
          <div className="mt-3 flex gap-1">
            {tabs.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[12.5px] font-bold transition ${
                    active ? "border-wine text-wine" : "border-transparent text-muted hover:text-ink"
                  }`}
                  key={item.key}
                  onClick={() => setTab(item.key)}
                  type="button"
                >
                  {item.label}
                  {item.count !== undefined && (
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? "bg-cream text-wine" : "bg-[#f2ebe4] text-muted"}`}>
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </header>

        {/* Tab Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {tab === "overview" && (
            <>
              <section className="rounded-2xl border border-line bg-white p-4">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted">Description</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-ink">{ticket.description}</p>
              </section>

              <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  ["Resident", residentObj?.name ?? "—"],
                  ["Preferred Slot", ticket.preferred || "Anytime"],
                  ["Entry Permission", ticket.entryPermission === false ? "Only when home" : "Allowed if away"],
                  ["Assigned Specialist", assignedTech?.name ?? "Not assigned yet"],
                  ["Building", building?.name ?? "—"],
                  ["Created", ticket.createdAt ?? "—"],
                ].map(([label, val]) => (
                  <div className="rounded-xl border border-line bg-[#fcfaf8] p-3" key={label}>
                    <span className="block text-[10.5px] font-semibold text-muted">{label}</span>
                    <strong className="mt-0.5 block truncate text-[12.5px] font-bold text-ink">{val}</strong>
                  </div>
                ))}
              </section>

              {ticket.files.length > 0 && (
                <section className="rounded-2xl border border-line bg-white p-4">
                  <h3 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-muted">
                    Attached Photos &amp; Videos ({ticket.files.length})
                  </h3>
                  <MediaGallery files={ticket.files} />
                </section>
              )}

              {/* Staff-only AI Triage Assessment (hidden completely from Residents!) */}
              {canSeePriority && (
                <section className="rounded-2xl border border-[#dfd7ff] bg-[#f8f6ff] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#4b2ea3]">
                      <SvgIcon name="sparkles" className="h-4 w-4" />
                      AI Triage Summary (Staff Only)
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#5a3bb8] ring-1 ring-[#ded6fb]">
                      {ticket.aiTriage?.confidence ? `${ticket.aiTriage.confidence}% match` : "Agent Ready"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#4f4370]">
                    {ticket.aiTriage
                      ? ticket.aiTriage.summary
                      : "Pending automatic triage from the AI Agent. Use the Actions tab to review manually."}
                  </p>
                </section>
              )}
            </>
          )}

          {tab === "actions" && (
            <div className="space-y-4">
              {/* Manager Triage */}
              {(role === "manager" || role === "super") && ["Submitted", "Reopened"].includes(ticket.status) && (
                <section className="rounded-2xl border border-[#efd9c0] bg-[#fff8ee] p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-wine">Review &amp; Send to Service Hub</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1 text-xs font-semibold text-ink">
                      Category
                      <select className="field bg-white" onChange={(e) => setTriageCategory(e.target.value)} value={triageCategory}>
                        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </label>
                    <label className="grid gap-1 text-xs font-semibold text-ink">
                      Priority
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
                      className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark disabled:opacity-60"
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

              {/* Coordinator Assignment */}
              {(role === "coordinator" || role === "manager" || role === "super") && ["Triaged", "Submitted", "Assigned", "Reopened"].includes(ticket.status) && (
                <section className="rounded-2xl border border-line bg-[#fcfaf8] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">Assign Technician</h3>
                    <span className="text-[10.5px] font-semibold text-muted">Top 3 matched</span>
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
                              {idx === 0 && <span className="rounded bg-wine px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase text-white">Best</span>}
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
                      placeholder="Reason for choosing another technician…"
                      value={overrideReason}
                    />
                  )}
                  <button
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white hover:bg-dark disabled:opacity-50"
                    disabled={!selectedTech || busy}
                    onClick={() => void assignTechnician()}
                    type="button"
                  >
                    <SvgIcon name="check" className="h-3.5 w-3.5" />
                    Confirm Assignment
                  </button>
                </section>
              )}

              {/* Technician Workflow */}
              {(role === "technician" || role === "coordinator") && ["Assigned", "Accepted", "In progress", "Waiting for parts", "Reopened"].includes(ticket.status) && (
                <section className="rounded-2xl border border-[#d6e9dc] bg-[#f4fbf6] p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#1f6246]">Job Progress &amp; Completion</h3>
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
                        Start Work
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
                  </div>

                  <div className="mt-4 space-y-3 border-t border-[#d8eade] pt-3">
                    <label className="grid gap-1 text-xs font-semibold text-ink">
                      Work progress: {progress}%
                      <input className="w-full accent-wine" max={95} min={0} onChange={(e) => setProgress(Number(e.target.value))} step={5} type="range" value={progress} />
                    </label>
                    <MultiMediaPicker
                      files={afterMedia}
                      kind="after"
                      label="After-work photos / videos"
                      onChange={setAfterMedia}
                    />
                    <button
                      className="rounded-xl bg-[#1f6246] px-4 py-2 text-xs font-bold text-white hover:opacity-90"
                      disabled={busy}
                      onClick={() => void setWorkflowStatus("Completed", 90, `Marked completed (${progress}%${afterMedia.length ? `, ${afterMedia.length} after file(s)` : ""}).`)}
                      type="button"
                    >
                      Mark Completed
                    </button>
                  </div>
                </section>
              )}

              {/* Coordinator Verification */}
              {(role === "coordinator" || role === "manager" || role === "super") && ["Completed", "Awaiting verification"].includes(ticket.status) && (
                <section className="rounded-2xl border border-[#cfe0fa] bg-[#f3f7fe] p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#2851a3]">Quality Verification</h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2851a3] px-4 py-2 text-xs font-bold text-white"
                      disabled={busy}
                      onClick={() => void setWorkflowStatus("Verified", 95, "Work verified by Service Coordinator.")}
                      type="button"
                    >
                      <SvgIcon name="check" className="h-3.5 w-3.5" />
                      Verify &amp; Notify Resident
                    </button>
                    <button
                      className="rounded-xl border border-[#e3b8b2] bg-white px-3.5 py-2 text-xs font-bold text-wine hover:bg-[#fae4e2]"
                      disabled={busy}
                      onClick={() => void setWorkflowStatus("Reopened", 40, "Sent back for rework.")}
                      type="button"
                    >
                      Send Back
                    </button>
                  </div>
                </section>
              )}

              {/* Resident Confirm / Rate / Reopen */}
              {(role === "resident" || role === "manager") && ["Verified", "Completed"].includes(ticket.status) && (
                <section className="rounded-2xl border border-[#efd9c0] bg-cream/60 p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-wine">Confirm Resolution &amp; Rate</h3>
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
                      className="rounded-xl bg-[#1f6246] px-4 py-2 text-xs font-bold text-white"
                      disabled={busy}
                      onClick={() => void setWorkflowStatus("Closed", 100, `Confirmed & closed (${rating}/5 rating).`, { rating })}
                      type="button"
                    >
                      Confirm &amp; Close
                    </button>
                    <input
                      className="field flex-1 bg-white py-1.5 text-xs"
                      onChange={(e) => setReasonInput(e.target.value)}
                      placeholder="Not resolved? Reason to reopen…"
                      value={reasonInput}
                    />
                    <button
                      className="rounded-xl border border-[#e3b8b2] bg-white px-3 py-2 text-xs font-bold text-wine"
                      disabled={busy}
                      onClick={() => void setWorkflowStatus("Reopened", 35, `Reopened: ${reasonInput || "Needs follow-up"}`, { reopenReason: reasonInput || "Needs follow-up" })}
                      type="button"
                    >
                      Reopen
                    </button>
                  </div>
                </section>
              )}

              {ticket.status === "Closed" && (
                <EmptyState message={`This ticket is closed${ticket.rating ? ` with a ${ticket.rating}/5 rating` : ""}.`} />
              )}
              {role === "resident" && !["Verified", "Completed", "Closed"].includes(ticket.status) && (
                <EmptyState message="Your request is being handled. You'll be able to confirm and rate once the repair is completed." />
              )}
            </div>
          )}

          {tab === "activity" && (
            <div className="space-y-4">
              <div className="space-y-2.5">
                {visibleUpdates.map((u, idx) => (
                  <article
                    className={`rounded-xl border p-3.5 text-[12.5px] ${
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

              <div className="grid gap-2 border-t border-line pt-3.5">
                <textarea
                  className="field min-h-[75px] resize-y text-[13px]"
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={internalNote ? "Write an internal staff note…" : "Write a comment or update…"}
                  value={comment}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {isStaff ? (
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-muted">
                      <input checked={internalNote} className="h-4 w-4 accent-wine" onChange={(e) => setInternalNote(e.target.checked)} type="checkbox" />
                      Staff-only note
                    </label>
                  ) : <span />}
                  <button
                    className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                    disabled={!comment.trim() || busy}
                    onClick={() => void postComment()}
                    type="button"
                  >
                    <SvgIcon name="message" className="h-3.5 w-3.5" />
                    Post {internalNote ? "Note" : "Comment"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "costs" && (
            <div className="space-y-3">
              {isStaff && (
                <div className="flex justify-end">
                  <button
                    className="inline-flex items-center gap-1.5 rounded-xl bg-wine px-3.5 py-2 text-xs font-bold text-white hover:bg-dark"
                    onClick={() => onCreatePurchase(ticket.id)}
                    type="button"
                  >
                    <SvgIcon name="plus" className="h-3.5 w-3.5" />
                    Add Purchase Memo
                  </button>
                </div>
              )}
              {!ticketBudgets.length ? (
                <EmptyState message="No cost memos attached to this ticket." />
              ) : (
                ticketBudgets.map((b) => {
                  const total = b.items.reduce((s, it) => s + it.qty * it.price, 0) + Number(b.labor ?? 0);
                  return (
                    <div className="rounded-2xl border border-line bg-[#fcfaf8] p-4" key={b.id}>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <strong className="font-mono text-xs font-bold text-wine">{b.id}</strong>
                          <span className="ml-2 text-xs text-muted">Payer: {b.payer ?? "Unassigned"}</span>
                        </div>
                        <StatusBadge value={b.paid ? "Paid" : b.status} />
                      </div>
                      <div className="mt-2 text-xl font-extrabold text-wine">৳{total.toLocaleString("en-BD")}</div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Clean Footer */}
        <footer className="flex items-center justify-between gap-2 border-t border-line bg-[#fcfaf8] px-5 py-3">
          {(role === "manager" || role === "super" || (role === "resident" && ticket.status === "Submitted")) ? (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e3b8b2] bg-white px-3 py-2 text-xs font-bold text-wine hover:bg-[#fae4e2]"
              disabled={busy}
              onClick={() => void onDelete(ticket)}
              type="button"
            >
              <SvgIcon name="trash" className="h-3.5 w-3.5" />
              Delete
            </button>
          ) : <span />}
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
