/* eslint-disable @next/next/no-img-element -- the academy's own small signature and seal pictures, shown as uploaded */
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { CertificateSheet } from "@/components/certificate-sheet";
import { Empty, Page, PageHead, Panel } from "@/components/dash/ui";
import { requireAcademy } from "@/modules/academy-platform/data";
import { isMissingMigration } from "@/modules/academy-platform/errors";
import { currentTime } from "@/modules/academy-platform/format";
import {
  CERTIFICATE_LAYOUTS, DEFAULT_DESIGN, LAYOUT_LABEL, type CertificateDesign, type PrintableCertificate,
} from "@/modules/academy-platform/certificate-design";
import { saveCertificateDesign } from "../../../../certificate-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Certificate design", robots: { index: false, follow: false } };

const LANGUAGES = [["", "The language the student is reading the site in"], ["en-pk", "English"], ["ur-pk", "Urdu"], ["ar", "Arabic"]] as const;

/** A tiny drawing of each layout, so the choice is visible before it is made. */
function Thumb({ layout }: { layout: (typeof CERTIFICATE_LAYOUTS)[number] }) {
  const line = "h-[3px] rounded-full bg-ink/25";
  if (layout === "formal") {
    return (
      <span aria-hidden="true" className="grid h-16 w-full grid-cols-[30%_1fr] overflow-hidden rounded border border-line bg-white">
        <span className="bg-primary-dark" />
        <span className="flex flex-col justify-center gap-1.5 px-2"><span className={`${line} w-1/2`} /><span className={`${line} w-5/6 !bg-primary-dark/60`} /><span className={`${line} w-2/3`} /></span>
      </span>
    );
  }
  if (layout === "minimal") {
    return (
      <span aria-hidden="true" className="flex h-16 w-full flex-col justify-center gap-1.5 rounded border border-line bg-white px-3">
        <span className="flex gap-1"><span className="h-[3px] w-6 bg-primary-dark" /><span className="h-[3px] w-2 bg-gold" /></span>
        <span className={`${line} w-1/3`} /><span className={`${line} w-3/4 !bg-primary-dark/60`} /><span className={`${line} w-1/2`} />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="flex h-16 w-full flex-col items-center justify-center gap-1.5 rounded border border-line bg-white p-1">
      <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 border-[3px] border-double border-primary-dark/60"><span className={`${line} w-1/3`} /><span className={`${line} w-2/3 !bg-primary-dark/60`} /><span className={`${line} w-1/2`} /></span>
    </span>
  );
}

function Text({ label, name, value, max, hint, placeholder }: { label: string; name: string; value: string | null; max: number; hint?: string; placeholder?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input className="field" id={name} name={name} defaultValue={value ?? ""} maxLength={max} placeholder={placeholder} />
      {hint && <p className="mt-1 text-[0.85rem] text-ink-soft">{hint}</p>}
    </div>
  );
}

/** A picture the academy can replace or take away, with the current one shown. */
function Picture({ label, name, url, hint }: { label: string; name: string; url: string | null; hint: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <div className="flex items-start gap-3">
        <span className="grid h-16 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-paper-2/50">
          {url ? <img src={url} alt="" className="max-h-full max-w-full object-contain" /> : <span className="px-1 text-center text-[0.84rem] text-ink-soft">None yet</span>}
        </span>
        <div className="min-w-0 flex-1">
          <input className="field !py-2" id={name} name={name} type="file" accept="image/png,image/jpeg,image/webp" />
          <p className="mt-1 text-[0.85rem] text-ink-soft">{hint}</p>
          {url && <label className="mt-2 flex items-center gap-2 text-[0.85rem]"><input type="checkbox" name={`remove_${name}`} /> Remove this picture</label>}
        </div>
      </div>
    </div>
  );
}

export default async function CertificateDesignPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/certificates/design">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase, academy, access } = await requireAcademy(locale, slug);
  const { error, notice } = flashFrom(await searchParams);
  const back = href(locale, `/academy/${academy.slug}/certificates`);

  if (!access.full) {
    return (
      <Page>
        <PageHead kicker="Certificates" title="Certificate design" actions={<Link className="btn btn-ghost" href={back}>Back to certificates</Link>} />
        <Empty icon="lock" title="Only the super admin or a full administrator can change this">Ask the super admin of the academy to change how the certificates look.</Empty>
      </Page>
    );
  }

  const { data, error: readError } = await supabase.from("certificate_designs").select("*").eq("academy_id", academy.id).maybeSingle();
  if (readError && isMissingMigration(readError)) {
    return (
      <Page>
        <PageHead kicker="Certificates" title="Certificate design" actions={<Link className="btn btn-ghost" href={back}>Back to certificates</Link>} />
        <Empty icon="alert" title="Designing certificates needs the latest database update">Once it is applied, you can add your logo, signatures and seal and choose a layout here.</Empty>
      </Page>
    );
  }
  const d: CertificateDesign = { ...DEFAULT_DESIGN, ...(data ?? {}) } as CertificateDesign;

  // The preview is a real certificate with an example name and course, drawn with the design as it is saved right now.
  const sample: PrintableCertificate = {
    code: "ILM-SAMPLE", name: "Ayesha Khan", course: "Your course title appears here", academy: academy.name,
    issued_at: new Date(currentTime()).toISOString(), academy_slug: academy.slug, logo_url: academy.logo_url,
    brand_color: academy.brand_color, accent_color: academy.accent_color, city: academy.city, hide_platform_brand: academy.hide_platform_brand, design: d,
  };

  return (
    <Page>
      <PageHead kicker="Certificates" title="Certificate design"
        intro="Choose how your certificates look. Your logo and colours come from the Branding page. Changes apply to every certificate, including ones you have already issued, the next time it is opened or printed."
        actions={<Link className="btn btn-ghost" href={back}>Back to certificates</Link>} />
      <Flash error={error} notice={notice} />

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] xl:items-start">
        <form action={saveCertificateDesign} className="space-y-6">
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />

          <Panel title="Layout">
            <fieldset>
              <legend className="sr-only">Layout</legend>
              <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
                {CERTIFICATE_LAYOUTS.map((k) => (
                  <label key={k} className="flex cursor-pointer flex-col gap-2 rounded-xl border border-line bg-sheet p-3 has-[:checked]:border-primary has-[:checked]:ring-2 has-[:checked]:ring-primary/30">
                    <Thumb layout={k} />
                    <span className="flex items-center gap-2 font-semibold"><input type="radio" name="layout" value={k} defaultChecked={d.layout === k} /> {LAYOUT_LABEL[k].name}</span>
                    <span className="text-[0.82rem] text-ink-soft">{LAYOUT_LABEL[k].text}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </Panel>

          <Panel title="Wording" hint="Leave a box empty to use the standard wording, which is translated for you.">
            <div className="space-y-4">
              <div>
                <label className="label" htmlFor="language">Language of the certificate</label>
                <select className="field" id="language" name="language" defaultValue={d.language ?? ""}>
                  {LANGUAGES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </select>
                <p className="mt-1 text-[0.85rem] text-ink-soft">Pick one language if all your certificates should look the same, whoever opens them.</p>
              </div>
              <Text label="Heading" name="heading" value={d.heading} max={80} placeholder="Certificate of completion" />
              <div>
                <label className="label" htmlFor="statement">Wording under the student&apos;s name</label>
                <textarea className="field" id="statement" name="statement" rows={3} maxLength={300} defaultValue={d.statement ?? ""} placeholder="has completed every lesson and passed every quiz in" />
                <p className="mt-1 text-[0.85rem] text-ink-soft">The course title is printed straight after this wording.</p>
              </div>
              <Text label="Line at the bottom" name="footer_note" value={d.footer_note} max={200} hint="For example your address, registration number or a short prayer." />
            </div>
          </Panel>

          <Panel title="Signatures" hint="Add one or two people who sign for the academy. The picture is optional: without it there is a plain line to sign above the name.">
            <div className="space-y-5">
              <div className="space-y-4">
                <p className="text-[0.82rem] font-bold uppercase tracking-[0.1em] text-ink-soft">First signer</p>
                <Text label="Name" name="signer_name" value={d.signer_name} max={80} />
                <Text label="Title" name="signer_title" value={d.signer_title} max={80} placeholder="Principal" />
                <Picture label="Signature picture" name="signature" url={d.signature_url} hint="A PNG with a see-through background looks best. Up to 2 MB." />
              </div>
              <div className="space-y-4 border-t border-line pt-5">
                <p className="text-[0.82rem] font-bold uppercase tracking-[0.1em] text-ink-soft">Second signer (optional)</p>
                <Text label="Name" name="second_signer_name" value={d.second_signer_name} max={80} />
                <Text label="Title" name="second_signer_title" value={d.second_signer_title} max={80} placeholder="Head of studies" />
                <Picture label="Signature picture" name="second_signature" url={d.second_signature_url} hint="A PNG with a see-through background looks best. Up to 2 MB." />
              </div>
            </div>
          </Panel>

          <Panel title="Seal">
            <div className="space-y-4">
              <label className="flex items-center gap-2 text-[0.92rem] font-semibold"><input type="checkbox" name="show_seal" defaultChecked={d.show_seal} /> Show a seal on the certificate</label>
              <Picture label="Your own seal or stamp" name="seal" url={d.seal_url} hint="Leave this empty to use a plain rosette in your colours." />
            </div>
          </Panel>

          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-primary" type="submit">Save design</button>
            <p className="text-[0.82rem] text-ink-soft">The preview updates after you save.</p>
          </div>
        </form>

        <div className="xl:sticky xl:top-6">
          <Panel title="Preview" hint="An example name and course. Your logo, colours and the saved design are real.">
            <CertificateSheet cert={sample} lang={locale} verifyUrl={`your-site/certificates/${sample.code}`} />
          </Panel>
        </div>
      </div>
    </Page>
  );
}
