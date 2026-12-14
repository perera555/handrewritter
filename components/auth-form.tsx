"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { errorMessage, useI18n } from "@/lib/client/i18n";
import { LANGS, type LangCode } from "@/lib/shared/layout";
import { Banner, Button, Field, cx, inputCls } from "./ui";

const LANG_LABEL: Record<LangCode, string> = { si: "සිංහල", en: "English", ta: "தமிழ்" };

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { t, lang, setLang } = useI18n();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/api/auth/${mode}`, { method: "POST", json: mode === "login" ? { email, password } : { email, name, password } });
      const next = params.get("next");
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/workspace/reader";
    } catch (err) {
      setError(errorMessage(lang, err));
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="logo-3d mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl font-bold text-white">AI</div>
          <h1 className="text-lg font-semibold text-slate-900">{t("app.name")}</h1>
          <p className="mt-1 text-sm text-slate-600">{t("app.tagline")}</p>
        </div>
        <form onSubmit={submit} className="card-3d space-y-4 rounded-2xl p-6">
          <h2 className="text-base font-semibold">{mode === "login" ? t("auth.signIn") : t("auth.register")}</h2>
          {error && <Banner tone="error">{error}</Banner>}
          {mode === "register" && (
            <Field label={t("auth.name")}>
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
            </Field>
          )}
          <Field label={t("auth.email")}>
            <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </Field>
          <Field label={t("auth.password")} hint={mode === "register" ? t("auth.passwordHint") : undefined}>
            <input
              className={inputCls}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={mode === "register" ? 8 : undefined}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />
          </Field>
          <Button type="submit" variant="primary" className="w-full" disabled={busy}>
            {mode === "login" ? t("auth.signIn") : t("auth.register")}
          </Button>
          <p className="text-center text-sm text-slate-600">
            {mode === "login" ? t("auth.noAccount") : t("auth.haveAccount")}{" "}
            <Link href={mode === "login" ? "/register" : "/login"} className="font-medium text-indigo-600 hover:underline">
              {mode === "login" ? t("auth.register") : t("auth.signIn")}
            </Link>
          </p>
        </form>
        <div className="mt-4 flex justify-center gap-1">
          {LANGS.map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              className={cx("tool-3d rounded-lg px-2.5 py-1 text-xs", lang === l && "tool-3d-active")}
            >
              {LANG_LABEL[l]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
