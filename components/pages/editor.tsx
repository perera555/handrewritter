"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import { TableKit } from "@tiptap/extension-table";
import Image from "@tiptap/extension-image";
import { api, apiBlob, uploadFiles, useDocument, useJob, type DocDetail } from "@/lib/client/api";
import { errorMessage, useI18n } from "@/lib/client/i18n";
import { contentCss } from "@/lib/shared/doccss";
import { FONTS, FONT_SIZES, REWRITE_STYLES, pageSizeMm, type RewriteStyle } from "@/lib/shared/layout";
import { BlockStyle, PageBreak, Singlish, type SinglishStorage } from "@/components/editor/extensions";
import { OriginalViewer } from "@/components/doc-view";
import { SinhalaKeyboard, TypingToggles } from "@/components/sinhala-keyboard";
import { NeedDocument, useWorkspace } from "@/components/workspace-shell";
import { Banner, Button, JobProgress, Spinner, cx, inputCls } from "@/components/ui";

export function EditorPage() {
  const { docId } = useWorkspace();
  const { data, reload } = useDocument(docId);
  const { t } = useI18n();
  if (!docId) return <NeedDocument />;
  if (!data) return <Spinner />;
  if (!data.working?.html && data.working?.html !== "") return <Banner tone="info">{t("common.noText")}</Banner>;
  return <DocumentEditor key={`${docId}:${data.working.id}`} detail={data} reload={reload} />;
}

