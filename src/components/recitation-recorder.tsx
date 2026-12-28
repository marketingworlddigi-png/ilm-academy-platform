"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  RECITATION_BITRATE, RECITATION_BUCKET, RECITATION_MAX_BYTES, RECITATION_MAX_SECONDS, RECORDER_TYPES, baseMime, clock, recitationName,
} from "@/modules/academy-platform/recitation-labels";

export type RecorderLabels = {
  title: string; titleHelp: string; start: string; stop: string; again: string; send: string; sending: string; listen: string; recording: string;
  maxHelp: string; micDenied: string; unsupported: string; recordFirst: string; needTitle: string; tooLarge: string; badType: string; uploadFailed: string;
};
type Props = { academyId: string; userId: string; locale: string; action: (fd: FormData) => Promise<void>; labels: RecorderLabels };
type Clip = { blob: Blob; url: string; seconds: number };

/**
 * Records from the microphone in the browser and uploads the file straight to the private bucket (Workers have little memory), then tells the
 * server which file it is. Nothing is sent anywhere until the student presses Send, and they can listen first and record again.
 */
export function RecitationRecorder({ academyId, userId, locale, action, labels }: Props) {
  const [phase, setPhase] = useState<"idle" | "recording" | "ready">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [clip, setClip] = useState<Clip | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, send] = useTransition();
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const objectUrl = useRef<string | null>(null);

  // Leaving the page must release the microphone and the preview.
  useEffect(() => () => {
    window.clearInterval(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  function drop() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setClip(null);
  }

  async function begin() {
    setMsg(null);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return setMsg(labels.unsupported);
    let mic: MediaStream;
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return setMsg(labels.micDenied); }
    const type = RECORDER_TYPES.find((m) => MediaRecorder.isTypeSupported(m));
    let rec: MediaRecorder;
    try { rec = new MediaRecorder(mic, type ? { mimeType: type, audioBitsPerSecond: RECITATION_BITRATE } : { audioBitsPerSecond: RECITATION_BITRATE }); }
    catch { mic.getTracks().forEach((t) => t.stop()); return setMsg(labels.unsupported); }

    drop();
    stream.current = mic;
    recorder.current = rec;
    chunks.current = [];
    rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.current.push(e.data); };
    rec.onstop = () => {
      window.clearInterval(timer.current);
      mic.getTracks().forEach((t) => t.stop());
      stream.current = null;
      const seconds = Math.min(RECITATION_MAX_SECONDS, Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)));
      const blob = new Blob(chunks.current, { type: rec.mimeType || type || "audio/webm" });
      const url = URL.createObjectURL(blob);
      objectUrl.current = url;
      setClip({ blob, url, seconds });
      setElapsed(seconds);
      setPhase("ready");
    };
    startedAt.current = Date.now();
    setElapsed(0);
    setPhase("recording");
    rec.start(1000);
    timer.current = window.setInterval(() => {
      const s = (Date.now() - startedAt.current) / 1000;
      setElapsed(Math.min(s, RECITATION_MAX_SECONDS));
      if (s >= RECITATION_MAX_SECONDS) halt();
    }, 250);
  }

  function halt() {
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  }

  function again() {
    drop();
    setMsg(null);
    setElapsed(0);
    setPhase("idle");
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(null);
    if (!clip) return setMsg(labels.recordFirst);
    const title = String(new FormData(e.currentTarget).get("title") ?? "").trim();
    if (!title) return setMsg(labels.needTitle);
    if (clip.blob.size > RECITATION_MAX_BYTES) return setMsg(labels.tooLarge);
    const mime = baseMime(clip.blob.type);
    const name = recitationName(academyId, userId, mime);
    if (!name) return setMsg(labels.badType);
    const fd = new FormData();
    fd.set("locale", locale); fd.set("academy_id", academyId); fd.set("title", title); fd.set("path", name);
    fd.set("seconds", String(clip.seconds)); fd.set("size", String(clip.blob.size));
    send(async () => {
      const { error } = await createClient().storage.from(RECITATION_BUCKET).upload(name, clip.blob, { upsert: false, contentType: mime });
      if (error) return setMsg(labels.uploadFailed);
      await action(fd);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label className="label" htmlFor={`rec-title-${academyId}`}>{labels.title}</label>
        <input className="field" id={`rec-title-${academyId}`} name="title" required maxLength={120} autoComplete="off" disabled={pending} />
        <p className="mt-1 text-xs text-ink-soft">{labels.titleHelp}</p>
      </div>

      <div className="rounded-xl border border-line bg-paper-2/60 p-4">
        {phase === "idle" && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={begin}>
              <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-gold" />
              {labels.start}
            </button>
            <p className="text-sm text-ink-soft">{labels.maxHelp}</p>
          </div>
        )}

        {phase === "recording" && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={halt}>
              <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm bg-white" />
              {labels.stop}
            </button>
            <p role="status" className="flex items-center gap-2 text-sm font-semibold">
              <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-danger motion-safe:animate-pulse" />
              {labels.recording}
              <span className="tabular-nums" dir="ltr">{clock(elapsed)} / {clock(RECITATION_MAX_SECONDS)}</span>
            </p>
          </div>
        )}

        {phase === "ready" && clip && (
          <div className="space-y-3">
            <p className="text-sm font-semibold">
              {labels.listen} <span className="font-normal text-ink-soft tabular-nums" dir="ltr">({clock(clip.seconds)})</span>
            </p>
            <audio controls preload="metadata" src={clip.url} className="w-full" />
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={pending}>{pending ? labels.sending : labels.send}</button>
              <button type="button" className="btn btn-ghost w-full sm:w-auto" onClick={again} disabled={pending}>{labels.again}</button>
            </div>
          </div>
        )}
      </div>

      {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
    </form>
  );
}
