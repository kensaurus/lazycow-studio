/**
 * FILE: server/quantum.mjs
 * PURPOSE: Are the studio's connections ready for quantum computers? Someone can record encrypted traffic today and open
 *          it years later, unless the two ends agreed their key with a post-quantum method (ML-KEM, FIPS 203).
 * OVERVIEW: lookAtConnections() opens one TLS connection to each service the studio talks to, sends no request, and
 *           reads which key exchange both ends chose. This side offers the post-quantum one first by itself from OpenSSL
 *           3.5 on (Node 24+), so nothing is forced: a service that does not have it yet still works.
 * DEPENDENCIES: node:tls
 * NOTES: Key exchange only. Certificates everywhere are still signed the old way: that matters only once such a computer
 *        exists, not for what is recorded today. Tests: test/door.test.mjs.
 */
import { connect } from "node:tls";

/** Names only, no account: what each connector uses. */
export const SERVICES = [["YouTube, Google", "www.googleapis.com"], ["Facebook, Instagram", "graph.facebook.com"], ["Pinterest", "api.pinterest.com"], ["TikTok", "open.tiktokapis.com"],
  ["Bluesky", "bsky.social"], ["OpenRouter", "openrouter.ai"], ["GitHub", "api.github.com"]];
/** X25519MLKEM768, SecP256r1MLKEM768, …: a group with ML-KEM in it is safe against a quantum computer. */
export const isQuantumSafe = (group = "") => /MLKEM/i.test(group);

/** @returns {Promise<{name: string, host: string, state: "safe" | "classic" | "unknown", group: string}>} */
export const lookAt = (/** @type {string} */ name, /** @type {string} */ host, port = 443, { wait = 6000, ...options } = /** @type {any} */ ({})) => new Promise((ok) => {
  let done = false;
  const say = (/** @type {"safe" | "classic" | "unknown"} */ state, group = "") => { if (done) return; done = true; s.destroy(); ok({ name, host, state, group }); };
  const s = connect({ host, port, servername: host, ...options }, () => {
    const k = /** @type {any} */ (s.getEphemeralKeyInfo()) || {}, group = k.name || k.type || "";
    say(group ? (isQuantumSafe(group) ? "safe" : "classic") : "unknown", group);
  });
  s.setTimeout(wait, () => say("unknown"));
  s.on("error", () => say("unknown"));
});

export async function lookAtConnections(services = SERVICES) {
  const openssl = process.versions.openssl, [a, b] = openssl.split(".").map(Number);
  return { ready: a > 3 || (a === 3 && b >= 5), openssl, node: process.versions.node, services: await Promise.all(services.map(([n, h]) => lookAt(n, h))) };
}