function DocumentEditor({ detail, reload }: { detail: DocDetail; reload: () => Promise<void> }) {
  const { t, lang } = useI18n();
  const docId = detail.document.id;
  const layout = detail.layout;
  const [dirty, setDirty] = useState(false);
  const [changeTick, setChangeTick] = useState(0);
  const changeSeq = useRef(0); // bumps on every edit; lets a save know if more edits arrived meanwhile
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error" | "warn"; text: string } | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [singlish, setSinglish] = useState(detail.document.sourceLang === "si" || detail.document.sourceLang === "auto");
  const [keyboard, setKeyboard] = useState(false);
  const [aiStyle, setAiStyle] = useState<RewriteStyle>("professional");
  const [aiLang, setAiLang] = useState<"si" | "en" | "ta">("en");
  const [aiBusy, setAiBusy] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3, 4] }, link: { openOnClick: false } }),
      TextStyleKit.configure({ lineHeight: false }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TableKit.configure({ table: { resizable: true } }),
      Image.configure({ inline: false, allowBase64: true }),
      PageBreak,
      BlockStyle,
      Singlish,
    ],
    content: detail.working?.html ?? "",
    editorProps: { attributes: { class: "doc-content", spellcheck: "true", lang: detail.document.sourceLang === "auto" ? "si" : detail.document.sourceLang } },
    onUpdate: () => {
      changeSeq.current += 1;
      setChangeTick(changeSeq.current);
      setDirty(true);
    },
  });

  useEffect(() => {
    if (editor) (editor.storage as unknown as { singlish: SinglishStorage }).singlish.enabled = singlish;
  }, [editor, singlish]);

  // ---- Auto-save: a rolling draft version, saved ~2 s after typing stops and when leaving the page.
  const [autoSave, setAutoSave] = useState(true);
  const [autoSavedAt, setAutoSavedAt] = useState<Date | null>(null);
  const [autoSaveFailed, setAutoSaveFailed] = useState(false);
  const inFlight = useRef<Promise<void> | null>(null);

  useEffect(() => {
    setAutoSave(localStorage.getItem("sdr.autosave") !== "off");
  }, []);

  const autoSaveNow = async () => {
    if (!editor) return;
    if (inFlight.current) await inFlight.current; // never two saves at once
    const seq = changeSeq.current;
    const html = editor.getHTML();
    const p = api(`/api/documents/${docId}/versions`, { method: "POST", json: { html, autosave: true } })
      .then(() => {
        setAutoSaveFailed(false);
        setAutoSavedAt(new Date());
        if (changeSeq.current === seq) setDirty(false);
      })
      .catch(() => setAutoSaveFailed(true))
      .finally(() => {
        inFlight.current = null;
      });
    inFlight.current = p;
    await p;
  };

  useEffect(() => {
    if (!dirty || !autoSave) return;
    const id = setTimeout(() => void autoSaveNow(), 2000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, autoSave, changeTick]);

  const live = useRef({ dirty, autoSave, editor });
  live.current = { dirty, autoSave, editor };

  useEffect(() => {
    // Leaving or hiding the page: send the last changes even if the tab is closing.
    const flush = () => {
      const { dirty: d, autoSave: on, editor: ed } = live.current;
      if (!d || !on || !ed || ed.isDestroyed) return;
      live.current.dirty = false;
      void fetch(`/api/documents/${docId}/versions`, {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ html: ed.getHTML(), autosave: true }),
      });
    };
    const onHide = () => document.visibilityState === "hidden" && flush();
    const warn = (e: BeforeUnloadEvent) => {
      if (live.current.dirty && !live.current.autoSave) e.preventDefault();
      else flush();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", onHide);
      flush(); // switching to another page inside the app
    };
  }, [docId]);

  const job = useJob(jobId, (j) => {
    if (j.status === "failed") setMessage({ tone: "error", text: errorMessage(lang, j.error) });
    else void reload();
  });

  const css = useMemo(() => contentCss(layout, ".doc-content"), [layout]);
  const [pw] = pageSizeMm(layout);

  if (!editor) return <Spinner />;

  const save = async (kind: "edited" | "formatted") => {
    setSaving(true);
    setMessage(null);
    try {
      if (inFlight.current) await inFlight.current;
      await api(`/api/documents/${docId}/versions`, { method: "POST", json: { html: editor.getHTML(), kind } });
      setDirty(false);
      setMessage({ tone: "success", text: t("common.saved") });
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(lang, err) });
    } finally {
      setSaving(false);
    }
  };

  const selectionAi = async (transform: Record<string, unknown>) => {
    const { from, to } = editor.state.selection;
    if (from === to) {
      setMessage({ tone: "warn", text: t("ed.selectFirst") });
      return;
    }
    const text = editor.state.doc.textBetween(from, to, "\n\n", "\n");
    setAiBusy(true);
    setMessage(null);
    try {
      const r = await api<{ text: string; unverifiedNumbers: string[] }>(`/api/documents/${docId}/ai/selection`, {
        method: "POST",
        json: { text, transform },
      });
      const paras = r.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
      const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
      if (paras.length <= 1) editor.chain().focus().insertContentAt({ from, to }, esc(paras[0] ?? "")).run();
      else editor.chain().focus().insertContentAt({ from, to }, paras.map((p) => `<p>${esc(p)}</p>`).join("")).run();
      if (r.unverifiedNumbers.length) setMessage({ tone: "warn", text: `${t("rw.flagged")} ${r.unverifiedNumbers.join(", ")}` });
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(lang, err) });
    } finally {
      setAiBusy(false);
    }
  };

  const wholeDocAi = async (op: "correct" | "rewrite") => {
    if (dirty) await save("edited");
    const fresh = await api<DocDetail>(`/api/documents/${docId}`);
    const body =
      op === "correct"
        ? { op, sourceVersionId: fresh.working!.id }
        : { op, sourceVersionId: fresh.working!.id, style: aiStyle, task: "rewrite_paragraphs", target: "same" };
    try {
      const r = await api<{ jobId: string }>(`/api/documents/${docId}/ai`, { method: "POST", json: body });
      setJobId(r.jobId);
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(lang, err) });
    }
  };

  const preview = async () => {
    try {
      const { blob } = await apiBlob(`/api/documents/${docId}/render`, { html: editor.getHTML() });
      window.open(URL.createObjectURL(blob), "_blank");
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(lang, err) });
    }
  };

  const insertImage = async (file: File) => {
    try {
      const { files } = await uploadFiles([file], "asset", docId);
      editor.chain().focus().setImage({ src: `/api/files/${files[0].id}`, alt: file.name }).run();
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(lang, err) });
    }
  };

  const running = job && (job.status === "queued" || job.status === "running");

  return (
    <div className="flex flex-col gap-3">
      <div className="toolbar-3d sticky top-[53px] z-[5] space-y-2 rounded-2xl p-2">
        <Toolbar editor={editor} onImage={() => imageInput.current?.click()} />
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-2">
          <span className="text-xs font-semibold text-slate-600">{t("ed.aiOnSelection")}:</span>
          <Button size="sm" disabled={aiBusy} onClick={() => selectionAi({ op: "correct" })}>
            {t("ed.correctSel")}
          </Button>
          <select className={cx(inputCls, "!w-auto !py-1 text-xs")} value={aiStyle} onChange={(e) => setAiStyle(e.target.value as RewriteStyle)} aria-label={t("rw.style")}>
            {REWRITE_STYLES.map((s) => (
              <option key={s} value={s}>
                {t(`style.${s}`)}
              </option>
            ))}
          </select>
          <Button size="sm" disabled={aiBusy} onClick={() => selectionAi({ op: "rewrite", style: aiStyle, task: "rewrite_paragraphs", target: "same" })}>
            {t("ed.rewriteSel")}
          </Button>
          <select className={cx(inputCls, "!w-auto !py-1 text-xs")} value={aiLang} onChange={(e) => setAiLang(e.target.value as "si" | "en" | "ta")} aria-label={t("rw.output")}>
            {(["si", "en", "ta"] as const).map((l) => (
              <option key={l} value={l}>
                {t(`lang.${l}`)}
              </option>
            ))}
          </select>
          <Button size="sm" disabled={aiBusy} onClick={() => selectionAi({ op: "translate", target: aiLang, style: "preserve" })}>
            {t("ed.translateSel")}
          </Button>
          {aiBusy && <Spinner />}
          <span className="mx-1 h-5 w-px bg-slate-300" />
          <Button size="sm" disabled={Boolean(running)} onClick={() => wholeDocAi("correct")} title={t("ed.aiDocNote")}>
            {t("ed.correctAll")}
          </Button>
          <Button size="sm" disabled={Boolean(running)} onClick={() => wholeDocAi("rewrite")} title={t("ed.aiDocNote")}>
            {t("ed.rewriteAll")}
          </Button>
          <span className="mx-1 h-5 w-px bg-slate-300" />
          <TypingToggles singlish={singlish} setSinglish={setSinglish} keyboard={keyboard} setKeyboard={setKeyboard} />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-slate-700">
              <input type="checkbox" checked={showOriginal} onChange={(e) => setShowOriginal(e.target.checked)} />
              {t("common.sideBySide")}
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-700" title={t("ed.autoSaveHint")}>
              <input
                type="checkbox"
                checked={autoSave}
                onChange={(e) => {
                  setAutoSave(e.target.checked);
                  localStorage.setItem("sdr.autosave", e.target.checked ? "on" : "off");
                }}
              />
              {t("ed.autoSave")}
            </label>
            {autoSave && (
              <span className={cx("text-xs", autoSaveFailed ? "text-red-600" : "text-slate-500")} aria-live="polite">
                {autoSaveFailed
                  ? t("ed.autoSaveFailed")
                  : dirty
                    ? t("common.saving")
                    : autoSavedAt
                      ? `${t("ed.autoSaved")} ${autoSavedAt.toLocaleTimeString(lang === "en" ? "en-GB" : lang === "si" ? "si-LK" : "ta-LK", { hour: "2-digit", minute: "2-digit" })}`
                      : ""}
              </span>
            )}
            <Button size="sm" onClick={preview}>
              {t("common.preview")}
            </Button>
            <Button size="sm" disabled={saving} onClick={() => save("formatted")}>
              {t("ed.saveAsFinal")}
            </Button>
            <Button size="sm" variant="primary" disabled={saving} onClick={() => save("edited")}>
              {saving ? t("common.saving") : t("common.save")}
              {dirty && <span className="h-2 w-2 rounded-full bg-amber-300" title={t("ed.unsaved")} />}
            </Button>
          </div>
        </div>
        {keyboard && (
          <SinhalaKeyboard
            onInsert={(text) => {
              (editor.storage as unknown as { singlish: SinglishStorage }).singlish.typer.reset();
              editor.chain().focus().insertContent(text).run();
            }}
          />
        )}
      </div>
      {running && <JobProgress job={job} />}
      {message && <Banner tone={message.tone}>{message.text}</Banner>}
      <input
        ref={imageInput}
        type="file"
        hidden
        accept=".png,.jpg,.jpeg,.webp,.tif,.tiff"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void insertImage(f);
          e.target.value = "";
        }}
      />
      <style>{css}</style>
      <div className={cx("grid gap-4", showOriginal && "xl:grid-cols-2")}>
        {showOriginal && (
          <div className="card-3d sticky top-40 max-h-[80vh] overflow-auto rounded-2xl p-3">
            <OriginalViewer detail={detail} />
          </div>
        )}
        <div className="overflow-x-auto pb-10">
          <div
            className="page-canvas paper-3d"
            style={{
              width: `${pw}mm`,
              maxWidth: "100%",
              minHeight: `${pageSizeMm(layout)[1]}mm`,
              padding: `${layout.margins.top}mm ${layout.margins.right}mm ${layout.margins.bottom}mm ${layout.margins.left}mm`,
            }}
          >
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Toolbar({ editor, onImage }: { editor: Editor; onImage: () => void }) {
  const { t } = useI18n();
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      table: e.isActive("table"),
      align: (["left", "center", "right", "justify"] as const).find((a) => e.isActive({ textAlign: a })) ?? "left",
      block: e.isActive("heading", { level: 1 }) ? "h1" : e.isActive("heading", { level: 2 }) ? "h2" : e.isActive("heading", { level: 3 }) ? "h3" : "p",
      font: (e.getAttributes("textStyle").fontFamily as string | undefined)?.replace(/['"]/g, "").split(",")[0] ?? "",
      size: (e.getAttributes("textStyle").fontSize as string | undefined) ?? "",
      color: (e.getAttributes("textStyle").color as string | undefined) ?? "#111111",
      lineHeight: (e.getAttributes("paragraph").lineHeight as string | undefined) ?? (e.getAttributes("heading").lineHeight as string | undefined) ?? "",
      spacing: (e.getAttributes("paragraph").spacingAfter as string | undefined) ?? "",
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();
  const Btn = ({ on, label, active, disabled, children }: { on: () => void; label: string; active?: boolean; disabled?: boolean; children: React.ReactNode }) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={on}
      className={cx("tool-3d grid h-8 min-w-8 place-items-center rounded-lg px-1.5 text-sm", active && "tool-3d-active")}
    >
      {children}
    </button>
  );
  const sel = "input-3d h-8 rounded-lg px-1.5 text-xs";
  const Sep = () => <span className="mx-0.5 h-6 w-px bg-slate-300" />;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Btn label={t("ed.undo")} on={() => c().undo().run()} disabled={!s.canUndo}>↶</Btn>
      <Btn label={t("ed.redo")} on={() => c().redo().run()} disabled={!s.canRedo}>↷</Btn>
      <Sep />
      <select
        className={sel}
        value={s.block}
        aria-label={t("ed.paragraph")}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "p") c().setParagraph().run();
          else c().toggleHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run();
        }}
      >
        <option value="p">{t("ed.paragraph")}</option>
        <option value="h1">{t("ed.h1")}</option>
        <option value="h2">{t("ed.h2")}</option>
        <option value="h3">{t("ed.h3")}</option>
      </select>
      <select
        className={cx(sel, "max-w-40")}
        value={s.font}
        aria-label={t("ed.font")}
        onChange={(e) => (e.target.value ? c().setFontFamily(`'${e.target.value}'`).run() : c().unsetFontFamily().run())}
      >
        <option value="">{t("ed.font")}</option>
        {FONTS.map((f) => (
          <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>
            {f.label}
          </option>
        ))}
      </select>
      <select className={sel} value={s.size} aria-label={t("ed.size")} onChange={(e) => (e.target.value ? c().setFontSize(e.target.value).run() : c().unsetFontSize().run())}>
        <option value="">{t("ed.size")}</option>
        {FONT_SIZES.map((n) => (
          <option key={n} value={`${n}pt`}>
            {n}
          </option>
        ))}
      </select>
      <Sep />
      <Btn label={t("ed.bold")} on={() => c().toggleBold().run()} active={s.bold}><b>B</b></Btn>
      <Btn label={t("ed.italic")} on={() => c().toggleItalic().run()} active={s.italic}><i>I</i></Btn>
      <Btn label={t("ed.underline")} on={() => c().toggleUnderline().run()} active={s.underline}><u>U</u></Btn>
      <Btn label={t("ed.strike")} on={() => c().toggleStrike().run()} active={s.strike}><s>S</s></Btn>
      <label className="tool-3d flex h-8 items-center gap-1 rounded-lg px-1.5" title={t("ed.color")}>
        <span className="text-sm font-bold" style={{ color: s.color }}>A</span>
        <input type="color" className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0" value={/^#[0-9a-f]{6}$/i.test(s.color) ? s.color : "#111111"} onChange={(e) => c().setColor(e.target.value).run()} aria-label={t("ed.color")} />
      </label>
      <label className="tool-3d flex h-8 items-center gap-1 rounded-lg px-1.5" title={t("ed.highlight")}>
        <span className="rounded bg-yellow-200 px-1 text-xs">ab</span>
        <input type="color" className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0" defaultValue="#fff59d" onChange={(e) => c().setBackgroundColor(e.target.value).run()} aria-label={t("ed.highlight")} />
      </label>
      <Sep />
      {(["left", "center", "right", "justify"] as const).map((a) => (
        <Btn key={a} label={t(a === "left" ? "ed.alignLeft" : a === "center" ? "ed.alignCenter" : a === "right" ? "ed.alignRight" : "ed.justify")} on={() => c().setTextAlign(a).run()} active={s.align === a}>
          <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.6" aria-hidden>
            {a === "left" && <path d="M2 3h12M2 6.5h8M2 10h12M2 13.5h8" />}
            {a === "center" && <path d="M2 3h12M4 6.5h8M2 10h12M4 13.5h8" />}
            {a === "right" && <path d="M2 3h12M6 6.5h8M2 10h12M6 13.5h8" />}
            {a === "justify" && <path d="M2 3h12M2 6.5h12M2 10h12M2 13.5h12" />}
          </svg>
        </Btn>
      ))}
      <select className={sel} value={s.lineHeight} aria-label={t("ed.lineSpacing")} title={t("ed.lineSpacing")} onChange={(e) => c().setBlockLineHeight(e.target.value || null).run()}>
        <option value="">↕ {t("ed.lineSpacing")}</option>
        {["1", "1.15", "1.5", "1.75", "2", "2.5", "3"].map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
      <select className={sel} value={s.spacing} aria-label={t("ed.paraSpacing")} title={t("ed.paraSpacing")} onChange={(e) => c().setBlockSpacing(e.target.value || null).run()}>
        <option value="">¶ {t("ed.paraSpacing")}</option>
        {["0pt", "4pt", "8pt", "12pt", "18pt", "24pt"].map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
      <Sep />
      <Btn label={t("ed.bulletList")} on={() => c().toggleBulletList().run()} active={s.bullet}>•≡</Btn>
      <Btn label={t("ed.orderedList")} on={() => c().toggleOrderedList().run()} active={s.ordered}>1≡</Btn>
      <Btn label={t("ed.table")} on={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>▦</Btn>
      {s.table && (
        <>
          <Btn label={t("ed.addRow")} on={() => c().addRowAfter().run()}>+≡</Btn>
          <Btn label={t("ed.addCol")} on={() => c().addColumnAfter().run()}>+⫼</Btn>
          <Btn label={t("ed.delRow")} on={() => c().deleteRow().run()}>−≡</Btn>
          <Btn label={t("ed.delCol")} on={() => c().deleteColumn().run()}>−⫼</Btn>
          <Btn label={t("ed.delTable")} on={() => c().deleteTable().run()}>✕▦</Btn>
        </>
      )}
      <Btn label={t("ed.image")} on={onImage}>🖼</Btn>
      <Btn label={`${t("ed.pageBreak")} (Ctrl+Enter)`} on={() => c().setPageBreak().run()}>⤓</Btn>
    </div>
  );
}
