import type { ReactNode } from "react";

export type IconName =
  | "overview" | "tickets" | "users" | "building" | "wallet"
  | "bell" | "history" | "check" | "calendar" | "layers"
  | "settings" | "search" | "menu" | "close" | "mail"
  | "lock" | "eye" | "eyeOff" | "arrowRight" | "shield"
  | "sparkles" | "plus" | "clock" | "trash" | "edit"
  | "copy" | "logout" | "star" | "alert" | "download"
  | "userPlus" | "send" | "note" | "message" | "upload";

export function SvgIcon({ name, className = "h-[18px] w-[18px]" }: { name: IconName; className?: string }) {
  const props = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: `shrink-0 ${className}`,
    "aria-hidden": true,
  };

  switch (name) {
    case "overview":
      return <svg {...props}><rect x="3" y="3" width="7" height="7" rx="1.8" /><rect x="14" y="3" width="7" height="7" rx="1.8" /><rect x="14" y="14" width="7" height="7" rx="1.8" /><rect x="3" y="14" width="7" height="7" rx="1.8" /></svg>;
    case "tickets":
      return <svg {...props}><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><path d="M9 12h6M9 16h4" /></svg>;
    case "users":
      return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case "building":
      return <svg {...props}><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M16 10h.01M8 10h.01M8 14h.01M12 14h.01M16 14h.01" /></svg>;
    case "wallet":
      return <svg {...props}><path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2" /><path d="M21 12a2 2 0 0 0-2-2h-3a2 2 0 0 0 0 4h3a2 2 0 0 0 2-2Z" /></svg>;
    case "bell":
      return <svg {...props}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>;
    case "history":
      return <svg {...props}><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5M12 7v5l4 2" /></svg>;
    case "check":
      return <svg {...props}><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><path d="m9 11 3 3L22 4" /></svg>;
    case "calendar":
      return <svg {...props}><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>;
    case "layers":
      return <svg {...props}><path d="m12 2 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 17l9 5 9-5" /></svg>;
    case "settings":
      return <svg {...props}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" /></svg>;
    case "search":
      return <svg {...props}><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>;
    case "menu":
      return <svg {...props}><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
    case "close":
      return <svg {...props}><path d="M18 6 6 18M6 6l12 12" /></svg>;
    case "mail":
      return <svg {...props}><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></svg>;
    case "lock":
      return <svg {...props}><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>;
    case "eye":
      return <svg {...props}><path d="M2.06 12.35a1 1 0 0 1 0-.7C3.42 8.26 7.36 5 12 5s8.58 3.26 9.94 6.65a1 1 0 0 1 0 .7C20.58 15.74 16.64 19 12 19s-8.58-3.26-9.94-6.65Z" /><circle cx="12" cy="12" r="3" /></svg>;
    case "eyeOff":
      return <svg {...props}><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c4.64 0 8.58 3.26 9.94 6.65a1 1 0 0 1 0 .7 11.4 11.4 0 0 1-2.04 3.09" /><path d="M6.61 6.61A11.35 11.35 0 0 0 2.06 11.65a1 1 0 0 0 0 .7C3.42 15.74 7.36 19 12 19a10.4 10.4 0 0 0 5.39-1.61" /><path d="M2 2l20 20" /></svg>;
    case "arrowRight":
      return <svg {...props}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
    case "shield":
      return <svg {...props}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /><path d="m9 12 2 2 4-4" /></svg>;
    case "sparkles":
      return <svg {...props}><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" /></svg>;
    case "plus":
      return <svg {...props}><path d="M12 5v14M5 12h14" /></svg>;
    case "clock":
      return <svg {...props}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case "trash":
      return <svg {...props}><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6" /></svg>;
    case "edit":
      return <svg {...props}><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>;
    case "copy":
      return <svg {...props}><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>;
    case "logout":
      return <svg {...props}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>;
    case "star":
      return <svg {...props}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>;
    case "alert":
      return <svg {...props}><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><path d="M12 9v4M12 17h.01" /></svg>;
    case "download":
      return <svg {...props}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>;
    case "userPlus":
      return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="8.5" cy="7" r="4" /><path d="M20 8v6M23 11h-6" /></svg>;
    case "send":
      return <svg {...props}><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></svg>;
    case "note":
      return <svg {...props}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></svg>;
    case "message":
      return <svg {...props}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" /></svg>;
    case "upload":
      return <svg {...props}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" /></svg>;
  }
}

export function StatusBadge({ value }: { value: string }) {
  const stateClass = /Closed|Approved|Paid|Available|Free|Active|Verified|Completed/.test(value)
    ? "bg-[#e7f4ec] text-[#1f6246]"
    : /Awaiting|Submitted|Pending|Assigned|Accepted|In progress|Reviewed|Waiting|Busy|Trial|High|Partial/.test(value)
      ? "bg-[#fff1dc] text-[#94510b]"
      : /Rejected|Declined|Unavailable|Urgent|Disputed|Reopened|Suspended|Overdue|Off duty|Inactive/.test(value)
        ? "bg-[#fae4e2] text-wine"
        : /Triaged/.test(value)
          ? "bg-[#e8effc] text-[#2851a3]"
          : "bg-[#f3ede8] text-[#63534c]";
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold leading-tight ${stateClass}`}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      {value}
    </span>
  );
}

export function PriorityBadge({ value }: { value: string }) {
  if (value === "Pending AI triage") {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#f0ecff] px-2.5 py-1 text-[10.5px] font-bold text-[#5a3bb8]">
        <SvgIcon name="sparkles" className="h-3 w-3" />
        AI Pending
      </span>
    );
  }
  const cls =
    value === "Urgent"
      ? "bg-[#fae4e2] text-wine"
      : value === "High"
        ? "bg-[#fff0dc] text-[#a04c00]"
        : value === "Medium"
          ? "bg-[#edf4ff] text-[#2956a8]"
          : "bg-[#f2efec] text-[#665b55]";
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10.5px] font-bold ${cls}`}>{value}</span>;
}

export function EmptyState({ message = "No matching records yet." }: { message?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-[#e2d6cc] bg-[#faf7f3] p-8 text-center text-sm font-medium text-muted">
      {message}
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
  maxWidth = "max-w-[600px]",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] md:items-center md:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-modal="true"
        className={`max-h-[92dvh] w-full ${maxWidth} overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl md:rounded-2xl md:p-6`}
        role="dialog"
      >
        <div className="mb-4 flex items-center justify-between border-b border-line pb-3.5">
          <h2 className="text-[18px] font-extrabold tracking-tight text-ink">{title}</h2>
          <button
            aria-label="Close dialog"
            className="grid h-9 w-9 place-items-center rounded-xl border border-line text-muted transition hover:bg-cream hover:text-wine"
            onClick={onClose}
            type="button"
          >
            <SvgIcon name="close" className="h-4 w-4" />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
