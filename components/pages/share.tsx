"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import { useI18n } from "@/lib/client/i18n";
import type { Layout } from "@/lib/shared/layout";
import { DocHtml } from "@/components/doc-view";
import { Banner, Spinner, fmtDate } from "@/components/ui";

type Shared = { title: string; html: string; layout: Layout; expiresAt: string };

export function SharePage() {
  const { t, lang } = useI18n();
  const token = useSearchParams().get("t") ?? "";
  const [doc, setDoc] = useState<Shared | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    api<Shared>(`/api/share/${encodeURIComponent(token)}`).then(setDoc).catch(() => setMissing(true));
  }, [token]);

  if (missing) return <div className="mx-auto mt-20 max-w-md"><Banner tone="error">{t("share.notFound")}</Banner></div>;
  if (!doc) return <div className="mt-20 grid place-items-center"><Spinner /></div>;
  return (
    <div className="min-h-screen bg-slate-100 py-8">
      <div className="mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">{doc.title}</h1>
          <p className="text-xs text-slate-500">
            {t("share.expires")}: {fmtDate(doc.expiresAt, lang)}
          </p>
        </div>
        <a className="btn-3d btn-3d-primary rounded-lg px-4 py-2 text-sm font-medium text-white" href={`/api/share/${encodeURIComponent(token)}/pdf`}>
          ⬇ {t("share.downloadPdf")}
        </a>
      </div>
      <div className="paper-3d mx-auto max-w-4xl bg-white px-[20mm] py-[25mm]">
        <DocHtml html={doc.html} layout={doc.layout} />
      </div>
    </div>
  );
}
