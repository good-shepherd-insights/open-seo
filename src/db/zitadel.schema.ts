import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { organization } from "./better-auth-schema";

// Which Waypoint organization a Zitadel organization signs in to
// (src/server/zitadel/workspace.ts). Zitadel owns the company; this is only
// the join key.
export const zitadelOrganizations = sqliteTable("zitadel_organizations", {
  zitadelOrgId: text("zitadel_org_id").primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .unique()
    .references(() => organization.id, { onDelete: "cascade" }),
});

// Which person a Zitadel user grant belongs to, recorded from Zitadel's
// user.grant.added event: some revoking events name only the grant
// (src/server/zitadel/events.ts).
export const zitadelGrants = sqliteTable("zitadel_grants", {
  grantId: text("grant_id").primaryKey(),
  zitadelUserId: text("zitadel_user_id").notNull(),
});
