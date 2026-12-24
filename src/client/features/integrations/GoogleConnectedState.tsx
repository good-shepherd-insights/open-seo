import { Button } from "@/client/components/ui/button";
import { ReconnectNotice } from "@/client/features/integrations/ReconnectNotice";

export function GoogleConnectedState({
  property,
  detail,
  email,
  name,
  expired,
  ownGrant,
  onReconnect,
  onChange,
  onDisconnect,
  disconnecting,
  canManage,
  canManageAccounts,
  disabled,
}: {
  property: string;
  detail?: string | null;
  email?: string | null;
  name: string;
  /** Google refused the grant: show it and offer a new sign-in. */
  expired: boolean;
  ownGrant: boolean;
  onReconnect: () => void;
  onChange: () => void;
  onDisconnect: () => void;
  disconnecting: boolean;
  canManage: boolean;
  canManageAccounts: boolean;
  disabled: boolean;
}) {
  return (
    <div className="space-y-4">
      {expired ? (
        <ReconnectNotice
          name={name}
          help={
            ownGrant && canManage
              ? undefined
              : `Ask ${email ?? "the person who connected it"} to reconnect it${canManage ? ", or use Change to connect your own account" : ""}.`
          }
        >
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={onReconnect}
          >
            Reconnect
          </Button>
        </ReconnectNotice>
      ) : null}
      <div className="min-w-0">
        <p className="break-words text-sm font-semibold">
          {property || detail}
        </p>
        {detail ? (
          <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
        ) : null}
        {email ? (
          <p className="mt-1 wrap-anywhere text-sm text-muted-foreground">
            {email}
          </p>
        ) : null}
      </div>
      {canManage || canManageAccounts ? (
        <fieldset
          disabled={disconnecting || disabled}
          className="flex flex-wrap items-center gap-1"
        >
          <Button variant="outline" size="sm" onClick={onChange}>
            {canManage
              ? "Change property or account"
              : "Manage Google accounts"}
          </Button>
          {canManage ? (
            <Button variant="destructive" size="sm" onClick={onDisconnect}>
              {disconnecting ? "Disconnecting…" : "Disconnect project"}
            </Button>
          ) : null}
        </fieldset>
      ) : null}
    </div>
  );
}
