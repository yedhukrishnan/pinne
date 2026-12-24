import { expect, it } from "vitest";
import { normalizeUrl } from "@/lib/url";

it.each([
  ["https://Example.COM/Path?b=2&a=1", "https://example.com/Path?b=2&a=1"],
  ["https://example.com/?utm_source=x&id=7&fbclid=abc&UTM_Medium=y", "https://example.com/?id=7"],
  ["https://example.com/a?gclid=1", "https://example.com/a"],
  ["https://example.com/a?q=a%20b+c&flag", "https://example.com/a?q=a%20b+c&flag"],
  ["https://example.com/a#section", "https://example.com/a"],
  ["https://example.com/#/inbox/1", "https://example.com/#/inbox/1"],
  ["https://example.com/#!/page", "https://example.com/#!/page"],
  ["https://user:pass@example.com:443/", "https://example.com/"],
])("normalizes %s", (input, expected) => {
  expect(normalizeUrl(input)).toBe(expected);
});

it.each(["ftp://example.com/", "javascript:alert(1)", "nonsense"])("refuses %s", (input) => {
  expect(() => normalizeUrl(input)).toThrow();
});
