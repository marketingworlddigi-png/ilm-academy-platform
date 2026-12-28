import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { groupForCron, jobUrl, problemsIn, runScheduled } from "@/lib/scheduled";

const SECRET = "0123456789abcdef0123456789abcdef";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("which job a cron trigger means", () => {
  it("runs the hourly job when the hour is a star and the daily job when it is a number", () => {
    expect(groupForCron("17 * * * *")).toBe("hourly");
    expect(groupForCron("43 3 * * *")).toBe("daily");
  });

  it("refuses anything that is not one of the two shapes", () => {
    for (const odd of ["*/5 * * * *", "17 * 1 * *", "17 * * 6 *", "17 * * * 1", "17 */2 * * *", "17 *", "", "nonsense"]) expect(groupForCron(odd)).toBeNull();
  });

  it("matches the crons that wrangler.jsonc actually declares", () => {
    const config = readFileSync(path.join(process.cwd(), "wrangler.jsonc"), "utf8");
    const declared = /"crons"\s*:\s*\[([^\]]*)\]/.exec(config)?.[1].match(/"([^"]+)"/g)?.map((s) => s.slice(1, -1)) ?? [];
    expect(declared.length).toBeGreaterThan(0);
    for (const cron of declared) expect(groupForCron(cron), cron).not.toBeNull();
    expect(declared.map(groupForCron).sort()).toEqual(["daily", "hourly"]);
    expect(config).toMatch(/"main"\s*:\s*"cloudflare\/worker\.ts"/);
  });
});

describe("the address each run asks for", () => {
  it("is the notifications job, with the clean-up only on the daily run", () => {
    expect(jobUrl("hourly")).toBe("https://scheduled.internal/api/jobs/notifications");
    expect(jobUrl("daily")).toBe("https://scheduled.internal/api/jobs/notifications?prune=1");
  });
});

describe("spotting a run that only half worked", () => {
  it("lists a step that reported an error and emails that could not be sent", () => {
    const body = {
      ok: true, class_reminders: 3, fee_reminders: { error: "42883 function public.queue_fee_reminders(integer) does not exist" },
      email: { configured: true, claimed: 5, sent: 3, failed: 2 },
    };
    expect(problemsIn(body)).toEqual([
      "fee_reminders: 42883 function public.queue_fee_reminders(integer) does not exist",
      "email: 2 of 5 emails could not be sent",
    ]);
  });

  it("finds nothing wrong in a clean run, an unconfigured mailer or a body that is not an object", () => {
    expect(problemsIn({ ok: true, class_reminders: 0, fee_reminders: 2, email: { configured: false, claimed: 0, sent: 0, failed: 0 } })).toEqual([]);
    expect(problemsIn(null)).toEqual([]);
    expect(problemsIn("ok")).toEqual([]);
  });
});

describe("running a trigger", () => {
  it("asks the job route with the secret as a bearer token and returns the group", async () => {
    let seen: Request | null = null;
    const group = await runScheduled("43 3 * * *", SECRET, async (req) => { seen = req; return json({ ok: true, email: { configured: true, claimed: 0, sent: 0, failed: 0 } }); });
    expect(group).toBe("daily");
    expect(seen).not.toBeNull();
    const req = seen as unknown as Request;
    expect(req.url).toBe("https://scheduled.internal/api/jobs/notifications?prune=1");
    expect(req.method).toBe("POST");
    expect(req.headers.get("authorization")).toBe(`Bearer ${SECRET}`);
  });

  it("refuses to run without a usable secret, and never calls the site", async () => {
    let calls = 0;
    const send = async () => { calls++; return json({ ok: true }); };
    await expect(runScheduled("17 * * * *", undefined, send)).rejects.toThrow(/CRON_SECRET is not set/);
    await expect(runScheduled("17 * * * *", "short", send)).rejects.toThrow(/shorter than 16/);
    expect(calls).toBe(0);
  });

  it("refuses a cron it does not know", async () => {
    await expect(runScheduled("*/5 * * * *", SECRET, async () => json({ ok: true }))).rejects.toThrow(/no job is defined/);
  });

  it("fails the trigger when the site answers with an error, saying why but never the secret", async () => {
    const err = await runScheduled("17 * * * *", SECRET, async () => json({ error: "Not allowed." }, 401)).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe("Scheduled hourly run failed with status 401. Not allowed.");
    expect((err as Error).message).not.toContain(SECRET);
  });

  it("fails the trigger when the answer is not JSON at all", async () => {
    await expect(runScheduled("17 * * * *", SECRET, async () => new Response("<html>Bad gateway</html>", { status: 502 }))).rejects.toThrow(/status 502/);
  });

  it("fails the trigger when the site says 200 but a step failed, so the dashboard shows it", async () => {
    await expect(runScheduled("17 * * * *", SECRET, async () => json({ ok: true, class_reminders: { error: "boom" } }))).rejects.toThrow(/finished with problems\. class_reminders: boom/);
  });
});
