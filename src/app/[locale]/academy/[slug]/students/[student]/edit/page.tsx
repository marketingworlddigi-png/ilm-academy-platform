import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { getStudents, requireScope } from "@/modules/academy-platform/data";
import { STUDENT_STATUS_LABEL } from "@/modules/academy-platform/schemas";
import { FAMILY_RELATIONS, familyBadge } from "@/modules/academy-platform/student-add";
import { updateStudentDetails } from "../../../../../student-import-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit student", robots: { index: false, follow: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditStudentPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/students/[student]/edit">) {
  const { locale, slug, student } = await params;
  if (!isLocale(locale) || !UUID.test(student)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "students");
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const back = href(locale, `/academy/${academy.slug}/students`);

  const students = migrated ? await getStudents(academy.id) : null;
  const s = students?.find((x) => x.user_id === student) ?? null;
  if (!s) notFound();

  const name = s.full_name ?? "Unnamed student";
  // A family learner is a record this academy created, so the academy keeps its details right. Everyone else signs in with their own
  // account: their name and email belong to them, across every academy they study with.
  const managed = Boolean(s.family);

  return (
    <Page narrow>
      <PageHead kicker="Students" title={`Edit ${name}`}
        intro={managed
          ? "You added this student to a family email address, so you can correct their name, who they are to that family and the address. Their phone number and brother or sister mark can be changed here too."
          : "This student signs in with their own account, so their name and email address are theirs to change. You can update their phone number and brother or sister mark here."}
        actions={<Link className="btn btn-ghost" href={back}>Back to students</Link>} />
      <Flash error={error} notice={notice} />

      <div className="mt-6">
        <Panel title="Student details">
          <p className="mb-4 flex flex-wrap items-center gap-2 text-[0.9rem]">
            <Pill tone={s.status === "active" ? "ok" : s.status === "pending" ? "gold" : "neutral"}>{STUDENT_STATUS_LABEL[s.status] ?? s.status}</Pill>
            {s.family && <Pill tone="gold">{familyBadge(s.family.relation)}</Pill>}
            {s.roll_code && <Pill tone="info">Roll no. {s.roll_code}</Pill>}
          </p>

          <form action={updateStudentDetails} className="space-y-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="academy_id" value={academy.id} />
            <input type="hidden" name="user_id" value={s.user_id} />
            {managed && <input type="hidden" name="managed" value="1" />}

            {managed ? (
              <>
                <div>
                  <label className="label" htmlFor="edit-name">Student&apos;s name</label>
                  <input id="edit-name" name="name" className="field" defaultValue={s.full_name ?? ""} maxLength={120} autoComplete="off" required />
                </div>
                <div>
                  <label className="label" htmlFor="edit-email">Family email address</label>
                  <input id="edit-email" name="family_email" type="email" className="field" dir="ltr" defaultValue={s.email ?? ""} maxLength={254} autoComplete="off" required />
                  <p className="mt-1.5 text-[0.84rem] text-ink-soft">Emails about this student go to this address. It can be shared with up to 12 people.</p>
                </div>
                <div>
                  <label className="label" htmlFor="edit-relation">Who are they to that email address?</label>
                  <select id="edit-relation" name="relation" className="field" defaultValue={s.family?.relation ?? ""} required>
                    {FAMILY_RELATIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </div>
              </>
            ) : (
              <div className="rounded-xl bg-paper-2 px-4 py-3.5 text-[0.92rem]">
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-ink-soft">Name</dt>
                    <dd className="break-words font-semibold">{name}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-ink-soft">Sign-in email</dt>
                    <dd className="break-all font-semibold" dir="ltr">{s.email ?? "No email"}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-[0.84rem] text-ink-soft">
                  They keep their own name and email in their account, so only they can change them. If either is wrong, ask them to fix it from their account.
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="edit-phone">Phone or WhatsApp <span className="font-normal text-ink-soft">(optional)</span></label>
                <input id="edit-phone" name="phone" type="tel" className="field" dir="ltr" defaultValue={s.phone ?? ""} maxLength={20} autoComplete="off" />
              </div>
              <div>
                <label className="label" htmlFor="edit-gender">Brother or sister <span className="font-normal text-ink-soft">(optional)</span></label>
                <select id="edit-gender" name="gender" className="field" defaultValue={s.gender ?? ""}>
                  <option value="">Not set</option>
                  <option value="male">Brother (male)</option>
                  <option value="female">Sister (female)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button className="btn btn-primary" type="submit">Save changes</button>
              <Link className="btn btn-ghost" href={back}>Cancel</Link>
            </div>
          </form>
        </Panel>
      </div>
    </Page>
  );
}
