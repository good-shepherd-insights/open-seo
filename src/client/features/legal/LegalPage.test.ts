import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import privacy from "@/client/features/legal/privacy.md?raw";
import terms from "@/client/features/legal/terms.md?raw";
import {
  CURRENT_TERMS_EFFECTIVE_DATE,
  CURRENT_TERMS_VERSION,
} from "@/shared/terms";
import { LegalPage } from "./LegalPage";

it("shows the version's own day as a written date", () => {
  expect(CURRENT_TERMS_EFFECTIVE_DATE).toMatch(/^[A-Z][a-z]+ \d{1,2}, \d{4}$/);
  expect(Date.parse(`${CURRENT_TERMS_EFFECTIVE_DATE} UTC`)).toBe(
    Date.parse(CURRENT_TERMS_VERSION),
  );
});

// The date line comes only from the constant, so the pages can never show a
// different date from the one users are asked to accept.
it.each([
  ["Terms", terms],
  ["Privacy Policy", privacy],
])("%s shows the date line once, from the constant", (title, text) => {
  expect(text).not.toMatch(/last updated|effective:/i);
  const html = renderToStaticMarkup(createElement(LegalPage, { title, text }));
  expect(
    html.split(`Last updated and effective: ${CURRENT_TERMS_EFFECTIVE_DATE}`),
  ).toHaveLength(2);
});
