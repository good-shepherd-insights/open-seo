import { boolean, index, integer, pgTable, text } from "drizzle-orm/pg-core";
import {
  INDEXNOW_BUILDERS,
  INDEXNOW_SOURCES,
  INDEXNOW_SUBMISSION_STATES,
} from "@/shared/indexnow";
import { projects } from "./app.schema";

// See src/db/indexnow.schema.ts.
export const indexnowSettings = pgTable("indexnow_settings", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  builder: text("builder", { enum: INDEXNOW_BUILDERS }).notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const indexnowSubmissions = pgTable(
  "indexnow_submissions",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sentBy: text("sent_by").notNull(),
    source: text("source", { enum: INDEXNOW_SOURCES }).notNull(),
    host: text("host").notNull(),
    urlCount: integer("url_count").notNull(),
    urlsJson: text("urls_json").notNull(),
    attestationVersion: text("attestation_version").notNull(),
    attested: boolean("attested").notNull(),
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
