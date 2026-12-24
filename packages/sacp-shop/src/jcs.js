/**
 * RFC 8785 (JCS) for the values this profile hashes: objects, arrays,
 * strings, integers, booleans and null. Floating point is rejected.
 * Object members are sorted by UTF-16 code unit, which matches byte order
 * for the ASCII keys used in a terms snapshot.
 */
export function jcs(value) {
  return encode(value);
}

function encode(value) {
  if (value === null) return "null";
  const t = typeof value;
  if (t === "boolean") return value ? "true" : "false";
  if (t === "string") return JSON.stringify(value);
  if (t === "number") {
    if (!Number.isInteger(value) || !Number.isSafeInteger(value)) {
      throw new Error("jcs_number");
    }
    return String(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => encode(item)).join(",") + "]";
  }
  if (t === "object") {
    const keys = Object.keys(value).sort();
    return "{" + keys.map((key) => JSON.stringify(key) + ":" + encode(value[key])).join(",") + "}";
  }
  throw new Error("jcs_type");
}
