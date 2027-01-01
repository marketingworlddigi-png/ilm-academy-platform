import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { absoluteUrl } from "@/lib/site";
import { isAcademyMode } from "@/lib/site-mode";
import { CopyButton } from "@/components/dash/copy-button";
import { Icon } from "@/components/dash/icons";
import { Page, PageHead, Panel } from "@/components/dash/ui";
import { academyUrl, getCourseStats, isHouseAcademy, requireAcademy } from "@/modules/academy-platform/data";
import { houseSharePaths, showsOnWebsite } from "@/modules/academy-platform/site-courses";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Share your page", robots: { index: false, follow: false } };

function LinkRow({ label, url }: { label: string; url: string }) {
  return (
    <div>
      <p className="text-[0.84rem] font-semibold text-ink-soft">{label}</p>
      <p className="mt-1 break-all rounded-lg bg-paper-2 px-3 py-2 text-[0.88rem] font-medium" dir="ltr">{url}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <CopyButton text={url} label="Copy link" />
        <a className="btn btn-ghost inline-flex items-center gap-2" href={url} target="_blank" rel="noopener noreferrer"><Icon name="external" className="h-4 w-4" /> Open</a>
      </div>
    </div>
  );
}

export default async function SharePage({ params }: PageProps<"/[locale]/academy/[slug]/share">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireAcademy(locale, slug);
  const page = academyUrl(academy.slug, locale);
  // The owner's own academy on the academy website is the website itself: its links are the home page, the enroll page and /courses/{slug}.
  const own = houseSharePaths(locale, isHouseAcademy(academy.slug));
  const apply = absoluteUrl(own ? own.apply : href(locale, `/apply/${academy.slug}`));
  // The website's course pages exist whether or not the dashboard course is published, so for the owner every website course is listed.
  const courses = migrated ? ((await getCourseStats(academy.id)) ?? []).filter((c) => (own ? showsOnWebsite(c.slug, c.status === "published") : c.status === "published")) : [];
  const accent = academy.brand_color ?? "#0c6a7a";

  const en = `Assalamu alaikum! Admissions are open at ${academy.name}. See our courses and apply online: ${page}`;
  const ur = `السلام علیکم! ${academy.name} میں داخلے جاری ہیں۔ ہمارے کورسز دیکھیں اور آن لائن درخواست دیں: ${page}`;
  const snippet = `<a href="${page}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:${accent};color:#ffffff;font:600 16px/1 system-ui,sans-serif;text-decoration:none">Join ${academy.name.replace(/[<>&"]/g, "")}</a>`;
  const enc = encodeURIComponent;
  // On the academy website the Urdu invite stays out of sight with the other languages; the platform keeps it.
  const showUrdu = !isAcademyMode();

  const channels: [string, string][] = [
    ["WhatsApp", `https://wa.me/?text=${enc(en)}`],
    ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${enc(page)}`],
    ["Telegram", `https://t.me/share/url?url=${enc(page)}&text=${enc(`Admissions are open at ${academy.name}`)}`],
    ["Email", `mailto:?subject=${enc(`Admissions open at ${academy.name}`)}&body=${enc(en)}`],
  ];

  return (
    <Page>
      <PageHead kicker="Share your page" title="Bring students to your academy"
        intro="Your academy has its own page. Put the link wherever your students are: WhatsApp groups, Facebook, your website or a printed poster." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="Your links">
            <div className="space-y-5">
              <LinkRow label="Your academy page: courses, about, how to join" url={page} />
              <LinkRow label={own ? "Enroll page: where a student asks to join" : "Application form: for students who want to join by admission"} url={apply} />
            </div>
          </Panel>

          <Panel title="A message you can send" hint="Ready to paste into WhatsApp or Facebook.">
            <div className="space-y-5">
              <div>
                <p className="text-[0.84rem] font-semibold text-ink-soft">English</p>
                <p className="mt-1 rounded-lg bg-paper-2 p-3 text-[0.92rem] leading-relaxed">{en}</p>
                <div className="mt-2"><CopyButton text={en} label="Copy message" /></div>
              </div>
              {showUrdu && <div>
                <p className="text-[0.84rem] font-semibold text-ink-soft">اردو</p>
                <p className="urdu mt-1 rounded-lg bg-paper-2 p-3 text-[1.05rem] leading-loose" dir="rtl" lang="ur">{ur}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <CopyButton text={ur} label="Copy message" />
                  <a className="btn btn-ghost inline-flex items-center gap-2" href={`https://wa.me/?text=${enc(ur)}`} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" className="h-4 w-4" /> Send in WhatsApp</a>
                </div>
              </div>}
            </div>
          </Panel>

          <Panel title="Add a button to your own website" hint="Paste this where you want the button to appear. It uses your main colour.">
            <textarea readOnly rows={4} className="field font-mono text-[0.84rem]" dir="ltr" value={snippet} aria-label="Button code" />
            <div className="mt-2"><CopyButton text={snippet} label="Copy code" /></div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Make a poster" hint={showUrdu ? "An admissions poster in English, Urdu or Arabic, ready for WhatsApp, Instagram or printing." : "An admissions poster, ready for WhatsApp, Instagram or printing."}>
            <Link className="btn btn-primary" href={href(locale, `/academy/${academy.slug}/share/poster`)}>Open the poster maker</Link>
          </Panel>

          <Panel title="Share on">
            <ul className="grid gap-2">
              {channels.map(([label, url]) => (
                <li key={label}>
                  <a className="flex items-center justify-between rounded-lg border border-line px-4 py-3 text-[0.94rem] font-semibold transition-colors hover:border-primary/50 hover:bg-paper-2" href={url} target="_blank" rel="noopener noreferrer">
                    {label}<Icon name="external" className="h-4 w-4 text-muted" />
                  </a>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Links for each course" hint="Send a student straight to the course you want them to join.">
            {courses.length === 0 ? <p className="text-[0.9rem] text-ink-soft">Publish a course and its link appears here. <Link className="font-semibold text-primary underline" href={href(locale, `/academy/${academy.slug}/courses`)}>Go to courses</Link></p> : (
              <ul className="divide-y divide-line">
                {courses.map((c) => {
                  const url = own ? absoluteUrl(href(locale, `/courses/${c.slug}`))
                    : c.enrollment_mode === "admission" ? absoluteUrl(href(locale, `/apply/${academy.slug}?course=${c.slug}`)) : absoluteUrl(href(locale, `/courses/${academy.slug}/${c.slug}`));
                  return (
                    <li key={c.course_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <span className="min-w-0 flex-1 basis-40 truncate text-[0.92rem] font-medium">{c.title}</span>
                      <CopyButton text={url} label="Copy" className="!px-3 !py-1.5 text-[0.85rem]" />
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </Page>
  );
}
