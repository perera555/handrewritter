"use client";

import { useCallback, useEffect, useState } from "react";
import { api, formatBytes, useDocument, type DocDetail } from "@/lib/client/api";
import { errorMessage, useI18n } from "@/lib/client/i18n";
import { DPI_OPTIONS, TEXT_VERSION_KINDS, type ExportFormat } from "@/lib/shared/layout";
import { useExport } from "@/components/use-export";
import { versionLabel } from "@/components/pages/rewriter";
import { useWorkspace } from "@/components/workspace-shell";
import { Banner, Button, Card, Field, JobProgress, PageHeader, Select, Spinner, cx, fmtDate, inputCls } from "@/components/ui";

type FileRow = { id: string; name: string; mime: string; size: number; kind: string; documentId: string | null; documentTitle: string | null; createdAt: string };

export function DownloadsPage() {
  const { docId } = useWorkspace();
  const { data } = useDocument(docId);
  const { t } = useI18n();
  const [scope, setScope] = useState<"doc" | "all">(docId ? "doc" : "all");
  const [files, setFiles] = useState<FileRow[] | null>(null);

  const load = useCallback(async () => {
    const q = scope === "doc" && docId ? `?documentId=${docId}` : "";
    const r = await api<{ files: FileRow[] }>(`/api/files${q}`);
    setFiles(r.files);
  }, [scope, docId]);
  useEffect(() => {
    setScope(docId ? "doc" : "all");
  }, [docId]);
  useEffect(() => void load().catch(() => {}), [load]);

  return (
    <>
      <PageHeader title={t("nav.downloads")} subtitle={t("dl.subtitle")} />
      <div className="grid gap-5 xl:grid-cols-[420px_1fr]">
        <div className="space-y-5">
          {docId && !data && <Spinner />}
          {data && (data.working ? <ExportCard detail={data} onDone={load} /> : <Banner tone="info">{t("common.noText")}</Banner>)}
          {data?.working && <ShareCard docId={data.document.id} />}
        </div>
        <Card
          title={t("dl.files")}
          actions={
            docId && (
              <div className="flex gap-1 text-xs">
                {(["doc", "all"] as const).map((s) => (
                  <button key={s} onClick={() => setScope(s)} className={cx("tool-3d rounded-md px-2 py-1", scope === s && "tool-3d-active")}>
                    {t(s === "doc" ? "dl.thisDoc" : "dl.allFiles")}
                  </button>
                ))}
              </div>
            )
          }
        >
          <FileTable files={files} onChange={load} />
        </Card>
      </div>
    </>
  );
}

function ExportCard({ detail, onDone }: { detail: DocDetail; onDone: () => void }) {
  const { t, lang } = useI18n();
  const versions = detail.versions.filter((v) => TEXT_VERSION_KINDS.includes(v.kind));
  const [versionId, setVersionId] = useState(detail.working!.id);
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [dpi, setDpi] = useState(300);
  const [quality, setQuality] = useState(92);
  const [background, setBackground] = useState("#ffffff");
  const [pages, setPages] = useState("");
  const exp = useExport(detail.document.id, onDone);
  const image = format === "png" || format === "jpg" || format === "jpeg";

  return (
    <Card title={t("dl.exportAs")}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-1.5">
          {(["pdf", "docx", "txt", "png", "jpg", "jpeg"] as ExportFormat[]).map((f) => (
            <button key={f} onClick={() => setFormat(f)} className={cx("tool-3d rounded-lg py-2.5 text-sm font-semibold uppercase", format === f && "tool-3d-active")} aria-pressed={format === f}>
              {f}
            </button>
          ))}
        </div>
        <Field label={t("pr.version")}>
          <Select value={versionId} onChange={setVersionId} options={versions.map((v) => ({ value: v.id, label: versionLabel(v, t, lang) }))} />
        </Field>
        {(format === "pdf" || image) && (
          <Field label={t("common.pageRange")} hint={t("common.pageRangeHint")}>
            <input className={inputCls} value={pages} onChange={(e) => setPages(e.target.value)} placeholder="1-3, 5" />
          </Field>
        )}
        {image && (
          <>
            <Field label={t("cv.dpi")} hint={dpi === 600 ? t("cv.dpiNote600") : undefined}>
              <div className="grid grid-cols-4 gap-1.5">
                {DPI_OPTIONS.map((d) => (
                  <button key={d} onClick={() => setDpi(d)} className={cx("tool-3d rounded-lg py-1.5 text-xs", dpi === d && "tool-3d-active")}>
                    {d}
                  </button>
                ))}
              </div>
            </Field>
            {format !== "png" && (
              <Field label={`${t("cv.quality")}: ${quality}`}>
                <input type="range" min={40} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full accent-indigo-600" />
              </Field>
            )}
            <Field label={t("cv.background")}>
              <Select
                value={background}
                onChange={setBackground}
                options={[
                  { value: "#ffffff", label: t("cv.white") },
                  ...(format === "png" ? [{ value: "transparent", label: t("cv.transparent") }] : []),
                  { value: "#fdf6e3", label: "Cream" },
                  { value: "#f1f5f9", label: "Light grey" },
                ]}
              />
            </Field>
          </>
        )}
        <Button
          variant="primary"
          className="w-full"
          disabled={exp.running}
          onClick={() => exp.start({ versionId, format, dpi, quality, background, pages: pages.trim() || undefined })}
        >
          ⬇ {t("dl.export")}
        </Button>
        {exp.job && <JobProgress job={exp.job} />}
        {exp.error && <Banner tone="error">{exp.error}</Banner>}
      </div>
    </Card>
  );
}

