import { describe, expect, it } from "vitest";
import { clientIp, pickForwardedFor, trustedProxyHops } from "./client-ip";

const h = (o: Record<string, string>) => new Headers(o);

describe("clientIp", () => {
  it("prefers the platform header over everything else", () => {
    expect(
      clientIp(
        h({
          "x-vercel-forwarded-for": "203.0.113.7",
          "x-real-ip": "198.51.100.1",
          "x-forwarded-for": "1.1.1.1, 2.2.2.2",
        }),
      ),
    ).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip", () => {
    expect(clientIp(h({ "x-real-ip": "198.51.100.1" }))).toBe("198.51.100.1");
  });

  it("ignores the spoofable left-most x-forwarded-for entry", () => {
    // Attacker sends "6.6.6.6"; our single proxy appends the real peer.
    expect(clientIp(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" }), 1)).toBe(
      "203.0.113.9",
    );
  });

  it("honours more trusted hops", () => {
    expect(
      clientIp(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.9, 10.0.0.2" }), 2),
    ).toBe("203.0.113.9");
  });

  it("clamps when there are fewer entries than hops", () => {
    expect(pickForwardedFor("203.0.113.9", 3)).toBe("203.0.113.9");
  });

  it("strips ports and brackets, lowercases IPv6", () => {
    expect(clientIp(h({ "x-real-ip": "203.0.113.9:5000" }))).toBe("203.0.113.9");
    expect(clientIp(h({ "x-real-ip": "[2001:DB8::1]:443" }))).toBe("2001:db8::1");
  });

  it("rejects junk and returns unknown", () => {
    expect(clientIp(h({ "x-real-ip": "<script>" }))).toBe("unknown");
    expect(clientIp(h({}))).toBe("unknown");
    expect(clientIp(h({ "x-forwarded-for": " , " }))).toBe("unknown");
  });
});

describe("trustedProxyHops", () => {
  it("defaults to 1 and validates the env value", () => {
    expect(trustedProxyHops(undefined)).toBe(1);
    expect(trustedProxyHops("2")).toBe(2);
    expect(trustedProxyHops("0")).toBe(1);
    expect(trustedProxyHops("abc")).toBe(1);
    expect(trustedProxyHops("99")).toBe(1);
  });
});
