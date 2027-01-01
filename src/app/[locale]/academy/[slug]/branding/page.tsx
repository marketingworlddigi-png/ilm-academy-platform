import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { COUNTRIES } from "@/lib/auth/registration";
import { Field, Flash, flashFrom } from "@/components/admin/ui";
import { BrandingImages } from "@/components/dash/branding-images";
import { Icon } from "@/components/dash/icons";
import { Page, PageHead, Panel } from "@/components/dash/ui";
import { getBilling, isHouseAcademy, requireAcademy } from "@/modules/academy-platform/data";
import { academyPageHref } from "@/modules/academy-platform/site-courses";
import { saveBranding } from "../../../academy-platform-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Branding", robots: { index: false, follow: false } };

export default async function BrandingPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/branding">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated, supabase } = await requireAcademy(locale, slug);
  const { error, notice } = flashFrom(await searchParams);
  const billing = migrated ? await getBilling(academy.id) : null;
  const whiteLabel = !!billing?.plan.white_label;
  // Read apart from the rest of the branding so a database without the column (migration 35) still shows and saves everything else.
  const { data: appRow, error: appErr } = await supabase.from("academies").select("app_short_name").eq("id", academy.id).maybeSingle();
  const hasAppName = !appErr;
  const pageHref = academyPageHref(locale, academy.slug, isHouseAcademy(academy.slug));

  return (
    <Page>
      <PageHead kicker="Branding" title="Make the page yours"
        intro="Your logo, colours and words appear on your public page, your application form and your students' learning pages."
        actions={pageHref ? <Link className="btn btn-ghost" href={pageHref}><Icon name="external" className="h-4 w-4" /> View your page</Link> : undefined} />
      <Flash error={error} notice={notice} />
      {!migrated && <p className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-sm">Branding needs the latest database update before it can be saved.</p>}

      <form action={saveBranding} className="mt-6 space-y-6">
        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />

        <Panel title="Logo and colours" hint="Choose a picture, then move and zoom it to fit. Any common picture type works; it is resized for you. Nothing is saved until you press Save branding.">
          {/* Keyed on the saved pictures so the picker starts fresh once a save has gone through. */}
          <BrandingImages key={`${academy.logo_url ?? ""}|${academy.cover_url ?? ""}`} name={academy.name} tagline={academy.tagline ?? ""}
            logoUrl={academy.logo_url} coverUrl={academy.cover_url} brand={academy.brand_color} accent={academy.accent_color} />
        </Panel>

        {hasAppName && (
          <Panel title="Your app on students' phones" hint="Students can add your page to their home screen from their browser. It opens like an app, with your logo, your name and your main colour.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name under the icon" name="app_short_name" defaultValue={appRow?.app_short_name} placeholder="Noor Academy"
                hint="2 to 14 characters. Leave empty to use a short form of your academy name." />
              <p className="self-end text-[0.85rem] text-ink-soft">The icon is your logo, which is saved square at 512 by 512 pixels. Change it in the picker above.</p>
            </div>
          </Panel>
        )}

        <Panel title="What visitors read">
          <div className="grid gap-4">
            <Field label="Tagline" name="tagline" defaultValue={academy.tagline} hint="One line under your name. Up to 140 characters." />
            <div>
              <label className="label" htmlFor="welcome_message">Welcome message</label>
              <textarea className="field" id="welcome_message" name="welcome_message" rows={4} maxLength={600} defaultValue={academy.welcome_message ?? ""} />
              <p className="mt-1 text-[0.85rem] text-ink-soft">Shown at the top of your page, and to new students. Up to 600 characters.</p>
            </div>
          </div>
        </Panel>

        <Panel title="How people reach you">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contact email" name="contact_email" type="email" defaultValue={academy.contact_email} />
            <Field label="WhatsApp number" name="contact_whatsapp" defaultValue={academy.contact_whatsapp} placeholder="0300 1234567" hint="Students tap this to message you." />
            <Field label="Website" name="website_url" defaultValue={academy.website_url} placeholder="https://" />
            <Field label="Facebook page" name="facebook_url" defaultValue={academy.facebook_url} placeholder="https://" />
            <Field label="YouTube channel" name="youtube_url" defaultValue={academy.youtube_url} placeholder="https://" />
            <Field label="Instagram" name="instagram_url" defaultValue={academy.instagram_url} placeholder="https://" />
            <Field label="City" name="city" defaultValue={academy.city} />
            <div>
              <label className="label" htmlFor="country">Country</label>
              <select className="field" id="country" name="country" defaultValue={academy.country ?? ""}>
                <option value="">Not shown</option>
                {COUNTRIES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </div>
          </div>
        </Panel>

        <Panel title="Admissions and white label">
          <div className="space-y-4">
            <label className="flex items-start gap-3 text-[0.94rem]">
              <input type="checkbox" name="admissions_open" defaultChecked={academy.admissions_open} className="mt-1 h-4 w-4 accent-[var(--primary)]" />
              <span><strong>Accepting new applications</strong><span className="block text-[0.85rem] text-ink-soft">Turn this off to pause admissions. Your page stays open and current students are not affected.</span></span>
            </label>
            <label className={`flex items-start gap-3 text-[0.94rem] ${whiteLabel ? "" : "opacity-60"}`}>
              <input type="checkbox" name="hide_platform_brand" defaultChecked={academy.hide_platform_brand && whiteLabel} disabled={!whiteLabel} className="mt-1 h-4 w-4 accent-[var(--primary)]" />
              <span>
                <strong>White label: hide &ldquo;Powered by Ilm Academy&rdquo;</strong>
                <span className="block text-[0.85rem] text-ink-soft">
                  {whiteLabel ? "Your page, application form and certificates show only your own name and logo."
                    : <>Available on plans with white label. <Link className="font-semibold text-primary underline" href={href(locale, `/academy/${academy.slug}/billing`)}>See plans</Link></>}
                </span>
              </span>
            </label>
          </div>
        </Panel>

        <div className="sticky bottom-3 z-10 flex justify-end">
          <button className="btn btn-primary shadow-lg" type="submit">Save branding</button>
        </div>
      </form>
    </Page>
  );
}
