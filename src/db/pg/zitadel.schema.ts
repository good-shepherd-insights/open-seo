import { pgTable, text } from "drizzle-orm/pg-core";
import { organization } from "./better-auth-schema";

// See src/db/zitadel.schema.ts.
export const zitadelOrganizations = pgTable("zitadel_organizations", {
  zitadelOrgId: text("zitadel_org_id").primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .unique()
    .references(() => organization.id, { onDelete: "cascade" }),
});

// Which person a Zitadel user grant belongs to, recorded from Zitadel's
// user.grant.added event: some revoking events name only the grant
// (src/server/zitadel/events.ts).
export const zitadelGrants = pgTable("zitadel_grants", {
  grantId: text("grant_id").primaryKey(),
  zitadelUserId: text("zitadel_user_id").notNull(),
});
