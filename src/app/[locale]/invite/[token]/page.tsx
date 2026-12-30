import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl, signupUrl } from "@/lib/auth/return-path";
import { Flash, flashFrom } from "@/components/admin/ui";
import { getInvitePreview, inviteProblem, inviteRoleWords } from "@/modules/academy-platform/invite-preview";
import { acceptInvite } from "../../invite-actions";
import { signOut } from "../../actions";

export const dynamic = "force-dynamic";
// The address carries the secret, so it is never sent on to another site and never indexed.
export const metadata: Metadata = { title: "Team invitation", robots: { index: false, follow: false }, referrer: "no-referrer" };

// Opening the link never accepts it by itself: link previews and prefetching would use it up. The person presses the button.
export default async function InvitePage({ params, searchParams }: PageProps<"/[locale]/invite/[token]">) {
  const { locale, token } = await params;
  if (!isLocale(locale)) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const { supabase, user } = await getSessionUser();
  const valid = /^[0-9a-f]{64}$/.test(token);
  const here = href(locale, `/invite/${token}`);
  // What the link is for. Null when it cannot be read (the database update is not in yet): the page then uses general wording.
  const preview = valid ? await getInvitePreview(supabase, token) : null;
  const usable = valid && (preview === null || preview.state === "ok");
  const role = inviteRoleWords(preview?.kind ?? null, preview?.title);
  const academy = preview?.academy ?? null;

  return (
    <main className="mx-auto grid min-h-[70vh] max-w-xl place-items-center px-5 py-12">
      <div className="w-full rounded-2xl border border-line bg-sheet p-7 shadow-[0_1px_0_rgba(8,50,63,0.04)] sm:p-9">
        <p className="text-[0.74rem] font-bold uppercase tracking-[0.16em] text-gold-deep">Team invitation</p>
        {usable ? (
          <>
            <h1 className="mt-2 font-display text-[2rem] leading-tight text-primary-dark">
              {academy ? `${academy} has invited you to join their team` : "You have been invited to join an academy\u2019s team"}
            </h1>
            <p className="mt-3 text-[1.05rem] leading-relaxed text-ink-soft">
              {academy ? <>You are invited as <strong className="text-ink">{role}</strong>.</> : <>The academy that sent this link has asked you to join as <strong className="text-ink">{role}</strong>.</>}
            </p>
          </>
        ) : (
          <h1 className="mt-2 font-display text-[2rem] leading-tight text-primary-dark">This invitation cannot be used</h1>
        )}
        {usable || !preview ? <Flash error={error} notice={notice} /> : null}
        {!usable ? (
          <>
            <p className="mt-4 text-[1.02rem] leading-relaxed text-ink-soft">{inviteProblem(valid ? preview?.state ?? "unknown" : "unknown")}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              {preview?.state === "used" && !user ? <Link className="btn btn-primary" href={loginUrl(locale)}>Sign in</Link> : null}
              <Link className="btn btn-ghost" href={href(locale)}>Back to the home page</Link>
            </div>
          </>
        ) : !user ? (
          <>
            <p className="mt-5 text-[0.95rem] leading-relaxed text-ink-soft">
              To accept, you need an account. Choose the one that fits you. Either way you come straight back to this page to accept.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col rounded-xl border border-line bg-paper p-5">
                <p className="font-display text-xl text-primary-dark">I have an account</p>
                <p className="mt-1 flex-1 text-[0.92rem] leading-relaxed text-ink-soft">Sign in with the email and password you already use.</p>
                <Link className="btn btn-primary mt-4 w-full" href={loginUrl(locale, here)}>Sign in</Link>
              </div>
              <div className="flex flex-col rounded-xl border border-line bg-paper p-5">
                <p className="font-display text-xl text-primary-dark">I am new here</p>
                <p className="mt-1 flex-1 text-[0.92rem] leading-relaxed text-ink-soft">Your name, an email and a password. We email you a link to confirm it.</p>
                <Link className="btn btn-ghost mt-4 w-full" href={signupUrl(locale, here)}>Create my account</Link>
              </div>
            </div>
            <p className="mt-5 border-t border-line pt-4 text-[0.88rem] leading-relaxed text-ink-soft">
              The invitation belongs to whoever opens this link, so do not forward it. If you did not expect it, you can close this page.
            </p>
          </>
        ) : (
          <>
            <p className="mt-5 text-[0.95rem] leading-relaxed text-ink-soft">
              You are signed in as <strong className="text-ink">{user.email}</strong>. Accepting adds this account to the team{academy ? <> of {academy}</> : null}.
            </p>
            <form action={acceptInvite} className="mt-5">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="token" value={token} />
              <button className="btn btn-primary" type="submit">Accept invitation</button>
            </form>
            <form action={signOut} className="mt-4 border-t border-line pt-4 text-[0.9rem] text-ink-soft">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="next" value={here} />
              Not the right account?{" "}
              <button type="submit" className="font-semibold text-brand underline">Sign out and use another</button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
