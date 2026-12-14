"use client";

import { useEffect, useState } from "react";
import { api, useDocument } from "@/lib/client/api";
import { errorMessage, useI18n } from "@/lib/client/i18n";
import type { Layout } from "@/lib/shared/layout";
import { LayoutForm } from "@/components/layout-form";
import { PdfFrame, usePdfPreview } from "@/components/pdf-preview";
import { NeedDocument, useWorkspace } from "@/components/workspace-shell";
import { Banner, Button, Card, PageHeader, Spinner } from "@/components/ui";

export function DesignerPage() {
  const { docId } = useWorkspace();
  const { data } = useDocument(docId);
  const { t } = useI18n();
  if (!docId) return <NeedDocument />;
  if (!data) return <Spinner />;
  if (!data.working) return <Banner tone="info">{t("common.noText")}</Banner>;
  return <Designer docId={docId} initial={data.layout} />;
}

function Designer({ docId, initial }: { docId: string; initial: Layout }) {
  const { t, lang } = useI18n();
  const [layout, setLayout] = useState<Layout>(initial);
  const [saved, setSaved] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const preview = usePdfPreview(docId, { layout });

  useEffect(() => setSaved(JSON.stringify(layout) === JSON.stringify(initial)), [layout, initial]);

  const save = async () => {
    try {
      await api(`/api/documents/${docId}`, { method: "PATCH", json: { layout } });
      setSaved(true);
      setMsg(t("common.saved"));
    } catch (err) {
      setMsg(errorMessage(lang, err));
    }
  };

  return (
    <>
      <PageHeader
        title={t("nav.designer")}
        subtitle={t("ds.contentNote")}
        actions={
          <>
            {msg && <span className="text-xs text-slate-500">{msg}</span>}
            <Button onClick={preview.refresh}>{t("ds.refresh")}</Button>
            <Button variant="primary" onClick={save} disabled={saved}>
              {t("ds.saveLayout")}
            </Button>
          </>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[400px_1fr]">
        <Card>
          <LayoutForm layout={layout} onChange={setLayout} docId={docId} />
        </Card>
        <Card title={t("common.preview")} actions={preview.pages && <span className="text-xs text-slate-500">{t("ds.pageCount", { n: preview.pages })}</span>}>
          <PdfFrame url={preview.url} busy={preview.busy} error={preview.error} title={t("common.preview")} />
        </Card>
      </div>
    </>
  );
}
