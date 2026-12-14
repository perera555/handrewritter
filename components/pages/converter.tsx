"use client";

import { useEffect, useState } from "react";
import { api, formatBytes, uploadFiles, useJob, type FileInfo, type JobView } from "@/lib/client/api";
import { errorMessage, useI18n } from "@/lib/client/i18n";
import { DPI_OPTIONS } from "@/lib/shared/layout";
import { Banner, Button, Card, DropZone, Field, JobProgress, PageHeader, Select, Spinner, cx, fmtDate, inputCls } from "@/components/ui";

type Target = "pdf" | "png" | "jpg" | "jpeg" | "docx" | "txt";
type ConvertResult = { files: FileInfo[]; zip: FileInfo | null; notes: string[] };

export function ConverterPage() {
  return <ConverterPanel mode="documents" />;
}
export function ImagesPage() {
  return <ConverterPanel mode="images" />;
}

function ConverterPanel({ mode }: { mode: "documents" | "images" }) {
  const { t, lang } = useI18n();
  const [inputs, setInputs] = useState<FileInfo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [target, setTarget] = useState<Target>(mode === "images" ? "png" : "pdf");
  const [dpi, setDpi] = useState(300);
  const [quality, setQuality] = useState(92);
  const [bgMode, setBgMode] = useState<"white" | "transparent" | "custom">("white");
  const [bgColor, setBgColor] = useState("#ffffff");
  const [combine, setCombine] = useState(true);
  const [splitPages, setSplitPages] = useState(false);
  const [pages, setPages] = useState("");
  const [pageSize, setPageSize] = useState<"image" | "A4" | "A3" | "Letter">("A4");
  const [orientation, setOrientation] = useState<"auto" | "portrait" | "landscape">("auto");
  const [marginMm, setMarginMm] = useState(10);
  const [ocr, setOcr] = useState<"auto" | "always" | "never">("auto");
  const [ocrLang, setOcrLang] = useState<"auto" | "si" | "en" | "ta">("auto");
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [recent, setRecent] = useState<JobView[]>([]);

  const loadRecent = () =>
    api<{ jobs: JobView[] }>("/api/jobs?type=convert")
      .then((r) => setRecent(r.jobs.filter((j) => j.status === "done").slice(0, 8)))
      .catch(() => {});
  useEffect(() => void loadRecent(), []);

  const job = useJob(jobId, (j) => {
    if (j.status === "failed") setError(errorMessage(lang, j.error));
    else setResult(j.result as ConvertResult);
    void loadRecent();
  });

  const types = new Set(inputs.map((f) => f.type));
  const hasPdf = types.has("pdf");
  const hasImage = types.has("image");
  const renders = hasPdf || types.has("docx") || types.has("txt");
  const isImageOut = target === "png" || target === "jpg" || target === "jpeg";
  const needsText = (target === "txt" || target === "docx") && (hasPdf || hasImage);
  const targets: Target[] = mode === "images" ? ["png", "jpg", "jpeg", "pdf"] : ["pdf", "docx", "txt", "png", "jpg", "jpeg"];
  const accept = mode === "images" ? ".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff" : ".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.docx,.txt";

  const add = async (files: File[]) => {
    if (!files.length) return;
    setUploading(true);
    setError(null);
    try {
      const r = await uploadFiles(files, "convert");
      setInputs((prev) => [...prev, ...r.files]);
    } catch (err) {
      setError(errorMessage(lang, err));
    } finally {
      setUploading(false);
    }
  };

  const start = async () => {
    setError(null);
    setResult(null);
    try {
      const r = await api<{ jobId: string }>("/api/jobs", {
        method: "POST",
        json: {
          fileIds: inputs.map((f) => f.id),
          target,
          dpi,
          quality,
          background: bgMode === "transparent" ? "transparent" : bgMode === "white" ? "#ffffff" : bgColor,
          combine: target === "pdf" && inputs.length > 1 && combine,
          splitPages: target === "pdf" && splitPages,
          pages: pages.trim() || undefined,
          pageSize,
          orientation,
          marginMm,
          ocr,
          lang: ocrLang,
        },
      });
      setJobId(r.jobId);
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  };

  const running = job && (job.status === "queued" || job.status === "running");

  return (
    <>
      <PageHeader title={t(mode === "images" ? "nav.images" : "nav.converter")} subtitle={t(mode === "images" ? "cv.imSubtitle" : "cv.subtitle")} />
      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        <div className="space-y-5">
          <Card title={t("cv.inputs")} actions={inputs.length > 0 && <span className="text-xs text-slate-500">{t("cv.inputCount", { n: inputs.length })}</span>}>
            <DropZone accept={accept} multiple onFiles={add} disabled={uploading}>
              <p className="text-xs text-slate-500">{accept.replace(/\./g, "").toUpperCase().replace(/,/g, ", ")}</p>
              {uploading && <Spinner />}
            </DropZone>
            {inputs.length > 0 && (
              <ul className="mt-3 divide-y divide-slate-100">
                {inputs.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="grid h-8 w-12 place-items-center rounded-md bg-slate-100 text-[10px] font-bold uppercase text-slate-600">{f.name.split(".").pop()}</span>
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    <span className="text-xs text-slate-500">{formatBytes(f.size)}</span>
                    <button className="text-xs text-red-600 hover:underline" onClick={() => setInputs(inputs.filter((x) => x.id !== f.id))}>
                      {t("cv.remove")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {(running || result || error) && (
            <Card title={t("cv.results")} actions={result?.zip && <a className="btn-3d btn-3d-primary rounded-lg px-3 py-1.5 text-xs font-medium text-white" href={`/api/files/${result.zip.id}?download=1`}>{t("cv.downloadZip")}</a>}>
              {running && <JobProgress job={job} />}
              {error && <Banner tone="error">{error}</Banner>}
              {result && <ResultList files={result.files} />}
              {result?.notes?.length ? <p className="mt-2 text-xs text-slate-500">{result.notes.join(" · ")}</p> : null}
            </Card>
          )}
          {recent.length > 0 && (
            <Card title={t("cv.recent")}>
              <ul className="divide-y divide-slate-100 text-sm">
                {recent.map((j) => {
                  const r = j.result as ConvertResult;
                  const main = r.zip ?? r.files[0];
                  return main ? (
                    <li key={j.id} className="flex items-center gap-3 py-2">
                      <span className="min-w-0 flex-1 truncate">{main.name}</span>
                      <span className="text-xs text-slate-500">{r.files.length} · {fmtDate(j.createdAt, lang)}</span>
                      <a className="text-xs font-medium text-indigo-600 hover:underline" href={`/api/files/${main.id}?download=1`}>
                        {t("common.download")}
                      </a>
                    </li>
                  ) : null;
                })}
              </ul>
            </Card>
          )}
        </div>

        <Card title={t("cv.options")}>
          <div className="space-y-4">
            <Field label={t("cv.target")}>
              <div className="grid grid-cols-3 gap-1.5">
                {targets.map((x) => (
                  <button key={x} type="button" onClick={() => setTarget(x)} className={cx("tool-3d rounded-lg py-2 text-sm font-semibold uppercase", target === x && "tool-3d-active")} aria-pressed={target === x}>
                    {x}
                  </button>
                ))}
              </div>
            </Field>

            {(isImageOut || (target === "pdf" && hasImage)) && (
              <Field label={t("cv.dpi")} hint={dpi === 600 ? t("cv.dpiNote600") : undefined}>
                <div className="grid grid-cols-4 gap-1.5">
                  {DPI_OPTIONS.map((d) => (
                    <button key={d} type="button" onClick={() => setDpi(d)} className={cx("tool-3d rounded-lg py-1.5 text-xs", dpi === d && "tool-3d-active")}>
                      {d} DPI
                    </button>
                  ))}
                </div>
              </Field>
            )}
            {(target === "jpg" || target === "jpeg") && (
              <Field label={`${t("cv.quality")}: ${quality}`}>
                <input type="range" min={40} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full accent-indigo-600" />
              </Field>
            )}
            {isImageOut && (
              <Field label={t("cv.background")}>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  {(["white", ...(target === "png" ? ["transparent"] : []), "custom"] as const).map((m) => (
                    <label key={m} className="flex items-center gap-1.5">
                      <input type="radio" checked={bgMode === m} onChange={() => setBgMode(m as typeof bgMode)} />
                      {t(m === "white" ? "cv.white" : m === "transparent" ? "cv.transparent" : "cv.custom")}
                    </label>
                  ))}
                  {bgMode === "custom" && <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />}
                </div>
              </Field>
            )}
            {target === "pdf" && inputs.length > 1 && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={combine} onChange={(e) => setCombine(e.target.checked)} /> {t("cv.combine")}
              </label>
            )}
            {target === "pdf" && hasPdf && !combine && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={splitPages} onChange={(e) => setSplitPages(e.target.checked)} /> {t("cv.split")}
              </label>
            )}
            {(hasPdf || (renders && isImageOut)) && (
              <Field label={t("common.pageRange")} hint={`${t("common.pageRangeHint")} · ${t("cv.pagesOnlyPdf")}`}>
                <input className={inputCls} value={pages} onChange={(e) => setPages(e.target.value)} placeholder="1-3, 5" />
              </Field>
            )}
            {target === "pdf" && hasImage && (
              <div className="grid grid-cols-2 gap-2">
                <Field label={t("cv.pageSize")}>
                  <Select value={pageSize} onChange={setPageSize} options={[{ value: "A4", label: "A4" }, { value: "A3", label: "A3" }, { value: "Letter", label: "Letter" }, { value: "image", label: t("cv.fitImage") }]} />
                </Field>
                <Field label={t("ds.orientation")}>
                  <Select value={orientation} onChange={setOrientation} options={[{ value: "auto", label: "Auto" }, { value: "portrait", label: t("ds.portrait") }, { value: "landscape", label: t("ds.landscape") }]} />
                </Field>
                {pageSize !== "image" && (
                  <Field label={t("cv.marginMm")}>
                    <input type="number" min={0} max={50} className={inputCls} value={marginMm} onChange={(e) => setMarginMm(Number(e.target.value))} />
                  </Field>
                )}
              </div>
            )}
            {needsText && (
              <>
                <Field label={t("cv.ocrMode")}>
                  <Select value={ocr} onChange={setOcr} options={(["auto", "always", "never"] as const).map((o) => ({ value: o, label: t(`cv.ocr_${o}`) }))} />
                </Field>
                <Field label={t("reader.docLang")}>
                  <Select value={ocrLang} onChange={setOcrLang} options={(["auto", "si", "en", "ta"] as const).map((l) => ({ value: l, label: t(`lang.${l}`) }))} />
                </Field>
              </>
            )}
            <Button variant="primary" className="w-full" disabled={!inputs.length || Boolean(running)} onClick={start}>
              {t("cv.start")}
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}

export function ResultList({ files }: { files: FileInfo[] }) {
  const { t } = useI18n();
  const groups = new Map<string, FileInfo[]>();
  files.forEach((f) => groups.set(f.group ?? "", [...(groups.get(f.group ?? "") ?? []), f]));
  return (
    <div className="space-y-3">
      {[...groups.entries()].map(([group, list]) => (
        <div key={group}>
          {group && <div className="mb-1 text-xs font-semibold text-slate-500">📁 {group}</div>}
          <ul className="grid gap-2 sm:grid-cols-2">
            {list.map((f) => (
              <li key={f.id} className="card-3d flex items-center gap-2 rounded-xl p-2 text-sm">
                {f.mime.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/files/${f.id}`} alt="" className="h-12 w-10 rounded border border-slate-200 bg-white object-contain" />
                ) : (
                  <span className="grid h-12 w-10 place-items-center rounded bg-slate-100 text-[10px] font-bold uppercase text-slate-600">{f.name.split(".").pop()}</span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{f.name}</span>
                  <span className="text-xs text-slate-500">{formatBytes(f.size)}</span>
                </span>
                <a className="text-xs font-medium text-indigo-600 hover:underline" href={`/api/files/${f.id}`} target="_blank" rel="noreferrer">
                  {t("common.view")}
                </a>
                <a className="text-xs font-medium text-indigo-600 hover:underline" href={`/api/files/${f.id}?download=1`}>
                  {t("common.download")}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
