import { describe, expect, it } from "vitest";
import {
  RECITATION_BITRATE, RECITATION_MAX_BYTES, RECITATION_MAX_SECONDS, RECITATION_MIMES, RECITATION_PATH_OK, baseMime, clock, recitationName,
} from "@/modules/academy-platform/recitation-labels";

const A = "11111111-1111-4111-8111-111111111111";
const S = "22222222-2222-4222-8222-222222222222";

describe("baseMime", () => {
  it("drops the codec parameters the browser adds", () => {
    expect(baseMime("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(baseMime("Audio/MP4; codecs=mp4a.40.2")).toBe("audio/mp4");
    expect(baseMime("audio/ogg")).toBe("audio/ogg");
    expect(baseMime("")).toBe("");
  });
});

describe("recitationName", () => {
  it("puts the file in the academy and student folders with the right extension", () => {
    const n = recitationName(A, S, "audio/webm;codecs=opus");
    expect(n).toMatch(new RegExp(`^${A}/${S}/[0-9a-f-]{36}\\.webm$`));
    expect(recitationName(A, S, "audio/mp4")).toMatch(/\.m4a$/);
    expect(recitationName(A, S, "audio/x-m4a")).toMatch(/\.m4a$/);
    expect(recitationName(A, S, "audio/ogg;codecs=opus")).toMatch(/\.ogg$/);
  });
  it("never repeats a name", () => {
    expect(recitationName(A, S, "audio/webm")).not.toBe(recitationName(A, S, "audio/webm"));
  });
  it("refuses anything that is not audio the bucket accepts", () => {
    expect(recitationName(A, S, "video/webm")).toBeNull();
    expect(recitationName(A, S, "application/pdf")).toBeNull();
    expect(recitationName(A, S, "")).toBeNull();
  });
  it("makes a path the server accepts for every allowed type", () => {
    for (const mime of Object.keys(RECITATION_MIMES)) expect(RECITATION_PATH_OK(A, S, recitationName(A, S, mime)!), mime).toBe(true);
  });
});

describe("RECITATION_PATH_OK", () => {
  it("accepts only a file one folder inside the student's own folder", () => {
    expect(RECITATION_PATH_OK(A, S, `${A}/${S}/clip.webm`)).toBe(true);
    expect(RECITATION_PATH_OK(A, S, `${A}/${S}/sub/clip.webm`)).toBe(false);
    expect(RECITATION_PATH_OK(A, S, `${A}/other/clip.webm`)).toBe(false);
    expect(RECITATION_PATH_OK(A, S, `other/${S}/clip.webm`)).toBe(false);
    expect(RECITATION_PATH_OK(A, S, `${A}/${S}/../x/clip.webm`)).toBe(false);
    expect(RECITATION_PATH_OK(A, S, `${A}/${S}/clip.exe`)).toBe(false);
    expect(RECITATION_PATH_OK(A, S, `${A}/${S}/clip`)).toBe(false);
    expect(RECITATION_PATH_OK(A, S, "")).toBe(false);
  });
});

describe("clock", () => {
  it("shows minutes and seconds", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(5)).toBe("0:05");
    expect(clock(95)).toBe("1:35");
    expect(clock(600)).toBe("10:00");
    expect(clock(61.9)).toBe("1:01");
    expect(clock(-3)).toBe("0:00");
  });
});

describe("the limits agree with each other", () => {
  it("a full-length recording at the chosen bitrate fits comfortably under the size limit", () => {
    expect((RECITATION_BITRATE / 8) * RECITATION_MAX_SECONDS).toBeLessThan(RECITATION_MAX_BYTES / 2);
  });
});
