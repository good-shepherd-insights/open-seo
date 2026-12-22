import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import {
  INDEXNOW_BUILDERS,
  INDEXNOW_SOURCES,
  INDEXNOW_SUBMISSION_STATES,
} from "@/shared/indexnow";
import { projects } from "./app.schema";

// Which website builder the project's site runs on: built-in senders and
// builders that can't host the key file are never sent for.
export const indexnowSettings = sqliteTable("indexnow_settings", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  builder: text("builder", { enum: INDEXNOW_BUILDERS }).notNull(),
  // Not "user_id": drizzle/pg-rls.sql limits a user_id table to that one user,
  // and the whole project shares this row.
  updatedBy: text("updated_by").notNull(),
  updatedAt: text("updated_at").notNull(),
});

// One row per list sent to IndexNow for one host: the history, the repeat
// guard and the record of who confirmed. Written as "sending" before the POST.
export const indexnowSubmissions = sqliteTable(
  "indexnow_submissions",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // Not "user_id", for the reason above: the project shares its history.
    sentBy: text("sent_by").notNull(),
    source: text("source", { enum: INDEXNOW_SOURCES }).notNull(),
    host: text("host").notNull(),
    urlCount: integer("url_count").notNull(),
    // JSON array of the URLs sent.
    urlsJson: text("urls_json").notNull(),
    attestationVersion: text("attestation_version").notNull(),
    // True only for a list a person confirmed in the app.
    attested: integer("attested", { mode: "boolean" }).notNull(),
    outcome: text("outcome", { enum: INDEXNOW_SUBMISSION_STATES }).notNull(),
    httpStatus: integer("http_status"),
    retryAt: text("retry_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("indexnow_submissions_host_idx").on(
      table.projectId,
      table.host,
      table.createdAt,
    ),
  ],
);
