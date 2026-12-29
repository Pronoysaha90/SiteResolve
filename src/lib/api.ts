import type { AuditLog, Resident, Snapshot, StateChange, Technician, Ticket } from "../types";

export async function api<T>(route: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch(`/api/${route}`, {
    method,
    credentials: "same-origin",
    headers: method === "GET" ? {} : { "Content-Type": "application/json" },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const result = (await response.json()) as { error?: string };
    if (!response.ok) throw new Error(result.error || "Request failed");
    return result as T;
  }
  const result = await response.text();
  if (!response.ok) throw new Error(result || `Request failed (${response.status})`);
  throw new Error("The server returned a non-JSON response");
}

export function makeId(prefix: string) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

export function nowStamp() {
  return new Date().toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function makeAudit(by: string, text: string, category: AuditLog["category"] = "ticket"): StateChange {
  const id = makeId("AUD");
  return {
    collection: "audit",
    id,
    value: { id, at: nowStamp(), by, text, category },
  };
}

export async function mutateState(snapshot: Snapshot, changes: StateChange[]): Promise<Snapshot> {
  return api<Snapshot>("state", "POST", { revision: snapshot.revision, changes });
}

export async function residentSignup(payload: {
  buildingCode: string;
  name: string;
  phone: string;
  email: string;
  unit: string;
  idDoc?: string;
  agreementDoc?: string;
}): Promise<{ ok: boolean; resident: Resident }> {
  return api<{ ok: boolean; resident: Resident }>("signup", "POST", payload);
}

/**
 * Deterministic client-side placeholder scorer matching the Project Plan Section 5:
 *   Skill match 40% + Workload 30% + Rating 20% + Building experience 10%
 *
 * Replace this cleanly with Udoy's live Express `/api/ai/triage` endpoint later.
 */
export function scoreTechniciansForTicket(
  ticket: Ticket,
  techs: Technician[],
  allTickets: Ticket[],
): Array<{ tech: Technician; score: number; activeJobs: number; reason: string }> {
  const cat = ticket.category.toLowerCase();
  const eligible = techs.filter((t) => t.status !== "Off duty" && t.status !== "Inactive");
  const pool = eligible.length ? eligible : techs;

  return pool
    .map((tech) => {
      const skills = (tech.skills ?? (tech.unit ? [tech.unit] : [])).map((s) => s.toLowerCase());
      const skillHit = skills.some((s) => s.includes(cat.split(" ")[0]) || cat.includes(s.split(" ")[0]));
      const activeJobs = allTickets.filter(
        (item) => item.tech === tech.id && !["Closed", "Rejected", "Completed", "Verified"].includes(item.status),
      ).length;
      const rating = tech.rating ?? 4.5;
      const buildingHit = Boolean(ticket.buildingId && tech.buildingExp?.includes(ticket.buildingId));

      const skillScore = skillHit ? 40 : 12;
      const workloadScore = Math.max(0, 30 - activeJobs * 10);
      const ratingScore = Math.round((rating / 5) * 20);
      const expScore = buildingHit ? 10 : 4;
      const total = Math.min(100, skillScore + workloadScore + ratingScore + expScore);

      const parts: string[] = [];
      parts.push(skillHit ? `${ticket.category} match` : "Generalist");
      parts.push(`${activeJobs} active job${activeJobs === 1 ? "" : "s"}`);
      parts.push(`${rating.toFixed(1)}★`);
      if (buildingHit) parts.push("building exp");

      return { tech, score: total, activeJobs, reason: parts.join(" · ") };
    })
    .sort((a, b) => b.score - a.score || a.activeJobs - b.activeJobs)
    .slice(0, 3);
}

/**
 * Simple keyword-based safety/category helper (mirrors Plan Section 5 Fallback)
 * Used only as an advisory badge until Udoy connects the real LLM triage API.
 */
export function detectUrgentKeywords(title: string, description: string): { isUrgent: boolean; matched?: string } {
  const hay = `${title} ${description}`.toLowerCase();
  const urgentWords = ["gas leak", "gas", "fire", "short circuit", "spark", "flood", "lift stuck", "elevator stuck", "smoke"];
  const hit = urgentWords.find((w) => hay.includes(w));
  return { isUrgent: Boolean(hit), matched: hit };
}

export function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function calcBudgetTotal(items: { qty: number; price: number }[], labor?: number) {
  return items.reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.price || 0), 0) + Number(labor ?? 0);
}

/**
 * Converts selected image/video files into previewable MediaAttachment items.
 * Images up to 2.5MB use base64 data URLs so they survive reloads cleanly;
 * larger videos use object URLs for smooth local playback without bloating JSON payloads.
 */
export async function filesToMediaAttachments(
  fileList: FileList | File[],
  kind: "issue" | "before" | "after" | "notice" = "issue",
): Promise<{ id: string; name: string; type: "image" | "video"; url: string; kind: "issue" | "before" | "after" | "notice"; size: number }[]> {
  const files = Array.from(fileList);
  const results = await Promise.all(
    files.map(
      (file) =>
        new Promise<{ id: string; name: string; type: "image" | "video"; url: string; kind: "issue" | "before" | "after" | "notice"; size: number }>((resolve) => {
          const isVideo = file.type.startsWith("video/");
          const id = makeId("MED");
          if (!isVideo && file.size <= 2_500_000) {
            const reader = new FileReader();
            reader.onload = () => {
              resolve({
                id,
                name: file.name,
                type: "image",
                url: typeof reader.result === "string" ? reader.result : URL.createObjectURL(file),
                kind,
                size: file.size,
              });
            };
            reader.onerror = () => {
              resolve({ id, name: file.name, type: "image", url: URL.createObjectURL(file), kind, size: file.size });
            };
            reader.readAsDataURL(file);
          } else {
            resolve({
              id,
              name: file.name,
              type: isVideo ? "video" : "image",
              url: URL.createObjectURL(file),
              kind,
              size: file.size,
            });
          }
        }),
    ),
  );
  return results;
}

export async function fileToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read image"));
    };
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.readAsDataURL(file);
  });
}

