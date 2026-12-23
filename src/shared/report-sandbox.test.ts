import { describe, expect, it } from "vitest";
import {
  PRINT_SCRIPT,
  PRINT_SCRIPT_SHA256,
  REPORT_WIDGETS_SRC,
  reportCsp,
  reportDocumentResponse,
} from "./report-sandbox";

describe("report-sandbox", () => {
  // The hash is hardcoded because the CSP needs it synchronously, so editing
  // PRINT_SCRIPT without editing the constant would block the print script and
  // silently break "Export". This is what catches that.
  it("authorizes the print script by the digest of its own text", async () => {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(PRINT_SCRIPT),
    );
    const base64 = btoa(String.fromCharCode(...new Uint8Array(digest)));

    expect(base64).toBe(PRINT_SCRIPT_SHA256);
    expect(reportCsp({ print: true })).toContain(
      `script-src 'sha256-${base64}'`,
    );
  });

  // The widget script is the only script a report with a map runs: the tag
  // the server injects carries the response's nonce, the CSP names that nonce
  // and nothing else, and the tag lands after the doctype where no stored
  // markup can absorb it.
  it("injects the widget script under the response nonce", async () => {
    const response = reportDocumentResponse(
      '<!doctype html><html><body><script>alert(1)</script><script src="x" </body></html>',
      { cacheControl: "no-store", mapGrants: ["grant"] },
    );
    const html = await response.text();
    const csp = response.headers.get("Content-Security-Policy") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];

    expect(nonce).toBeTruthy();
    expect(csp).toContain("sandbox allow-scripts");
    expect(
      html.startsWith(
        `<!doctype html><script nonce="${nonce}" src="${REPORT_WIDGETS_SRC}" data-map-grants="grant" defer></script>`,
      ),
    ).toBe(true);
    expect(html.split(`nonce="${nonce}"`).length).toBe(2);
  });
  // A stored report's own styles never set wrapping, so one long URL ran off
  // the printed page and the phone screen. Both report addresses (/r/<id> and
  // /s/<token>/raw) are served through reportDocumentResponse.
  const OWN_STYLE = "<style>body{overflow-wrap:normal}</style>";
  async function served() {
    const response = reportDocumentResponse(
      `<!doctype html><html><head>${OWN_STYLE}</head><body>https://example.com/AVeryLongUnbrokenPath</body></html>`,
      { cacheControl: "no-store" },
    );
    return response.text();
  }

  it("lets a long word in a report wrap", async () => {
    expect(await served()).toContain(
      "<style>body{overflow-wrap:break-word}</style>",
    );
  });

  // Equal selectors: the later rule wins, so ours must come first.
  it("keeps a report's own wrapping rule", async () => {
    const html = await served();
    const ours = html.indexOf("overflow-wrap:break-word");
    expect(ours).toBeGreaterThan(-1);
    expect(ours).toBeLessThan(html.indexOf(OWN_STYLE));
  });
});
