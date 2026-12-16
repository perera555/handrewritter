"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, formatBytes, useDocument, useJob, type DocDetail } from "@/lib/client/api";
import { errorMessage, useI18n } from "@/lib/client/i18n";
import { SinglishTyper } from "@/lib/shared/singlish";
import { REWRITE_STYLES, type RewriteStyle } from "@/lib/shared/layout";
import { DocHtml, OriginalViewer } from "@/components/doc-view";
import { SinhalaTextarea, TypingToggles } from "@/components/sinhala-keyboard";
import { VoiceInput } from "@/components/voice-input";
import { useWorkspace } from "@/components/workspace-shell";
import { Banner, Button, Card, DropZone, JobProgress, PageHeader, Select, Spinner, fmtDate, inputCls } from "@/components/ui";

const MEDIA_EXT = /\.(mp4|mov|m4v|mkv|webm|avi|3gp|mp3|m4a|wav|ogg|opus|aac|amr|flac)$/i;
const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.docx,.txt,audio/*,video/*,.mp4,.mov,.mkv,.webm,.3gp,.mp3,.m4a,.wav,.ogg,.opus,.aac,.amr";
/** Video clips and audio recordings are written out by speech recognition, not uploaded as files. */
const isMedia = (f: File) => /^(audio|video)\//.test(f.type) || MEDIA_EXT.test(f.name);
type OcrLang = "auto" | "si" | "en" | "ta";

export function useVersionHtml(versionId: string | null | undefined) {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    setHtml(null);
    if (!versionId) return;
    let live = true;
    api<{ version: { html: string | null } }>(`/api/versions/${versionId}`)
      .then((r) => live && setHtml(r.version.html ?? ""))
      .catch(() => live && setHtml(""));
    return () => {
      live = false;
    };
  }, [versionId]);
  return html;
}

export function ReaderPage() {
  const { docId } = useWorkspace();
  return docId ? <DocumentReader docId={docId} /> : <Library />;
}

