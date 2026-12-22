import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { projects } from "./app.schema";

// One row per write window, such as a Google sitemap property or an IndexNow
// host. Taken with a single conditional upsert so two requests cannot both
// send (src/server/lib/writeLock.ts). project_id is nullable only because
// locks carried over from google_write_locks have none (SQLite can't add a
// NOT NULL column to a table with rows); WriteLock.take always sets it, and
// drizzle/pg-rls.sql hides NULL rows from every tenant.
export const writeLocks = sqliteTable("write_locks", {
  key: text("key").primaryKey(),
  projectId: text("project_id").references(() => projects.id, {
    onDelete: "cascade",
  }),
  lockedUntil: text("locked_until").notNull(),
});
