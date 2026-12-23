import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { WidgetTool } from "@/shared/mcp-contracts";
import type { WidgetHost } from "./host";
import { SearchConsoleWidget } from "./SearchConsoleWidget";

afterEach(() => {
  vi.unstubAllEnvs();
});

const host: WidgetHost = {
  snapshot: {
    context: { tool: WidgetTool.SearchConsole, arguments: {} },
    data: {},
    text: "",
  },
  restore: () => {},
  call: () => {},
  open: () => {},
  busy: false,
  notice: undefined,
  error: undefined,
  isConnected: true,
};

it("writes the requested dates in words, on the same days", () => {
  // West of UTC whatever TZ the run has, so a date-only string read in local time would print the day before.
  vi.stubEnv("TZ", "America/New_York");
  // The pin only counts if Date follows it.
  expect(new Date(2026, 10, 22).getTimezoneOffset()).toBe(300);
  const html = renderToStaticMarkup(
    createElement(SearchConsoleWidget, {
      host,
      data: {
        ok: true,
        siteUrl: "sc-domain:[site]",
        startDate: "2026-11-22",
        endDate: "2026-12-19",
        rows: [],
      },
    }),
  );

  expect(html).toContain("Nov 22 to Dec 19, 2026");
});

it("leaves the dates out when one is missing", () => {
  const html = renderToStaticMarkup(
    createElement(SearchConsoleWidget, {
      host,
      data: {
        ok: true,
        siteUrl: "sc-domain:[site]",
        startDate: "2026-11-22",
        rows: [],
      },
    }),
  );

  expect(html, "line without an end date").toContain(
    '[overflow-wrap:anywhere]">sc-domain:[site]</p>',
  );
});
