import {
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { ArrowUp, Square } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/client/components/ui/input-group";

const MAX_HEIGHT = 160;

export function ChatComposer({
  busy,
  onSend,
  onStop,
}: {
  busy: boolean;
  onSend: (text: string) => void;
  /** Cancels the running turn; while busy the send button becomes Stop. */
  onStop: () => void;
}) {
  const [value, setValue] = useState("");
  const field = useRef<HTMLTextAreaElement | null>(null);

  // Size the field from its text on every change, up to MAX_HEIGHT, then let
  // it scroll inside. Done here rather than with field-sizing so the box and
  // its border always grow with the text instead of the text spilling out.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    const border = el.offsetHeight - el.clientHeight;
    const height = Math.min(el.scrollHeight + border, MAX_HEIGHT);
    el.style.height = `${height}px`;
    el.style.overflowY =
      el.scrollHeight + border > MAX_HEIGHT ? "auto" : "hidden";
  }, [value]);

  function submit() {
    const text = value.trim();
    if (!text || busy) return;
    onSend(text);
    setValue("");
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    submit();
  }

  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      {/* InputGroup dims itself when it holds a disabled control. The empty
          composer disables only Send, so keep the field at full strength. */}
      <InputGroup className="h-auto min-h-11 items-end rounded-[22px] bg-card has-disabled:bg-card has-disabled:opacity-100 dark:has-disabled:bg-input/30">
        <InputGroupTextarea
          ref={field}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={handleKey}
          rows={1}
          aria-label="Message SAM"
          placeholder="Message SAM"
          className="field-sizing-fixed max-h-40 min-h-0 py-2.5 pl-3.5 text-sm leading-relaxed"
        />
        {/* The addon's own -0.3rem pull would leave Send 1.2px from the right
            edge; mr-0 keeps it 6px from the right and bottom, like the top. */}
        <InputGroupAddon
          align="inline-end"
          className="self-end pr-1.5 pb-1.5 has-[>button]:mr-0"
        >
          {busy ? (
            <InputGroupButton
              variant="secondary"
              size="icon-sm"
              className="rounded-full"
              aria-label="Stop"
              onClick={onStop}
            >
              <Square className="size-3.5 fill-current" />
            </InputGroupButton>
          ) : (
            <InputGroupButton
              type="submit"
              variant="ink"
              size="icon-sm"
              className="rounded-full"
              aria-label="Send message"
              disabled={!value.trim()}
            >
              <ArrowUp />
            </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}
