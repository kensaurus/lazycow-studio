/**
 * FILE: server/own.mjs
 * PURPOSE: Where the studio writes what it otherwise keeps beside its code, and whether this is the Microsoft Store version.
 * OVERVIEW: ownDir(root) is the folder of .env, public/mezz (the cut clips), public/stills, public/explainer and
 *           .remotion-public: beside the code, or STUDIO_OWN_DIR when that is set. Windows never lets a program from the
 *           Store write to its own folder, so scripts/store/start.mjs sets it. py/studio/config.py own_dir() has the same rule.
 *           STORE is true in that version (STUDIO_STORE=1): it brings its programs with it and downloads none
 *           (docs/store.md; Store policy 10.2.2).
 * DEPENDENCIES: none
 * USAGE: import { ownDir, STORE } from "./own.mjs";
 * NOTES: Both are read from the environment only: STUDIO_OWN_DIR says where .env is, so it cannot be in .env.
 */
export const ownDir = (/** @type {string} */ root) => process.env.STUDIO_OWN_DIR || root;
export const STORE = process.env.STUDIO_STORE === "1";
/** What a button says that would download a program. The page hides these buttons; this answers a script. */
export const NO_PROGRAMS = "The Microsoft Store version brings its own programs and downloads no others.";
