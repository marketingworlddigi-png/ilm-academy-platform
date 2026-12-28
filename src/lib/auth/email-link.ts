import type { EmailOtpType } from "@supabase/supabase-js";

/** The kinds of emailed link Supabase can send, in the form its verify call expects. */
const OTP_TYPES: readonly EmailOtpType[] = ["signup", "recovery", "magiclink", "invite", "email", "email_change"];

export type EmailLink =
  | { kind: "code"; code: string }
  | { kind: "token"; tokenHash: string; type: EmailOtpType }
  | { kind: "none" };

/**
 * Reads an emailed sign-in link.
 *
 * A link carries one of two things:
 * - `code`: needs a cookie that was set in the browser that asked for the email, so it only works there.
 * - `token_hash` + `type`: works in any browser or on any device, which is how most people open an email
 *   (ask for it on a phone, open it on a laptop).
 * The token form wins when both are present, because it is the one that does not depend on a cookie.
 */
export function readEmailLink(params: URLSearchParams): EmailLink {
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  if (tokenHash && type && (OTP_TYPES as readonly string[]).includes(type)) {
    return { kind: "token", tokenHash, type: type as EmailOtpType };
  }
  const code = params.get("code");
  if (code) return { kind: "code", code };
  return { kind: "none" };
}
