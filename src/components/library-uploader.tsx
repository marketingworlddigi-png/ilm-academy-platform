"use client";
import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  KIND_LABEL, LIBRARY_ACCEPT, LIBRARY_BUCKET, LIBRARY_KINDS, LIBRARY_MAX_BYTES, fmtBytes, libraryMime, libraryName,
} from "@/modules/academy-platform/library-labels";

type Props = {
  academyId: string; locale: string; action: (fd: FormData) => Promise<void>;
  courses: { id: string; title: string }[];
  /** Bytes the plan still allows. A file larger than this is refused before it is sent. */
  spaceLeft: number;
};

/** "al_fiqh-notes_2024.pdf" becomes "al fiqh notes 2024", a starting point for the title. */
const titleFrom = (name: string) => name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

/**
 * Picks a file in the browser and uploads it straight to the private bucket (Workers have little memory), then tells the server which file it
 * is. The server checks it again in the database and removes the file if anything is wrong, so a failed attempt leaves nothing behind.
 */
export function LibraryUploader({ academyId, locale, action, courses, spaceLeft }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, send] = useTransition();

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setMsg(null);
    setFile(f);
    if (f && !title.trim()) setTitle(titleFrom(f.name));
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(null);
    if (!file) return setMsg("Choose a file to upload first.");
    const mime = libraryMime(file);
    if (!mime) return setMsg("This kind of file is not accepted. Use PDF, Word, PowerPoint, an image or audio.");
    if (file.size < 1) return setMsg("That file is empty.");
    if (file.size > LIBRARY_MAX_BYTES) return setMsg(`That file is ${fmtBytes(file.size)}. A file can be up to ${fmtBytes(LIBRARY_MAX_BYTES)}.`);
    if (file.size > spaceLeft) return setMsg(`Your plan has ${fmtBytes(spaceLeft)} left and this file is ${fmtBytes(file.size)}. Delete files you no longer need, or ask us for a bigger plan.`);
    const form = new FormData(e.currentTarget);
    if (!String(form.get("title") ?? "").trim()) return setMsg("Give the file a title.");
    if (form.get("rights") !== "on") return setMsg("Confirm that your academy may share this file with its students.");
    const name = libraryName(academyId, mime);
    if (!name) return setMsg("This kind of file is not accepted.");

    const fd = new FormData();
    fd.set("locale", locale); fd.set("academy_id", academyId); fd.set("path", name); fd.set("mime", mime); fd.set("size", String(file.size));
    for (const k of ["title", "kind", "course", "description", "rights"] as const) { const v = form.get(k); if (v !== null) fd.set(k, String(v)); }
    send(async () => {
      const { error } = await createClient().storage.from(LIBRARY_BUCKET).upload(name, file, { upsert: false, contentType: mime });
      if (error) {
        return setMsg(/row-level security|policy|unauthor/i.test(error.message)
          ? "You cannot upload right now. Your plan's storage may be full, or the subscription may have lapsed."
          : "The upload did not finish. Check your connection and try again.");
      }
      await action(fd);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label className="label" htmlFor="lib-file">File</label>
        <input className="field" id="lib-file" type="file" accept={LIBRARY_ACCEPT} onChange={pick} disabled={pending} />
        <p className="mt-1 text-xs text-ink-soft">PDF, Word, PowerPoint, images or audio (MP3, M4A, OGG), up to {fmtBytes(LIBRARY_MAX_BYTES)} each.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="lib-title">Title</label>
          <input className="field" id="lib-title" name="title" required maxLength={120} autoComplete="off" disabled={pending}
            value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="lib-kind">What is it</label>
          <select className="field" id="lib-kind" name="kind" defaultValue="notes" disabled={pending}>
            {LIBRARY_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="lib-course">Who can open it</label>
          <select className="field" id="lib-course" name="course" defaultValue="" disabled={pending}>
            <option value="">Every student of the academy</option>
            {courses.map((c) => <option key={c.id} value={c.id}>Students of {c.title}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="lib-desc">Short description (optional)</label>
          <textarea className="field min-h-20" id="lib-desc" name="description" maxLength={500} disabled={pending}
            placeholder="For example: Lesson notes for the first term, chapters 1 to 4." />
        </div>
      </div>

      <label className="flex items-start gap-3 rounded-xl border border-line bg-paper-2/60 p-3 text-sm">
        <input type="checkbox" name="rights" className="mt-1 h-4 w-4 shrink-0" disabled={pending} />
        <span>I confirm that my academy wrote this file or has the right to share it with its students. I am not uploading someone else&rsquo;s book without permission.</span>
      </label>

      {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={pending}>{pending ? "Uploading. Please wait." : "Add to library"}</button>
    </form>
  );
}
