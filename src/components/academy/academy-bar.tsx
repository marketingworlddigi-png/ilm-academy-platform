import Link from "next/link";
import { href, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { HeaderAuth } from "@/components/header-auth";
import { initials } from "@/modules/academy-platform/format";
import type { StudentBrand } from "@/modules/academy-platform/student-brand";

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * The top of a student's course and lesson pages when the academy has turned the platform's brand off: the academy's own logo and
 * name, a link back to its page, and the sign-in links. It also hides the platform's header and footer (the layout marks them with
 * data-platform-chrome). An academy that still shows the platform's brand gets nothing here and the pages look as they always did.
 */
export function AcademyBar({ brand, locale }: { brand: StudentBrand | null; locale: Locale }) {
  if (!brand || brand.show_brand) return null;
  const t = getT(locale);
  const colour = HEX.test(brand.brand_color ?? "") ? brand.brand_color! : "#0e5a43";
  const logo = brand.logo_url && /^https?:\/\//i.test(brand.logo_url) ? brand.logo_url : null;
  const labels = { myLearning: t("My learning"), signOut: t("Sign out"), signIn: t("Student Login"), start: t("Create free account") };
  return (
    <>
      <style>{"[data-platform-chrome]{display:none !important}"}</style>
      <div className="border-b border-line bg-surface" style={{ borderTop: `4px solid ${colour}` }}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
          <Link href={href(locale, `/a/${brand.slug}`)} className="flex min-w-0 items-center gap-3" aria-label={brand.name}>
            {logo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={logo} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
              : <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sm font-bold text-white" style={{ background: colour }}>{initials(brand.name)}</span>}
            <span className="min-w-0 truncate font-display text-xl leading-none text-ink">{brand.name}</span>
          </Link>
          <div className="flex items-center gap-2">
            <HeaderAuth locale={locale} labels={labels} accountHref={href(locale, "/learn")} loginHref={href(locale, "/login")} signupHref={href(locale, "/signup")} />
          </div>
        </div>
      </div>
    </>
  );
}
