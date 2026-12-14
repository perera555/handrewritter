"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, useDocument, useJob, useVersionData, type VersionSummary } from "@/lib/client/api";
import { errorMessage, useI18n } from "@/lib/client/i18n";
import { REWRITE_STYLES, REWRITE_TASKS, TEXT_VERSION_KINDS, type RewriteStyle, type RewriteTask } from "@/lib/shared/layout";
import { DocHtml, TextDiff } from "@/components/doc-view";
import { NeedDocument, useWorkspace } from "@/components/workspace-shell";
import { Banner, Button, Card, Field, JobProgress, PageHeader, Select, Spinner, fmtDate } from "@/components/ui";

type Op = "correct" | "rewrite" | "translate";
type Target = "si" | "en" | "ta" | "same";

export function versionLabel(v: VersionSummary, t: (k: string) => string, lang: string) {
  const meta = v.meta ?? {};
  const extra = [
    typeof meta.style === "string" ? t(`style.${meta.style}`) : null,
    typeof meta.task === "string" ? t(`task.${meta.task}`) : null,
    typeof meta.target === "string" && meta.target !== "same" ? t(`lang.${meta.target}`) : null,
  ].filter(Boolean);
  if (meta.autosave === true) {
    const at = typeof meta.savedAt === "string" ? meta.savedAt : v.createdAt;
    return `${v.name || t("vh.autosaveDraft")} · ${fmtDate(at, lang)}`;
  }
  return `${v.name || t(`kind.${v.kind}`)}${extra.length ? ` (${extra.join(", ")})` : ""} · ${fmtDate(v.createdAt, lang)}`;
}

export function RewriterPage() {
  const { docId } = useWorkspace();
  return docId ? <Rewriter docId={docId} /> : <NeedDocument />;
}

