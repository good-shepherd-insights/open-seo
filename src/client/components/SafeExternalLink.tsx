import { ExternalLink } from "lucide-react";

import { safeHttpUrl } from "@/shared/safe-url";

export function SafeExternalLink({
  url,
  label,
  className,
}: {
  url: string;
  label: string;
  className: string;
}) {
  const safeUrl = safeHttpUrl(url);
  if (!safeUrl) {
    return <span className={className}>{label}</span>;
  }

  // The last character rides with the icon, so a wrap never leaves the icon alone.
  const chars = Array.from(label);
  const last = chars.pop() ?? "";
  const head = chars.join("");

  return (
    <a className={className} href={safeUrl} target="_blank" rel="noreferrer">
      <span>
        {head}
        <span className="whitespace-nowrap">
          {last}
          <ExternalLink className="ml-1 inline size-3 shrink-0 align-middle" />
        </span>
      </span>
    </a>
  );
}
