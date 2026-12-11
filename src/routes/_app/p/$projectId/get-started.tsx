import { createFileRoute } from "@tanstack/react-router";
import { GetStartedPage } from "@/client/design/get-started/GetStartedPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/get-started")({
  head: () => pageHead("Get started"),
  component: GetStartedRoute,
});

function GetStartedRoute() {
  const { projectId } = Route.useParams();
  return <GetStartedPage key={projectId} projectId={projectId} />;
}
