"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, type DocSummary } from "@/lib/client/api";
import { useI18n } from "@/lib/client/i18n";
import { LANGS, type LangCode } from "@/lib/shared/layout";
import { Banner, cx } from "./ui";

type User = { id: string; email: string; name: string };
type WorkspaceCtx = {
  docId: string | null;
  selectDoc: (id: string | null, path?: string) => void;
  docs: DocSummary[];
  reloadDocs: () => Promise<void>;
  user: User | null;
  aiConfigured: boolean;
};

const Ctx = createContext<WorkspaceCtx | null>(null);
export function useWorkspace() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useWorkspace outside WorkspaceShell");
  return c;
}

const NAV: { key: string; href: string; icon: string }[] = [
  { key: "reader", href: "/workspace/reader", icon: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" },
  { key: "rewriter", href: "/workspace/rewriter", icon: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4M15 3l1-1M20 8l1-1M18 2v2M22 6h-2" },
  { key: "editor", href: "/workspace/editor", icon: "M4 6h16M4 10h10M4 14h16M4 18h10" },
  { key: "designer", href: "/workspace/designer", icon: "M5 3h14v18H5zM8 7h8M8 11h8M8 15h5" },
  { key: "converter", href: "/workspace/converter", icon: "M4 8h13l-3-3M20 16H7l3 3" },
  { key: "images", href: "/workspace/images", icon: "M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01" },
  { key: "print", href: "/workspace/print", icon: "M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z" },
  { key: "downloads", href: "/workspace/downloads", icon: "M12 4v11m0 0-4-4m4 4 4-4M5 19h14" },
  { key: "versions", href: "/workspace/versions", icon: "M12 8v4l3 2M3 12a9 9 0 1 0 3-6.7M3 4v4h4" },
];

const LANG_LABEL: Record<LangCode, string> = { si: "සිංහල", en: "English", ta: "தமிழ்" };

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const docId = params.get("doc");
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  const reloadDocs = useCallback(async () => {
    const res = await api<{ documents: DocSummary[] }>("/api/documents");
    setDocs(res.documents);
  }, []);

  useEffect(() => {
    api<{ user: User; aiConfigured: boolean }>("/api/auth/me")
      .then((r) => {
        setUser(r.user);
        setAiConfigured(r.aiConfigured);
      })
      .catch(() => {});
    void reloadDocs().catch(() => {});
  }, [reloadDocs]);

  const selectDoc = useCallback(
    (id: string | null, path?: string) => {
      const target = path ?? pathname;
      router.push(id ? `${target}?doc=${id}` : target);
    },
    [pathname, router],
  );

  const signOut = async () => {
    await api("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  };

  const withDoc = (href: string) => (docId ? `${href}?doc=${docId}` : href);

  return (
    <Ctx value={{ docId, selectDoc, docs, reloadDocs, user, aiConfigured }}>
      <div className="flex min-h-screen bg-slate-100">
        <aside
          className={cx(
            "sidebar-3d fixed inset-y-0 left-0 z-30 w-64 shrink-0 flex-col print:hidden lg:sticky lg:top-0 lg:flex lg:h-screen",
            menuOpen ? "flex" : "hidden",
          )}
        >
          <div className="flex items-center gap-2.5 border-b border-white/10 px-5 py-4">
            <div className="logo-3d grid h-10 w-10 place-items-center rounded-xl text-sm font-bold text-white">AI</div>
            <div className="text-sm font-semibold leading-tight text-white">{t("app.name")}</div>
          </div>
          <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label={t("nav.section")}>
            <div className="mb-3 px-2 text-[11px] font-semibold uppercase tracking-wider text-indigo-300">{t("nav.section")}</div>
            <ul className="space-y-1.5">
              {NAV.map((item) => {
                const active = pathname.startsWith(item.href);
                return (
                  <li key={item.key}>
                    <Link
                      href={withDoc(item.href)}
                      onClick={() => setMenuOpen(false)}
                      className={cx(
                        "nav-3d flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm",
                        active && "nav-3d-active",
                      )}
                      aria-current={active ? "page" : undefined}
                    >
                      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d={item.icon} />
                      </svg>
                      {t(`nav.${item.key}`)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="border-t border-white/10 px-4 py-3 text-xs text-indigo-200">
            <div className="truncate font-medium text-white">{user?.name}</div>
            <div className="truncate">{user?.email}</div>
            <button onClick={signOut} className="btn-3d btn-3d-secondary mt-2 rounded-lg px-3 py-1 font-medium text-slate-800">
              {t("common.signOut")}
            </button>
          </div>
        </aside>
        {menuOpen && <div className="fixed inset-0 z-20 bg-black/30 lg:hidden" onClick={() => setMenuOpen(false)} />}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="topbar-3d sticky top-0 z-10 flex flex-wrap items-center gap-3 px-4 py-2.5 backdrop-blur print:hidden">
            <button className="rounded-md p-1.5 hover:bg-slate-100 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Menu">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
              <span className="hidden text-slate-500 sm:inline">{t("common.document")}</span>
              <select
                value={docId ?? ""}
                onChange={(e) => selectDoc(e.target.value || null)}
                className="input-3d w-full max-w-md truncate rounded-lg px-2.5 py-1.5 text-sm"
              >
                <option value="">{t("common.selectDocument")}</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-1.5" role="group" aria-label={t("common.language")}>
              {LANGS.map((l) => (
                <button
                  key={l}
                  onClick={() => setLang(l)}
                  className={cx("tool-3d rounded-lg px-2.5 py-1 text-xs", lang === l && "tool-3d-active")}
                  aria-pressed={lang === l}
                >
                  {LANG_LABEL[l]}
                </button>
              ))}
            </div>
          </header>
          <main className="min-w-0 flex-1 px-4 py-5 lg:px-6">
            {!aiConfigured && (
              <div className="mb-4 print:hidden">
                <Banner tone="info">{t("common.aiMissing")}</Banner>
              </div>
            )}
            {children}
          </main>
        </div>
      </div>
    </Ctx>
  );
}

/** Shown on per-document pages when no document is selected. */
export function NeedDocument() {
  const { t } = useI18n();
  return (
    <div className="card-3d rounded-2xl p-10 text-center text-sm text-slate-600">
      <p>{t("common.noDocument")}</p>
      <Link href="/workspace/reader" className="mt-3 inline-block font-medium text-indigo-600 hover:underline">
        {t("nav.reader")} →
      </Link>
    </div>
  );
}
