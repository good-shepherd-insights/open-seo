import { readFileSync } from "node:fs";
import ts from "typescript";
import { expect, test } from "vitest";
import { z } from "zod";

const configSchema = z.object({
  workflows: z.array(z.object({ binding: z.string(), class_name: z.string() })),
  durable_objects: z.object({
    bindings: z.array(z.object({ name: z.string(), class_name: z.string() })),
  }),
});
type Config = z.infer<typeof configSchema>;

// typescript's JSON reader accepts the comments and trailing commas in .jsonc.
function readConfig<T extends z.ZodType>(path: string, schema: T): z.infer<T> {
  const parsed = ts.parseConfigFileTextToJson(path, readFileSync(path, "utf8"));
  return schema.parse(parsed.config);
}

function bindings(config: Config) {
  return [
    ...config.workflows.map((w) => `${w.binding}:${w.class_name}`),
    ...config.durable_objects.bindings.map((d) => `${d.name}:${d.class_name}`),
  ];
}

// The Docker edition is built from wrangler.standalone.json. A workflow or
// object added only to wrangler.jsonc leaves its binding undefined on Docker,
// as LOCAL_RANK_WORKFLOW was when Local SEO shipped.
test("the Docker edition declares every workflow and object hosted has", () => {
  const standalone = bindings(
    readConfig("wrangler.standalone.json", configSchema),
  );
  for (const binding of bindings(readConfig("wrangler.jsonc", configSchema)))
    expect(standalone).toContain(binding);
});

const servicesSchema = z.object({
  services: z.array(
    z.object({
      binding: z.string(),
      service: z.string(),
      entrypoint: z.string().optional(),
    }),
  ),
});

// Both workers charge credits (the audit worker settles site audits), and
// billing-management answers them only by this binding.
test("every worker that bills declares the same BILLING binding", () => {
  const billingOf = (path: string) =>
    readConfig(path, servicesSchema).services.find(
      (s) => s.binding === "BILLING",
    );
  expect(billingOf("wrangler.jsonc")).toEqual({
    binding: "BILLING",
    service: "billing-management",
    entrypoint: "Api",
  });
  expect(billingOf("wrangler.audit.jsonc")).toEqual(
    billingOf("wrangler.jsonc"),
  );
});