function Rewriter({ docId }: { docId: string }) {
  const { t, lang } = useI18n();
  const { data, reload } = useDocument(docId);
  const [op, setOp] = useState<Op>("correct");
  const [style, setStyle] = useState<RewriteStyle>("professional");
  const [task, setTask] = useState<RewriteTask>("rewrite_paragraphs");
  const [target, setTarget] = useState<Target>("same");
  const [sourceId, setSourceId] = useState<string>("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDiff, setShowDiff] = useState(true);
  const [thirdId, setThirdId] = useState<string>("");

  const textVersions = data?.versions.filter((v) => TEXT_VERSION_KINDS.includes(v.kind)) ?? [];
  const latest = (kinds: string[]) => textVersions.find((v) => kinds.includes(v.kind));
  const ocrV = latest(["ocr"]);
  const corrV = latest(["corrected"]);
  const outputs = textVersions.filter((v) => v.kind === "rewritten" || v.kind === "translated");

  useEffect(() => {
    if (!data) return;
    // Default source: corrected text if there is one, otherwise the extraction.
    setSourceId((s) => (s && textVersions.some((v) => v.id === s) ? s : (latest(["corrected"]) ?? latest(["ocr"]) ?? textVersions[0])?.id ?? ""));
    setThirdId((s) => (s && outputs.some((v) => v.id === s) ? s : outputs[0]?.id ?? ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const job = useJob(jobId, (j) => {
    if (j.status === "failed") setError(errorMessage(lang, j.error));
    else {
      const res = j.result as { versionId: string } | null;
      if (res && op !== "correct") setThirdId(res.versionId);
    }
    void reload();
  });
  const running = job && (job.status === "queued" || job.status === "running");

  const ocr = useVersionData(ocrV?.id);
  const corr = useVersionData(corrV?.id);
  const third = useVersionData(thirdId || null);

  if (!data) return <Spinner />;
  if (!textVersions.length) return <Banner tone="info">{t("common.noText")}</Banner>;

  const run = async () => {
    setError(null);
    const body =
      op === "correct"
        ? { op, sourceVersionId: sourceId }
        : op === "rewrite"
          ? { op, sourceVersionId: sourceId, style, task, target }
          : { op, sourceVersionId: sourceId, style, target: target === "same" ? "en" : target };
    try {
      const r = await api<{ jobId: string }>(`/api/documents/${docId}/ai`, { method: "POST", json: body });
      setJobId(r.jobId);
    } catch (err) {
      setError(errorMessage(lang, err));
    }
  };

  const flagged = (third?.meta?.unverifiedNumbers as string[] | undefined) ?? [];
  const thirdBase = corr ?? ocr;

  return (
    <>
      <PageHeader title={t("nav.rewriter")} subtitle={t("rw.subtitle")} />
      <Card className="mb-5">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1.2fr_1.4fr_1fr_1fr_1fr_auto] xl:items-end">
          <Field label={t("rw.source")}>
            <Select value={sourceId} onChange={setSourceId} options={textVersions.map((v) => ({ value: v.id, label: versionLabel(v, t, lang) }))} />
          </Field>
          <Field label={t("rw.operation")}>
            <Select<Op>
              value={op}
              onChange={(v) => {
                setOp(v);
                if (v === "translate" && target === "same") setTarget("en");
              }}
              options={[
                { value: "correct", label: t("rw.correct") },
                { value: "rewrite", label: t("rw.rewrite") },
                { value: "translate", label: t("rw.translate") },
              ]}
            />
          </Field>
          <Field label={t("rw.task")}>
            <Select<RewriteTask> disabled={op !== "rewrite"} value={task} onChange={setTask} options={REWRITE_TASKS.map((k) => ({ value: k, label: t(`task.${k}`) }))} />
          </Field>
          <Field label={t("rw.style")}>
            <Select<RewriteStyle> disabled={op === "correct"} value={style} onChange={setStyle} options={REWRITE_STYLES.map((k) => ({ value: k, label: t(`style.${k}`) }))} />
          </Field>
          <Field label={t("rw.output")}>
            <Select<Target>
              disabled={op === "correct"}
              value={target}
              onChange={setTarget}
              options={(op === "translate" ? (["si", "en", "ta"] as const) : (["same", "si", "en", "ta"] as const)).map((l) => ({ value: l, label: t(`lang.${l}`) }))}
            />
          </Field>
          <Button variant="primary" onClick={run} disabled={Boolean(running) || !sourceId}>
            {t("rw.run")}
          </Button>
        </div>
        <p className="mt-3 text-xs text-slate-500">{t("rw.factNote")}</p>
        {running && (
          <div className="mt-3">
            <JobProgress job={job} />
          </div>
        )}
        {error && (
          <div className="mt-3">
            <Banner tone="error">{error}</Banner>
          </div>
        )}
      </Card>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-800">{t("rw.compareTitle")}</h2>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={showDiff} onChange={(e) => setShowDiff(e.target.checked)} />
          {t("rw.showChanges")}
        </label>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Column title={t("kind.ocr")} empty={!ocrV} loading={Boolean(ocrV) && !ocr}>
          {ocr?.html != null && <DocHtml html={ocr.html} layout={data.layout} />}
        </Column>
        <Column title={t("kind.corrected")} empty={!corrV} loading={Boolean(corrV) && !corr}>
          {corr &&
            (showDiff && ocr ? <TextDiff before={ocr.text ?? ""} after={corr.text ?? ""} /> : <DocHtml html={corr.html ?? ""} layout={data.layout} />)}
        </Column>
        <Column
          title={
            outputs.length > 1 ? (
              <select value={thirdId} onChange={(e) => setThirdId(e.target.value)} className="max-w-full rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs font-normal">
                {outputs.map((v) => (
                  <option key={v.id} value={v.id}>
                    {versionLabel(v, t, lang)}
                  </option>
                ))}
              </select>
            ) : (
              t(outputs[0]?.kind === "translated" ? "kind.translated" : "kind.rewritten")
            )
          }
          empty={!outputs.length}
          loading={Boolean(thirdId) && !third}
          footer={
            third && (
              <Link href={`/workspace/editor?doc=${docId}`} className="text-xs font-medium text-indigo-600 hover:underline">
                {t("rw.openEditor")} →
              </Link>
            )
          }
        >
          {flagged.length > 0 && (
            <div className="mb-3">
              <Banner tone="warn">
                {t("rw.flagged")} <strong>{flagged.join(", ")}</strong>
              </Banner>
            </div>
          )}
          {third &&
            (showDiff && thirdBase && third.meta?.op !== "translate" && third.meta?.target === "same" ? (
              <TextDiff before={thirdBase.text ?? ""} after={third.text ?? ""} />
            ) : (
              <DocHtml html={third.html ?? ""} layout={data.layout} />
            ))}
        </Column>
      </div>
    </>
  );
}

function Column({
  title,
  empty,
  loading,
  children,
  footer,
}: {
  title: React.ReactNode;
  empty: boolean;
  loading: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Card title={title} actions={footer}>
      <div className="max-h-[70vh] min-h-48 overflow-auto">
        {empty ? <p className="text-sm text-slate-400">{t("rw.none")}</p> : loading ? <Spinner /> : children}
      </div>
    </Card>
  );
}
