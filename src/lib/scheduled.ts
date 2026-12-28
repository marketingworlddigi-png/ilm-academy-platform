/**
 * What the host's cron trigger does when it fires. The Worker wrapper (cloudflare/worker.ts) is a thin shell around this, so the part
 * that can go wrong (which cron means which job, and what counts as a failed run) is tested without a Worker.
 *
 * No imports at all: wrangler bundles the wrapper on its own, without the "@/" alias.
 */

export type ScheduleGroup = "hourly" | "daily";

/** The shortest CRON_SECRET the job route accepts (src/app/api/jobs/notifications/route.ts). */
export const MIN_SECRET_LENGTH = 16;

/**
 * The two cron triggers in wrangler.jsonc. A cron whose hour field is "*" runs every hour; any other fires once a day. Anything else (a
 * cron nobody meant to add) returns null, so it is reported as a failure instead of quietly running the wrong thing.
 */
export function groupForCron(cron: string): ScheduleGroup | null {
  const fields = cron.trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const [minute, hour, dayOfMonth, month, dayOfWeek] = fields;
  if (!/^\d{1,2}$/.test(minute)) return null;
  if (dayOfMonth !== "*" || month !== "*" || dayOfWeek !== "*") return null;
  if (hour === "*") return "hourly";
  return /^\d{1,2}$/.test(hour) ? "daily" : null;
}

/**
 * The address the wrapper asks its own site for. The host name is a placeholder: the request never leaves the Worker. The hourly run
 * queues the class and fee reminders and sends waiting email; the daily run does the same and also clears out old mail and old
 * notifications (see the comment at the top of the job route).
 */
export function jobUrl(group: ScheduleGroup): string {
  return `https://scheduled.internal/api/jobs/notifications${group === "daily" ? "?prune=1" : ""}`;
}

export type JobFetch = (request: Request) => Promise<Response>;

/**
 * The job answers 200 even when one of its steps failed, because the other steps still ran and must not be undone. A scheduler that
 * only looked at the status would show a green tick while, say, reminders never queued. So the answer is read here too: a step that
 * reports an error, or emails that could not be sent, is returned as a plain line for the failure message.
 */
export function problemsIn(body: unknown): string[] {
  if (!body || typeof body !== "object") return [];
  const out: string[] = [];
  for (const [step, value] of Object.entries(body as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const v = value as { error?: unknown; failed?: unknown; claimed?: unknown };
    if (typeof v.error === "string") out.push(`${step}: ${v.error.slice(0, 200)}`);
    else if (typeof v.failed === "number" && v.failed > 0) out.push(`${step}: ${v.failed} of ${typeof v.claimed === "number" ? v.claimed : "the"} emails could not be sent`);
  }
  return out;
}

/**
 * Runs one trigger by asking the site's own job route. Throws when the run did not work, so Cloudflare lists the trigger as failed
 * (a trigger that only logged would look healthy while nothing ran). The thrown message never contains the secret.
 */
export async function runScheduled(cron: string, secret: string | undefined, send: JobFetch): Promise<ScheduleGroup> {
  const group = groupForCron(cron);
  if (!group) throw new Error(`Scheduled run refused: no job is defined for the cron "${cron}".`);
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`Scheduled run refused: CRON_SECRET is not set on this Worker (or is shorter than ${MIN_SECRET_LENGTH} characters).`);
  }
  const response = await send(new Request(jobUrl(group), { method: "POST", headers: { authorization: `Bearer ${secret}` } }));
  let body: unknown = null;
  try { body = await response.json(); } catch { /* The answer was not JSON; the status says enough. */ }
  if (!response.ok) {
    const reason = body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string" ? ` ${(body as { error: string }).error.slice(0, 200)}` : "";
    throw new Error(`Scheduled ${group} run failed with status ${response.status}.${reason}`);
  }
  const problems = problemsIn(body);
  if (problems.length > 0) throw new Error(`Scheduled ${group} run finished with problems. ${problems.join("; ")}`);
  return group;
}
