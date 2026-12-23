"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/verify.ts
var verify_exports = {};
__export(verify_exports, {
  VntezTokenVerificationError: () => VntezTokenVerificationError,
  createVntezJwtVerifier: () => createVntezJwtVerifier
});
module.exports = __toCommonJS(verify_exports);

// src/modules/verify/jwt-verifier.ts
var VntezTokenVerificationError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "VntezTokenVerificationError";
  }
};
function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
function decodeJson(part) {
  try {
    return JSON.parse(new TextDecoder().decode(decodeBase64Url(part)));
  } catch {
    throw new VntezTokenVerificationError("Malformed JWT");
  }
}
function validRsaKeys(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.keys)) return [];
  return value.keys.filter(
    (key) => Boolean(key && key.kty === "RSA" && typeof key.n === "string" && typeof key.e === "string" && (key.use === void 0 || key.use === "sig") && (key.alg === void 0 || key.alg === "RS256"))
  );
}
function selectKey(keys, kid) {
  const matches = kid ? keys.filter((key) => key.kid === kid) : keys;
  if (matches.length !== 1) throw new VntezTokenVerificationError("No unambiguous RS256 signing key");
  return matches[0];
}
function createVntezJwtVerifier(config) {
  if (!config.issuer?.trim()) throw new Error("JWT verifier requires issuer");
  if (!config.audience?.trim()) throw new Error("JWT verifier requires audience");
  const issuer = config.issuer.replace(/\/+$/, "");
  const jwksUrl = config.jwksUrl || new URL("/.well-known/jwks.json", issuer).href;
  const ttlMs = Math.max(1e3, config.cacheTtlMs ?? 5 * 60 * 1e3);
  const maxStaleMs = Math.max(0, config.maxStaleMs ?? 15 * 60 * 1e3);
  const jwksTimeoutMs = Math.max(250, config.jwksTimeoutMs ?? 3e3);
  const tolerance = Math.max(0, config.clockToleranceSeconds ?? 0);
  const now = config.now ?? Date.now;
  const fetcher = config.fetcher ?? fetch;
  const pinnedKeys = validRsaKeys(config.jwks);
  let cache = pinnedKeys.length ? { keys: pinnedKeys, fetchedAt: now(), expiresAt: now() + ttlMs, retryAfter: 0 } : null;
  async function loadKeys(force = false) {
    const current = now();
    if (!force && cache && current < cache.expiresAt) return cache.keys;
    if (cache && current < cache.retryAfter && current - cache.fetchedAt <= maxStaleMs) return cache.keys;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), jwksTimeoutMs);
      let response;
      try {
        response = await fetcher(jwksUrl, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          redirect: "error",
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }
      if (!response.ok) throw new Error("JWKS request failed");
      const keys = validRsaKeys(await response.json());
      if (!keys.length) throw new Error("JWKS has no supported RS256 keys");
      cache = { keys, fetchedAt: current, expiresAt: current + ttlMs, retryAfter: 0 };
      return keys;
    } catch {
      if (cache && current - cache.fetchedAt <= maxStaleMs) {
        cache.retryAfter = current + 3e4;
        return cache.keys;
      }
      if (pinnedKeys.length) return pinnedKeys;
      throw new VntezTokenVerificationError("Signing keys are unavailable");
    }
  }
  async function verify(token) {
    const parts = token.split(".");
    if (parts.length !== 3 || parts.some((part) => !part)) throw new VntezTokenVerificationError("Malformed JWT");
    const header = decodeJson(parts[0]);
    if (header.alg !== "RS256") throw new VntezTokenVerificationError("Unsupported JWT algorithm");
    let jwk;
    try {
      jwk = selectKey(await loadKeys(), header.kid);
    } catch {
      if (!header.kid) throw new VntezTokenVerificationError("No unambiguous RS256 signing key");
      jwk = selectKey(await loadKeys(true), header.kid);
    }
    let cryptoKey;
    try {
      cryptoKey = await globalThis.crypto.subtle.importKey(
        "jwk",
        jwk,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"]
      );
    } catch {
      throw new VntezTokenVerificationError("Invalid signing key");
    }
    const signatureValid = await globalThis.crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
    if (!signatureValid) throw new VntezTokenVerificationError("Invalid JWT signature");
    const claims = decodeJson(parts[1]);
    const seconds = Math.floor(now() / 1e3);
    if (claims.iss !== issuer || claims.aud !== config.audience || claims.app_id !== claims.aud) {
      throw new VntezTokenVerificationError("JWT issuer or audience mismatch");
    }
    if (typeof claims.sub !== "string" || !claims.sub || !Number.isInteger(claims.iat) || !Number.isInteger(claims.exp)) {
      throw new VntezTokenVerificationError("JWT required claims are invalid");
    }
    if (claims.exp <= seconds - tolerance || claims.iat > seconds + tolerance || claims.nbf !== void 0 && (!Number.isFinite(claims.nbf) || claims.nbf > seconds + tolerance)) {
      throw new VntezTokenVerificationError("JWT is not currently valid");
    }
    return claims;
  }
  async function verifyRequest(request) {
    const authorization = request.headers.get("authorization") ?? "";
    const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
    if (!match) throw new VntezTokenVerificationError("Bearer token is required");
    return verify(match[1]);
  }
  return { verify, verifyRequest };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  VntezTokenVerificationError,
  createVntezJwtVerifier
});
