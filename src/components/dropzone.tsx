"use client";
import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { AxButton, Icon, Live, Styles, cx, useLatest } from "../lib/core";

export type UploadStatus = "uploading" | "done" | "error" | "rejected";
export type UploadItem = { id: string; name: string; size: number; status: UploadStatus; /** 0–1 */ progress: number; error?: string; file?: File };
export type DropzoneProps = {
  /** Extensions, e.g. [".pdf", ".png"] */
  accept?: string[];
  /** Bytes */
  maxSize?: number;
  /** Most files in the list */
  maxFiles?: number;
  multiple?: boolean;
  /** Simulated when left out */
  onUpload?: (file: File, onProgress: (progress: number) => void) => Promise<void>;
  onChange?: (items: UploadItem[]) => void;
  title?: string;
  hint?: string;
  /** Plays a sample drop of four files */
  autoplay?: boolean;
  disabled?: boolean;
  className?: string;
};
type Item = UploadItem & { started: number };

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const unit = bytes < 1024 ** 2 ? 1 : bytes < 1024 ** 3 ? 2 : 3;
  return `${+(bytes / 1024 ** unit).toFixed(1)} ${["", "KB", "MB", "GB"][unit]}`;
}
const simulate = (file: File, onProgress: (p: number) => void) => new Promise<void>((resolve, reject) => {
  let p = 0;
  const fails = file.name.startsWith("broken");
  const timer = setInterval(() => {
    p = Math.min(1, p + 0.04 + Math.random() * 0.08);
    onProgress(p);
    if (fails && p > 0.6) { clearInterval(timer); reject(new Error("Upload failed - connection lost")); } else if (p >= 1) { clearInterval(timer); resolve(); }
  }, 120);
});
const COLORS: Record<string, string> = { pdf: "#e5372a", png: "#7c5cff", jpg: "#7c5cff", jpeg: "#7c5cff", gif: "#7c5cff", svg: "#e07a00", xlsx: "#16a34a", csv: "#16a34a", doc: "#1a6dff", docx: "#1a6dff", mp4: "#db2777", zip: "#8a6d3b" };

