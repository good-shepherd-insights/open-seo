import { env } from "cloudflare:workers";
import { APIError } from "better-auth/api";
import { AppError } from "@/server/lib/errors";
import { zitadelOn } from "./sign-in";

// Zitadel decides who is on a team and their role; Waypoint follows at each
// sign-in (./workspace.ts). A change made here would be undone there.
const MANAGED = "Your team is managed in Zitadel.";

/** For Better Auth's organization hooks (invite, accept, remove). */
export const refuseTeamChangeInApp = () => {
  if (zitadelOn(env)) throw new APIError("FORBIDDEN", { message: MANAGED });
};

/** For Waypoint's own team server functions (role, ownership). */
export const assertTeamChangeInApp = () => {
  if (zitadelOn(env)) throw new AppError("FORBIDDEN", MANAGED);
};

/**
 * For the hosted fallback that would make a person a company of their own:
 * with Zitadel on, every company comes from Zitadel.
 */
export const unlessZitadel = <T>(make: () => T): T => {
  assertTeamChangeInApp();
  return make();
};
