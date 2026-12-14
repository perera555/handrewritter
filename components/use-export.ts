"use client";

import { useState } from "react";
import { api, useJob, type FileInfo } from "@/lib/client/api";
import { errorMessage, useI18n } from "@/lib/client/i18n";
import type { ExportFormat } from "@/lib/shared/layout";

export type ExportOptions = {
  versionId?: string;
  format: ExportFormat;
  dpi?: number;
  quality?: number;
  background?: string;
  pages?: string;
};

/** Starts an export job and downloads the result when it is ready. */
export function useExport(docId: string, onDone?: () => void) {
  const { lang } = useI18n();
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const job = useJob(jobId, (j) => {
    if (j.status === "failed") setError(errorMessage(lang, j.error));
    else {
      const file = (j.result as { file: FileInfo }).file;
      const a = document.createElement("a");
      a.href = `/api/files/${file.id}?download=1`;
      a.click();
    }
    onDone?.();
  });
  const start = async (opts: ExportOptions) => {
    setError(null);
    try {
      const r = await api<{ jobId: string }>(`/api/documents/${docId}/export`, { method: "POST", json: opts });
      setJobId(r.jobId);
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  };
  const running = Boolean(job && (job.status === "queued" || job.status === "running"));
  return { start, job, running, error };
}
