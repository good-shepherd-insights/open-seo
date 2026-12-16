import type { ReactNode } from "react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";

/** A connection whose sign-in Google or Bing refused (revoked or expired):
 *  it still shows its property, but no data loads until someone reconnects.
 *  `children` is the surface's Reconnect action. */
export function ReconnectNotice({
  name,
  children,
}: {
  name: string;
  children?: ReactNode;
}) {
  return (
    <Alert variant="warning">
      <AlertTitle>Your {name} connection expired</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>Reconnect to load your data.</p>
        {children}
      </AlertDescription>
    </Alert>
  );
}
