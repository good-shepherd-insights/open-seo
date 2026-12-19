import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { handleZitadelEvent } from "@/server/zitadel/events";

export const Route = createFileRoute("/api/zitadel/events")({
  server: {
    handlers: { POST: ({ request }) => handleZitadelEvent(request, env) },
  },
});
