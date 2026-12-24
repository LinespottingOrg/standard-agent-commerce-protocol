import { createHash, timingSafeEqual } from "node:crypto";

export const REQUEST_TAG = "sacp-1";
export const WEBHOOK_TAG = "sacp-webhook-1";
export const MAX_VALIDITY_SECONDS = 300;
export const MAX_SKEW_SECONDS = 60;

const ALLOWED_ALGS = new Set(["ed25519", "ecdsa-p256-sha256"]);

const HEADER_NAME = /^[a-z0-9-]+$/;
const DERIVED_NAME = /^@[a-z0-9-]+$/;

/**
 * RFC 7638 SHA-256 thumbprint, base64url without padding.
 * Only the public members of OKP Ed25519 and EC P-256 are accepted.
 */
export function jwkThumbprint(jwk) {
  let members;
  if (jwk?.kty === "OKP" && jwk.crv === "Ed25519" && typeof jwk.x === "string") {
    members = { crv: "Ed25519", kty: "OKP", x: jwk.x };
  } else if (jwk?.kty === "EC" && jwk.crv === "P-256" && typeof jwk.x === "string" && typeof jwk.y === "string") {
    members = { crv: "P-256", kty: "EC", x: jwk.x, y: jwk.y };
  } else {
    return null;
  }
  const canonical = JSON.stringify(members);
  return Buffer.from(createHash("sha256").update(canonical).digest()).toString("base64url");
}

export function publicJwk(jwk) {
  if (!jwk || typeof jwk !== "object") return null;
  const thumb = jwkThumbprint(jwk);
  if (!thumb) return null;
  const pub = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, kid: thumb, use: "sig" };
  if (jwk.kty === "EC") pub.y = jwk.y;
  pub.alg = jwk.kty === "OKP" ? "EdDSA" : "ES256";
  return pub;
}

/**
 * The algorithm is taken from the key type, then compared to the signature
 * parameter. A MAC, "none", or a curve that does not match the parameter
 * never selects a verifier.
 */
export function algForKey(jwk, sigAlg) {
  if (!ALLOWED_ALGS.has(sigAlg)) return null;
  if (typeof sigAlg === "string" && sigAlg.toLowerCase().startsWith("hmac")) return null;
  if (jwk?.kty === "OKP" && jwk.crv === "Ed25519") {
    if (sigAlg !== "ed25519") return null;
    if (jwk.alg && jwk.alg !== "EdDSA" && jwk.alg !== "ed25519" && jwk.alg !== "Ed25519") return null;
    return "ed25519";
  }
  if (jwk?.kty === "EC" && jwk.crv === "P-256") {
    if (sigAlg !== "ecdsa-p256-sha256") return null;
    if (jwk.alg && jwk.alg !== "ES256") return null;
    return "ecdsa-p256-sha256";
  }
  return null;
}

export function parseSignatureInput(field) {
  if (typeof field !== "string") return null;
  const trimmed = field.trim();
  const match = /^([A-Za-z0-9_-]+)=\(([^)]*)\)(;.*)$/.exec(trimmed);
  if (!match) return null;
  const label = match[1];
  const inner = match[2].trim();
  const paramsSrc = match[3];
  const components = [];
  if (inner.length > 0) {
    const parts = inner.split(" ");
    for (const part of parts) {
      const quoted = /^"(@?[a-z0-9-]+)"$/.exec(part);
      if (!quoted) return null;
      const name = quoted[1];
      if (name.startsWith("@")) {
        if (!DERIVED_NAME.test(name)) return null;
      } else if (!HEADER_NAME.test(name)) return null;
      components.push(name);
    }
  }
  if (new Set(components).size !== components.length) return null;
  const params = {};
  const re = /;([a-zA-Z0-9_-]+)=("(?:[^"\\]|\\.)*"|[0-9]+)/g;
  let index = 0;
  let found;
  while ((found = re.exec(paramsSrc))) {
    if (found.index !== index) return null;
    index = found.index + found[0].length;
    if (Object.hasOwn(params, found[1])) return null;
    const raw = found[2];
    if (raw.startsWith('"')) params[found[1]] = raw.slice(1, -1);
    else {
      const num = Number(raw);
      if (!Number.isSafeInteger(num)) return null;
      params[found[1]] = num;
    }
  }
  if (index !== paramsSrc.length) return null;
  const signatureParams = `(${components.map((name) => `"${name}"`).join(" ")})${paramsSrc}`;
  return { label, components, params, signatureParams };
}

