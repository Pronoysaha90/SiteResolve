import { useState } from "react";
import type { MediaAttachment } from "../types";
import { filesToMediaAttachments, getInitials } from "../lib/api";
import { Modal, SvgIcon } from "./Icons";

export function Avatar({
  name,
  src,
  size = "md",
  tone = "wine",
}: {
  name: string;
  src?: string;
  size?: "sm" | "md" | "lg" | "xl";
  tone?: "wine" | "cream";
}) {
  const sizeCls =
    size === "sm"
      ? "h-8 w-8 text-[11px]"
      : size === "lg"
        ? "h-12 w-12 text-sm"
        : size === "xl"
          ? "h-20 w-20 text-xl"
          : "h-9 w-9 text-[12px]";
  const colorCls = tone === "cream" ? "bg-cream text-wine" : "bg-wine text-cream";

  if (src) {
    return (
      <img
        alt={name}
        className={`${sizeCls} shrink-0 rounded-full object-cover ring-2 ring-white/40`}
        src={src}
      />
    );
  }
  return (
    <span className={`${sizeCls} ${colorCls} grid shrink-0 place-items-center rounded-full font-extrabold`}>
      {getInitials(name)}
    </span>
  );
}

export function MultiMediaPicker({
  files,
  onChange,
  kind = "issue",
  label = "Attach photos or videos",
}: {
  files: MediaAttachment[];
  onChange: (next: MediaAttachment[]) => void;
  kind?: "issue" | "before" | "after" | "notice";
  label?: string;
}) {
  const [busy, setBusy] = useState(false);

  async function handlePick(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files?.length) return;
    setBusy(true);
    try {
      const added = await filesToMediaAttachments(e.target.files, kind);
      onChange([...files, ...added]);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  function remove(id: string) {
    onChange(files.filter((f) => f.id !== id));
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink">
          {label}
          {files.length > 0 && <span className="ml-1.5 text-muted">({files.length} attached)</span>}
        </span>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#dfd4cb] bg-[#fcfaf8] px-3 py-1.5 text-xs font-bold text-wine transition hover:border-wine/40 hover:bg-cream">
          <SvgIcon name="upload" className="h-3.5 w-3.5" />
          {busy ? "Adding…" : "Add photos / videos"}
          <input
            accept="image/*,video/*"
            className="hidden"
            multiple
            onChange={(e) => void handlePick(e)}
            type="file"
          />
        </label>
      </div>

      {files.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {files.map((f) => (
            <div
              className="group relative overflow-hidden rounded-xl border border-line bg-[#faf7f3]"
              key={f.id}
            >
              {f.type === "video" && f.url ? (
                <video className="h-20 w-full object-cover" muted src={f.url} />
              ) : f.url ? (
                <img alt={f.name} className="h-20 w-full object-cover" src={f.url} />
              ) : (
                <div className="grid h-20 w-full place-items-center text-[10px] font-bold uppercase text-muted">
                  {f.type}
                </div>
              )}
              {f.type === "video" && (
                <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                  Video
                </span>
              )}
              <button
                aria-label={`Remove ${f.name}`}
                className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/75 text-white transition hover:bg-wine"
                onClick={() => remove(f.id)}
                type="button"
              >
                <SvgIcon name="close" className="h-3 w-3" />
              </button>
              <div className="truncate px-1.5 py-1 text-[10px] font-medium text-muted">{f.name}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MediaGallery({ files }: { files: MediaAttachment[] }) {
  const [preview, setPreview] = useState<MediaAttachment | null>(null);
  if (!files.length) return null;

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {files.map((f) => (
          <button
            className="group relative overflow-hidden rounded-xl border border-line bg-[#faf7f3] text-left transition hover:border-wine/50 hover:shadow-sm"
            key={f.id}
            onClick={() => setPreview(f)}
            type="button"
          >
            {f.type === "video" && f.url ? (
              <div className="relative h-28 w-full bg-[#1f1616]">
                <video className="h-full w-full object-cover" muted src={f.url} />
                <span className="absolute inset-0 grid place-items-center bg-black/25 text-xs font-extrabold text-white">
                  ▶ Play
                </span>
              </div>
            ) : f.url ? (
              <img alt={f.name} className="h-28 w-full object-cover transition group-hover:scale-[1.03]" src={f.url} />
            ) : (
              <div className="flex h-28 flex-col items-center justify-center gap-1 bg-[#f5efe8] text-wine">
                <SvgIcon name={f.type === "video" ? "calendar" : "upload"} className="h-5 w-5" />
                <span className="text-[10px] font-bold uppercase tracking-wide">{f.type} file</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-1 px-2.5 py-1.5 text-[11px]">
              <span className="truncate font-semibold text-ink">{f.name}</span>
              {f.kind && <span className="shrink-0 rounded bg-cream px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-wine">{f.kind}</span>}
            </div>
          </button>
        ))}
      </div>

      {preview && (
        <Modal maxWidth="max-w-[760px]" onClose={() => setPreview(null)} title={preview.name}>
          <div className="flex flex-col items-center justify-center gap-3">
            {preview.type === "video" && preview.url ? (
              <video className="max-h-[65vh] w-full rounded-xl bg-black" controls src={preview.url} />
            ) : preview.url ? (
              <img alt={preview.name} className="max-h-[65vh] w-auto rounded-xl object-contain" src={preview.url} />
            ) : (
              <div className="w-full rounded-xl bg-[#faf7f3] p-10 text-center text-sm text-muted">
                Preview unavailable for placeholder file <strong className="text-ink">{preview.name}</strong>. Upload a live photo or video to view it directly.
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
