import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { fmtDate } from "@/lib/i18n/format";
import { requireUser } from "@/lib/auth/session";
import { Badge, Card, EmptyState } from "@/components/ui";
import { ReferralShare } from "@/components/referral-share";
import { getMyAcademies } from "@/modules/academy-platform/student";
import { getMyCredits, getMyReferralCode, getMyReferrals, getReferralProgram, referralLink, type MyCredit, type MyReferral } from "@/modules/academy-platform/referrals";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/learn/referrals">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("Refer a family"), robots: { index: false, follow: false } };
}

const TZ = "Asia/Karachi";

const REFERRAL_TONE: Record<MyReferral["status"], "gold" | "green" | "neutral"> = { waiting: "gold", rewarded: "green", closed: "neutral" };
const CREDIT_TONE: Record<MyCredit["state"], "green" | "neutral" | "gold"> = { available: "green", used: "neutral", expired: "gold" };

export default async function ReferralsPage({ params }: PageProps<"/[locale]/learn/referrals">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { user } = await requireUser(locale);
  const day = (iso: string) => fmtDate(locale, iso, "short", TZ);
  const site = process.env.NEXT_PUBLIC_SITE_URL;

  const academies = await getMyAcademies(user.id);
  // Only an academy whose owner has switched referrals on shows a code. The database refuses a code otherwise, so it is not asked for.
  const open = (await Promise.all(academies.map(async (a) => {
    const program = await getReferralProgram(a.id);
    if (!program?.enabled) return [];
    const [code, referrals, credits] = await Promise.all([getMyReferralCode(a.id), getMyReferrals(a.id), getMyCredits(a.id)]);
    return code ? [{ a, program, code, referrals: referrals ?? [], credits: credits ?? [] }] : [];
  }))).flat();
  const several = open.length > 1;

  const referralLabel: Record<MyReferral["status"], string> = { waiting: t("Waiting for a first payment"), rewarded: t("Credit given"), closed: t("Closed") };
  const creditState: Record<MyCredit["state"], string> = { available: t("Ready to use"), used: t("Used"), expired: t("Expired") };

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Learn")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{t("Refer a family")}</h1>
          <p className="mt-2 max-w-2xl text-white/75">{t("Tell a family you know about the academy. When they start and pay their first fee, you both get a credit.")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-10 px-5 py-8 sm:py-10">
        <p className="text-sm"><Link className="text-ink-soft underline" href={href(locale, "/learn")}>{t("My learning")}</Link></p>

        {open.length === 0 ? (
          <EmptyState title={t("Referrals are not open yet")}>{t("When your academy switches referrals on, your personal code appears here.")}</EmptyState>
        ) : open.map(({ a, program, code, referrals, credits }) => {
          const link = referralLink(site, href(locale, "/free-trial"), code);
          return (
            <section key={a.id} aria-labelledby={`r-${a.id}`} className="space-y-5">
              {several ? <h2 id={`r-${a.id}`} className="text-xl font-bold"><bdi>{a.name}</bdi></h2> : <h2 id={`r-${a.id}`} className="sr-only"><bdi>{a.name}</bdi></h2>}

              <Card className="p-5 sm:p-6">
                <h3 className="text-sm font-bold uppercase tracking-wider text-primary">{t("Your code")}</h3>
                <p dir="ltr" className="mt-2 select-all text-3xl font-bold tracking-[0.2em] sm:text-4xl">{code}</p>
                <h3 className="mt-5 text-sm font-bold uppercase tracking-wider text-primary">{t("Your link")}</h3>
                <p dir="ltr" className="mt-2 select-all break-all rounded-lg bg-paper-2 px-3 py-2 text-sm">{link}</p>
                <ReferralShare
                  link={link}
                  message={t("I study with {academy}. You can ask for a free trial class here:", { academy: a.name })}
                  labels={{ whatsapp: t("Share on WhatsApp"), email: t("Send by email"), copy: t("Copy link"), copied: t("Link copied"), subject: t("A free trial class you may like") }}
                />
                <p className="mt-3 text-sm text-ink-soft">{t("Share the link, or give the code to the family. They can type it in the box on the free trial form.")}</p>
              </Card>

              <Card className="p-5 sm:p-6">
                <h3 className="text-sm font-bold uppercase tracking-wider text-primary">{t("How it works")}</h3>
                <ol className="mt-3 list-decimal space-y-2 ps-5 text-[0.95rem]">
                  <li>{t("Give your code or link to a family that has not studied with us.")}</li>
                  <li>{t("They ask for a free trial and enter your code.")}</li>
                  <li>{t("When their first fee is paid and approved, you both get {percent}% off one month of fees.", { percent: program.percent })}</li>
                </ol>
                <p className="mt-3 text-sm text-ink-soft">{t("A credit lasts 12 months. It comes off one fee that has no discount and no payment sent yet.")}</p>
              </Card>

              <div>
                <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-ink-soft">{t("Your credits")}</h3>
                {credits.length === 0 ? <p className="text-sm text-ink-soft">{t("No credits yet. One appears here when a family you told us about pays their first fee.")}</p> : (
                  <Card className="overflow-hidden">
                    <ul className="divide-y divide-line">
                      {credits.map((c) => (
                        <li key={c.credit_id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4 text-[0.92rem]">
                          <div className="min-w-0">
                            <p className="font-semibold">{t("{percent}% off one month of fees", { percent: c.percent })}</p>
                            <p className="text-sm text-ink-soft">
                              {c.role === "referrer" ? t("Thank you for telling a family about us") : t("Welcome credit for joining through a referral")}
                              {" "}&middot;{" "}
                              {c.state === "used" && c.used_title ? <>{t("Used on")} <bdi>{c.used_title}</bdi></> : t("Use before {date}", { date: day(c.expires_at) })}
                            </p>
                          </div>
                          <Badge tone={CREDIT_TONE[c.state]}>{creditState[c.state]}</Badge>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
                {credits.some((c) => c.state === "available") && (
                  <p className="mt-3 text-sm"><Link className="font-semibold text-primary underline" href={href(locale, "/learn/fees")}>{t("Use a credit on My fees")}</Link></p>
                )}
              </div>

              <div>
                <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-ink-soft">{t("Families you told us about")}</h3>
                {referrals.length === 0 ? <p className="text-sm text-ink-soft">{t("None yet. We only show when a request was made and how far it got, never a name.")}</p> : (
                  <Card className="overflow-hidden">
                    <ul className="divide-y divide-line">
                      {referrals.map((r, i) => (
                        <li key={`${r.created_at}-${i}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4 text-[0.92rem]">
                          <p>{t("Request made {date}", { date: day(r.created_at) })}</p>
                          <Badge tone={REFERRAL_TONE[r.status]}>{referralLabel[r.status]}</Badge>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
