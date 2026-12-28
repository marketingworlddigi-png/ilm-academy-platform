import Link from "next/link";
import { Button } from "@/components/ui";
import { isAcademyMode } from "@/lib/site-mode";
import { defaultLocale, href } from "@/lib/i18n/config";

// Shown for any address that does not exist, and for every page the academy site keeps hidden (they answer 404, not a redirect).

export const metadata = { title: "Page not found", robots: { index: false, follow: false } };

export default function NotFound() {
  const academy = isAcademyMode();
  const links: [string, string][] = academy
    ? [["/courses", "Courses"], ["/fees", "Fees"], ["/free-trial", "Free trial class"], ["/faq", "Questions"], ["/contact", "Contact"]]
    : [["/programs", "Course topics"], ["/library", "Library"], ["/faq", "Questions"]];
  return (
    <main className="mx-auto max-w-3xl px-5 py-20 sm:py-28">
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-deep">Error 404</p>
      <h1 className="mt-3 text-4xl text-primary-dark sm:text-5xl">We could not find that page</h1>
      <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">The address may have a typing mistake, or the page may have moved. These are good places to start.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button href={href(defaultLocale, "/")} variant="primary" size="lg">Go to the home page</Button>
        {academy && <Button href={href(defaultLocale, "/free-trial")} variant="gold" size="lg">Book a free trial class</Button>}
      </div>
      <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2">
        {links.map(([p, label]) => (
          <li key={p}><Link className="font-semibold text-primary underline underline-offset-4" href={href(defaultLocale, p)}>{label}</Link></li>
        ))}
      </ul>
    </main>
  );
}
