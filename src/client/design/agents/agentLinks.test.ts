import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { publicDir } from "../../../../vite.config.ts";
import { getAgents } from "./agentLinks";

describe("agent logos", () => {
  // A logo outside the served folder renders as a broken image.
  it.each(
    getAgents("https://example.test/mcp").map((a) => [a.name, a.logo.src]),
  )("%s's logo %s is a same-origin file Vite serves", (_name, src) => {
    // img-src 'self' in the CSP allows only same-origin paths.
    expect(src).toMatch(/^\/[^/]/);
    expect(existsSync(join(publicDir, src))).toBe(true);
  });
});
