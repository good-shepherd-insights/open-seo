import { describe, expect, it } from "vitest";
import { AppError } from "@/server/lib/errors";
import { refusalResponse } from "./http-errors";

describe("refusalResponse", () => {
  it("answers a refusal the person can act on with its status and bare code", async () => {
    const response = refusalResponse(new AppError("BILLING_NOT_LINKED", "x"));
    expect(response.status).toBe(403);
    await expect(response.text()).resolves.toBe("BILLING_NOT_LINKED");
  });

  it("rethrows server faults and anything that is not an AppError", () => {
    const fault = new AppError("INTERNAL_ERROR");
    expect(() => refusalResponse(fault)).toThrow(fault);
    const plain = new Error("boom");
    expect(() => refusalResponse(plain)).toThrow(plain);
  });
});
