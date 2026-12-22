import { QueryClient } from "@tanstack/react-query";
import { QueryObserver } from "@tanstack/query-core";
import { describe, expect, it } from "vitest";
import { SAVED_ONLY_HEADER } from "@/shared/saved-results";
import {
  bindSubmittedRuns,
  disarmOnNavigate,
  paidHeaders,
  runOnSubmit,
} from "./SavedResult";

const savedOnly = { [SAVED_ONLY_HEADER]: "1" };
const client = new QueryClient();
client.getQueryCache().subscribe(bindSubmittedRuns);
const open = (queryKey: (string | number)[]) =>
  new QueryObserver(client, { queryKey, enabled: false }).subscribe(() => {});
// Opens a query the way a mounted page does, without fetching it.
const observe = (queryKey: (string | number)[]) =>
  client.getQueryCache().notify({
    type: "observerAdded",
    query: client.getQueryCache().build(client, { queryKey }),
    observer: new QueryObserver(client, { queryKey }),
  });

describe("paidHeaders", () => {
  it("lets only the request a search opens buy, once", () => {
    const queryKey = ["domain-overview", "p1", "example.com", "domain"];
    expect(paidHeaders({ queryKey })).toEqual(savedOnly);

    runOnSubmit([["domain-overview", "p1", "example.com"]]);
    observe(queryKey);
    expect(paidHeaders({ queryKey })).toBeUndefined();
    // Spent: reopening the same search, as back/forward does, never buys.
    expect(paidHeaders({ queryKey })).toEqual(savedOnly);
  });

  it("spends the arm on a cached result: a later filter never buys", () => {
    const cached = ["domain-keywords", "p2", "example.com", 1];
    client.setQueryData(cached, { rows: [] });
    runOnSubmit([["domain-keywords", "p2", "example.com"]]);
    observe(cached);
    const filtered = ["domain-keywords", "p2", "example.com", 2];
    observe(filtered);
    expect(paidHeaders({ queryKey: filtered })).toEqual(savedOnly);
  });

  it("skips a disabled query: the arm waits for the one that loads", () => {
    const hidden = ["backlinksRows", "p3", "example.com"];
    runOnSubmit([["backlinksRows", "p3"]]);
    open(hidden);
    observe(hidden);
    expect(paidHeaders({ queryKey: hidden })).toBeUndefined();
  });

  it("buys once when the submit's own navigation opens the result", () => {
    const queryKey = ["keywordResearch", "p4", "plumber"];
    runOnSubmit([queryKey]);
    disarmOnNavigate();
    observe(queryKey);
    expect(paidHeaders({ queryKey })).toBeUndefined();
    expect(paidHeaders({ queryKey })).toEqual(savedOnly);
  });

  it("never buys after leaving before the result opened", () => {
    const queryKey = ["brand-lookup", "p5", "acme"];
    runOnSubmit([queryKey]);
    disarmOnNavigate(); // the submit's own navigation
    disarmOnNavigate(); // leaving before the query mounted
    disarmOnNavigate(); // coming back
    observe(queryKey);
    expect(paidHeaders({ queryKey })).toEqual(savedOnly);
  });
});
