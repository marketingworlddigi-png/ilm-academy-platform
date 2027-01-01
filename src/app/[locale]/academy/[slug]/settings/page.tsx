import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Field, Flash, flashFrom } from "@/components/admin/ui";
import { CopyButton } from "@/components/dash/copy-button";
import { Facts, Page, PageHead, Panel, Pill, type Tone } from "@/components/dash/ui";
import { academyUrl, requireAcademy } from "@/modules/academy-platform/data";
import { fmtDay } from "@/modules/academy-platform/format";
import { ACADEMY_STATUS_LABEL } from "@/modules/academies/schemas";
import { resubmitAcademy } from "../../../academy-actions";
import { saveAcademyDetails } from "../../../academy-platform-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } };

const TONE: Record<string, Tone> = { active: "ok", pending: "gold", needs_info: "warn", rejected: "bad", suspended: "bad" };

export default async function SettingsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/settings">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, isOwner } = await requireAcademy(locale, slug);
  const { error, notice } = flashFrom(await searchParams);
  const canResubmit = isOwner && (academy.status === "needs_info" || academy.status === "rejected");
  const link = academyUrl(academy.slug, locale);

  return (
    <Page narrow>
      <PageHead kicker="Settings" title="Academy details" intro="The name and description people see when they find your academy. Logo, colours and contact details are under Branding." />
      <Flash error={error} notice={notice} />

      <div className="mt-6 space-y-6">
        <Panel title="Review status" action={<Pill tone={TONE[academy.status] ?? "neutral"}>{ACADEMY_STATUS_LABEL[academy.status] ?? academy.status}</Pill>}>
          <p className="text-[0.92rem] text-ink-soft">
            {academy.status === "active" && "Your academy is approved and visible to students."}
            {academy.status === "pending" && "A platform administrator is reviewing your academy. You can keep drafting courses meanwhile."}
            {academy.status === "needs_info" && "The reviewer asked for more information. Update your details below, then send it back."}
            {academy.status === "rejected" && "Your academy was not approved. Update your details below if you would like it reviewed again."}
            {academy.status === "suspended" && "Your academy is suspended. Contact the platform team to find out why."}
          </p>
          {academy.status_note && <p className="mt-3 rounded-lg bg-paper-2 p-3 text-[0.9rem]"><strong>Note from the reviewer:</strong> {academy.status_note}</p>}
          {canResubmit && (
            <form action={resubmitAcademy} className="mt-4">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={academy.id} />
              <button className="btn btn-primary" type="submit">Send for review again</button>
            </form>
          )}
        </Panel>

        <Panel title="Name and description">
          <form action={saveAcademyDetails} className="space-y-4">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
            <Field label="Academy name" name="name" defaultValue={academy.name} required />
            <div>
              <label className="label" htmlFor="description">About your academy</label>
              <textarea className="field" id="description" name="description" rows={6} maxLength={2000} defaultValue={academy.description ?? ""} />
              <p className="mt-1 text-[0.85rem] text-ink-soft">Who you are, what you teach and who your teachers are. Up to 2000 characters. It appears on your public page.</p>
            </div>
            <button className="btn btn-primary" type="submit">Save details</button>
          </form>
        </Panel>

        <Panel title="Your address">
          <p className="break-all rounded-lg bg-paper-2 px-3 py-2 text-[0.88rem] font-medium" dir="ltr">{link}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton text={link} label="Copy link" />
            <Link className="btn btn-ghost" href={href(locale, `/academy/${academy.slug}/share`)}>More ways to share</Link>
          </div>
          <p className="mt-3 text-[0.82rem] text-ink-soft">The web address is fixed so that links you have already shared keep working. To change it, contact the platform team.</p>
        </Panel>

        <Panel title="About this academy">
          <Facts rows={[
            ["Web address", <bdi key="s" dir="ltr">{academy.slug}</bdi>],
            ["Registered", fmtDay(academy.created_at)],
            ["Your role", isOwner ? "Super admin" : "Administrator"],
          ]} />
        </Panel>
      </div>
    </Page>
  );
}
