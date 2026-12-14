"use client";

import { useState } from "react";
import { api, useDocument, useVersionData, type DocDetail, type VersionSummary } from "@/lib/client/api";
import { errorMessage, useI18n } from "@/lib/client/i18n";
import { TEXT_VERSION_KINDS } from "@/lib/shared/layout";
import { DocHtml, OriginalViewer, TextDiff } from "@/components/doc-view";
import { useExport } from "@/components/use-export";
import { versionLabel } from "@/components/pages/rewriter";
import { NeedDocument, useWorkspace } from "@/components/workspace-shell";
import { Banner, Button, Card, JobProgress, PageHeader, Spinner, cx, fmtDate } from "@/components/ui";

const KIND_COLOR: Record<string, string> = {
  original_upload: "bg-slate-500",
  ocr: "bg-sky-500",
  corrected: "bg-emerald-500",
  rewritten: "bg-violet-500",
  translated: "bg-amber-500",
  edited: "bg-indigo-500",
  formatted: "bg-pink-500",
  restored: "bg-teal-500",
  export: "bg-slate-400",
};

export function VersionsPage() {
  const { docId } = useWorkspace();
  const { data, reload } = useDocument(docId);
  if (!docId) return <NeedDocument />;
  if (!data) return <Spinner />;
  return <History detail={data} reload={reload} />;
}

function History({ detail, reload }: { detail: DocDetail; reload: () => Promise<void> }) {
  const { t, lang } = useI18n();
  const [selected, setSelected] = useState<VersionSummary | null>(detail.versions.find((v) => v.id === detail.document.currentVersionId) ?? null);
  const [compareId, setCompareId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const exp = useExport(detail.document.id);
  const textVersions = detail.versions.filter((v) => TEXT_VERSION_KINDS.includes(v.kind));
  const sel = useVersionData(selected && TEXT_VERSION_KINDS.includes(selected.kind) ? selected.id : null);
  const other = useVersionData(compareId || null);

  const rename = async (v: VersionSummary) => {
    const name = prompt(t("vh.newName"), v.name || t(`kind.${v.kind}`));
    if (name === null) return;
    await api(`/api/versions/${v.id}`, { method: "PATCH", json: { name } });
    await reload();
  };
  const restore = async (v: VersionSummary) => {
    if (!confirm(t("vh.restoreConfirm"))) return;
    try {
      await api(`/api/versions/${v.id}/restore`, { method: "POST" });
      await reload();
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  };

  return (
    <>
      <PageHeader title={t("nav.versions")} subtitle={t("vh.subtitle")} />
      {error && <Banner tone="error">{error}</Banner>}
      <div className="grid gap-5 xl:grid-cols-[440px_1fr]">
        <Card>
          <ol className="relative space-y-3 border-l-2 border-slate-200 pl-5">
            {detail.versions.map((v) => {
              const isText = TEXT_VERSION_KINDS.includes(v.kind);
              const current = v.id === detail.document.currentVersionId;
              return (
                <li key={v.id} className="relative">
                  <span className={cx("absolute -left-[27px] top-3 h-3 w-3 rounded-full ring-4 ring-white", KIND_COLOR[v.kind])} />
                  <div
                    className={cx("card-3d cursor-pointer rounded-xl p-3 text-sm", selected?.id === v.id && "ring-2 ring-indigo-400")}
                    onClick={() => setSelected(v)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-900">{v.name || t(`kind.${v.kind}`)}</div>
                        <div className="text-xs text-slate-500">
                          {t(`kind.${v.kind}`)} · {fmtDate(v.createdAt, lang)}
                          {isText && ` · ${v.chars.toLocaleString()} chars`}
                        </div>
                      </div>
                      {current && <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">{t("common.current")}</span>}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <Button size="sm" variant="ghost" onClick={() => rename(v)}>
                        {t("common.rename")}
                      </Button>
                      {isText && !current && (
                        <Button size="sm" variant="ghost" onClick={() => restore(v)}>
                          {t("common.restore")}
                        </Button>
                      )}
                      {v.fileId && (
                        <a className="btn-3d btn-3d-ghost rounded-lg px-2.5 py-1 text-xs font-medium" href={`/api/files/${v.fileId}?download=1`}>
                          {t("common.download")}
                        </a>
                      )}
                      {isText &&
                        (["pdf", "docx", "txt"] as const).map((f) => (
                          <Button key={f} size="sm" variant="ghost" disabled={exp.running} onClick={() => exp.start({ versionId: v.id, format: f })}>
                            ⬇ {f.toUpperCase()}
                          </Button>
                        ))}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          {exp.job && (
            <div className="mt-3">
              <JobProgress job={exp.job} />
            </div>
          )}
          {exp.error && <Banner tone="error">{exp.error}</Banner>}
        </Card>

        <Card
          title={selected ? versionLabel(selected, t, lang) : t("vh.pick")}
          actions={
            sel && (
              <label className="flex items-center gap-2 text-xs text-slate-600">
                {t("vh.compareWith")}
                <select className="rounded border border-slate-300 bg-white px-1.5 py-1 text-xs" value={compareId} onChange={(e) => setCompareId(e.target.value)}>
                  <option value="">—</option>
                  {textVersions
                    .filter((v) => v.id !== selected?.id)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {versionLabel(v, t, lang)}
                      </option>
                    ))}
                </select>
              </label>
            )
          }
        >
          {!selected ? null : selected.kind === "original_upload" ? (
            <OriginalViewer detail={detail} />
          ) : selected.kind === "export" ? (
            <ExportInfo v={selected} />
          ) : !sel ? (
            <Spinner />
          ) : compareId && other ? (
            <>
              <p className="mb-3 text-xs text-slate-500">
                <del className="rounded bg-red-100 px-1 text-red-800">{versionLabel(textVersions.find((v) => v.id === compareId)!, t, lang)}</del> →{" "}
                <ins className="rounded bg-emerald-100 px-1 text-emerald-900 no-underline">{versionLabel(selected, t, lang)}</ins>
              </p>
              <TextDiff before={other.text ?? ""} after={sel.text ?? ""} />
            </>
          ) : (
            <div className="paper-3d mx-auto max-w-3xl rounded-sm bg-white p-10">
              <DocHtml html={sel.html ?? ""} layout={detail.layout} />
            </div>
          )}
        </Card>
      </div>
    </>
  );
}

function ExportInfo({ v }: { v: VersionSummary }) {
  const { t } = useI18n();
  const files = (v.meta?.files as { id: string; name: string }[] | undefined) ?? [];
  return (
    <ul className="space-y-1 text-sm">
      {files.map((f) => (
        <li key={f.id} className="flex items-center justify-between gap-3">
          <span className="truncate">{f.name}</span>
          <a className="text-xs font-medium text-indigo-600 hover:underline" href={`/api/files/${f.id}?download=1`}>
            {t("common.download")}
          </a>
        </li>
      ))}
    </ul>
  );
}
