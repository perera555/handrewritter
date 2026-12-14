"use client";

import { useRef, useState } from "react";
import { useDocument } from "@/lib/client/api";
import { useI18n } from "@/lib/client/i18n";
import { TEXT_VERSION_KINDS, type Layout } from "@/lib/shared/layout";
import { LayoutForm } from "@/components/layout-form";
import { PdfFrame, usePdfPreview } from "@/components/pdf-preview";
import { versionLabel } from "@/components/pages/rewriter";
import { NeedDocument, useWorkspace } from "@/components/workspace-shell";
import { Banner, Button, Card, Field, PageHeader, Select, Spinner, inputCls } from "@/components/ui";
import type { DocDetail } from "@/lib/client/api";

export function PrintPage() {
  const { docId } = useWorkspace();
  const { data } = useDocument(docId);
  const { t } = useI18n();
  if (!docId) return <NeedDocument />;
  if (!data) return <Spinner />;
  if (!data.working) return <Banner tone="info">{t("common.noText")}</Banner>;
  return <PrintCentre detail={data} />;
}

function PrintCentre({ detail }: { detail: DocDetail }) {
  const { t, lang } = useI18n();
  const docId = detail.document.id;
  const versions = detail.versions.filter((v) => TEXT_VERSION_KINDS.includes(v.kind));
  const [versionId, setVersionId] = useState(detail.working!.id);
  const [layout, setLayout] = useState<Layout>({ ...detail.layout, paper: detail.layout.paper });
  const [pages, setPages] = useState("");
  const [appliedPages, setAppliedPages] = useState("");
  const preview = usePdfPreview(docId, { layout, versionId, pages: appliedPages || undefined });
  const frame = useRef<HTMLIFrameElement>(null);

  // Print the exact PDF from the preview in a hidden frame, so page size and margins are kept.
  const print = () => {
    if (!preview.url) return;
    const f = frame.current!;
    f.onload = () => {
      f.contentWindow?.focus();
      f.contentWindow?.print();
    };
    f.src = preview.url;
  };

  return (
    <>
      <PageHeader
        title={t("nav.print")}
        subtitle={t("pr.subtitle")}
        actions={
          <Button variant="primary" onClick={print} disabled={!preview.url || preview.busy}>
            🖨 {t("pr.printNow")}
          </Button>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[400px_1fr]">
        <Card>
          <div className="space-y-4">
            <Field label={t("pr.version")}>
              <Select value={versionId} onChange={setVersionId} options={versions.map((v) => ({ value: v.id, label: versionLabel(v, t, lang) }))} />
            </Field>
            <Field label={t("common.pageRange")} hint={t("common.pageRangeHint")}>
              <div className="flex gap-2">
                <input className={inputCls} value={pages} onChange={(e) => setPages(e.target.value)} placeholder="1-3, 5" />
                <Button onClick={() => setAppliedPages(pages.trim())}>{t("common.preview")}</Button>
              </div>
            </Field>
            <LayoutForm layout={layout} onChange={setLayout} docId={docId} sections={["page", "text", "headerFooter"]} />
          </div>
        </Card>
        <Card
          title={t("common.preview")}
          actions={preview.pages && <span className="text-xs text-slate-500">{t("ds.pageCount", { n: preview.pages })}</span>}
        >
          {!preview.url && preview.busy && (
            <p className="mb-2 flex items-center gap-2 text-sm text-slate-600">
              <Spinner /> {t("pr.preparing")}
            </p>
          )}
          <PdfFrame url={preview.url} busy={preview.busy} error={preview.error} title={t("common.preview")} />
        </Card>
      </div>
      <iframe ref={frame} title="print" className="pointer-events-none fixed -left-[9999px] h-px w-px opacity-0" />
    </>
  );
}
