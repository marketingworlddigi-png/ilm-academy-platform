import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { absoluteUrl } from "@/lib/site";
import { Flash, flashFrom } from "@/components/admin/ui";
import { CopyButton } from "@/components/dash/copy-button";
import { Icon } from "@/components/dash/icons";
import { Empty, Meter, Page, PageHead, Panel, Pill, type Tone } from "@/components/dash/ui";
import { getBilling, getInvites, getTeam, requireAcademy, SCOPES } from "@/modules/academy-platform/data";
import { ago, fmtDay, initials } from "@/modules/academy-platform/format";
import { HELPER_PRESETS, SCOPE_LABEL, scopeSummary } from "@/modules/academy-platform/staff";
import { emailConfigured } from "@/modules/notifications/mailer";
import type { InviteRow, TeamRow } from "@/modules/academy-platform/types";
import { addTeammate, emailInvitation, inviteTeammate, removeTeammate, revokeInvitation, setStaffAccess } from "../../../academy-platform-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Teachers", robots: { index: false, follow: false } };

const TICK = "h-4 w-4 accent-[var(--primary)]";

/** What to call a team member: their job title when they have one, otherwise the kind of access. */
function roleOf(m: Pick<TeamRow, "role" | "scopes" | "staff_title">): { label: string; tone: Tone } {
  if (m.role === "academy_owner") return { label: "Super admin", tone: "gold" };
  if (m.role === "instructor") return { label: "Teacher", tone: "neutral" };
  if (m.scopes && m.scopes.length > 0) return { label: m.staff_title ?? "Helper", tone: "ok" };
  return { label: m.staff_title ?? "Administrator", tone: "info" };
}