export function Dropzone({ accept, maxSize = 25 * 1024 * 1024, maxFiles = Infinity, multiple = true, onUpload = simulate, onChange, title = "Drop files here or browse", hint, autoplay = false, disabled = false, className }: DropzoneProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [over, setOver] = useState(0);
  const [note, setNote] = useState("");
  const state = useRef<Item[]>([]);
  const alive = useRef(true);
  const depth = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const changed = useLatest(onChange);
  const upload = useLatest(onUpload);
  const id = useId();

  const update = (next: Item[]) => { if (!alive.current) return; state.current = next; setItems(next); changed.current?.(next.map(({ started, ...item }) => item)); };
  const patch = (key: string, change: Partial<Item>) => { if (state.current.some((i) => i.id === key)) update(state.current.map((i) => (i.id === key ? { ...i, ...change } : i))); };

  const start = async (item: Item) => {
    patch(item.id, { status: "uploading", progress: 0, error: undefined, started: Date.now() });
    try {
      await upload.current(item.file!, (p) => patch(item.id, { progress: Math.min(1, Math.max(0, p)) }));
      patch(item.id, { status: "done", progress: 1 });
      setNote(`${item.name} uploaded`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload failed";
      patch(item.id, { status: "error", error: message });
      setNote(`${item.name}: ${message}`);
    }
  };
  const take = (files: File[]) => {
    if (disabled) return;
    let room = maxFiles - state.current.filter((i) => i.status !== "rejected").length;
    const added = (multiple ? files : files.slice(0, 1)).map((file): Item => {
      const extension = `.${file.name.split(".").pop()!.toLowerCase()}`;
      const error = accept?.length && !accept.some((a) => a.toLowerCase() === extension) ? "File type not supported" : file.size > maxSize ? `Too large - ${formatBytes(maxSize)} at most` : room-- <= 0 ? `Only ${maxFiles} files allowed` : undefined;
      return { id: crypto.randomUUID(), name: file.name, size: file.size, file, status: error ? "rejected" : "uploading", progress: 0, error, started: Date.now() };
    });
    update([...state.current, ...added]);
    const bad = added.filter((i) => i.error);
    if (bad.length) setNote(bad.map((i) => `${i.name}: ${i.error}`).join(". "));
    added.filter((i) => !i.error).forEach(start);
  };
  const latestTake = useLatest(take);
  useEffect(() => {
    alive.current = true;
    if (autoplay && !state.current.length) {
      const sample = (name: string, size: number) => { const f = new File([""], name); Object.defineProperty(f, "size", { value: size }); return f; };
      latestTake.current([sample("Q3 report.pdf", 2.4e6), sample("cover.png", 8.1e5), sample("budget.xlsx", 1.3e5), sample("broken-scan.jpg", 4.6e6)]);
    }
    return () => { alive.current = false; };
  }, [autoplay]);

  const drag = (e: DragEvent, step: number) => { e.preventDefault(); depth.current = Math.max(0, depth.current + step); setOver(depth.current && !disabled ? Math.max(1, e.dataTransfer.items.length) : 0); };
  const eta = (i: Item) => { const spent = (Date.now() - i.started) / 1000; return i.progress > 0.05 && spent > 0.5 ? `${Math.max(1, Math.round((spent / i.progress) * (1 - i.progress)))}s left` : "Starting…"; };
  const count = (s: UploadStatus) => items.filter((i) => i.status === s).length;
  const running = count("uploading");
  const failed = count("error") + count("rejected");

  return (
    <div className={cx("ax ax-card ax-dz", className)}>
      <Styles id="dz" css={css} />
      <button type="button" className="ax-dz__area" disabled={disabled} data-over={over || undefined} aria-describedby={id} onClick={() => input.current?.click()} onDragEnter={(e) => drag(e, 1)} onDragLeave={(e) => drag(e, -1)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); depth.current = 0; setOver(0); take([...e.dataTransfer.files]); }}>
        <span className="ax-dz__docs" aria-hidden="true"><i /><i /><i><Icon name="up" size={14} /></i></span>
        <b>{over ? `Drop ${over} file${over === 1 ? "" : "s"}` : title}</b>
        <span id={id} className="ax-muted">{hint ?? `${accept?.length ? accept.map((a) => a.replace(".", "").toUpperCase()).join(", ") : "Any file"} up to ${formatBytes(maxSize)}`}</span>
      </button>
      <input ref={input} type="file" hidden multiple={multiple} accept={accept?.join(",")} onChange={(e) => { take([...(e.target.files ?? [])]); e.target.value = ""; }} />
      {items.length > 0 && (
        <>
          <ul>{items.map((i) => {
            const extension = i.name.includes(".") ? i.name.split(".").pop()!.toLowerCase() : "file";
            return (
              <li key={i.id} data-status={i.status} className="ax-in">
                <span className="ax-dz__type" style={{ ["--c" as string]: COLORS[extension] ?? "#6b7280" }} aria-hidden="true">{extension.slice(0, 4)}</span>
                <div><span className="ax-dz__name"><span className="ax-cut" title={i.name}>{i.name}</span>{i.status === "done" && <Icon name="check" size={14} strokeWidth={2.5} />}</span>
                  <span className="ax-dz__info ax-num">{i.error ?? (i.status === "done" ? formatBytes(i.size) : `${formatBytes(i.size * i.progress)} of ${formatBytes(i.size)} · ${eta(i)}`)}</span>
                  {(i.status === "uploading" || i.status === "error") && <span className="ax-dz__track" role="progressbar" aria-label={`Upload of ${i.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(i.progress * 100)}><i style={{ transform: `scaleX(${i.progress})` }} /></span>}</div>
                {i.status === "error" && <AxButton square aria-label={`Retry ${i.name}`} onClick={() => start(i)}><Icon name="refresh" /></AxButton>}
                <AxButton square aria-label={`Remove ${i.name}`} onClick={() => update(state.current.filter((x) => x.id !== i.id))}><Icon name="close" /></AxButton>
              </li>
            );
          })}</ul>
          <div className="ax-dz__sum"><span className={running ? "ax-shimmer" : undefined}>{running ? `Uploading ${running} file${running === 1 ? "" : "s"}…` : `${count("done")} uploaded${failed ? `, ${failed} failed` : ""}`}</span></div>
        </>
      )}
      <Live>{note}</Live>
    </div>
  );
}

const css = /* css */ `
.ax-dz { position: relative; width: 100%; max-width: 520px; padding: 8px; }
.ax-dz__area { display: flex; flex-direction: column; align-items: center; gap: 2px; width: 100%; padding: 26px 16px 22px; border-radius: calc(var(--x-rl) - 4px); border: 1.5px dashed var(--x-border2); text-align: center; transition: border-color .2s, background-color .2s; } .ax-dz__area > * { pointer-events: none; } .ax-dz__area:hover:enabled { background: color-mix(in srgb, var(--x-subtle) 60%, transparent); } .ax-dz__area:disabled { opacity: .5; cursor: default; } .ax-dz__area[data-over] { border-color: var(--x-blue); background: color-mix(in srgb, var(--x-blue) 6%, transparent); } .ax-dz__area b { font-weight: 500; } .ax-dz__area > .ax-muted { font-size: 12px; }
.ax-dz__docs { position: relative; width: 60px; height: 46px; margin-bottom: 8px; } .ax-dz__docs i { position: absolute; left: 14px; top: 2px; display: grid; place-items: center; width: 32px; height: 40px; border-radius: 6px; background: var(--x-surface); box-shadow: var(--x-shadow); color: var(--x-muted); transition: transform .35s var(--x-ease); } .ax-dz__docs i:nth-child(1) { transform: rotate(-6deg); } .ax-dz__docs i:nth-child(2) { transform: rotate(6deg); } [data-over] .ax-dz__docs i:nth-child(1) { transform: translate(-16px, 2px) rotate(-16deg); } [data-over] .ax-dz__docs i:nth-child(2) { transform: translate(16px, 2px) rotate(16deg); } [data-over] .ax-dz__docs i:nth-child(3) { transform: translateY(-5px); color: var(--x-blue); }
.ax-dz ul { padding: 6px 0 0; } .ax-dz li { display: flex; align-items: center; gap: 10px; padding: 7px 4px; } .ax-dz li > div { flex: 1; min-width: 0; display: grid; line-height: 17px; } .ax-dz__type { display: grid; place-items: center; width: 34px; height: 34px; flex: none; border-radius: 8px; font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: var(--c); background: color-mix(in srgb, var(--c) 13%, transparent); }
.ax-dz__name { display: flex; align-items: center; gap: 5px; font-weight: 500; } .ax-dz__name svg { flex: none; color: var(--x-green); animation: ax-pop .3s var(--x-ease); } .ax-dz__info { font-size: 12px; color: var(--x-muted); } .ax-dz__track { height: 2px; margin-top: 4px; border-radius: 2px; overflow: hidden; background: var(--x-border); } .ax-dz__track i { display: block; height: 100%; background: var(--x-blue); transform-origin: left; transition: transform .2s; }
.ax-dz li:is([data-status="error"], [data-status="rejected"]) .ax-dz__info { color: var(--x-danger); } .ax-dz li[data-status="error"] { animation: ax-shake .35s ease; } .ax-dz li[data-status="error"] .ax-dz__track i { background: var(--x-red); } @keyframes ax-shake { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
.ax-dz__sum { padding: 6px 4px 2px; font-size: 12px; color: var(--x-muted); }
`;
