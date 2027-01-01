import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { signOut } from "@/app/[locale]/actions";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { isAcademyMode } from "@/lib/site-mode";
import { Icon, type IconName } from "@/components/dash/icons";
import { Pill } from "@/components/dash/ui";
import { getPlatformHouse, getPlatformOverview } from "@/modules/academy-platform/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Choose a dashboard | Admin", robots: { index: false, follow: false } };

const ghostBtn = "inline-flex items-center gap-2 rounded-xl px-3 py-2 text-[0.9rem] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white";

/**
 * The first screen after the owner opens /admin: two doors. One goes to the owner's own academy dashboard, the other to the main
 * dashboard that holds everything else (partner academies, billing, course review, library, student payments). It has its own slim
 * frame because the dashboards' side menus belong to the doors, not to this page. Every page behind a door links back here.
 */
export default async function AdminChooser({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase, user } = await requireSuperAdmin(locale);
  const p = (path: string) => href(locale, path);

  const [house, overview, coursesToReview] = await Promise.all([
    getPlatformHouse(), getPlatformOverview(),
    supabase.from("courses").select("*", { count: "exact", head: true }).in("review_status", ["submitted", "under_review"]).is("deleted_at", null).then((r) => r.count ?? 0),
  ]);
  // Without an academy of their own there is nothing to choose between, so go straight to the main dashboard.
  if (!house) redirect(p("/admin/overview"));

  const waiting = (overview?.academies.pending ?? 0) + (overview?.billing.awaiting_review ?? 0) + coursesToReview;
  const academyFigures: { label: string; value: number; to: string; icon: IconName; alert?: boolean }[] = [
    { label: "Students", value: house.students, to: "/students", icon: "users" },
    { label: "Teachers", value: house.teachers, to: "/teachers", icon: "teacher" },
    { label: "Live courses", value: house.courses_published, to: "/courses", icon: "book" },
    { label: "New requests", value: house.requests_new, to: "/enquiries", icon: "inbox", alert: house.requests_new > 0 },
  ];
  const mainLinks: { label: string; to: string; icon: IconName; count?: number }[] = [
    { label: "Partner academies", to: "/admin/academies", icon: "building", count: overview?.academies.pending },
    { label: "Academy billing", to: "/admin/academy-billing", icon: "wallet", count: overview?.billing.awaiting_review },
    { label: "Fees, all academies", to: "/admin/fees", icon: "chart" },
    { label: "Course review", to: "/admin/courses", icon: "book", count: coursesToReview },
    { label: "Library and resources", to: "/admin/resources", icon: "folder" },
    { label: "Student payments", to: "/admin/payments", icon: "card" },
  ];

  return (
    <div className="min-h-screen bg-surface text-ink">
      <header className="bg-primary-dark text-white">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3.5 sm:px-6 lg:px-9">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold font-display text-lg text-ink ring-1 ring-white/20">{isAcademyMode() ? "AH" : "IA"}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-display text-[1.15rem] leading-tight">{isAcademyMode() ? "Al Hikma Main" : "Ilm Academy"}</span>
            <span className="block truncate text-[0.84rem] font-semibold uppercase tracking-[0.14em] text-gold">Owner area</span>
          </span>
          <Link href={p("/")} className={ghostBtn}><Icon name="external" className="h-[1.1rem] w-[1.1rem]" /><span className="max-sm:sr-only">View the website</span></Link>
          <form action={signOut}>
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className={ghostBtn}><Icon name="logout" className="h-[1.1rem] w-[1.1rem]" /><span className="max-sm:sr-only">Sign out</span></button>
          </form>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-9 lg:py-12">
        <p className="text-[0.84rem] font-bold uppercase tracking-[0.16em] text-gold-deep">Welcome back</p>
        <h1 className="mt-1 font-display text-[1.9rem] leading-[1.1] text-primary-dark sm:text-[2.4rem]">Where do you want to work?</h1>
        <p className="mt-2 max-w-2xl text-[0.95rem] leading-relaxed text-ink-soft">
          Pick one. Inside either dashboard, <span className="font-semibold text-ink">Switch dashboard</span> in the side menu brings you back to this screen.
        </p>

        <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          {/* Door one: the owner's own academy, drawn dark so it reads as the home of the website. */}
          <section aria-labelledby="door-academy" className="flex flex-col rounded-3xl bg-primary-dark p-6 text-white shadow-[0_18px_40px_-24px_rgba(8,50,63,0.7)] sm:p-8">
            <p className="text-[0.84rem] font-bold uppercase tracking-[0.16em] text-gold">Your academy</p>
            <h2 id="door-academy" className="mt-1 font-display text-[1.7rem] leading-tight sm:text-[2rem]">{house.name}</h2>
            <p className="mt-2 max-w-md text-[0.95rem] leading-relaxed text-white/75">
              Students, classes, fees, requests, courses and the pages of your public website.
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {academyFigures.map((f) => (
                <Link key={f.label} href={p(`/academy/${house.slug}${f.to}`)}
                  className={`rounded-2xl border p-3.5 transition-colors hover:bg-white/10 ${f.alert ? "border-gold/60 bg-gold/10" : "border-white/15 bg-white/[0.05]"}`}>
                  <dt className="flex items-center gap-1.5 text-[0.84rem] font-semibold text-white/70"><Icon name={f.icon} className="h-4 w-4 text-gold" /> {f.label}</dt>
                  <dd className="mt-1.5 font-display text-[1.9rem] leading-none">{f.value.toLocaleString("en-PK")}</dd>
                </Link>
              ))}
            </dl>
            <div className="mt-auto pt-7">
              <Link href={p(`/academy/${house.slug}`)} className="btn w-full justify-center bg-gold text-ink hover:brightness-95 sm:w-auto">
                Open the academy dashboard <Icon name="arrow" className="h-4 w-4" />
              </Link>
            </div>
          </section>

          {/* Door two: the business around it, drawn light with a plain list of what sits inside. */}
          <section aria-labelledby="door-main" className="flex flex-col rounded-3xl border border-line bg-sheet p-6 sm:p-8">
            <p className="text-[0.84rem] font-bold uppercase tracking-[0.16em] text-gold-deep">Everything else</p>
            <h2 id="door-main" className="mt-1 font-display text-[1.7rem] leading-tight text-primary-dark sm:text-[2rem]">Main dashboard</h2>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-soft">
              The business around your academy: partner academies, their plans and billing, course review, the library and student payments.
            </p>
            <ul className="mt-5 divide-y divide-line rounded-2xl border border-line bg-paper-2/60">
              {mainLinks.map((l) => (
                <li key={l.label}>
                  <Link href={p(l.to)} className="flex items-center gap-3 px-4 py-3 text-[0.92rem] font-medium transition-colors hover:bg-paper-2">
                    <Icon name={l.icon} className="h-[1.1rem] w-[1.1rem] shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate">{l.label}</span>
                    {l.count ? <Pill tone="gold">{l.count}</Pill> : null}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[0.85rem] text-ink-soft">
              {waiting === 0 ? "Nothing is waiting for you." : `${waiting} ${waiting === 1 ? "thing needs" : "things need"} you.`}
            </p>
            <div className="mt-auto pt-6">
              <Link href={p("/admin/overview")} className="btn btn-primary w-full justify-center sm:w-auto">
                Open the main dashboard <Icon name="arrow" className="h-4 w-4" />
              </Link>
            </div>
          </section>
        </div>

        <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.84rem] text-ink-soft"><span className="truncate">Signed in as {user.email}</span><Link href={p("/admin/security")} className="font-semibold text-brand underline">Sign-in security</Link></p>
      </main>
    </div>
  );
}
