import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/client/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/client/components/ui/input-group";
import { Progress } from "@/client/components/ui/progress";
import {
  AutoReloadNotice,
  UpdateCardButton,
} from "@/client/features/billing/AutoReloadNotice";
import { billingAccountQueryOptions } from "@/client/features/billing/billingAccountQuery";
import { parseUsdAmount } from "@/client/features/billing/HostedBillingContentUtils";
import { useCreditBalance } from "@/client/features/billing/useCreditBalance";
import {
  getErrorCode,
  getStandardErrorMessage,
} from "@/client/lib/error-messages";
import { queryClient } from "@/client/tanstack-db";
import { setAutoReload } from "@/serverFunctions/billing";
import {
  AUTO_RELOAD_DEFAULTS,
  AUTO_RELOAD_MAX_MONTHLY_USD,
  AUTO_RELOAD_THRESHOLD_USD,
  isAutoReloadBudgetSpent,
  AUTO_RELOAD_MAX_USD,
  AUTO_RELOAD_MIN_USD,
  formatUsd,
  formatUsdCents,
  type AutoReloadSettings as AutoReloadValues,
} from "@/shared/billing";

type AutoReload = NonNullable<
  ReturnType<typeof useCreditBalance>["autoReload"]
>;

const STATE_LABELS: Record<
  ReturnType<typeof useCreditBalance>["autoReloadState"],
  {
    label: string;
    variant: "secondary" | "success" | "destructive" | "warning";
  }
> = {
  off: { label: "Off", variant: "secondary" },
  on: { label: "On", variant: "success" },
  card_failed: { label: "Not working", variant: "destructive" },
  failed: { label: "Not working", variant: "destructive" },
  budget_spent: { label: "Paused", variant: "warning" },
};

/**
 * The auto-reload card on the billing page. Collapsed, it says what is set
 * and offers Turn on or Edit; the amounts open only when asked for. Turning
 * on can charge the first reload right away (the server buys it before
 * enabling); the button says so. A failed reload or a spent budget shows a
 * notice even while collapsed, the latter with a one-click raise.
 * Owner-only at the call site, as the server enforces.
 */
