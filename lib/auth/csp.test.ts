import { describe, expect, it } from "vitest";
import { buildCsp, createNonce } from "./csp";

describe("csp", () => {
  it("creates unique base64 nonces", () => {
    const a = createNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(createNonce()).not.toBe(a);
  });

  it("uses nonce + strict-dynamic for scripts, no eval in production", () => {
    const csp = buildCsp("abc");
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    // A nonce in style-src would make browsers ignore 'unsafe-inline'.
    expect(csp).toMatch(/style-src 'self' 'unsafe-inline';/);
  });

  it("allows eval only in development", () => {
    expect(buildCsp("abc", true)).toContain("'unsafe-eval'");
  });
});
