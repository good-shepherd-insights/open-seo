// @vitest-environment happy-dom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { InvitationRow } from "./TeamTableRows";

// Dates show the viewer's day: 00:30 UTC on Mar 1 is still Feb 28 in New York.
process.env.TZ = "America/New_York";
const NEAR_MIDNIGHT = Date.UTC(2026, 2, 1, 0, 30);
const DAY = { month: "short", day: "numeric", year: "numeric" } as const;

it.each([
  ["a Date", new Date(NEAR_MIDNIGHT)],
  ["a timestamp string", new Date(NEAR_MIDNIGHT).toISOString()],
])(
  "shows an invitation's expiry from %s in the shared date format, on the viewer's day",
  async (_, expiresAt) => {
    const viewerDay = new Date(NEAR_MIDNIGHT).toLocaleDateString(
      undefined,
      DAY,
    );
    expect(viewerDay).toContain("28");
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const root = createRoot(
      document.body.appendChild(document.createElement("tbody")),
    );
    await act(async () => {
      root.render(
        h(InvitationRow, {
          invitation: {
            id: "inv-1",
            email: "a@example.com",
            role: "member",
            projectIds: null,
            expiresAt,
          },
          canManageTeam: false,
          projectNames: new Map(),
          isResending: false,
          isCanceling: false,
          onResend: () => {},
          onCancel: () => {},
        }),
      );
    });
    expect(document.body.textContent).toContain(`expires ${viewerDay}`);
    await act(async () => root.unmount());
  },
);
