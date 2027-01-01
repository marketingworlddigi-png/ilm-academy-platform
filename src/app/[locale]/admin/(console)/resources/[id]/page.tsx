import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { idSchema } from "@/modules/catalog/schemas";
import { LICENSE_TYPES } from "@/modules/library/schemas";
import { coverPublicUrl } from "@/modules/library/urls";
import { DeleteForm, Field, Flash, flashFrom } from "@/components/admin/ui";
import { Page, PageHead, Panel } from "@/components/dash/ui";
import { FileUpload } from "@/components/admin/file-upload";
import { describeLink } from "@/modules/library/external-link";
import { attachUpload, clearResourceLink, deleteResource, publishResource, saveCopyright, setResourceLink, unpublishResource, updateResource } from "../../../resource-actions";
import { ResourceFields } from "../resource-fields";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Resource | Admin", robots: { index: false, follow: false } };

export default async function ResourceDetail({ params, searchParams }: PageProps<"/[locale]/admin/resources/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !idSchema.safeParse(id).success) notFound();
  const { supabase } = await requireSuperAdmin(locale);
  const { error, notice } = flashFrom(await searchParams);
  const [{ data: r }, { data: perm }, { data: boards }, { data: levels }, { data: links }] = await Promise.all([
    supabase.from("resources").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase.from("copyright_permissions").select("*").eq("resource_id", id).maybeSingle(),
    supabase.from("boards").select("id, name_en").order("sort_order").order("name_en"),
    supabase.from("levels").select("id, board_id, name_en").order("sort_order").order("name_en"),
    supabase.from("level_subjects").select("level_id, subjects(id, name_en)"),
  ]);
  if (!r) notFound();
  const cover = coverPublicUrl(r.cover_path, r.updated_at);
  // select("*") carries the link flag only after migration 48; its absence means web links are not switched on yet.
  const linksOn = "has_external_file" in r;
  const isLink = r.has_external_file === true;
  const linkUrl = isLink ? ((await supabase.from("resource_links").select("url").eq("resource_id", id).maybeSingle()).data?.url as string | undefined) ?? null : null;
  const linkInfo = linkUrl ? describeLink(linkUrl) : null;
  const hasFile = !!r.storage_path || isLink;

  return (
    <Page narrow>
      <p className="mb-3 text-[0.95rem]"><Link className="font-semibold text-primary underline-offset-4 hover:underline" href={href(locale, "/admin/resources")}>All resources</Link></p>
      <PageHead title={r.title} intro={<>Status: <strong>{r.status}</strong></>} />
      <Flash error={error} notice={notice} />

      <Panel title="Details" className="mt-8">
        <form action={updateResource} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={r.id} />
          <ResourceFields resource={r} boards={boards ?? []} levels={levels ?? []} links={links ?? []} />
          <div className="flex items-end"><button className="btn btn-primary" type="submit">Save details</button></div>
        </form>
      </Panel>

      <Panel title="Files" className="mt-8">
        <div className="grid gap-6">
          <FileUpload kind="main" resourceId={r.id} locale={locale} label="Main file (PDF or MP3, private)" current={r.storage_path} action={attachUpload} />
          {isLink && <p className="-mt-3 text-[0.95rem] text-ink-soft">This resource currently uses a web link instead. Uploading a file here replaces the link.</p>}

          <div className="border-t border-line pt-6">
            <p className="label mb-1">Or keep the main file on another site</p>
            {!linksOn ? (
              <p className="text-[0.95rem] text-ink-soft">Web links are not switched on yet. Run <code>supabase/combined-migrations-48.sql</code> in the Supabase SQL editor to turn them on.</p>
            ) : (
              <>
                <p className="mb-3 max-w-prose text-[0.95rem] text-ink-soft">
                  Paste the address of a book or note on Google Drive, Google Docs, Dropbox, OneDrive, the Internet Archive, or a direct link to a PDF or audio file.
                  In Google Drive, set sharing to &ldquo;Anyone with the link&rdquo; and the role to Viewer, or readers will see a request-access page.
                  A saved link replaces an uploaded main file.
                </p>
                {linkUrl && linkInfo && (
                  <p className="mb-3 text-[0.95rem]">
                    Current link: <strong>{linkInfo.providerLabel}</strong>{" "}
                    <a className="break-all underline" href={linkInfo.url} target="_blank" rel="noopener noreferrer">{linkInfo.url}</a>
                    {linkInfo.embed ? <span className="text-ink-soft"> (shown inside the reader page)</span> : <span className="text-ink-soft"> (opens on its own site in a new tab)</span>}
                  </p>
                )}
                <form action={setResourceLink} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={r.id} />
                  <div>
                    <label className="label" htmlFor="link-url">{isLink ? "Replace the link" : "Link address"}</label>
                    <input className="field" id="link-url" name="url" type="url" inputMode="url" required maxLength={2000} placeholder="https://drive.google.com/file/d/..." />
                  </div>
                  <button className="btn btn-primary" type="submit">{isLink ? "Save new link" : "Save link"}</button>
                </form>
                {isLink && (
                  <form action={clearResourceLink} className="mt-3">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={r.id} />
                    <button className="btn btn-ghost" type="submit">Remove the link</button>
                    {r.status === "published" && <span className="ms-3 text-[0.95rem] text-ink-soft">A published book with no file left goes back to draft.</span>}
                  </form>
                )}
                <p className="mt-3 max-w-prose text-[0.95rem] text-ink-soft">
                  A web link is only an address. With &ldquo;Anyone with the link&rdquo; sharing, anyone who has the address can open the file, and it cannot be made to expire.
                  The premium and academy rules here only decide who is shown the address.
                </p>
              </>
            )}
          </div>

          <div className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-start">
            <FileUpload kind="cover" resourceId={r.id} locale={locale} label="Cover image (public)" current={r.cover_path} action={attachUpload} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {cover && <img src={cover} alt="Current cover" width={96} height={128} className="h-32 w-24 rounded-lg border border-line object-cover" />}
          </div>
        </div>
      </Panel>

      <Panel title="Source and licence (optional)" className="mt-8">
        <p className="mb-4 text-[0.95rem] text-ink-soft">Notes about where this book comes from. None of this is needed to publish, and the licence and attribution lines show on the public book page when filled in.</p>
        <form action={saveCopyright} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={r.id} />
          <div>
            <label className="label" htmlFor="license_type">License type</label>
            <select className="field" id="license_type" name="license_type" defaultValue={perm?.license_type}>
              {LICENSE_TYPES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
            </select>
          </div>
          <Field label="Copyright owner" name="copyright_owner" defaultValue={perm?.copyright_owner} />
          <Field label="Original source" name="original_source" defaultValue={perm?.original_source} />
          <Field label="Original publication year" name="publication_year" type="number" defaultValue={perm?.publication_year} />
          <div className="sm:col-span-2">
            <label className="label" htmlFor="evidence_reference">Evidence reference</label>
            <textarea className="field" id="evidence_reference" name="evidence_reference" rows={3} defaultValue={perm?.evidence_reference ?? ""}
              placeholder="Letter date and sender, licence URL, or why it is public domain" />
          </div>
          <Field label="Attribution text" name="attribution_text" defaultValue={perm?.attribution_text} className="sm:col-span-2" />
          <div className="sm:col-span-2">
            <label className="label" htmlFor="restrictions">Restrictions</label>
            <textarea className="field" id="restrictions" name="restrictions" rows={2} defaultValue={perm?.restrictions ?? ""} />
          </div>
          <div className="sm:col-span-2"><button className="btn btn-primary" type="submit">Save source record</button></div>
        </form>
        <div className="mt-6 border-t border-line pt-6">
          <FileUpload kind="evidence" resourceId={r.id} locale={locale} label="Evidence file (private: letter, licence, scan)" current={perm?.evidence_file_path} action={attachUpload} />
        </div>
      </Panel>

      <Panel title="Publishing" className="mt-8">
        {r.status === "published" ? (
          <form action={unpublishResource} className="flex flex-wrap gap-3">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={r.id} />
            <button className="btn btn-ghost" type="submit" name="status" value="draft">Unpublish (back to draft)</button>
            <button className="btn btn-ghost" type="submit" name="status" value="archived">Archive</button>
          </form>
        ) : (
          <form action={publishResource}>
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={r.id} />
            <p className="mb-3 text-[0.95rem] text-ink-soft">
              Needs: main file {r.storage_path ? "uploaded" : isLink ? "linked" : "missing"}.
            </p>
            <button className="btn btn-primary" type="submit" disabled={!hasFile}>Publish</button>
          </form>
        )}
      </Panel>

      <DeleteForm action={deleteResource} locale={locale} fields={{ id: r.id }} what="resource" />
    </Page>
  );
}
