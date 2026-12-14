"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiBlob } from "@/lib/client/api";
import { errorMessage, useI18n } from "@/lib/client/i18n";
import type { Layout } from "@/lib/shared/layout";
import { Banner, Spinner } from "./ui";

/**
 * Server-rendered PDF (same renderer as export) shown in the browser's PDF viewer,
 * so every page can be previewed exactly as it will print.
 */
export function usePdfPreview(docId: string, body: { layout: Layout; versionId?: string; pages?: string }, auto = true) {
  const { lang } = useI18n();
  const [url, setUrl] = useState<string | null>(null);
  const [pages, setPages] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(body);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const n = ++latest.current;
    setBusy(true);
    setError(null);
    try {
      const { blob, headers } = await apiBlob(`/api/documents/${docId}/render`, JSON.parse(key));
      if (n !== latest.current) return;
      setUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
      setPages(Number(headers.get("X-Total-Pages")) || null);
    } catch (err) {
      if (n === latest.current) setError(errorMessage(lang, err));
    } finally {
      if (n === latest.current) setBusy(false);
    }
  }, [docId, key, lang]);

  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(refresh, 700);
    return () => clearTimeout(timer);
  }, [refresh, auto]);

  return { url, pages, busy, error, refresh };
}

export function PdfFrame({ url, busy, error, title }: { url: string | null; busy: boolean; error: string | null; title: string }) {
  return (
    <div className="relative h-[80vh] overflow-hidden rounded-xl bg-slate-700/90 shadow-inner">
      {error && (
        <div className="absolute inset-x-3 top-3 z-10">
          <Banner tone="error">{error}</Banner>
        </div>
      )}
      {url && <iframe src={`${url}#view=FitH`} title={title} className="h-full w-full" />}
      {busy && (
        <div className="absolute right-3 top-3 rounded-full bg-white/90 p-2 shadow">
          <Spinner />
        </div>
      )}
    </div>
  );
}
