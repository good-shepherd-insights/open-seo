import type { ReactNode } from "react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";

/** A connection whose sign-in Google or Bing refused (revoked or expired):
 *  it still shows its property, but no data loads until it is renewed. Whoever
 *  can renew it gets `children` (the Reconnect action); anyone else gets
 *  `help`, saying whom to ask. */
export function ReconnectNotice({
  name,
  help,
  children,
}: {
  name: string;
  help?: string;
  children?: ReactNode;
}) {
  return (
    <Alert variant="warning">
      <AlertTitle>The {name} connection expired</AlertTitle>
      <AlertDescription className="space-y-3">
        {help ? (
          <p>{help}</p>
        ) : (
          <>
            <p>Reconnect to load your data.</p>
            {children}
          </>
        )}
      </AlertDescription>
    </Alert>
  );
}
