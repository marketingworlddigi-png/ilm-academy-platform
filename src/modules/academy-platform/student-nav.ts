import type { NavItem } from "@/components/dash/dash-nav";

/** What the student's side menu needs to know, so the menu never offers a page that would be empty. */
export type StudentNavInput = {
  /** Turns "/learn/classes" into the address for the current locale. */
  path: (p: string) => string;
  /** The translator: the English wording in, the reader's language out. */
  say: (en: string) => string;
  /** Belongs to at least one academy: the classes, fees and report-card pages only mean something then. */
  inAcademy: boolean;
  /** Pages that only appear once there is something on them (or, for recitation and review, once the database can hold it). */
  has: { hifz: boolean; recitation: boolean; library: boolean; review: boolean; referral: boolean };
  unread: number;
};

/**
 * The student's side menu. My learning is always there; the academy pages show only for someone who studies at an academy; the diary,
 * recitation, library, review and referral links show only when their page has something to show. Notifications carries the unread count.
 */
export function studentNav({ path, say, inAcademy, has, unread }: StudentNavInput): NavItem[] {
  const items: NavItem[] = [{ href: path("/learn"), label: say("My learning"), icon: "home", exact: true }];
  if (inAcademy) {
    items.push(
      { href: path("/learn/classes"), label: say("My classes"), icon: "clock" },
      { href: path("/learn/fees"), label: say("My fees"), icon: "wallet" },
      { href: path("/learn/report-cards"), label: say("My report cards"), icon: "award" },
    );
  }
  if (has.hifz) items.push({ href: path("/learn/hifz"), label: say("Hifz diary"), icon: "book" });
  if (has.recitation) items.push({ href: path("/learn/recitations"), label: say("My recitations"), icon: "play" });
  if (has.library) items.push({ href: path("/learn/library"), label: say("My library"), icon: "folder" });
  if (has.referral) items.push({ href: path("/learn/referrals"), label: say("Refer a family"), icon: "share" });
  if (has.review) items.push({ href: path("/learn/review"), label: say("Review my academy"), icon: "star" });
  items.push({ href: path("/learn/notifications"), label: say("Notifications"), icon: "bell", badge: unread > 0 ? unread : undefined });
  return items;
}
