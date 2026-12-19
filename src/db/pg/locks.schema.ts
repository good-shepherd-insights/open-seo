import { pgTable, text } from "drizzle-orm/pg-core";
import { projects } from "./app.schema";

// See src/db/locks.schema.ts (why project_id is nullable). The primary key
// keeps its pre-rename name, google_write_locks_pkey: drizzle-kit can't
// generate a rename for it, and nothing reads the name.
export const writeLocks = pgTable("write_locks", {
  key: text("key").primaryKey(),
  projectId: text("project_id").references(() => projects.id, {
    onDelete: "cascade",
  }),
  lockedUntil: text("locked_until").notNull(),
});