function ScopeBoxes({ checked }: { checked?: readonly string[] | null }) {
  return (
    <ul className="space-y-2">
      {SCOPES.map((s) => (
        <li key={s}>
          <label className="flex items-start gap-2.5 text-[0.9rem]">
            <input type="checkbox" name="scopes" value={s} defaultChecked={checked?.includes(s) ?? false} className={`mt-1 ${TICK}`} />
            <span><span className="font-medium">{SCOPE_LABEL[s].name}</span><span className="block text-[0.84rem] text-ink-soft">{SCOPE_LABEL[s].hint}</span></span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function ChangeAccess({ m, locale, academyId }: { m: TeamRow; locale: string; academyId: string }) {
  const limited = !!m.scopes && m.scopes.length > 0;
  return (
    <details className="group basis-full rounded-xl border border-line bg-sheet/60 px-4 py-2.5 open:py-4">
      <summary className="cursor-pointer text-[0.88rem] font-semibold text-primary-dark">Change what this person can do</summary>
      <form action={setStaffAccess} className="mt-3 space-y-4">
        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academyId} /><input type="hidden" name="user_id" value={m.user_id} />
        <fieldset className="space-y-2">
          <legend className="label">Access</legend>
          <label className="flex items-center gap-2 text-[0.9rem]"><input type="radio" name="access" value="full" defaultChecked={!limited} className={TICK} /> Full administrator: everything you can do, except adding other administrators</label>
          <label className="flex items-center gap-2 text-[0.9rem]"><input type="radio" name="access" value="limited" defaultChecked={limited} className={TICK} /> Helper: only the areas ticked below</label>
        </fieldset>
        <div>
          <p className="label">Areas a helper can use</p>
          <ScopeBoxes checked={m.scopes} />
        </div>
        <div>
          <label className="label" htmlFor={`title-${m.user_id}`}>Job title (optional)</label>
          <input className="field" id={`title-${m.user_id}`} name="title" maxLength={40} defaultValue={m.staff_title ?? ""} placeholder="Accountant" />
        </div>
        <button className="btn btn-primary" type="submit">Save access</button>
      </form>
    </details>
  );
}

function InviteLine({ i, locale, academyId }: { i: InviteRow; locale: string; academyId: string }) {
  const helper = i.scopes && i.scopes.length > 0;
  const label = i.role === "instructor" ? "Teacher" : helper ? (i.staff_title ?? "Helper") : "Administrator";
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
      <span className="min-w-0 flex-1 basis-44">
        <span className="block truncate font-medium">{i.email}</span>
        <span className="block text-[0.84rem] text-ink-soft">
          {i.direct ? `Added ${ago(i.created_at)} · joins when they sign in with this address · held until ${fmtDay(i.expires_at)}` : `Invited ${ago(i.created_at)} · expires ${fmtDay(i.expires_at)}`}
          {helper ? ` · ${scopeSummary(i.scopes)}` : ""}
        </span>
      </span>
      {i.emailed_at && <Pill tone="ok">Email sent {ago(i.emailed_at)}</Pill>}
      <Pill>{label}</Pill>
      <form action={revokeInvitation}>
        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academyId} /><input type="hidden" name="invite_id" value={i.id} />
        <button className="btn btn-ghost !px-3 !py-1.5 text-[0.85rem]" type="submit">Cancel</button>
      </form>
    </li>
  );
}

export default async function TeachersPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/teachers">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, isOwner, migrated } = await requireAcademy(locale, slug);
  const { error, notice } = flashFrom(await searchParams);

  const [team, invites, billing] = migrated ? await Promise.all([getTeam(academy.id), getInvites(academy.id), getBilling(academy.id)]) : [null, [], null];
  // The link made a moment ago is kept in a two-minute cookie so it is shown once and never sits in the address bar.
  const token = (await cookies()).get("invite_link")?.value;
  const inviteUrl = token ? absoluteUrl(href(locale, `/invite/${encodeURIComponent(token)}`)) : null;
  const canEmail = emailConfigured();
  const shareText = inviteUrl ? `Assalamu alaikum. ${academy.name} has invited you to join its team. Open this link to accept: ${inviteUrl}` : "";

  if (!team) {
    return (
      <Page>
        <PageHead kicker="Team" title="Your team" />
        <Empty icon="alert" title="The team list needs the latest database update">Once it is applied, you can invite teachers and helpers here.</Empty>
      </Page>
    );
  }

  return (
    <Page>
      <PageHead kicker="Team" title="Your team"
        intro="Teachers mark student work and answer questions. An accountant or assistant is a helper who sees only the areas you choose, so you can hand over fees or admissions without handing over everything. Only you, the super admin, can add a full administrator." />
      <Flash error={error} notice={notice} />

      {inviteUrl && (
        <section aria-label="New invitation link" className="mt-5 rounded-2xl border border-primary/30 bg-[#e8f4f6] p-5">
          <p className="font-display text-[1.15rem] text-primary-dark">Send this link to your teammate</p>
          <p className="mt-1 text-[0.9rem] text-ink-soft">Email it from here, or copy it and send it yourself by WhatsApp. It works once, for 14 days, and is shown here only now.</p>
          <p className="mt-3 break-all rounded-lg bg-sheet px-3 py-2 text-[0.85rem] font-medium" dir="ltr">{inviteUrl}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {canEmail && (
              <form action={emailInvitation}>
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
                <button className="btn btn-primary inline-flex items-center gap-2" type="submit"><Icon name="mail" className="h-4 w-4" /> Email the link</button>
              </form>
            )}
            <CopyButton text={inviteUrl} label="Copy link" />
            <a className="btn btn-ghost inline-flex items-center gap-2" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" className="h-4 w-4" /> Send on WhatsApp</a>
          </div>
        </section>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="Team members" flush>
            <ul className="divide-y divide-line">
              {team.map((m) => {
                const role = roleOf(m);
                const helper = m.role === "academy_admin" && !!m.scopes && m.scopes.length > 0;
                return (
                  <li key={m.user_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                    <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#dff0f3] font-display text-[1.05rem] text-primary-dark">{initials(m.full_name ?? m.email)}</span>
                    <span className="min-w-0 flex-1 basis-44">
                      <span className="block truncate font-semibold">{m.full_name ?? "Unnamed"}</span>
                      <span className="block truncate text-[0.82rem] text-ink-soft">{m.email ?? "No email"} · Joined {fmtDay(m.joined_at)}</span>
                      {helper && <span className="block text-[0.82rem] text-ink-soft">Can use: {scopeSummary(m.scopes)}</span>}
                    </span>
                    <Pill tone={role.tone}>{role.label}</Pill>
                    {m.role !== "academy_owner" && (m.role === "instructor" || isOwner) && (
                      <form action={removeTeammate}>
                        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="user_id" value={m.user_id} />
                        <button className="btn btn-ghost !px-3 !py-1.5 text-[0.85rem] text-danger" type="submit">Remove</button>
                      </form>
                    )}
                    {m.role === "academy_admin" && isOwner && <ChangeAccess m={m} locale={locale} academyId={academy.id} />}
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel title="Waiting to accept" hint="People you invited or added who have not signed in yet. Email sent means it left our service, not that the inbox exists: if they say it never came, check the spelling and add them again." flush>
            {invites.length === 0 ? <p className="px-5 pb-5 text-[0.9rem] text-ink-soft">No open invitations.</p> : (
              <ul className="divide-y divide-line">
                {invites.map((i) => (
                  <InviteLine key={i.id} i={i} locale={locale} academyId={academy.id} />
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Add someone to your team" hint="Add them now, or create an invitation link and send it yourself.">
            <form action={addTeammate} className="space-y-4">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
              <div>
                <label className="label" htmlFor="invite-email">Their email address</label>
                <input className="field" id="invite-email" name="email" type="email" required maxLength={254} autoComplete="off" placeholder="name@example.com" dir="ltr" />
              </div>
              <div>
                <label className="label" htmlFor="invite-name">Their name (optional)</label>
                <input className="field" id="invite-name" name="name" maxLength={80} autoComplete="off" placeholder="Used to greet them in the email" />
              </div>
              <fieldset className="group/kind space-y-2.5">
                <legend className="label">What they will do</legend>
                <label className="flex items-start gap-2.5 text-[0.9rem]">
                  <input type="radio" name="kind" value="teacher" defaultChecked className={`mt-1 ${TICK}`} />
                  <span><span className="font-medium">Teacher</span><span className="block text-[0.84rem] text-ink-soft">Marks student work and answers questions</span></span>
                </label>
                <label className="flex items-start gap-2.5 text-[0.9rem]">
                  <input type="radio" name="kind" value="accountant" className={`mt-1 ${TICK}`} />
                  <span><span className="font-medium">Accountant</span><span className="block text-[0.84rem] text-ink-soft">Sees only {scopeSummary(HELPER_PRESETS.accountant.scopes).toLowerCase()}: charges, payments, receipts and reports</span></span>
                </label>
                <label className="flex items-start gap-2.5 text-[0.9rem]">
                  <input type="radio" name="kind" value="assistant" className={`mt-1 ${TICK}`} />
                  <span><span className="font-medium">Assistant</span><span className="block text-[0.84rem] text-ink-soft">Sees {scopeSummary(HELPER_PRESETS.assistant.scopes).toLowerCase()}. No fees, no settings</span></span>
                </label>
                <label className="flex items-start gap-2.5 text-[0.9rem]">
                  <input type="radio" name="kind" value="custom" className={`mt-1 ${TICK}`} />
                  <span><span className="font-medium">Custom helper</span><span className="block text-[0.84rem] text-ink-soft">You tick exactly what they may use</span></span>
                </label>
                {isOwner && (
                  <label className="flex items-start gap-2.5 text-[0.9rem]">
                    <input type="radio" name="kind" value="admin" className={`mt-1 ${TICK}`} />
                    <span><span className="font-medium">Full administrator</span><span className="block text-[0.84rem] text-ink-soft">Everything you can do except what only the super admin can</span></span>
                  </label>
                )}
                <div className="hidden rounded-xl border border-line bg-sheet/60 p-4 group-has-[input[value=custom]:checked]/kind:block">
                  <p className="label">What a custom helper may use</p>
                  <ScopeBoxes />
                </div>
              </fieldset>
              <div>
                <label className="label" htmlFor="invite-title">Job title (optional)</label>
                <input className="field" id="invite-title" name="title" maxLength={40} placeholder="Shown next to their name" />
                <p className="mt-1 text-[0.84rem] text-ink-soft">Only used for helpers. An accountant or assistant gets that title if you leave it empty.</p>
              </div>
              <label className="flex items-start gap-2.5 text-[0.9rem]">
                <input type="checkbox" name="send_email" defaultChecked={canEmail} disabled={!canEmail} className={`mt-1 ${TICK}`} />
                <span><span className="font-medium">Send an email</span><span className="block text-[0.84rem] text-ink-soft">{canEmail ? "Tells them they are on the team and what to do next." : "The email service is not set up yet, so nothing can be sent."}</span></span>
              </label>
              <div className="space-y-2.5">
                <button className="btn btn-primary w-full" type="submit">Add them now</button>
                <button className="btn btn-ghost w-full" type="submit" formAction={inviteTeammate}>Create an invitation link instead</button>
              </div>
              <p className="text-[0.84rem] text-ink-soft">Someone who already has an account joins straight away. Anyone else is held a place for 30 days and joins by themselves the first time they sign in with this email address. An invitation link works once and expires in 14 days.</p>
            </form>
          </Panel>
          {billing && (
            <Panel title="Your plan allows">
              <Meter label="Teachers" used={billing.usage.teachers} max={billing.plan.max_teachers} />
              {billing.plan.max_teachers !== null && billing.usage.teachers >= billing.plan.max_teachers && (
                <p className="mt-3 text-[0.85rem] text-gold-deep">You have reached the teacher limit. Choose a bigger plan under Billing to add more.</p>
              )}
            </Panel>
          )}
        </div>
      </div>
    </Page>
  );
}
