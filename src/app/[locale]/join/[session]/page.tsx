import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { intlTag } from "@/lib/i18n/format";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { areasFor, loadRoles } from "@/lib/auth/areas";
import { STUDENT_OPENS_BEFORE_MIN } from "@/lib/class-window";
import { Button, Card } from "@/components/ui";
import { LocalWhen } from "@/components/local-when";
import { joinClass } from "@/modules/academy-platform/class-join";
import { currentTime } from "@/modules/academy-platform/format";

// Every Join and Start button, and the link in the reminder email, points here first. The page checks who is asking and when, then sends
// the person on to the meeting link it reads fresh from the batch, so an old copy of the link can never be used by mistake.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Join class", robots: { index: false, follow: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function JoinClassPage({ params }: PageProps<"/[locale]/join/[session]">) {
  const { locale, session } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(locale, href(locale, `/join/${session}`)));

  const r = UUID.test(session) ? await joinClass(session, currentTime()) : null;
  if (r?.state === "open" && r.link) redirect(r.link);

  const tag = intlTag(locale);
  const area = areasFor(await loadRoles(supabase, user.id), locale)[0];
  const back = r?.host ? href(locale, "/my-classes") : href(locale, "/learn/classes");
  const lost = !r || r.state === "not_found";

  let title = "We could not find that class";
  let body: React.ReactNode = "Check that you are signed in with the account the academy added. If you are, ask the academy to check your place in the class.";
  if (r) {
    switch (r.state) {
      case "early":
        title = "This class has not opened yet";
        body = (
          <>
            {r.title ? <><bdi>{r.title}</bdi> starts </> : "The class starts "}
            {r.starts_at ? <LocalWhen iso={r.starts_at} tag={tag} /> : "soon"}. The link opens {STUDENT_OPENS_BEFORE_MIN} minutes before, so come back then and press the button again.
          </>
        );
        break;
      case "ended":
        title = "This class has ended";
        body = "The lesson time has passed, so there is nothing to join now. Your next class is on the My classes page.";
        break;
      case "cancelled":
        title = "This class was cancelled";
        body = "The academy cancelled this lesson. Your next class is on the My classes page.";
        break;
      case "no_link":
        title = "There is no class link yet";
        body = r.host
          ? "No meeting link is set for this class. Ask the academy to add one, then press the button again."
          : "The teacher has not added the meeting link yet. Please try again in a few minutes, or ask the academy.";
        break;
      case "open":
        // An open class without a usable link reads the same as no link.
        title = "There is no class link yet";
        body = "No meeting link is set for this class. Ask the academy to add one, then press the button again.";
        break;
      default:
        break;
    }
  }

  return (
    <main>
      <div className="mx-auto max-w-xl px-5 py-14 sm:py-20">
        <Card className="px-6 py-10 text-center sm:px-10">
          {r?.batch ? <p className="text-xs font-bold uppercase tracking-widest text-ink-soft"><bdi>{r.batch}</bdi></p> : null}
          <h1 className="mt-2 text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
          <p className="mx-auto mt-3 max-w-md text-ink-soft">{body}</p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {r?.state === "early" ? <Button href={href(locale, `/join/${session}`)}>Check again</Button> : null}
            <Button href={back} variant={r?.state === "early" ? "ghost" : "primary"}>Back to my classes</Button>
            {lost && area ? <Button href={area.href} variant="ghost">{area.label}</Button> : null}
          </div>
        </Card>
      </div>
    </main>
  );
}