function ShareCard({ docId }: { docId: string }) {
  const { t, lang } = useI18n();
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = async () => {
    try {
      const r = await api<{ url: string; expiresAt: string }>(`/api/documents/${docId}/share`, { method: "POST", json: { days: 7 } });
      setLink(r);
      if (navigator.share) navigator.share({ url: r.url }).catch(() => {});
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  };
  return (
    <Card title={t("dl.shareTitle")}>
      <p className="mb-3 text-xs text-slate-600">{t("dl.shareNote")}</p>
      {link ? (
        <div className="space-y-2">
          <input readOnly className={inputCls} value={link.url} onFocus={(e) => e.target.select()} />
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={async () => {
                await navigator.clipboard.writeText(link.url);
                setCopied(true);
              }}
            >
              {copied ? t("common.linkCopied") : t("common.copyLink")}
            </Button>
            <span className="text-xs text-slate-500">
              {t("share.expires")}: {fmtDate(link.expiresAt, lang)}
            </span>
          </div>
        </div>
      ) : (
        <Button onClick={create}>🔗 {t("dl.createLink")}</Button>
      )}
      {error && <Banner tone="error">{error}</Banner>}
    </Card>
  );
}

function FileTable({ files, onChange }: { files: FileRow[] | null; onChange: () => void }) {
  const { t, lang } = useI18n();
  if (!files) return <Spinner />;
  if (!files.length) return <p className="text-sm text-slate-500">{t("dl.noFiles")}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <tbody className="divide-y divide-slate-100">
          {files.map((f) => (
            <tr key={f.id}>
              <td className="py-2 pr-2">
                <span className="grid h-8 w-11 place-items-center rounded-md bg-slate-100 text-[10px] font-bold uppercase text-slate-600">{f.name.split(".").pop()}</span>
              </td>
              <td className="max-w-xs py-2 pr-2">
                <div className="truncate font-medium text-slate-800">{f.name}</div>
                <div className="truncate text-xs text-slate-500">
                  {f.documentTitle ?? t("nav.converter")} · {formatBytes(f.size)} · {fmtDate(f.createdAt, lang)}
                </div>
              </td>
              <td className="whitespace-nowrap py-2 text-right">
                <a className="mr-3 text-xs font-medium text-indigo-600 hover:underline" href={`/api/files/${f.id}`} target="_blank" rel="noreferrer">
                  {t("common.view")}
                </a>
                <a className="mr-3 text-xs font-medium text-indigo-600 hover:underline" href={`/api/files/${f.id}?download=1`}>
                  {t("common.download")}
                </a>
                <button
                  className="text-xs text-red-600 hover:underline"
                  onClick={async () => {
                    await api(`/api/files/${f.id}`, { method: "DELETE" });
                    onChange();
                  }}
                >
                  {t("common.delete")}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
