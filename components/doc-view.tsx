"use client";

import { useMemo } from "react";
import { diffWordsWithSpace } from "diff";
import { contentCss } from "@/lib/shared/doccss";
import { DEFAULT_LAYOUT, type Layout } from "@/lib/shared/layout";
import { useI18n } from "@/lib/client/i18n";
import type { DocDetail } from "@/lib/client/api";

/** Document HTML styled exactly like the printed page (same CSS as the PDF renderer). */
export function DocHtml({ html, layout = DEFAULT_LAYOUT, className }: { html: string; layout?: Layout; className?: string }) {
  const css = useMemo(() => contentCss(layout, ".doc-content"), [layout]);
  return (
    <>
      <style>{css}</style>
      {/* HTML is sanitised on the server before it is stored. */}
      <div className={`doc-content ${className ?? ""}`} dangerouslySetInnerHTML={{ __html: html }} />
    </>
  );
}

/** The uploaded original: image, PDF (browser viewer), or a note for DOCX/TXT. */
export function OriginalViewer({ detail, className }: { detail: DocDetail; className?: string }) {
  const { t } = useI18n();
  const d = detail.document;
  const src = `/api/files/${d.previewFileId ?? d.originalFileId}`;
  if (detail.inputType === "image") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={d.title} className={`mx-auto max-w-full rounded border border-slate-200 bg-white ${className ?? ""}`} />;
  }
  if (detail.inputType === "pdf") {
    return <iframe src={src} title={d.title} className={`h-full min-h-[70vh] w-full rounded border border-slate-200 bg-white ${className ?? ""}`} />;
  }
  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
      <p className="mb-2">{t("reader.noPreview")}</p>
      <a className="font-medium text-indigo-600 hover:underline" href={`${src}?download=1`}>
        {t("common.download")} · {d.original?.name}
      </a>
    </div>
  );
}

/** Word-level difference between two plain texts: deletions struck through in red, additions in green. */
export function TextDiff({ before, after }: { before: string; after: string }) {
  const parts = useMemo(() => diffWordsWithSpace(before, after), [before, after]);
  return (
    <div className="whitespace-pre-wrap text-sm leading-7">
      {parts.map((p, i) =>
        p.added ? (
          <ins key={i} className="rounded bg-emerald-100 text-emerald-900 no-underline">
            {p.value}
          </ins>
        ) : p.removed ? (
          <del key={i} className="rounded bg-red-100 text-red-800">
            {p.value}
          </del>
        ) : (
          <span key={i}>{p.value}</span>
        ),
      )}
    </div>
  );
}
