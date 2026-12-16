import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { bingConnections } from "@/db/schema";
import { connectorIsMember } from "@/server/features/google/connectorIsMember";

export type BingConnection = typeof bingConnections.$inferSelect;

/** The project's Bing grant, while the member who made it is still in the
 *  organization (see connectorIsMember). */
async function getByProjectId(
  projectId: string,
): Promise<BingConnection | null> {
  const rows = await db
    .select()
    .from(bingConnections)
    .where(
      and(
        eq(bingConnections.projectId, projectId),
        await connectorIsMember(bingConnections),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/** A new consent replaces the project's grant. The site is picked again,
 *  since the Microsoft account may be a different one, unless the consent
 *  reconnects a grant Bing refused. */
async function saveGrant(input: {
  projectId: string;
  organizationId: string;
  connectedByUserId: string;
  accessToken: string;
  refreshToken: string | null;
  accessTokenExpiresAt: string;
}): Promise<void> {
  await db
    .insert(bingConnections)
    .values({ id: crypto.randomUUID(), ...input })
    .onConflictDoUpdate({
      target: bingConnections.projectId,
      set: {
        ...input,
        siteUrl: sql`case when ${bingConnections.reconnectRequiredAt} is null then null else ${bingConnections.siteUrl} end`,
        reconnectRequiredAt: null,
        updatedAt: sql`(current_timestamp)`,
      },
    });
}

async function updateTokens(
  id: string,
  tokens: {
    accessToken: string;
    accessTokenExpiresAt: string;
    refreshToken?: string;
  },
): Promise<void> {
  await db
    .update(bingConnections)
    .set({ ...tokens, updatedAt: sql`(current_timestamp)` })
    .where(eq(bingConnections.id, id));
}

/** Bing refused the grant; kept until the next consent (saveGrant). */
async function markReconnect(id: string): Promise<void> {
  try {
    await db
      .update(bingConnections)
      .set({ reconnectRequiredAt: new Date().toISOString() })
      .where(eq(bingConnections.id, id));
  } catch (error) {
    // The caller still answers "reconnect"; a lost mark must not fail it.
    console.error("bing.grant.reconnect_mark_failed", { error });
  }
}

async function setSite(projectId: string, siteUrl: string): Promise<void> {
  await db
    .update(bingConnections)
    .set({ siteUrl, updatedAt: sql`(current_timestamp)` })
    .where(eq(bingConnections.projectId, projectId));
}

async function deleteByProjectId(projectId: string): Promise<void> {
  await db
    .delete(bingConnections)
    .where(eq(bingConnections.projectId, projectId));
}

export const BingConnectionRepository = {
  getByProjectId,
  saveGrant,
  updateTokens,
  markReconnect,
  setSite,
  deleteByProjectId,
};
