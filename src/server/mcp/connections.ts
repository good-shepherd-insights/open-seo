import { sortBy } from "remeda";
import { z } from "zod";
import { GuestAccountRepository } from "@/server/auth/repositories/GuestAccountRepository";
import { getCapturedOAuthHelpers } from "@/server/mcp/oauth-provider";
import { AgentConnectionRepository } from "@/server/mcp/repositories/AgentConnectionRepository";
import { getWebChat } from "@/server/mcp/web-chat";

// "Connected agents" in Settings and the agent list on /ai: OAuth grants.
// OAuth grants live under the KV key grant:{userId}:{grantId}, so
// listUserGrants and revokeGrant can only ever reach the caller's own grants.
// agent_connections keeps each sign-in after its grant is gone, so a lapsed or
// failed one can be shown (src/db/app.schema.ts).

const grantMetadataSchema = z.looseObject({
  organizationId: z.string().optional(),
});

// A failed sign-in stays on the list this long, then drops off.
const FAILURE_SHOWN_FOR_MS = 7 * 24 * 60 * 60 * 1000;
// The provider keeps an approved grant this long for the agent to collect its
// tokens. A grant gone before that happened means the agent never finished.
const UNCLAIMED_GRANT_TTL_MS = 10 * 60 * 1000;

// A claimed guest's grant stays filed under the deleted guest user while it
// acts as the account that claimed it (transport.ts), so that account owns it
// too: it lists and revokes it like its own.
async function grantOwnerIds(userId: string) {
  return [
    userId,
    ...(await GuestAccountRepository.listClaimedGuestUserIds(userId)),
  ];
}

/** A sign-in whose grant is gone: it lapsed, or never got one. */
type EndedSignIn = {
  id: string;
  grantId: string | null;
  clientName: string;
  webChat: ReturnType<typeof getWebChat>;
  status: "expired" | "failed";
  /** Expired: when it lapsed, null when revoked early. Failed: when. */
  at: number | null;
  reason: string | null;
};

async function listAgentConnections(userId: string) {
  const oauth = getCapturedOAuthHelpers();
  const ownerIds = await grantOwnerIds(userId);
  // One page each: a person has a handful of agents, and a page holds a
  // thousand.
  const [pages, records] = await Promise.all([
    Promise.all(ownerIds.map((ownerId) => oauth.listUserGrants(ownerId))),
    AgentConnectionRepository.listForUsers(ownerIds),
  ]);
  const grants = pages.flatMap((page) => page.items);
  const recordByGrant = new Map(
    records.flatMap((record) =>
      record.grantId ? [[record.grantId, record] as const] : [],
    ),
  );

  const connections = await Promise.all(
    grants.map(async (grant) => {
      const client = await oauth.lookupClient(grant.clientId);
      return {
        id: grant.id,
        clientName: client?.clientName ?? "MCP client",
        webChat: getWebChat(client?.redirectUris ?? []),
        // The provider stores Unix seconds.
        createdAt: grant.createdAt * 1000,
        lastUsedAt: recordByGrant.get(grant.id)?.lastUsedAt ?? null,
        // Named on the client from the organizations the user belongs to,
        // the same way the API keys table does it.
        organizationId:
          grantMetadataSchema.safeParse(grant.metadata).data?.organizationId ??
          null,
      };
    }),
  );

  // Sign-ins whose grant is gone: expired (or revoked outside the app), or
  // never finished.
  const now = Date.now();
  const liveGrantIds = new Set(grants.map((grant) => grant.id));
  const ended = records.flatMap((record): EndedSignIn[] => {
    if (record.grantId && liveGrantIds.has(record.grantId)) return [];
    const base = {
      id: record.id,
      grantId: record.grantId,
      clientName: record.clientName,
      webChat: getWebChat([record.redirectUri]),
    };
    const createdAt = Date.parse(record.createdAt);
    if (record.grantId && record.expiresAt) {
      const expiresAt = Date.parse(record.expiresAt);
      return [
        {
          ...base,
          status: "expired",
          // Gone before its expiry means it was revoked, at a time not
          // recorded.
          at: expiresAt <= now ? expiresAt : null,
          reason: null,
        },
      ];
    }
    if (now - createdAt > FAILURE_SHOWN_FOR_MS) return [];
    if (record.failureReason) {
      return [
        {
          ...base,
          status: "failed",
          at: createdAt,
          reason: record.failureReason,
        },
      ];
    }
    // Approved, but the agent never collected its tokens.
    if (record.grantId && now - createdAt > UNCLAIMED_GRANT_TTL_MS) {
      return [
        {
          ...base,
          status: "failed",
          at: createdAt,
          reason: "The agent didn’t finish signing in",
        },
      ];
    }
    return [];
  });

  return {
    connections: sortBy(connections, [
      (connection) => connection.createdAt,
      "desc",
    ]),
    ended: sortBy(ended, [(record) => record.at ?? 0, "desc"]),
  };
}

async function listMcpConnections(userId: string) {
  return (await listAgentConnections(userId)).connections;
}

export const revokeMcpConnectionSchema = z.object({
  grantId: z.string().min(1),
});

// The client's next call gets 401 and it has to authorize again.
async function revokeMcpConnection(
  userId: string,
  input: z.infer<typeof revokeMcpConnectionSchema>,
) {
  const { grantId } = input;
  const oauth = getCapturedOAuthHelpers();
  const ownerIds = await grantOwnerIds(userId);
  // The grant id names one grant under one owner; revoking it under the
  // others finds nothing to delete.
  await Promise.all(
    ownerIds.map((ownerId) => oauth.revokeGrant(grantId, ownerId)),
  );
  await AgentConnectionRepository.deleteForGrant(ownerIds, grantId);
}

export const disconnectAgentSchema = z.object({
  grantIds: z.array(z.string().min(1)).max(100),
  recordIds: z.array(z.string().min(1)).max(100),
});

// One agent on /ai can stand for several grants (an install per device) and
// for past sign-ins; disconnecting it clears all of them, the caller's only.
async function disconnectAgent(
  userId: string,
  input: z.infer<typeof disconnectAgentSchema>,
) {
  for (const grantId of input.grantIds) {
    await revokeMcpConnection(userId, { grantId });
  }
  await AgentConnectionRepository.deleteByIds(
    await grantOwnerIds(userId),
    input.recordIds,
  );
}

export const McpConnectionsService = {
  listAgentConnections,
  listMcpConnections,
  revokeMcpConnection,
  disconnectAgent,
};