export function AutoReloadSettings() {
  const {
    topUpRemaining,
    refillDate,
    autoReload: saved,
    autoReloadState,
    autoReloadPrimesOnEnable: chargesNow,
  } = useCreditBalance();
  // The saved control while it is on; null when off or never set up.
  const on = saved?.enabled ? saved : null;

  const savedFields = () => ({
    amountUsd: String(saved?.amountUsd ?? AUTO_RELOAD_DEFAULTS.amountUsd),
    monthlyLimitUsd: String(
      saved?.monthlyLimitUsd ?? AUTO_RELOAD_DEFAULTS.monthlyLimitUsd,
    ),
  });
  const [editing, setEditing] = useState(false);
  const [fields, setFields] =
    useState<Record<keyof AutoReloadValues, string>>(savedFields);

  const amount = parseUsdAmount(fields.amountUsd, {
    fallback: saved?.amountUsd ?? AUTO_RELOAD_DEFAULTS.amountUsd,
  });
  const budget = parseUsdAmount(fields.monthlyLimitUsd, {
    min: amount.parsed,
    max: AUTO_RELOAD_MAX_MONTHLY_USD,
    fallback: saved?.monthlyLimitUsd ?? AUTO_RELOAD_DEFAULTS.monthlyLimitUsd,
  });
  const values: AutoReloadValues = {
    amountUsd: amount.parsed,
    monthlyLimitUsd: budget.parsed,
  };
  const isValid = amount.isValid && budget.isValid;
  const isDirty =
    !on ||
    on.amountUsd !== values.amountUsd ||
    on.monthlyLimitUsd !== values.monthlyLimitUsd;
  // The server decides whether saving buys the first reload now (also the
  // retry after a failed one), and the page shows that same decision.
  const budgetUnderSpend = isBudgetUnderSpend(saved, values.monthlyLimitUsd);
  const canSubmit = isValid && !budgetUnderSpend;
  const hint = hintCopy({
    saved,
    on,
    values,
    isValid,
    chargesNow,
    topUpRemaining,
  });

  const mutation = useMutation({
    mutationFn: (
      input: { enabled: false } | ({ enabled: true } & AutoReloadValues),
    ) => setAutoReload({ data: input }),
    // Errors show inline, with the portal when the card is the problem.
    meta: { errorToast: false },
    onSuccess: (_, input) => {
      void queryClient.invalidateQueries({
        queryKey: billingAccountQueryOptions().queryKey,
      });
      setEditing(false);
      toast.success(input.enabled ? "Auto-reload is on" : "Auto-reload is off");
    },
  });
  const saving = mutation.isPending && Boolean(mutation.variables?.enabled);
  const turningOff = mutation.isPending && !saving;

  const save = (next: AutoReloadValues) => {
    setFields({
      amountUsd: String(next.amountUsd),
      monthlyLimitUsd: String(next.monthlyLimitUsd),
    });
    mutation.mutate({ enabled: true, ...next });
  };

  const openForm = () => {
    setFields(savedFields());
    mutation.reset();
    setEditing(true);
  };

  const saveLabel = chargesNow
    ? `${on ? "Retry" : "Turn on"} and buy ${formatUsd(values.amountUsd)} now`
    : on
      ? "Save"
      : "Turn on auto-reload";

  const notice = saved ? (
    <AutoReloadNotice
      saved={saved}
      state={autoReloadState}
      canRetry={chargesNow}
      resetDate={refillDate}
      // The raise is the plain save; when saving would charge the card,
      // the form's button says so and is the way to do it.
      onRaise={
        on && !chargesNow
          ? (monthlyLimitUsd) =>
              save({ amountUsd: on.amountUsd, monthlyLimitUsd })
          : undefined
      }
      pending={mutation.isPending}
    />
  ) : null;

  return (
    <Card size="lg">
      <CardHeader>
        <CardTitle>
          <h2>Auto-reload</h2>
        </CardTitle>
        <CardAction>
          <Badge variant={STATE_LABELS[autoReloadState].variant}>
            {STATE_LABELS[autoReloadState].label}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p>
          {on
            ? `Adds ${formatUsd(on.amountUsd)} when top-ups drop to ${formatUsd(AUTO_RELOAD_THRESHOLD_USD)}.`
            : `Buy more automatically when top-ups drop to ${formatUsd(AUTO_RELOAD_THRESHOLD_USD)}.`}
        </p>
        {on ? (
          <div className="space-y-1.5">
            <p className="flex justify-between gap-3">
              <span>Monthly budget</span>
              <span className="tabular-nums">
                {formatUsdCents(on.spentUsd)} of {formatUsd(on.monthlyLimitUsd)}
              </span>
            </p>
            <Progress
              aria-label="Monthly budget used"
              value={Math.min(on.spentUsd / on.monthlyLimitUsd, 1) * 100}
            />
            {refillDate ? (
              <p className="text-muted-foreground">Resets {refillDate}</p>
            ) : null}
          </div>
        ) : null}
        {notice}
        {editing ? (
          <div className="space-y-3">
            <div className="grid gap-3">
              <AmountField
                id="auto-reload-amount"
                label="Add each time"
                value={fields.amountUsd}
                error={
                  amount.isValid
                    ? undefined
                    : `Enter between ${formatUsd(AUTO_RELOAD_MIN_USD)}–${formatUsd(AUTO_RELOAD_MAX_USD)}.`
                }
                onChange={(value) =>
                  setFields((prev) => ({ ...prev, amountUsd: value }))
                }
              />
              <AmountField
                id="auto-reload-budget"
                label="Monthly budget"
                value={fields.monthlyLimitUsd}
                error={
                  budget.isValid
                    ? undefined
                    : `Enter between ${formatUsd(amount.parsed)}–${formatUsd(AUTO_RELOAD_MAX_MONTHLY_USD)}.`
                }
                onChange={(value) =>
                  setFields((prev) => ({ ...prev, monthlyLimitUsd: value }))
                }
              />
            </div>
            <p className="text-xs text-muted-foreground">
              The budget caps what you spend on top-up credits each month,
              including ones you buy yourself.
            </p>

            {hint ? <p className="text-xs text-warning">{hint}</p> : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                pending={saving}
                disabled={mutation.isPending || !canSubmit}
                onClick={() =>
                  // Nothing to change and nothing to retry: just close.
                  isDirty || chargesNow ? save(values) : setEditing(false)
                }
              >
                {saveLabel}
              </Button>
              <Button
                variant="ghost"
                disabled={mutation.isPending}
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
              {on ? (
                <Button
                  variant="ghost"
                  className="text-destructive"
                  pending={turningOff}
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ enabled: false })}
                >
                  Turn off auto-reload
                </Button>
              ) : null}
            </div>

            {mutation.isError ? (
              <div className="space-y-2">
                <p role="alert" className="text-sm text-destructive">
                  {getStandardErrorMessage(
                    mutation.error,
                    "We couldn't save auto-reload. Please try again.",
                  )}
                </p>
                {getErrorCode(mutation.error) === "PAYMENT_METHOD_REQUIRED" ? (
                  <UpdateCardButton />
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        {editing ? null : (
          <div>
            <Button variant="outline" onClick={openForm}>
              {!on ? "Turn on" : chargesNow ? "Retry" : "Edit"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Autumn keeps the cycle's top-up spend while auto-reload is off, so a
// budget the spend already reaches pauses the credits at once, and a turn-on
// that buys now would buy credits that cannot be used. The server refuses
// it; the page says so first.
function isBudgetUnderSpend(saved: AutoReload | null, monthlyLimitUsd: number) {
  return (
    saved !== null &&
    saved.spentUsd > 0 &&
    isAutoReloadBudgetSpent(saved.spentUsd, monthlyLimitUsd)
  );
}

/** The amber line under the fields: a budget the spend has reached (unless
 *  the notice above already says it), else what saving charges now. */
function hintCopy({
  saved,
  on,
  values,
  isValid,
  chargesNow,
  topUpRemaining,
}: {
  saved: AutoReload | null;
  on: AutoReload | null;
  values: AutoReloadValues;
  isValid: boolean;
  chargesNow: boolean;
  topUpRemaining: number;
}) {
  if (
    saved &&
    isBudgetUnderSpend(saved, values.monthlyLimitUsd) &&
    (!on || values.monthlyLimitUsd !== on.monthlyLimitUsd)
  ) {
    return `You've already spent ${formatUsdCents(saved.spentUsd)} on top-up credits this month. Set a budget of at least ${formatUsd(Math.ceil(saved.spentUsd + AUTO_RELOAD_THRESHOLD_USD))} to keep going.`;
  }
  if (!chargesNow || !isValid) return null;
  if (on) {
    return `Retrying charges your card ${formatUsd(values.amountUsd)} now.`;
  }
  if (topUpRemaining > 0) {
    return `Your top-up credits are already at ${formatUsdCents(topUpRemaining)}, so turning this on buys ${formatUsd(values.amountUsd)} now.`;
  }
  return `You have no top-up credits yet, so turning this on buys ${formatUsd(values.amountUsd)} now. They're used after your monthly credits run out.`;
}

function AmountField({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <Field data-invalid={error !== undefined}>
      <FieldLabel htmlFor={id} className="text-xs">
        {label}
      </FieldLabel>
      <InputGroup>
        <InputGroupAddon>$</InputGroupAddon>
        <InputGroupInput
          id={id}
          type="number"
          step={1}
          inputMode="numeric"
          aria-invalid={error !== undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </InputGroup>
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}
