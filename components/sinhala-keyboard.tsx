"use client";

import { useRef, useState, type TextareaHTMLAttributes } from "react";
import { SINGLISH_HELP, SINHALA_KEYS, SinglishTyper } from "@/lib/shared/singlish";
import { useI18n } from "@/lib/client/i18n";
import { cx, inputCls } from "./ui";

/** Clickable Sinhala keyboard. Keys never take focus, so the caret stays in the text. */
export function SinhalaKeyboard({ onInsert, className }: { onInsert: (text: string) => void; className?: string }) {
  const { t } = useI18n();
  const [help, setHelp] = useState(false);
  const key = (label: string, insert = label, wide = false) => (
    <button
      key={label}
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onInsert(insert)}
      className={cx(
        "keycap-3d h-10 rounded-lg text-base text-slate-900",
        wide ? "px-3 text-xs" : "min-w-9 px-1",
      )}
      style={{ fontFamily: "'Noto Sans Sinhala', sans-serif" }}
    >
      {/* Vowel signs are shown on a dotted circle so they are visible. */}
      {/^[්-ෟංඃ]$/.test(label) ? `◌${label}` : label}
    </button>
  );
  return (
    <div className={cx("keyboard-3d rounded-2xl p-3", className)}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700">{t("kb.title")}</span>
        <button type="button" className="text-xs font-medium text-indigo-600 hover:underline" onClick={() => setHelp(!help)}>
          {t("kb.singlishHelp")}
        </button>
      </div>
      {help && (
        <table className="mb-2 w-full text-xs">
          <tbody>
            {SINGLISH_HELP.map(([r, s]) => (
              <tr key={r} className="border-b border-slate-200 last:border-0">
                <td className="py-1 pr-2 font-mono text-slate-600">{r}</td>
                <td className="py-1 text-slate-900" style={{ fontFamily: "'Noto Sans Sinhala', sans-serif" }}>
                  {s}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="flex flex-wrap gap-1">{SINHALA_KEYS.vowels.map((k) => key(k))}</div>
      <div className="mt-1.5 flex flex-wrap gap-1">{SINHALA_KEYS.consonants.map((k) => key(k))}</div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {SINHALA_KEYS.signs.map((k) => key(k))}
        {SINHALA_KEYS.joiners.map((j) => key(j.label, j.insert, true))}
        {key("␣", " ", true)}
      </div>
    </div>
  );
}

/** Textarea with optional Singlish typing and an on-screen Sinhala keyboard. */
export function SinhalaTextarea({
  value,
  onChange,
  singlish,
  showKeyboard,
  ...rest
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> & {
  value: string;
  onChange: (v: string) => void;
  singlish: boolean;
  showKeyboard: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const typer = useRef(new SinglishTyper());

  const apply = (from: number, to: number, text: string) => {
    const el = ref.current!;
    const next = value.slice(0, from) + text + value.slice(to);
    onChange(next);
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = from + text.length;
    });
  };

  return (
    <div className="space-y-2">
      <textarea
        {...rest}
        ref={ref}
        value={value}
        className={cx(inputCls, "min-h-64 leading-7", rest.className)}
        style={{ fontFamily: "'Noto Sans Sinhala', 'Noto Sans Tamil', 'Noto Sans', sans-serif", ...rest.style }}
        onChange={(e) => {
          typer.current.reset();
          onChange(e.target.value);
        }}
        onClick={() => typer.current.reset()}
        onKeyDown={(e) => {
          if (!singlish || e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
          const el = e.currentTarget;
          const r =
            e.key === "Backspace"
              ? typer.current.backspace(el.selectionStart, el.selectionEnd)
              : e.key.length === 1
                ? typer.current.key(e.key, el.selectionStart, el.selectionEnd)
                : (typer.current.reset(), null);
          if (r) {
            e.preventDefault();
            apply(r.from, r.to, r.text);
          }
        }}
      />
      {showKeyboard && (
        <SinhalaKeyboard
          onInsert={(text) => {
            const el = ref.current!;
            typer.current.reset();
            apply(el.selectionStart, el.selectionEnd, text);
            el.focus();
          }}
        />
      )}
    </div>
  );
}

/** Toggle pair used above text areas and in the editor toolbar. */
export function TypingToggles({
  singlish,
  setSinglish,
  keyboard,
  setKeyboard,
}: {
  singlish: boolean;
  setSinglish: (v: boolean) => void;
  keyboard: boolean;
  setKeyboard: (v: boolean) => void;
}) {
  const { t } = useI18n();
  const pill = (on: boolean) =>
    cx("rounded-full border px-3 py-1 text-xs font-medium", on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={pill(singlish)} aria-pressed={singlish} onClick={() => setSinglish(!singlish)} title={t("kb.singlishHint")}>
        {t("kb.singlish")}
      </button>
      <button type="button" className={pill(keyboard)} aria-pressed={keyboard} onClick={() => setKeyboard(!keyboard)}>
        {t("kb.keyboard")}
      </button>
    </div>
  );
}
