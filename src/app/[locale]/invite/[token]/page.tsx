import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl, signupUrl } from "@/lib/auth/return-path";
import { Flash, flashFrom } from "@/components/admin/ui";
import { acceptInvite } from "../../invite-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team invitation", robots: { index: false, follow: false } };

// Opening the link never accepts it by itself: link previews and prefetching would use it up. The person presses the button.
export default async function InvitePage({ params, searchParams }: PageProps<"/[locale]/invite/[token]">) {
  const { locale, token } = await params;
  if (!isLocale(locale)) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const { user } = await getSessionUser();
  const valid = /^[0-9a-f]{64}$/.test(token);
  const here = href(locale, `/invite/${token}`);

  return (
    <main className="mx-auto grid min-h-[70vh] max-w-lg place-items-center px-5 py-12">
      <div className="w-full rounded-2xl border border-line bg-sheet p-7 shadow-[0_1px_0_rgba(8,50,63,0.04)]">
        <p className="text-[0.74rem] font-bold uppercase tracking-[0.16em] text-gold-deep">Team invitation</p>
        <h1 className="mt-1 font-display text-[1.9rem] leading-tight text-primary-dark">Join an academy&rsquo;s team</h1>
        <Flash error={error} notice={notice} />
        {!valid ? (
          <p className="mt-4 text-[0.95rem] text-ink-soft">This invitation link is not valid. Ask the academy to send you a new one.</p>
        ) : !user ? (
          <>
            <p className="mt-3 text-[0.95rem] text-ink-soft">Sign in, or create a free account, then come back to this page to accept. Use any email address you like. The invitation belongs to whoever holds the link.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link className="btn btn-primary" href={loginUrl(locale, here)}>Sign in</Link>
              <Link className="btn btn-ghost" href={signupUrl(locale, here)}>Create a free account</Link>
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 text-[0.95rem] text-ink-soft">You are signed in as <strong className="text-ink">{user.email}</strong>. Accepting adds you to the academy&rsquo;s team with the role you were invited for.</p>
            <form action={acceptInvite} className="mt-5">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="token" value={token} />
              <button className="btn btn-primary" type="submit">Accept invitation</button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
