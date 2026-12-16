import type { ReactNode } from "react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";

/** A connection whose sign-in Google or Bing refused (revoked or expired):
 *  it still shows its property, but no data loads until it is renewed. Only
 *  the grant's owner can renew it, with `children` (the Reconnect action);
 *  anyone else is told whom to ask. */
export function ReconnectNotice({
  name,
  ownGrant,
  ownerEmail,
  children,
}: {
  name: string;
  ownGrant: boolean;
  ownerEmail?: string | null;
  children?: ReactNode;
}) {
  return (
    <Alert variant="warning">
      <AlertTitle>
        {ownGrant ? "Your" : "The"} {name} connection expired
      </AlertTitle>
      <AlertDescription className="space-y-3">
        {ownGrant ? (
          <>
            <p>Reconnect to load your data.</p>
            {children}
          </>
        ) : (
          <p>
            This connection expired. Ask{" "}
            {ownerEmail ?? "the person who connected it"} to reconnect, or use
            Change to connect your own account.
          </p>
        )}
      </AlertDescription>
    </Alert>
  );
}
