import { createHmac, timingSafeEqual } from "node:crypto";

function safeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Shopify app proxy query signature. Rejects stale timestamps. */
export function verifyAppProxy(query, secret, now = Math.floor(Date.now() / 1000)) {
  if (!secret || typeof query?.signature !== "string" || !/^[0-9a-f]{64}$/.test(query.signature)) return false;
  if (query.timestamp) {
    const stamp = Number(query.timestamp);
    if (!Number.isFinite(stamp) || Math.abs(now - stamp) > 300) return false;
  }
  const message = Object.keys(query)
    .filter((key) => key !== "signature")
    .sort()
    .map((key) => `${key}=${Array.isArray(query[key]) ? query[key].join(",") : query[key]}`)
    .join("");
  const digest = createHmac("sha256", secret).update(message).digest("hex");
  return safeEqual(digest, query.signature);
}

/** Shopify webhook HMAC over the raw body. Header is standard base64. */
export function verifyWebhookHmac(rawBody, header, secret) {
  if (!secret || typeof header !== "string" || header.length < 20) return false;
  const digest = createHmac("sha256", secret).update(rawBody).digest("base64");
  return safeEqual(digest, header.trim());
}