export function parseSignatureValue(field, label) {
  if (typeof field !== "string") return null;
  const match = new RegExp(`^${label}=:([A-Za-z0-9_+/=-]+):$`).exec(field.trim());
  if (!match) return null;
  const raw = match[1];
  const buf = raw.includes("+") || raw.includes("/") ? Buffer.from(raw, "base64") : Buffer.from(raw, "base64url");
  if (!buf.length) return null;
  return buf;
}

export function contentDigest(body) {
  const digest = createHash("sha256").update(body).digest("base64");
  return `sha-256=:${digest}:`;
}

export function digestMatches(header, body) {
  if (typeof header !== "string") return false;
  const expected = Buffer.from(contentDigest(body));
  const actual = Buffer.from(header.trim());
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export function buildSignatureBase(components, values, signatureParams) {
  const lines = [];
  for (const name of components) {
    if (!Object.hasOwn(values, name) || values[name] === undefined) return null;
    lines.push(`"${name}": ${values[name]}`);
  }
  lines.push(`"@signature-params": ${signatureParams}`);
  return lines.join("\n");
}

export async function importPublicKey(jwk, alg) {
  // Never pass a private scalar to the verifier, even if a stored JWK has one.
  if (alg === "ed25519") {
    return crypto.subtle.importKey(
      "jwk",
      { kty: "OKP", crv: "Ed25519", x: jwk.x },
      { name: "Ed25519" },
      false,
      ["verify"],
    );
  }
  return crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
}

export async function importPrivateKey(jwk) {
  const alg = algForKey(jwk, jwk.kty === "OKP" ? "ed25519" : "ecdsa-p256-sha256");
  if (!alg || !jwk.d) return null;
  if (alg === "ed25519") {
    return {
      alg,
      key: await crypto.subtle.importKey("jwk", jwk, { name: "Ed25519" }, false, ["sign"]),
    };
  }
  return {
    alg,
    key: await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"],
    ),
  };
}

export async function signBytes(privateJwk, bytes) {
  const imported = await importPrivateKey(privateJwk);
  if (!imported) throw new Error("sign_key");
  const signature = await crypto.subtle.sign(
    imported.alg === "ed25519" ? { name: "Ed25519" } : { name: "ECDSA", hash: "SHA-256" },
    imported.key,
    bytes,
  );
  return { alg: imported.alg, signature: Buffer.from(signature) };
}

export async function verifyBytes(publicJwkValue, alg, signature, bytes) {
  const key = await importPublicKey(publicJwkValue, alg);
  if (!key) return false;
  return crypto.subtle.verify(
    alg === "ed25519" ? { name: "Ed25519" } : { name: "ECDSA", hash: "SHA-256" },
    key,
    signature,
    bytes,
  );
}

/**
 * Verify one RFC 9421 signature for the SACP request or webhook profile.
 * Returns { ok: true, keyid, nonce, expires } or { ok: false, code }.
 */
