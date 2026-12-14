"use client";

import { uploadFiles } from "@/lib/client/api";
import { useI18n } from "@/lib/client/i18n";
import { FONTS, FONT_SIZES, PAPER_SIZES_MM, type Align, type Layout, type PaperSize } from "@/lib/shared/layout";
import { Field, Select, cx, inputCls } from "./ui";

type Section = "page" | "text" | "title" | "headerFooter";

export function LayoutForm({
  layout,
  onChange,
  docId,
  sections = ["page", "text", "title", "headerFooter"],
}: {
  layout: Layout;
  onChange: (l: Layout) => void;
  docId: string;
  sections?: Section[];
}) {
  const { t } = useI18n();
  const set = <K extends keyof Layout>(k: K, v: Layout[K]) => onChange({ ...layout, [k]: v });
  const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Number(v) || 0));
  const group = (title: string, children: React.ReactNode) => (
    <fieldset className="space-y-3 rounded-xl border border-slate-200/80 bg-white/60 p-3">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</legend>
      {children}
    </fieldset>
  );

  return (
    <div className="space-y-4">
      {sections.includes("page") &&
        group(
          t("ds.layoutTitle"),
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("ds.paper")}>
                <Select<PaperSize>
                  value={layout.paper}
                  onChange={(v) => set("paper", v)}
                  options={(Object.keys(PAPER_SIZES_MM) as PaperSize[]).map((p) => ({
                    value: p,
                    label: `${p} (${PAPER_SIZES_MM[p][0]}×${PAPER_SIZES_MM[p][1]} mm)`,
                  }))}
                />
              </Field>
              <Field label={t("ds.orientation")}>
                <Select
                  value={layout.orientation}
                  onChange={(v) => set("orientation", v)}
                  options={[
                    { value: "portrait", label: t("ds.portrait") },
                    { value: "landscape", label: t("ds.landscape") },
                  ]}
                />
              </Field>
            </div>
            <Field label={t("ds.margins")}>
              <div className="grid grid-cols-4 gap-2">
                {(["top", "right", "bottom", "left"] as const).map((side) => (
                  <label key={side} className="text-[11px] text-slate-500">
                    {t(`ds.${side}`)}
                    <input
                      type="number"
                      min={0}
                      max={80}
                      className={inputCls}
                      value={layout.margins[side]}
                      onChange={(e) => set("margins", { ...layout.margins, [side]: num(e.target.value, 0, 80) })}
                    />
                  </label>
                ))}
              </div>
            </Field>
          </>,
        )}

      {sections.includes("text") &&
        group(
          t("ds.typography"),
          <>
            <Field label={t("ed.font")}>
              <Select value={layout.fontFamily} onChange={(v) => set("fontFamily", v)} options={FONTS.map((f) => ({ value: f.family, label: f.label }))} />
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label={t("ds.fontSize")}>
                <Select
                  value={String(layout.fontSize)}
                  onChange={(v) => set("fontSize", Number(v))}
                  options={FONT_SIZES.map((n) => ({ value: String(n), label: String(n) }))}
                />
              </Field>
              <Field label={t("ed.lineSpacing")}>
                <Select
                  value={String(layout.lineHeight)}
                  onChange={(v) => set("lineHeight", Number(v))}
                  options={["1", "1.15", "1.3", "1.5", "1.6", "1.8", "2", "2.5"].map((v) => ({ value: v, label: v }))}
                />
              </Field>
              <Field label={t("ed.paraSpacing")}>
                <input type="number" min={0} max={48} className={inputCls} value={layout.paragraphSpacing} onChange={(e) => set("paragraphSpacing", num(e.target.value, 0, 48))} />
              </Field>
            </div>
            <Field label={t("ds.align")}>
              <div className="grid grid-cols-4 gap-1">
                {(["left", "center", "right", "justify"] as Align[]).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => set("textAlign", a)}
                    className={cx("tool-3d rounded-lg py-1.5 text-xs", layout.textAlign === a && "tool-3d-active")}
                    aria-pressed={layout.textAlign === a}
                  >
                    {t(a === "left" ? "ed.alignLeft" : a === "center" ? "ed.alignCenter" : a === "right" ? "ed.alignRight" : "ed.justify")}
                  </button>
                ))}
              </div>
            </Field>
          </>,
        )}

      {sections.includes("title") &&
        group(
          t("ds.titleLogo"),
          <>
            <Field label={t("ds.docTitle")}>
              <input className={inputCls} value={layout.title} onChange={(e) => set("title", e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={layout.showTitle} onChange={(e) => set("showTitle", e.target.checked)} />
              {t("ds.showTitle")}
            </label>
            <Field label={t("ds.logo")}>
              <div className="flex items-center gap-3">
                {layout.logoFileId && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/files/${layout.logoFileId}`} alt="" className="h-12 max-w-24 rounded border border-slate-200 object-contain" />
                )}
                <label className="btn-3d btn-3d-secondary cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium">
                  {t("ds.uploadLogo")}
                  <input
                    type="file"
                    hidden
                    accept=".png,.jpg,.jpeg,.webp"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const { files } = await uploadFiles([f], "asset", docId);
                      set("logoFileId", files[0].id);
                    }}
                  />
                </label>
                {layout.logoFileId && (
                  <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => set("logoFileId", null)}>
                    {t("ds.removeLogo")}
                  </button>
                )}
              </div>
            </Field>
          </>,
        )}

      {sections.includes("headerFooter") &&
        group(
          t("ds.headerFooter"),
          <>
            <Field label={t("ds.header")}>
              <input className={inputCls} value={layout.headerText} onChange={(e) => set("headerText", e.target.value)} />
            </Field>
            <Field label={t("ds.footer")}>
              <input className={inputCls} value={layout.footerText} onChange={(e) => set("footerText", e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={layout.pageNumbers} onChange={(e) => set("pageNumbers", e.target.checked)} />
              {t("ds.pageNumbers")}
            </label>
            {layout.pageNumbers && (
              <div className="grid grid-cols-2 gap-2">
                <Field label={t("ds.pnPosition")}>
                  <Select
                    value={layout.pageNumberPosition}
                    onChange={(v) => set("pageNumberPosition", v)}
                    options={[
                      { value: "left", label: t("ds.left") },
                      { value: "center", label: t("ed.alignCenter") },
                      { value: "right", label: t("ds.right") },
                    ]}
                  />
                </Field>
                <Field label={t("ds.pnFormat")}>
                  <Select
                    value={layout.pageNumberFormat}
                    onChange={(v) => set("pageNumberFormat", v)}
                    options={[
                      { value: "n", label: "1, 2, 3" },
                      { value: "n_of_total", label: "1 / 10" },
                    ]}
                  />
                </Field>
              </div>
            )}
          </>,
        )}
    </div>
  );
}
