import { describe, expect, it } from "vitest";
import { isAuthorized } from "@/lib/auth/basic";

const expected = { username: "reader", password: "se:cret" };
const basic = (value: string) => `Basic ${Buffer.from(value).toString("base64")}`;

describe("isAuthorized", () => {
  it("accepts the right login, including a colon in the password", () => {
    expect(isAuthorized(basic("reader:se:cret"), expected)).toBe(true);
    expect(isAuthorized(basic("reader:se:cret").replace("Basic", "basic"), expected)).toBe(true);
  });

  it.each([
    ["nothing", null],
    ["a wrong password", basic("reader:wrong")],
    ["a wrong username", basic("other:se:cret")],
    ["no colon", basic("reader")],
    ["another scheme", "Bearer se:cret"],
  ])("refuses %s", (_name, header) => {
    expect(isAuthorized(header, expected)).toBe(false);
  });

  it("refuses everything when no login is configured", () => {
    expect(isAuthorized(basic(":"), {})).toBe(false);
    expect(isAuthorized(basic(":"), { username: "", password: "" })).toBe(false);
  });
});