export async function verifyHttpSignature({
  method,
  targetUri,
  headers,
  body,
  tag,
  now,
  jwk,
}) {
  const parsed = parseSignatureInput(headers["signature-input"]);
  if (!parsed) return { ok: false, code: "signature_invalid" };
  const signature = parseSignatureValue(headers.signature, parsed.label);
  if (!signature) return { ok: false, code: "signature_invalid" };
  const { created, expires, nonce, keyid, alg, tag: sigTag } = parsed.params;
  if (typeof created !== "number" || typeof expires !== "number") return { ok: false, code: "signature_invalid" };
  if (typeof nonce !== "string" || nonce.length < 8 || nonce.length > 128) return { ok: false, code: "signature_invalid" };
  if (typeof keyid !== "string" || typeof alg !== "string" || typeof sigTag !== "string") {
    return { ok: false, code: "signature_invalid" };
  }
  if (sigTag !== tag) return { ok: false, code: "signature_invalid" };
  if (expires < created || expires - created > MAX_VALIDITY_SECONDS) {
    return { ok: false, code: "signature_expired" };
  }
  if (now < created - MAX_SKEW_SECONDS || now > expires + MAX_SKEW_SECONDS) {
    return { ok: false, code: "signature_expired" };
  }
  const resolved = algForKey(jwk, alg);
  if (!resolved) return { ok: false, code: "signature_invalid" };
  const thumb = jwkThumbprint(jwk);
  if (!thumb || thumb !== keyid || (jwk.kid && jwk.kid !== keyid)) {
    return { ok: false, code: "signature_invalid" };
  }

  const hasBody = body.length > 0;
  const covered = new Set(parsed.components);
  const required = ["@method", "@target-uri"];
  if (tag === REQUEST_TAG) required.push("sacp-agent-id");
  if (tag === WEBHOOK_TAG) required.push("content-type", "content-digest", "sacp-webhook-id");
  if (hasBody) required.push("content-type", "content-digest");
  if (headers["idempotency-key"]) required.push("idempotency-key");
  if (headers["if-match"]) required.push("if-match");
  for (const name of required) {
    if (!covered.has(name)) return { ok: false, code: "signature_invalid" };
  }
  if (covered.has("content-digest") && !digestMatches(headers["content-digest"], body)) {
    return { ok: false, code: "signature_invalid" };
  }

  const values = {};
  for (const name of parsed.components) {
    if (name === "@method") values[name] = method.toUpperCase();
    else if (name === "@target-uri") values[name] = targetUri;
    else values[name] = headers[name];
    if (values[name] === undefined) return { ok: false, code: "signature_invalid" };
  }
  const base = buildSignatureBase(parsed.components, values, parsed.signatureParams);
  if (!base) return { ok: false, code: "signature_invalid" };
  let ok = false;
  try {
    ok = await verifyBytes(jwk, resolved, signature, Buffer.from(base, "utf8"));
  } catch {
    ok = false;
  }
  if (!ok) return { ok: false, code: "signature_invalid" };
  return { ok: true, keyid, nonce, expires, created };
}

export async function signHttpMessage({
  method,
  targetUri,
  headers,
  body,
  components,
  privateJwk,
  tag,
  now,
  nonce,
  label,
}) {
  const pub = publicJwk(privateJwk);
  const alg = privateJwk.kty === "OKP" ? "ed25519" : "ecdsa-p256-sha256";
  const created = now;
  const expires = now + MAX_VALIDITY_SECONDS;
  const params = `;created=${created};expires=${expires};nonce="${nonce}";keyid="${pub.kid}";alg="${alg}";tag="${tag}"`;
  const values = {};
  const lowerHeaders = { ...headers };
  if (body.length > 0) lowerHeaders["content-digest"] = contentDigest(body);
  for (const name of components) {
    if (name === "@method") values[name] = method.toUpperCase();
    else if (name === "@target-uri") values[name] = targetUri;
    else values[name] = lowerHeaders[name];
  }
  const signatureParams = `(${components.map((name) => `"${name}"`).join(" ")})${params}`;
  const base = buildSignatureBase(components, values, signatureParams);
  const signed = await signBytes(privateJwk, Buffer.from(base, "utf8"));
  const b64 = signed.signature.toString("base64");
  return {
    "content-digest": lowerHeaders["content-digest"],
    "signature-input": `${label}=${signatureParams}`,
    signature: `${label}=:${b64}:`,
    base,
  };
}
