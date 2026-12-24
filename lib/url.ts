const TRACKING =
  /^(utm_.*|fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|yclid|twclid|ttclid|igshid|igsh|mc_cid|mc_eid|mkt_tok|_hsenc|_hsmi)$/i;

/** The form used to recognize a page that was saved before. Throws unless it is a web address. */
export function normalizeUrl(input: string): string {
  const url = new URL(input); // also lowercases the host
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Not a web address");
  }
  url.username = "";
  url.password = "";
  // Filter the raw text, so the remaining parameters keep their exact encoding.
  url.search = url.search
    .slice(1)
    .split("&")
    .filter((pair) => pair && !TRACKING.test(pair.split("=")[0]))
    .join("&");
  if (!/^#(\/|!)/.test(url.hash)) url.hash = "";
  return url.href;
}
