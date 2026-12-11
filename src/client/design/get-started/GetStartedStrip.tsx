import { Link } from "@tanstack/react-router";
import { useSetupProgress } from "./useSetupProgress";

/** The dashboard's one line for Get started; opens the page. Gone once all is done. */
export function GetStartedStrip({ projectId }: { projectId: string }) {
  const { loaded, doneCount, leftCount } = useSetupProgress(projectId);
  if (!loaded || leftCount === 0) return null;
  return (
    <section aria-label="Onboarding checklist" className="rounded-xl bg-card">
      <Link
        to="/p/$projectId/get-started"
        params={{ projectId }}
        className="flex min-h-15 w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-2.5"
      >
        <span className="font-medium">Get started</span>
        <span className="text-sm text-muted-foreground">
          {doneCount} completed, {leftCount} left
        </span>
      </Link>
    </section>
  );
}
