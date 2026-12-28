import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The visitor's confirmation is sent straight from the request (migration 56): the sender claims that one request's email by its id,
// posts it to the email provider and reports the result back. The database and the provider are replaced by fakes here; the database
// side (only that row, once only, service role only) is proven in tests/db/enquiry-confirmation.test.ts.

const ID = "8f1c0a52-0000-4000-8000-0000000000aa";
const ROW = {
  id: "8f1c0a52-0000-4000-8000-0000000000bb", academy_id: "8f1c0a52-0000-4000-8000-000000000002", academy_name: "Al Hikma Quran Academy", academy_slug: "al-hikma",
  academy_logo: null, academy_color: "#0b5565", academy_contact: null, user_id: null, locale: "en-pk", to_email: "aisha@example.com", kind: "enquiry_received",
  subject: "We have your free trial request", body: "Assalamu alaikum Aisha,\n\nThank you for asking about a free trial lesson.", params: { enquiry: ID, asked: "trial", expires_at: new Date(Date.now() + 86_400_000).toISOString() },
  link: null, attempts: 1,
};

const rpc = vi.fn();
const update = vi.fn(() => ({ eq: () => Promise.resolve({ error: null }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc, from: () => ({ update }) }) }));

const fetchMock = vi.fn();
const ok = () => new Response("{}", { status: 200 });

beforeEach(() => {
  process.env.RESEND_API_KEY = "re_test_key";
  process.env.EMAIL_FROM = "Al Hikma <noreply@alhikmaquranacademy.com>";
  rpc.mockReset();
  update.mockClear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); delete process.env.RESEND_API_KEY; delete process.env.EMAIL_FROM; });

describe("sending one request's confirmation at once", () => {
  it("claims that request's own email, posts it from the academy's name and reports success back", async () => {
    const { sendEnquiryConfirmation } = await import("@/modules/notifications/mailer");
    rpc.mockImplementation((name: string) => Promise.resolve(name === "claim_enquiry_confirmation" ? { data: [ROW], error: null } : { data: null, error: null }));
    fetchMock.mockResolvedValue(ok());

    const r = await sendEnquiryConfirmation(ID);
    expect(r).toEqual({ configured: true, claimed: 1, sent: 1, failed: 0 });
    expect(rpc).toHaveBeenNthCalledWith(1, "claim_enquiry_confirmation", { p_enquiry: ID });
    expect(rpc).toHaveBeenNthCalledWith(2, "finish_email", { p_id: ROW.id, p_ok: true, p_error: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe(`${ROW.id}-1`);
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ from: "Al Hikma Quran Academy <noreply@alhikmaquranacademy.com>", to: ["aisha@example.com"], subject: "We have your free trial request" });
    expect(body.html).not.toMatch(/learn\/notifications|Turn off emails/);
  });

  it("reports a refusal from the email provider back, so the hourly job retries it", async () => {
    const { sendEnquiryConfirmation } = await import("@/modules/notifications/mailer");
    rpc.mockImplementation((name: string) => Promise.resolve(name === "claim_enquiry_confirmation" ? { data: [ROW], error: null } : { data: null, error: null }));
    fetchMock.mockResolvedValue(new Response("bad key", { status: 401 }));

    const r = await sendEnquiryConfirmation(ID);
    expect(r).toEqual({ configured: true, claimed: 1, sent: 0, failed: 1 });
    expect(rpc).toHaveBeenNthCalledWith(2, "finish_email", expect.objectContaining({ p_id: ROW.id, p_ok: false, p_error: expect.stringContaining("401") }));
  });

  it("drops a confirmation that is already past its expiry instead of sending it late", async () => {
    const { sendEnquiryConfirmation } = await import("@/modules/notifications/mailer");
    const old = { ...ROW, params: { ...ROW.params, expires_at: new Date(Date.now() - 1000).toISOString() } };
    rpc.mockResolvedValue({ data: [old], error: null });

    const r = await sendEnquiryConfirmation(ID);
    expect(r).toEqual({ configured: true, claimed: 1, sent: 0, failed: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith({ status: "failed", last_error: "Too old to send" });
  });

  it("sends nothing when the database hands over nothing (already sent, or not due)", async () => {
    const { sendEnquiryConfirmation } = await import("@/modules/notifications/mailer");
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await sendEnquiryConfirmation(ID)).toEqual({ configured: true, claimed: 0, sent: 0, failed: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("leaves the confirmation in the queue when migration 56 has not been run yet", async () => {
    const { sendEnquiryConfirmation } = await import("@/modules/notifications/mailer");
    for (const code of ["PGRST202", "42883"]) {
      rpc.mockResolvedValue({ data: null, error: { code, message: "Could not find the function public.claim_enquiry_confirmation" } });
      expect(await sendEnquiryConfirmation(ID), code).toEqual({ configured: true, claimed: 0, sent: 0, failed: 0 });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("raises any other database error so the caller can log it", async () => {
    const { sendEnquiryConfirmation } = await import("@/modules/notifications/mailer");
    rpc.mockResolvedValue({ data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } });
    await expect(sendEnquiryConfirmation(ID)).rejects.toThrow(/claim_enquiry_confirmation failed: 57014/);
  });

  it("does nothing, and claims nothing, until the email keys are set, and ignores an id that is not a uuid", async () => {
    const { sendEnquiryConfirmation } = await import("@/modules/notifications/mailer");
    expect(await sendEnquiryConfirmation("not-a-uuid")).toEqual({ configured: true, claimed: 0, sent: 0, failed: 0 });
    delete process.env.RESEND_API_KEY;
    expect(await sendEnquiryConfirmation(ID)).toEqual({ configured: false, claimed: 0, sent: 0, failed: 0 });
    expect(rpc).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
