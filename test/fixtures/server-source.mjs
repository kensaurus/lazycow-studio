/**
 * FILE: test/fixtures/server-source.mjs
 * PURPOSE: The studio server's own code as text, for the tests that pin a line of it: server/review.mjs followed by every
 *          file in server/routes/, so a route is found wherever it lives and a "never" holds for all of them.
 * USAGE: import { serverSource } from "./fixtures/server-source.mjs"; assert.match(serverSource(), /.../)
 */
import { readdirSync, readFileSync } from "node:fs";

const server = new URL("../../server/", import.meta.url);

/** @returns {string} the files joined, line ends as LF */
export function serverSource() {
  const routes = readdirSync(new URL("routes/", server)).filter((f) => f.endsWith(".mjs")).sort().map((f) => `routes/${f}`);
  return ["review.mjs", ...routes].map((f) => readFileSync(new URL(f, server), "utf8").replace(/\r\n/g, "\n")).join("\n");
}
