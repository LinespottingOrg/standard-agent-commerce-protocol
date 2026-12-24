const ZERO_EXP = new Set(["JPY", "KRW", "VND", "XOF", "XAF", "CLP", "ISK", "UGX"]);
const THREE_EXP = new Set(["BHD", "KWD", "OMR", "JOD", "TND"]);

export function exponent(currency) {
  if (ZERO_EXP.has(currency)) return 0;
  if (THREE_EXP.has(currency)) return 3;
  return 2;
}

export function isCurrency(value) {
  return typeof value === "string" && /^[A-Z]{3}$/.test(value);
}

/** Parse a decimal string into minor units. Rejects JSON numbers and exponents. */
export function parseDecimal(amount, exp) {
  if (typeof amount !== "string") return null;
  const match = /^(0|[1-9][0-9]*)(?:\.([0-9]+))?$/.exec(amount);
  if (!match) return null;
  const frac = match[2] ?? "";
  if (frac.length > exp) return null;
  const padded = frac.padEnd(exp, "0");
  try {
    return BigInt(match[1] + (exp ? padded : ""));
  } catch {
    return null;
  }
}

export function formatDecimal(minor, exp) {
  const neg = minor < 0n;
  const value = neg ? -minor : minor;
  if (exp === 0) return (neg ? "-" : "") + value.toString();
  const raw = value.toString().padStart(exp + 1, "0");
  return (neg ? "-" : "") + raw.slice(0, -exp) + "." + raw.slice(-exp);
}

export function multiply(unitMinor, qty) {
  return unitMinor * BigInt(qty);
}

export function add(a, b) {
  return a + b;
}
