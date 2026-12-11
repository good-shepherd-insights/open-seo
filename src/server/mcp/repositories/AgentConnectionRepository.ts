import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { agentConnections } from "@/db/schema";

type NewAgentConnection = typeof agentConnections.$inferInsert;

async function insert(row: NewAgentConnection) {
  await db.insert(agentConnections).values(row);
}

// Every query below names the owner, so a caller only ever reaches its own
// rows: the grant id alone is never enough.

async function listForUsers(userIds: string[]) {
  return db
    .select()
    .from(agentConnections)
    .where(inArray(agentConnections.userId, userIds));
}

async function setExpiresAt(input: {
  userId: string;
  grantId: string;
  expiresAt: string;
}) {
  await db
    .update(agentConnections)
    .set({ expiresAt: input.expiresAt })
    .where(
      and(
        eq(agentConnections.userId, input.userId),
        eq(agentConnections.grantId, input.grantId),
      ),
    );
}

async function setLastUsedAt(input: {
  userId: string;
  clientId: string;
  lastUsedAt: string;
}) {
  await db
    .update(agentConnections)
    .set({ lastUsedAt: input.lastUsedAt })
    .where(
      and(
        eq(agentConnections.userId, input.userId),
        eq(agentConnections.clientId, input.clientId),
        isNotNull(agentConnections.grantId),
      ),
    );
}

async function deleteForGrant(userIds: string[], grantId: string) {
  await db
    .delete(agentConnections)
    .where(
      and(
        inArray(agentConnections.userId, userIds),
        eq(agentConnections.grantId, grantId),
      ),
    );
}

async function deleteByIds(userIds: string[], ids: string[]) {
  if (ids.length === 0) return;
  await db
    .delete(agentConnections)
    .where(
      and(
        inArray(agentConnections.userId, userIds),
        inArray(agentConnections.id, ids),
      ),
    );
}

export const AgentConnectionRepository = {
  insert,
  listForUsers,
  setExpiresAt,
  setLastUsedAt,
  deleteForGrant,
  deleteByIds,
};
