"use client";

import { useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useI18n } from "@/lib/client/i18n";
import type { JobView } from "@/lib/client/api";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger";
export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      {...props}
      className={cx(
        "btn-3d inline-flex items-center justify-center gap-1.5 rounded-lg font-medium disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm",
        variant === "primary" && "btn-3d-primary text-white",
        variant === "secondary" && "btn-3d-secondary text-slate-800",
        variant === "ghost" && "btn-3d-ghost text-slate-700",
        variant === "danger" && "btn-3d-danger text-red-700",
        className,
      )}
    />
  );
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("card-3d rounded-2xl", className)}>
      {(title || actions) && (
        <header className="card-3d-header flex items-center justify-between gap-3 rounded-t-2xl px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          <div className="flex items-center gap-2">{actions}</div>
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1 block text-xs font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "input-3d w-full rounded-lg px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none";

export function Select<T extends string>({
  value,
  onChange,
  options,
  className,
  ...rest
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
  title?: string;
}) {
  return (
    <select {...rest} value={value} onChange={(e) => onChange(e.target.value as T)} className={cx(inputCls, className)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Banner({ tone = "info", children }: { tone?: "info" | "warn" | "error" | "success"; children: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "rounded-lg border px-3 py-2 text-sm",
        tone === "info" && "border-sky-200 bg-sky-50 text-sky-900",
        tone === "warn" && "border-amber-200 bg-amber-50 text-amber-900",
        tone === "error" && "border-red-200 bg-red-50 text-red-800",
        tone === "success" && "border-emerald-200 bg-emerald-50 text-emerald-900",
      )}
    >
      {children}
    </div>
  );
}

export function JobProgress({ job }: { job: JobView | null }) {
  const { t } = useI18n();
  if (!job) return null;
  const pct = job.total ? Math.round((job.progress / job.total) * 100) : job.status === "done" ? 100 : 5;
  return (
    <div className="space-y-1.5" aria-live="polite">
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>
          {job.status === "queued" && t("common.queued")}
          {job.status === "running" && `${t("common.working")} ${job.message ?? ""}`}
          {job.status === "done" && t("common.done")}
          {job.status === "failed" && t("common.failed")}
        </span>
        {job.status !== "failed" && <span>{pct}%</span>}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={cx("h-full rounded-full transition-all", job.status === "failed" ? "bg-red-500" : "bg-indigo-500", job.status === "running" && !job.total && "animate-pulse")}
          style={{ width: `${job.status === "failed" ? 100 : pct}%` }}
        />
      </div>
    </div>
  );
}

export function DropZone({
  accept,
  multiple,
  onFiles,
  disabled,
  children,
}: {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) onFiles(Array.from(e.dataTransfer.files));
      }}
      className={cx(
        "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center text-sm transition-colors",
        over ? "border-indigo-400 bg-indigo-50" : "border-slate-300 bg-slate-50",
      )}
    >
      <svg aria-hidden width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-slate-400">
        <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="text-slate-700">
        {t("common.dropFiles")}{" "}
        <button type="button" disabled={disabled} className="font-semibold text-indigo-600 hover:underline" onClick={() => input.current?.click()}>
          {t("common.browse")}
        </button>
      </div>
      {children}
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          if (e.target.files) onFiles(Array.from(e.target.files));
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" aria-hidden />;
}

export function fmtDate(iso: string, lang: string) {
  try {
    return new Date(iso).toLocaleString(lang === "si" ? "si-LK" : lang === "ta" ? "ta-LK" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}
