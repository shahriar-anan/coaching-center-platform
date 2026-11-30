import { describe, expect, it } from "vitest";
import { decodePlayToken, encodePlayToken } from "@/lib/api/lms/play-token";

describe("play token (plan section 8)", () => {
  it.each(["dQw4w9WgXcQ", "abc_-XYZ012", "a"])("round trips the video id %s", (videoId) => {
    expect(decodePlayToken(encodePlayToken(videoId))).toBe(videoId);
  });

  it("does not show the video id in the token", () => {
    const token = encodePlayToken("dQw4w9WgXcQ");
    expect(token).not.toContain("dQw4w9WgXcQ");
    expect(token).not.toBe("dQw4w9WgXcQ");
  });

  it("gives a different token for a different video", () => {
    expect(encodePlayToken("dQw4w9WgXcQ")).not.toBe(encodePlayToken("abc_-XYZ012"));
  });
});
