"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/client/i18n";
import { Banner, Button, cx } from "@/components/ui";

/**
 * Voice dictation: the browser's speech recognition (Chrome / Edge) turns speech into text live,
 * while MediaRecorder keeps the audio so it can be played back or downloaded.
 */

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(track?: MediaStreamTrack): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

const SPEECH_LANG: Record<"si" | "en" | "ta", string> = { si: "si-LK", en: "en-US", ta: "ta-LK" };

/** Chrome 135+ can recognise speech from an audio track (not only the microphone). */
function canRecogniseTrack(): boolean {
  if (typeof navigator === "undefined") return false;
  const brands = (navigator as unknown as { userAgentData?: { brands: { brand: string; version: string }[] } }).userAgentData?.brands ?? [];
  const chromium = brands.find((b) => b.brand === "Chromium");
  if (chromium) return Number(chromium.version) >= 135;
  const m = navigator.userAgent.match(/Chrom(?:e|ium)\/(\d+)/);
  return !!m && Number(m[1]) >= 135;
}

function recognitionCtor(): (new () => Rec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const VIDEO_EXT = /\.(mp4|mov|m4v|mkv|webm|avi|3gp)$/i;

export function VoiceInput({
  lang = "si",
  onText,
  file = null,
  onFileTaken,
}: {
  lang?: "si" | "en" | "ta";
  onText: (finalText: string) => void;
  /** A video clip or recording handed over from the upload box: written out straight away. */
  file?: File | null;
  onFileTaken?: (file: File) => void;
}) {
  const { t } = useI18n();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);

  const rec = useRef<Rec | null>(null);
  const media = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const wanted = useRef(false); // true while the user wants to keep listening
  const playing = useRef<{ el: HTMLMediaElement; ctx: AudioContext; track: MediaStreamTrack } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const mediaBox = useRef<HTMLDivElement>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [fileMode, setFileMode] = useState(false);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  useEffect(() => setSupported(recognitionCtor() !== null), []);

  useEffect(() => {
    if (!listening) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [listening]);

  useEffect(() => () => stopAll(), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!file || supported === null) return;
    onFileTaken?.(file);
    if (supported) void transcribeFile(file);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, supported]);

  function startRecognition(track?: MediaStreamTrack) {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = SPEECH_LANG[lang];
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const text = res[0].transcript;
        if (res.isFinal) {
          if (text.trim()) onTextRef.current(text.trim());
        } else live += text;
      }
      setInterim(live);
    };
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      wanted.current = false;
      setError(
        e.error === "not-allowed" || e.error === "service-not-allowed"
          ? t("voice.denied")
          : e.error === "language-not-supported"
            ? t("voice.langUnsupported")
            : e.error === "network"
              ? t("voice.network")
              : `${t("voice.failed")} (${e.error})`,
      );
    };
    // Chrome ends a session after a pause; restart while the user is still recording.
    r.onend = () => {
      setInterim("");
      if (wanted.current && (!track || track.readyState === "live")) {
        try {
          if (track) r.start(track);
          else r.start();
          return;
        } catch {
          /* fall through */
        }
      }
      stopAll();
    };
    rec.current = r;
    if (track) r.start(track);
    else r.start();
  }

  /** Transcribe a recording the user already has: play it through Web Audio and recognise that track. */
  async function transcribeFile(file: File) {
    setError(null);
    setInterim("");
    setSeconds(0);
    if (!canRecogniseTrack()) {
      setError(t("voice.fileUnsupported"));
      return;
    }
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    const url = URL.createObjectURL(file);
    setFileUrl(url);
    // Video clips play on screen while their speech is written; audio shows a player bar.
    const isVideo = file.type.startsWith("video/") || VIDEO_EXT.test(file.name);
    const el: HTMLMediaElement = document.createElement(isVideo ? "video" : "audio");
    el.src = url;
    el.controls = true;
    el.className = isVideo ? "max-h-72 w-full rounded-lg bg-black" : "h-10 w-full";
    if (isVideo) (el as HTMLVideoElement).playsInline = true;
    mediaBox.current?.replaceChildren(el);
    const ctx = new AudioContext();
    const src = ctx.createMediaElementSource(el);
    const dest = ctx.createMediaStreamDestination();
    src.connect(dest);
    src.connect(ctx.destination); // also play it, so the user hears what is being written
    const track = dest.stream.getAudioTracks()[0];
    playing.current = { el, ctx, track };
    el.onended = () => {
      // Give the recogniser a moment to finalise the last words.
      setTimeout(() => stopAll(), 1500);
    };
    el.onerror = () => {
      setError(t("voice.badFile"));
      stopAll();
    };
    const begin = () => {
      setError(null);
      wanted.current = true;
      setFileMode(true);
      setListening(true);
      try {
        startRecognition(track);
      } catch {
        setError(t("voice.fileUnsupported"));
        stopAll();
      }
    };
    try {
      await ctx.resume();
      await el.play();
      begin();
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        // The browser blocked autoplay: start as soon as the user presses play.
        setError(t("voice.pressPlay"));
        el.addEventListener("play", () => void ctx.resume().then(begin), { once: true });
        return;
      }
      setError(t("voice.badFile"));
      stopAll();
    }
  }

  async function start() {
    setError(null);
    setInterim("");
    setSeconds(0);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    setFileUrl(null);
    mediaBox.current?.replaceChildren();
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(t("voice.denied"));
      return;
    }
    chunks.current = [];
    try {
      const m = new MediaRecorder(stream.current);
      m.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      m.onstop = () => {
        if (chunks.current.length) setAudioUrl(URL.createObjectURL(new Blob(chunks.current, { type: m.mimeType || "audio/webm" })));
      };
      m.start(1000);
      media.current = m;
    } catch {
      media.current = null; // transcription still works without the saved audio
    }
    wanted.current = true;
    setListening(true);
    startRecognition();
  }

  function stopAll() {
    wanted.current = false;
    try {
      rec.current?.stop();
    } catch {
      /* already stopped */
    }
    rec.current = null;
    if (media.current && media.current.state !== "inactive") media.current.stop();
    media.current = null;
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    if (playing.current) {
      const { el, ctx, track } = playing.current;
      el.pause();
      track.stop();
      void ctx.close().catch(() => {});
      playing.current = null;
      // The old element is tied to the closed audio graph; swap in a fresh one so it can be replayed.
      if (el.isConnected) {
        const fresh = el.cloneNode() as HTMLMediaElement;
        fresh.controls = true;
        el.replaceWith(fresh);
      }
    }
    setFileMode(false);
    setListening(false);
  }

  if (supported === false) return <Banner tone="info">{t("voice.unsupported")}</Banner>;

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-white/70 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant={listening ? "danger" : "primary"} onClick={listening ? stopAll : start} disabled={supported === null}>
          <span className={cx("inline-block h-2.5 w-2.5 rounded-full", listening ? "animate-pulse bg-white" : "bg-red-500")} />
          {listening ? t("voice.stop") : t("voice.start")}
        </Button>
        {!listening && (
          <Button variant="secondary" onClick={() => fileInput.current?.click()} disabled={supported === null}>
            {t("voice.fromFile")}
          </Button>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="audio/*,video/*,.m4a,.mp3,.wav,.ogg,.opus,.aac,.amr,.webm"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void transcribeFile(f);
          }}
        />
        {listening && (
          <span className="text-sm tabular-nums text-red-600">
            ● {t(fileMode ? "voice.transcribingFile" : "voice.listening")} {mm}:{ss}
          </span>
        )}
      </div>
      <p className="text-xs text-slate-500">{t("voice.hint")}</p>
      {interim && <p className="rounded-md bg-amber-50 px-2 py-1 text-sm italic text-slate-600">{interim}…</p>}
      {error && <Banner tone="error">{error}</Banner>}
      <div ref={mediaBox} className={fileUrl ? "" : "hidden"} />
      {audioUrl && !fileMode && (
        <div className="flex flex-wrap items-center gap-2">
          <audio controls src={audioUrl} className="h-9 max-w-full" />
          <a className="text-xs font-medium text-indigo-700 underline" href={audioUrl} download={`recording-${Date.now()}.webm`}>
            {t("voice.download")}
          </a>
        </div>
      )}
    </div>
  );
}
