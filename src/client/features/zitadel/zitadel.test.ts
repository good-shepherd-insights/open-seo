import { describe, expect, it } from "vitest";
import { shouldRestartSignIn } from "./zitadel";

const at = (over: Partial<Parameters<typeof shouldRestartSignIn>[0]>) =>
  shouldRestartSignIn({
    error: "state_mismatch",
    signedIn: false,
    lastRestart: 0,
    now: 120_000,
    ...over,
  });

describe("shouldRestartSignIn", () => {
  it("restarts a replaced sign-in once a minute, for someone signed out", () => {
    expect(at({})).toBe(true);
    expect(at({ lastRestart: 60_001 })).toBe(false);
    expect(at({ lastRestart: 60_000 })).toBe(true);
  });

  it("leaves other errors and a signed-in person's connect failure on the page", () => {
    expect(at({ error: "zitadel_no_role" })).toBe(false);
    expect(at({ signedIn: true })).toBe(false);
  });
});
