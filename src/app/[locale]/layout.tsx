import type { Metadata, Viewport } from "next";
import { Amiri, Instrument_Sans, Instrument_Serif, Noto_Naskh_Arabic, Noto_Sans_Arabic } from "next/font/google";
import { notFound } from "next/navigation";
import { dirOf, htmlLangOf, isLocale, locales, type Locale } from "@/lib/i18n/config";
import { robotsForLocale } from "@/lib/seo";
import { siteUrl } from "@/lib/site";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AcademyHeader } from "@/components/academy-site/header";
import { AcademyFooter } from "@/components/academy-site/footer";
import { isAcademyMode } from "@/lib/site-mode";
import { OG_IMAGE } from "@/content/academy/brand";
import { ChromeGate } from "@/components/dash/chrome-gate";
import { JsonLd } from "@/components/json-ld";
import { organizationLd, SITE_DESCRIPTION, SITE_NAME, websiteLd } from "@/lib/schema";
import "../globals.css";

const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans-body", display: "swap" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-serif-display", display: "swap" });
// Urdu: a clean, even-weight sans (as on modern Urdu portals) in place of Nastaliq; it carries the Urdu-specific letters and Latin digits.
const urdu = Noto_Sans_Arabic({ subsets: ["arabic"], variable: "--font-urdu", display: "swap", preload: false });
// Arabic body text: Noto Naskh Arabic is the common, highly legible Naskh for interfaces; Amiri (classical Naskh) is kept for headings and book titles.
const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], variable: "--font-naskh", display: "swap", preload: false });
const amiri = Amiri({ subsets: ["arabic", "latin"], weight: ["400", "700"], variable: "--font-amiri", display: "swap", preload: false });

export const generateStaticParams = () => locales.map((locale) => ({ locale }));

const OG_LOCALE: Record<Locale, string> = { "en-pk": "en_PK", "ur-pk": "ur_PK", ar: "ar_AR" };
// The academy speaks English to the West; its English pages say so (en_US), not en_PK.
const ogLocale = (l: Locale) => (isAcademyMode() && l === "en-pk" ? "en_US" : OG_LOCALE[l]);

export const viewport: Viewport = { themeColor: "#08323f", colorScheme: "light" };

// metadataBase makes every relative URL in page metadata (canonicals, Open Graph images) resolve to the real domain.
// Robots is per language: pages not yet translated are noindex,follow. Pages may override (e.g. not-found).
// Open Graph and Twitter defaults give every page a share card; pages that set their own openGraph (books) replace these.
export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  return {
    metadataBase: new URL(siteUrl()),
    title: {
      default: isAcademyMode() ? `${SITE_NAME}: Online Quran Classes for Kids and Adults` : `${SITE_NAME}: Islamic courses online, from the Qur'an to the Darse Nizami`,
      template: `%s | ${SITE_NAME}`,
    },
    description: SITE_DESCRIPTION,
    applicationName: SITE_NAME,
    manifest: "/manifest.webmanifest",
    openGraph: {
      type: "website", siteName: SITE_NAME, locale: isLocale(locale) ? ogLocale(locale) : "en_PK",
      images: [{ url: isAcademyMode() ? OG_IMAGE : "/og-default.png", width: 1200, height: 630, alt: isAcademyMode() ? `${SITE_NAME}: online Quran and Islamic studies classes` : `${SITE_NAME}: Islamic courses online` }],
    },
    twitter: { card: "summary_large_image", images: [isAcademyMode() ? OG_IMAGE : "/og-default.png"] },
    verification: {
      ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } : {}),
      ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } } : {}),
    },
    formatDetection: { telephone: false, email: false, address: false },
    ...(isLocale(locale) ? { robots: robotsForLocale(locale) } : {}),
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const academy = isAcademyMode();
  return (
    <html lang={htmlLangOf(locale)} dir={dirOf(locale)} className={`${sans.variable} ${serif.variable} ${urdu.variable} ${naskh.variable} ${amiri.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
        {/* display: contents keeps the pinned header working; a white-labelled academy's pages hide these two wrappers (see AcademyBar). */}
        {academy && (
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-primary-dark focus:px-4 focus:py-2 focus:font-semibold focus:text-white">Skip to the content</a>
        )}
        <div data-platform-chrome="" className="contents"><ChromeGate>{academy ? <AcademyHeader /> : <SiteHeader locale={locale} />}</ChromeGate></div>
        <div id="main" className="flex-1">{children}</div>
        <div data-platform-chrome="" className="contents"><ChromeGate>{academy ? <AcademyFooter /> : <SiteFooter locale={locale} />}</ChromeGate></div>
        <JsonLd data={organizationLd()} />
        <JsonLd data={websiteLd(locale)} />
      </body>
    </html>
  );
}
