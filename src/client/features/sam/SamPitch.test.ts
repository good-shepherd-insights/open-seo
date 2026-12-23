// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { SamPitch } from "./SamPitch";

// A competitor name with no break points, as a customer can type it.
const LONG = "annapolisemergencywaterheaterandplumbingservicecompany";

// Billing and Context come from queries; plain stand-ins are enough for the text.
vi.mock("@/client/features/billing/SamAddonCard", () => ({
  useSamAddonCheckout: () => ({
    isPending: false,
    isError: false,
    mutate: () => {},
  }),
}));
vi.mock("@/client/features/team/organizationQueries", () => ({
  useCanManageBilling: () => false,
}));
vi.mock("@/client/features/sam/SamSellingPoints", () => ({
  SAM_RECORDS: [],
  SAM_RECORDS_HEADLINE: "",
  SamFeatureGrid: () => null,
  useSamPersonalization: () => ({ business: "Example", competitor: LONG }),
}));

it("never keeps a competitor's name on one unbreakable line", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "";
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  await act(async () => root.render(h(SamPitch, { projectId: "p" })));
  const name = [...document.querySelectorAll("span")].find(
    (span) => span.textContent === `${LONG}.`,
  );
  const classes = name?.className.split(" ");
  expect(classes, "competitor name classes").toContain("wrap-anywhere");
  expect(classes, "competitor name classes").not.toContain("whitespace-nowrap");
  await act(async () => root.unmount());
});
