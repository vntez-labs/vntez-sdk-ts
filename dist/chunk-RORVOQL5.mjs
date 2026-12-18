import {
  generateCodeChallenge,
  generateCodeVerifier,
  generateState,
  sendRefreshTokenRequest,
  sendRevokeRequest,
  sendTokenRequest
} from "./chunk-YSM74BRM.mjs";

// src/server.ts
import { webcrypto } from "crypto";

// src/session-crypto.ts
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
function deriveKey(secret, purpose) {
  if (!secret || secret.length < 16) {
    throw new Error("sessionSecret must be at least 16 characters");
  }
  return createHash("sha256").update(`vntez-sdk:${purpose}:${secret}`).digest();
}
function sealSession(payload, secret, purpose) {
  const key = deriveKey(secret, purpose);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}
function unsealSession(sealed, secret, purpose) {
  try {
    const parts = sealed.split(".");
    if (parts.length !== 3) return null;
    const [ivStr, tagStr, encStr] = parts;
    const key = deriveKey(secret, purpose);
    const iv = Buffer.from(ivStr, "base64url");
    const tag = Buffer.from(tagStr, "base64url");
    const encrypted = Buffer.from(encStr, "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return JSON.parse(decrypted.toString("utf8"));
  } catch {
    return null;
  }
}
function parseCookies(cookieHeader) {
  const result = /* @__PURE__ */ Object.create(null);
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name) {
      try {
        result[name] = decodeURIComponent(val);
      } catch {
        result[name] = val;
      }
    }
  }
  return result;
}
function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path ?? "/"}`);
  if (options.maxAge !== void 0) parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  if (options.httpOnly !== false) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  parts.push(`SameSite=${options.sameSite ?? "Lax"}`);
  return parts.join("; ");
}

// src/server.ts
function buildServerAuthHeader(config) {
  if (typeof window !== "undefined") throw new Error("Server OAuth is unavailable in browsers");
  if (config.clientType !== "confidential") {
    if ("clientSecret" in config) throw new Error("Public clients cannot authenticate with a secret");
    return void 0;
  }
  if (!config.clientSecret) throw new Error("Confidential client secret is required");
  const encode = (value) => new URLSearchParams({ v: value }).toString().slice(2);
  return `Basic ${btoa(`${encode(config.clientId)}:${encode(config.clientSecret)}`)}`;
}
function exchangeCode(config, options) {
  const authorization = buildServerAuthHeader(config);
  return sendTokenRequest({ clientId: config.clientId, iamUrl: config.iamUrl }, options, authorization);
}
function refreshToken(config, token) {
  const authorization = buildServerAuthHeader(config);
  return sendRefreshTokenRequest({ clientId: config.clientId, iamUrl: config.iamUrl }, token, authorization);
}
function revokeToken(config, token) {
  const authorization = buildServerAuthHeader(config);
  return sendRevokeRequest({ clientId: config.clientId, iamUrl: config.iamUrl }, token, authorization);
}
async function createPkce() {
  const provider = webcrypto;
  const verifier = generateCodeVerifier(provider);
  return { verifier, challenge: await generateCodeChallenge(verifier, provider), state: generateState(provider) };
}

export {
  sealSession,
  unsealSession,
  parseCookies,
  serializeCookie,
  exchangeCode,
  refreshToken,
  revokeToken,
  createPkce
};
