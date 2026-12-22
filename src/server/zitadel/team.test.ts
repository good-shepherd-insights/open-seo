import { beforeEach, describe, expect, it, vi } from "vitest";

const mockEnv = vi.hoisted(
  (): Record<string, string | undefined> => ({
    AUTH_MODE: "hosted",
  }),
);
vi.mock("cloudflare:workers", () => ({ env: mockEnv }));
vi.mock("@/db", () => ({ db: {} }));
const repo = vi.hoisted(() => ({
  getMemberInOrganization: vi.fn(),
  listOrganizationProjectIds: vi.fn(),
  setMemberAccess: vi.fn(),
}));
vi.mock("@/server/auth/repositories/TeamAccessRepository", () => ({
  TeamAccessRepository: repo,
}));
const { setTeamMemberAccess } = await import("@/server/auth/team-access");
const { transferOrganizationOwnership } =
  await import("@/server/auth/ownership-transfer");
const { refuseTeamChangeInApp, unlessZitadel } = await import("./team");

const owner = {
  userId: "ada",
  userEmail: "ada@example.com",
  emailVerified: true,
  organizationId: "org",
  role: "owner",
};
const zitadel = (on: boolean) =>
  Object.assign(mockEnv, {
    ZITADEL_ISSUER: on ? "https://login.example.com" : undefined,
    ZITADEL_CLIENT_ID: on ? "c" : undefined,
    ZITADEL_CLIENT_SECRET: on ? "s" : undefined,
  });

beforeEach(() => {
  vi.clearAllMocks();
  repo.getMemberInOrganization.mockResolvedValue({
    userId: "bob",
    role: "member",
  });
  repo.listOrganizationProjectIds.mockResolvedValue(["p1", "p2"]);
});

describe("with Zitadel on, the team is Zitadel's", () => {
  beforeEach(() => zitadel(true));

  it("refuses invites, and any company made outside Zitadel", () => {
    expect(refuseTeamChangeInApp).toThrow("managed in Zitadel");
    const make = vi.fn<() => void>();
    expect(() => unlessZitadel(make)).toThrow("managed in Zitadel");
    expect(make).not.toHaveBeenCalled();
  });

  it("refuses a role change but keeps a member's project picks", async () => {
    await expect(setTeamMemberAccess(owner, "m-bob", null)).rejects.toThrow(
      "managed in Zitadel",
    );
    await setTeamMemberAccess(owner, "m-bob", ["p1"]);
    expect(repo.setMemberAccess).toHaveBeenCalledWith("m-bob", "member", [
      "p1",
    ]);
  });

  it("refuses an ownership transfer", async () => {
    await expect(transferOrganizationOwnership(owner, "m-bob")).rejects.toThrow(
      "managed in Zitadel",
    );
  });
});

it("leaves the team to the app without Zitadel", async () => {
  zitadel(false);
  expect(refuseTeamChangeInApp).not.toThrow();
  await setTeamMemberAccess(owner, "m-bob", null);
  expect(repo.setMemberAccess).toHaveBeenCalledWith("m-bob", "admin", []);
});
