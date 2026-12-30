import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { defaultLocale, href, isLocale, routePath, type Locale } from "@/lib/i18n/config";

// Plain helpers shared by the admin server actions ("use server" files may only export async functions).

export const localeOf = (fd: FormData): Locale => {
  const v = String(fd.get("locale") ?? "");
  return isLocale(v) ? v : defaultLocale;
};

/** Redirects back to a page with a message in the query string (read by Flash). "welcome" is the one-time congratulations after registering an academy. */
export const finish = (l: Locale, path: string, kind: "error" | "notice" | "welcome", msg: string): never => {
  revalidatePath(routePath(l, path));
  return redirect(`${href(l, path)}?${kind}=${encodeURIComponent(msg)}`);
};

/** Redirects back to a page with no message at all, for the case where the page itself now shows what happened. */
export const returnTo = (l: Locale, path: string): never => {
  revalidatePath(routePath(l, path));
  return redirect(href(l, path));
};

export const raw = (fd: FormData) => Object.fromEntries(fd);

/** Where a form wants to land afterwards: only a plain /admin path is accepted, anything else falls back. */
export const backTo = (fd: FormData, fallback: string): string => {
  const v = String(fd.get("back") ?? "");
  return /^\/admin(\/[a-z0-9-]+)*$/.test(v) ? v : fallback;
};
