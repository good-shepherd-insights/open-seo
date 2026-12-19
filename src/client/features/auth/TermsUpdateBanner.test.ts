import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { CURRENT_TERMS_VERSION } from "@/shared/terms";
import { TermsUpdateBanner } from "./TermsUpdateBanner";

const user = vi.hoisted(() => ({
  termsAcceptedVersion: null as string | null,
}));
vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: { user }, refetch: vi.fn() }),
}));
vi.mock("@/serverFunctions/terms", () => ({ acceptTermsUpdate: vi.fn() }));

const render = (termsAcceptedVersion: string | null) => {
  user.termsAcceptedVersion = termsAcceptedVersion;
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(TermsUpdateBanner),
    ),
  ).replace(/<[^>]+>/g, "");
};

it.each([null, "2026-11"])(
  "asks a user on %j to accept, without saying updated",
  (version) => {
    const text = render(version);
    expect(text).toContain(
      "Please review and accept our Terms and Privacy Policy.",
    );
    expect(text).not.toMatch(/updated/i);
  },
);

it("hides for a user on the current version", () => {
  expect(render(CURRENT_TERMS_VERSION)).toBe("");
});
