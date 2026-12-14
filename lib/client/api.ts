"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Layout, VersionKind } from "@/lib/shared/layout";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json", ...(rest.headers ?? {}) } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (res.status === 401 && typeof window !== "undefined" && !url.startsWith("/api/auth/")) {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
  }
  if (!res.ok) {
    let code = `HTTP_${res.status}`;
    try {
      code = ((await res.json()) as { error?: string }).error ?? code;
    } catch {}
    throw new ApiError(res.status, code);
  }
  return (await res.json()) as T;
}

export async function apiBlob(url: string, json: unknown): Promise<{ blob: Blob; headers: Headers }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(json) });
  if (!res.ok) {
    let code = `HTTP_${res.status}`;
    try {
      code = ((await res.json()) as { error?: string }).error ?? code;
    } catch {}
    throw new ApiError(res.status, code);
  }
  return { blob: await res.blob(), headers: res.headers };
}

export type FileInfo = { id: string; name: string; size: number; mime: string; type?: string | null; group?: string };

export async function uploadFiles(files: File[], purpose: "asset" | "convert", documentId?: string) {
  const form = new FormData();
  files.forEach((f) => form.append("file", f));
  form.append("purpose", purpose);
  if (documentId) form.append("documentId", documentId);
  return api<{ files: FileInfo[] }>("/api/files", { method: "POST", body: form });
}

export type VersionSummary = {
  id: string;
  kind: VersionKind;
  name: string;
  fileId: string | null;
  meta: Record<string, unknown> | null;
  parentId: string | null;
  createdAt: string;
  chars: number;
};

export type DocSummary = {
  id: string;
  title: string;
  sourceLang: string;
  originalFileId: string;
  previewFileId: string | null;
  currentVersionId: string | null;
  original: { name: string; mime: string; size: number } | null;
  versionCount: number;
  createdAt: string;
  updatedAt: string;
};

export type DocDetail = {
  document: DocSummary;
  inputType: "pdf" | "image" | "docx" | "txt" | null;
  layout: Layout;
  versions: VersionSummary[];
  working: (VersionSummary & { html: string | null }) | null;
};

export function useDocument(docId: string | null) {
  const [data, setData] = useState<DocDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!docId) return;
    try {
      setData(await api<DocDetail>(`/api/documents/${docId}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [docId]);
  useEffect(() => {
    setData(null);
    void reload();
  }, [reload]);
  return { data, error, reload };
}

export type VersionData = VersionSummary & { documentId: string; html: string | null; text: string | null };

/** Full content of one version (null while loading). */
export function useVersionData(versionId: string | null | undefined) {
  const [data, setData] = useState<VersionData | null>(null);
  useEffect(() => {
    setData(null);
    if (!versionId) return;
    let live = true;
    api<{ version: VersionData }>(`/api/versions/${versionId}`)
      .then((r) => live && setData(r.version))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [versionId]);
  return data;
}

export type JobView = {
  id: string;
  type: string;
  status: "queued" | "running" | "done" | "failed";
  progress: number;
  total: number;
  message: string | null;
  result: unknown;
  error: string | null;
  createdAt: string;
  documentId: string | null;
};

/** Poll a background job until it finishes. */
export function useJob(jobId: string | null, onDone?: (job: JobView) => void) {
  const [job, setJob] = useState<JobView | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!jobId) {
      setJob(null);
      return;
    }
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const { job } = await api<{ job: JobView }>(`/api/jobs/${jobId}`);
        if (stop) return;
        setJob(job);
        if (job.status === "done" || job.status === "failed") {
          done.current?.(job);
          return;
        }
      } catch {}
      timer = setTimeout(tick, 1200);
    };
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [jobId]);
  return job;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
