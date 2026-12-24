import https from "node:https";
import { isIP } from "node:net";
import { Resolver } from "node:dns/promises";

const BLOCKED_NAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.google.com",
]);

function ipv4ToInt(ip) {
  const parts = ip.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

function inRange(value, start, end) {
  return value >= start && value <= end;
}

/** True for loopback, private, link-local, CGNAT, documentation, multicast and unspecified addresses. */
export function isBlockedAddress(ip) {
  if (typeof ip !== "string") return true;
  const mapped = ip.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isBlockedAddress(mapped[1]);
  if (isIP(ip) === 4) {
    const value = ipv4ToInt(ip);
    if (value === null) return true;
    return (
      inRange(value, ipv4ToInt("0.0.0.0"), ipv4ToInt("0.255.255.255")) ||
      inRange(value, ipv4ToInt("10.0.0.0"), ipv4ToInt("10.255.255.255")) ||
      inRange(value, ipv4ToInt("100.64.0.0"), ipv4ToInt("100.127.255.255")) ||
      inRange(value, ipv4ToInt("127.0.0.0"), ipv4ToInt("127.255.255.255")) ||
      inRange(value, ipv4ToInt("169.254.0.0"), ipv4ToInt("169.254.255.255")) ||
      inRange(value, ipv4ToInt("172.16.0.0"), ipv4ToInt("172.31.255.255")) ||
      inRange(value, ipv4ToInt("192.0.0.0"), ipv4ToInt("192.0.0.255")) ||
      inRange(value, ipv4ToInt("192.0.2.0"), ipv4ToInt("192.0.2.255")) ||
      inRange(value, ipv4ToInt("192.168.0.0"), ipv4ToInt("192.168.255.255")) ||
      inRange(value, ipv4ToInt("198.18.0.0"), ipv4ToInt("198.19.255.255")) ||
      inRange(value, ipv4ToInt("198.51.100.0"), ipv4ToInt("198.51.100.255")) ||
      inRange(value, ipv4ToInt("203.0.113.0"), ipv4ToInt("203.0.113.255")) ||
      inRange(value, ipv4ToInt("224.0.0.0"), ipv4ToInt("255.255.255.255"))
    );
  }
  if (isIP(ip) === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === "::" || normalized === "::1") return true;
    const head = normalized.split(":")[0];
    const first = Number.parseInt(head || "0", 16);
    if (Number.isNaN(first)) return true;
    if ((first & 0xfe00) === 0xfc00) return true;
    if ((first & 0xffc0) === 0xfe80) return true;
    if ((first & 0xff00) === 0xff00) return true;
    return false;
  }
  return true;
}

export function inspectWebhookUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "parse" };
  }
  if (url.protocol !== "https:") return { ok: false, reason: "scheme" };
  if (url.username || url.password) return { ok: false, reason: "userinfo" };
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  if (!host || host.length > 253) return { ok: false, reason: "host" };
  if (BLOCKED_NAMES.has(host)) return { ok: false, reason: "name" };
  if (host.endsWith(".local") || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".localdomain")) {
    return { ok: false, reason: "name" };
  }
  if (/^\d+$/.test(host)) return { ok: false, reason: "decimal-ip" };
  if (isIP(host) && isBlockedAddress(host)) return { ok: false, reason: "address" };
  if (isIP(host) === 0 && host.includes(":")) return { ok: false, reason: "address" };
  return { ok: true, url, host };
}

export async function defaultResolve(hostname) {
  const resolver = new Resolver();
  const records = [];
  const v4 = await resolver.resolve4(hostname).catch(() => []);
  const v6 = await resolver.resolve6(hostname).catch(() => []);
  for (const address of v4) records.push({ address, family: 4 });
  for (const address of v6) records.push({ address, family: 6 });
  return records;
}

export async function resolvePublicAddresses(host, resolve) {
  if (isIP(host)) {
    if (isBlockedAddress(host)) {
      const error = new Error("blocked_address");
      error.code = "ssrf";
      throw error;
    }
    return [{ address: host, family: isIP(host) === 6 ? 6 : 4 }];
  }
  const records = await resolve(host);
  if (!Array.isArray(records) || records.length === 0) {
    const error = new Error("dns");
    error.code = "ssrf";
    throw error;
  }
  for (const record of records) {
    if (!record?.address || isBlockedAddress(record.address)) {
      const error = new Error("blocked_address");
      error.code = "ssrf";
      throw error;
    }
  }
  return records;
}

/**
 * HTTPS request that does not follow redirects and connects only to addresses
 * already checked. No cookies and no Authorization header are sent.
 */
export function pinnedRequest(url, { addresses, method = "GET", headers = {}, body = null, timeoutMs = 8000, maxBytes = 65536 }) {
  const safeHeaders = {};
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if (lower === "authorization" || lower === "cookie" || lower === "proxy-authorization") continue;
    safeHeaders[lower] = value;
  }
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: "https:",
        hostname: url.hostname,
        servername: url.hostname,
        port: url.port || 443,
        path: `${url.pathname}${url.search}`,
        method,
        headers: safeHeaders,
        timeout: timeoutMs,
        lookup(_hostname, options, callback) {
          const address = addresses[0];
          if (!address) {
            callback(new Error("no_address"));
            return;
          }
          if (options.all) callback(null, addresses.map((item) => ({ address: item.address, family: item.family })));
          else callback(null, address.address, address.family);
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400) {
          res.resume();
          const error = new Error("redirect");
          error.code = "ssrf";
          reject(error);
          return;
        }
        const chunks = [];
        let size = 0;
        res.on("data", (chunk) => {
          size += chunk.length;
          if (size > maxBytes) {
            req.destroy(new Error("too_large"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => {
          resolve({ status: res.statusCode, body: Buffer.concat(chunks) });
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

export async function assertPublicHttps(raw, resolve = defaultResolve) {
  const inspected = inspectWebhookUrl(raw);
  if (!inspected.ok) {
    const error = new Error(inspected.reason || "rejected");
    error.code = "ssrf";
    throw error;
  }
  const addresses = await resolvePublicAddresses(inspected.host, resolve);
  return { url: inspected.url, addresses };
}