function Library() {
  const { t, lang } = useI18n();
  const { docs, reloadDocs, selectDoc } = useWorkspace();
  const [docLang, setDocLang] = useState<OcrLang>("si");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"upload" | "type" | "voice">("upload");
  const { aiConfigured } = useWorkspace();
  const [autoRewrite, setAutoRewrite] = useState(false);
  const [rwStyle, setRwStyle] = useState<RewriteStyle>("professional");
  const [rwTarget, setRwTarget] = useState<"same" | "si" | "en" | "ta">("same");

  const [pendingMedia, setPendingMedia] = useState<File | null>(null);

  const upload = async (all: File[]) => {
    const media = all.find(isMedia);
    if (media) {
      // A video clip or recording: open the Voice tab and write out what is said in it.
      setPendingMedia(media);
      setMode("voice");
    }
    const files = all.filter((f) => !isMedia(f));
    if (!files.length) return;
    setBusy(true);
    setError(null);
    try {
      let last: { id: string; needsOcr: string | null } | null = null;
      for (const file of files) {
        const form = new FormData();
        form.append("file", file);
        form.append("lang", docLang);
        if (autoRewrite && aiConfigured) form.append("autoRewrite", JSON.stringify({ style: rwStyle, task: "rewrite_paragraphs", target: rwTarget }));
        // The server reads images and scanned PDFs straight away, then rewrites if asked.
        last = await api<{ id: string; needsOcr: string | null }>("/api/documents", { method: "POST", body: form });
      }
      await reloadDocs();
      if (last) selectDoc(last.id, autoRewrite && aiConfigured ? "/workspace/rewriter" : undefined);
    } catch (err) {
      setError(errorMessage(lang, err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!confirm(t("reader.deleteConfirm"))) return;
    await api(`/api/documents/${id}`, { method: "DELETE" });
    await reloadDocs();
  };

  return (
    <>
      <PageHeader title={t("nav.reader")} subtitle={t("app.tagline")} />
      <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
        <Card
          title={
            <span className="flex gap-1">
              {(["upload", "type", "voice"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-md px-2.5 py-1 ${mode === m ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-50"}`}
                  aria-pressed={mode === m}
                >
                  {t(m === "upload" ? "reader.uploadTab" : m === "type" ? "reader.typeTab" : "voice.tab")}
                </button>
              ))}
            </span>
          }
        >
          {mode !== "upload" ? (
            <TypedDocument key={mode} voice={mode === "voice"} mediaFile={pendingMedia} onMediaTaken={() => setPendingMedia(null)} />
          ) : (
          <div className="space-y-3">
            <label className="block text-xs font-medium text-slate-700">
              {t("reader.docLang")}
              <Select<OcrLang>
                className="mt-1"
                value={docLang}
                onChange={setDocLang}
                options={(["si", "en", "ta", "auto"] as const).map((l) => ({ value: l, label: t(`lang.${l}`) }))}
              />
            </label>
            <div className="rounded-xl border border-slate-200 bg-white/70 p-3">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <input type="checkbox" checked={autoRewrite && aiConfigured} disabled={!aiConfigured} onChange={(e) => setAutoRewrite(e.target.checked)} />
                {t("reader.autoRewrite")}
              </label>
              {!aiConfigured && <p className="mt-1 text-xs text-slate-500">{t("reader.autoRewriteNeedsKey")}</p>}
              {autoRewrite && aiConfigured && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Select<RewriteStyle> value={rwStyle} onChange={setRwStyle} aria-label={t("rw.style")} options={REWRITE_STYLES.map((s) => ({ value: s, label: t(`style.${s}`) }))} />
                  <Select<"same" | "si" | "en" | "ta">
                    value={rwTarget}
                    onChange={setRwTarget}
                    aria-label={t("rw.output")}
                    options={(["same", "si", "en", "ta"] as const).map((l) => ({ value: l, label: t(`lang.${l}`) }))}
                  />
                </div>
              )}
            </div>
            <DropZone accept={ACCEPT} multiple onFiles={upload} disabled={busy}>
              <p className="text-xs text-slate-500">{t("reader.formats")}</p>
              <p className="text-xs text-slate-500">{t("reader.mediaFormats")}</p>
              {busy && (
                <span className="flex items-center gap-2 text-xs text-slate-600">
                  <Spinner /> {t("common.uploading")}
                </span>
              )}
            </DropZone>
            {error && <Banner tone="error">{error}</Banner>}
          </div>
          )}
        </Card>
        <Card title={t("reader.myDocuments")}>
          {docs.length === 0 ? (
            <p className="text-sm text-slate-500">{t("reader.empty")}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {docs.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-[10px] font-bold uppercase text-slate-600">
                    {d.original?.name.split(".").pop()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <button onClick={() => selectDoc(d.id)} className="block truncate text-left text-sm font-medium text-slate-900 hover:text-indigo-700">
                      {d.title}
                    </button>
                    <div className="text-xs text-slate-500">
                      {d.original && formatBytes(d.original.size)} · {d.versionCount} · {fmtDate(d.updatedAt, lang)}
                    </div>
                  </div>
                  <Button size="sm" onClick={() => selectDoc(d.id)}>
                    {t("common.open")}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => remove(d.id)}>
                    {t("common.delete")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

/** Manual entry: a new document typed in the browser, with Singlish and the Sinhala keyboard. */
function TypedDocument({
  voice = false,
  mediaFile = null,
  onMediaTaken,
}: {
  voice?: boolean;
  mediaFile?: File | null;
  onMediaTaken?: () => void;
}) {
  const { t, lang } = useI18n();
  const { reloadDocs, selectDoc } = useWorkspace();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [docLang, setDocLang] = useState<"si" | "en" | "ta">("si");
  const [singlish, setSinglish] = useState(true);
  const [keyboard, setKeyboard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleTyper = useRef(new SinglishTyper());

  // Auto-save the unfinished text in this browser, so a refresh or closed tab loses nothing.
  const draftKey = `sdr.draft.${voice ? "voice" : "type"}`;
  const [draftRestored, setDraftRestored] = useState(false);
  const loaded = useRef(false);
  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) ?? "null") as { title?: string; text?: string; lang?: "si" | "en" | "ta" } | null;
      if (d?.text) {
        setText(d.text);
        setTitle(d.title ?? "");
        if (d.lang) setDocLang(d.lang);
        setDraftRestored(true);
      }
    } catch {
      /* ignore a broken draft */
    }
    loaded.current = true;
  }, [draftKey]);
  useEffect(() => {
    if (!loaded.current) return;
    const id = setTimeout(() => {
      if (text.trim() || title.trim()) localStorage.setItem(draftKey, JSON.stringify({ title, text, lang: docLang }));
      else localStorage.removeItem(draftKey);
    }, 500);
    return () => clearTimeout(id);
  }, [draftKey, title, text, docLang]);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("text", text);
      form.append("title", title || text.trim().split("\n")[0].slice(0, 60));
      form.append("lang", docLang);
      const r = await api<{ id: string }>("/api/documents", { method: "POST", body: form });
      loaded.current = false; // stop the pending draft write
      localStorage.removeItem(draftKey);
      await reloadDocs();
      selectDoc(r.id, "/workspace/editor");
    } catch (err) {
      setError(errorMessage(lang, err));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-600">{t(voice ? "voice.intro" : "reader.typeHint")}</p>
      {draftRestored && (
        <Banner tone="info">
          <span className="flex flex-wrap items-center gap-2">
            {t("reader.draftRestored")}
            <button
              className="text-xs font-medium text-indigo-700 underline"
              onClick={() => {
                setText("");
                setTitle("");
                setDraftRestored(false);
              }}
            >
              {t("reader.draftDiscard")}
            </button>
          </span>
        </Banner>
      )}
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <input
          className={inputCls}
          placeholder={t("reader.typedTitle")}
          value={title}
          onChange={(e) => {
            titleTyper.current.reset();
            setTitle(e.target.value);
          }}
          onKeyDown={(e) => {
            if (!singlish || docLang !== "si" || e.ctrlKey || e.metaKey || e.altKey) return;
            const el = e.currentTarget;
            const s = el.selectionStart ?? 0;
            const en = el.selectionEnd ?? 0;
            const r = e.key === "Backspace" ? titleTyper.current.backspace(s, en) : e.key.length === 1 ? titleTyper.current.key(e.key, s, en) : (titleTyper.current.reset(), null);
            if (r) {
              e.preventDefault();
              setTitle(title.slice(0, r.from) + r.text + title.slice(r.to));
              requestAnimationFrame(() => el.setSelectionRange(r.from + r.text.length, r.from + r.text.length));
            }
          }}
        />
        <Select<"si" | "en" | "ta">
          className="w-32"
          value={docLang}
          onChange={setDocLang}
          aria-label={t("reader.docLang")}
          options={(["si", "en", "ta"] as const).map((l) => ({ value: l, label: t(`lang.${l}`) }))}
        />
      </div>
      {voice && <VoiceInput lang={docLang} file={mediaFile} onFileTaken={(f) => { setTitle((cur) => cur || f.name.replace(/\.[^.]+$/, "")); onMediaTaken?.(); }} onText={(s) => setText((prev) => (prev && !/\s$/.test(prev) ? prev + " " : prev) + s)} />}
      {docLang === "si" && <TypingToggles singlish={singlish} setSinglish={setSinglish} keyboard={keyboard} setKeyboard={setKeyboard} />}
      <SinhalaTextarea
        value={text}
        onChange={setText}
        singlish={singlish && docLang === "si"}
        showKeyboard={keyboard && docLang === "si"}
        rows={12}
        aria-label={t("reader.typeTitle")}
      />
      {error && <Banner tone="error">{error}</Banner>}
      <Button variant="primary" onClick={create} disabled={busy || !text.trim()}>
        {t("reader.createTyped")}
      </Button>
    </div>
  );
}

function DocumentReader({ docId }: { docId: string }) {
  const { t, lang } = useI18n();
  const { reloadDocs, selectDoc } = useWorkspace();
  const { data, error, reload } = useDocument(docId);
  const [ocrLang, setOcrLang] = useState<OcrLang>("auto");
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);
  const [title, setTitle] = useState("");

  // Pick up an OCR job that is already running (e.g. started right after upload).
  useEffect(() => {
    setJobId(null);
    api<{ jobs: { id: string; documentId: string; status: string }[] }>("/api/jobs?type=ocr").then((r) => {
      const running = r.jobs.find((j) => j.documentId === docId && (j.status === "queued" || j.status === "running"));
      if (running) setJobId(running.id);
    });
  }, [docId]);

  useEffect(() => {
    if (data) {
      setTitle(data.document.title);
      if (["si", "en", "ta"].includes(data.document.sourceLang)) setOcrLang(data.document.sourceLang as OcrLang);
    }
  }, [data]);

  const job = useJob(jobId, (j) => {
    if (j.status === "failed") setJobError(errorMessage(lang, j.error));
    void reload();
    void reloadDocs();
  });

  const ocrVersion = data?.versions.find((v) => v.kind === "ocr");
  const html = useVersionHtml(ocrVersion?.id);

  if (error) return <Banner tone="error">{errorMessage(lang, error)}</Banner>;
  if (!data) return <Spinner />;

  const canOcr = data.inputType === "image" || data.inputType === "pdf";
  const running = job && (job.status === "queued" || job.status === "running");

  const startOcr = async () => {
    setJobError(null);
    try {
      const r = await api<{ jobId: string }>(`/api/documents/${docId}/ocr`, { method: "POST", json: { lang: ocrLang } });
      setJobId(r.jobId);
    } catch (err) {
      setJobError(errorMessage(lang, err));
    }
  };

  const saveTitle = async () => {
    if (title.trim() && title !== data.document.title) {
      await api(`/api/documents/${docId}`, { method: "PATCH", json: { title } });
      await reloadDocs();
    }
  };

  return (
    <>
      <PageHeader
        title={
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            className="w-full min-w-[16rem] rounded-md border border-transparent bg-transparent px-1 hover:border-slate-300 focus:border-indigo-400 focus:outline-none"
            aria-label={t("ds.docTitle")}
          />
        }
        subtitle={`${data.document.original?.name ?? ""} · ${fmtDate(data.document.createdAt, lang)}`}
        actions={
          <>
            <Button onClick={() => selectDoc(null)}>+ {t("reader.upload")}</Button>
          </>
        }
      />
      {canOcr && (
        <Card className="mb-5">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-medium text-slate-700">
              {t("reader.docLang")}
              <Select<OcrLang>
                className="mt-1 w-48"
                value={ocrLang}
                onChange={setOcrLang}
                options={(["auto", "si", "en", "ta"] as const).map((l) => ({ value: l, label: t(`lang.${l}`) }))}
              />
            </label>
            <Button variant="primary" onClick={startOcr} disabled={Boolean(running)}>
              {ocrVersion ? t("reader.reExtract") : t("reader.extract")}
            </Button>
            <div className="min-w-[14rem] flex-1">{running && <JobProgress job={job} />}</div>
          </div>
          {jobError && (
            <div className="mt-3">
              <Banner tone="error">{jobError}</Banner>
            </div>
          )}
        </Card>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title={t("reader.originalDoc")}>
          <OriginalViewer detail={data} />
        </Card>
        <Card
          title={t("reader.extracted")}
          actions={
            ocrVersion && (
              <a className="text-xs font-medium text-indigo-600 hover:underline" href={`/workspace/editor?doc=${docId}`}>
                {t("common.edit")} →
              </a>
            )
          }
        >
          {!ocrVersion ? (
            running ? (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Spinner /> {t("reader.extracting")}
              </div>
            ) : (
              <Banner tone="info">{t("reader.needsOcr")}</Banner>
            )
          ) : html === null ? (
            <Spinner />
          ) : (
            <div className="max-h-[75vh] overflow-auto rounded-lg border border-slate-100 bg-white p-6">
              <DocHtml html={html} layout={data.layout} />
            </div>
          )}
        </Card>
      </div>
      {ocrVersion && <NextSteps detail={data} />}
    </>
  );
}

function NextSteps({ detail }: { detail: DocDetail }) {
  const { t } = useI18n();
  const id = detail.document.id;
  const steps = [
    ["rewriter", "common.rewrite"],
    ["editor", "common.edit"],
    ["designer", "nav.designer"],
    ["print", "common.print"],
    ["downloads", "common.download"],
    ["converter", "common.convert"],
    ["downloads", "common.share"],
  ] as const;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-2">
      <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("reader.nextSteps")}</span>
      {steps.map(([page, label]) => (
        <Link
          key={label}
          href={`/workspace/${page}?doc=${id}`}
          className="rounded-full border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
        >
          {t(label)}
        </Link>
      ))}
    </div>
  );
}
