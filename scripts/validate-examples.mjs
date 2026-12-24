import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const schemas = join(root, "spec/schemas");
const ajv = new Ajv2020({
  allErrors: true,
  strict: false,
});
addFormats(ajv);
for (const name of readdirSync(schemas)) {
  if (!name.endsWith(".json") || name === "sacp-error-registry.json") continue;
  const schema = JSON.parse(readFileSync(join(schemas, name), "utf8"));
  ajv.addSchema(schema);
}

function validate(file, schemaId) {
  const data = JSON.parse(readFileSync(file, "utf8"));
  const ok = ajv.validate(schemaId, data);
  if (!ok) {
    console.error(file, schemaId);
    console.error(ajv.errorsText(ajv.errors, { separator: "\n" }));
    process.exitCode = 1;
  } else {
    console.log("ok", file.replace(root + "/", ""));
  }
  return data;
}

const discovery = "https://agenthandelstandard.se/schemas/discovery.schema.json";
const agent = "https://agenthandelstandard.se/schemas/agent-lane.schema.json";
const terms = "https://agenthandelstandard.se/schemas/terms-snapshot.schema.json";
const mandate = "https://agenthandelstandard.se/schemas/mandate.schema.json";
const approval = "https://agenthandelstandard.se/schemas/approval.schema.json";
const outcomes = "https://agenthandelstandard.se/schemas/checkout-outcomes.schema.json";
const laneOutcomes = "https://agenthandelstandard.se/schemas/agent-lane-outcomes.schema.json";
const rest = "https://agenthandelstandard.se/schemas/rest.schema.json";

validate(join(root, "spec/discovery/example-well-known-sacp.json"), discovery);
validate(join(root, "spec/discovery/aeo-extension.example.json"), discovery);
validate(join(root, "spec/examples/example-well-known-sacp.json"), discovery);
validate(join(root, "spec/examples/example-agent-shopping.json"), agent);
validate(join(root, "spec/examples/example-agent-checkout.json"), agent);
validate(join(root, "spec/examples/example-terms-snapshot.json"), terms);
validate(join(root, "spec/examples/example-mandate.json"), mandate);
validate(join(root, "spec/examples/example-standing-mandate.json"), mandate);
validate(join(root, "spec/examples/example-approval.json"), approval);
validate(join(root, "spec/examples/example-checkout-handoff.json"), outcomes);
validate(join(root, "spec/examples/example-checkout-prepared.json"), outcomes);
validate(join(root, "spec/examples/example-checkout-confirmed.json"), outcomes);
validate(join(root, "spec/examples/example-terms-changed.json"), outcomes);
validate(join(root, "spec/examples/example-phase-mismatch.json"), laneOutcomes);
validate(join(root, "spec/examples/example-confirm-request.json"), `${rest}#/$defs/ConfirmRequest`);
validate(join(root, "spec/examples/example-webhook-event.json"), `${rest}#/$defs/WebhookEvent`);
validate(join(root, "spec/examples/example-jwks.json"), `${rest}#/$defs/Jwks`);

for (const name of ["example-signed-request.json", "example-signed-webhook.json"]) {
  const vector = JSON.parse(readFileSync(join(root, "spec/examples", name), "utf8"));
  const body = JSON.parse(vector.body);
  const schema = name.includes("webhook") ? `${rest}#/$defs/WebhookEvent` : `${rest}#/$defs/PrepareRequest`;
  const ok = ajv.validate(schema, body);
  if (!ok) {
    console.error(name, "body", ajv.errorsText(ajv.errors, { separator: "\n" }));
    process.exitCode = 1;
  } else {
    console.log("ok", `spec/examples/${name} body`);
  }
  const jwk = vector.agent_public_jwk || vector.shop_public_jwk;
  if (!ajv.validate(`${rest}#/$defs/Jwk`, jwk)) {
    console.error(name, "jwk", ajv.errorsText(ajv.errors, { separator: "\n" }));
    process.exitCode = 1;
  } else {
    console.log("ok", `spec/examples/${name} jwk`);
  }
}

if (process.exitCode) {
  console.error("example validation failed");
} else {
  console.log("examples match the JSON Schemas");
}
