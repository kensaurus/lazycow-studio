// Types for the lazycow package. Part of Lazycow Studio by kensaurus (https://kensaur.us). Apache-2.0.
// The fields a script can count on. The studio may send more; docs/openapi.yaml describes every route.

export interface ClientOptions {
  /** Full base URL, e.g. "http://127.0.0.1:4317". Wins over port. */
  base?: string;
  /** Studio port. Default: STUDIO_PORT, else the studio's .env, else 4317. */
  port?: number;
  /** API token. Default: STUDIO_API_TOKEN, else the studio's .env. */
  token?: string;
  /** The studio folder whose .env to read. Default: LAZYCOW_DIR, else the folder the setup recorded. */
  dir?: string;
  /** Per-request timeout in ms. Default 120000. */
  timeoutMs?: number;
  /** A fetch implementation (tests, proxies). Default: global fetch. */
  fetch?: typeof fetch;
}

/** Every failure: the studio is not running, it refused (status is the HTTP status), or its answer was cut off or broken. */
export declare class StudioError extends Error {
  /** The HTTP status; 0 when the studio did not answer. An answer that was cut off or is not valid JSON keeps its own, such as 200. */
  status: number;
  path: string;
  /** What the studio sent. A refusal is usually `{ error, code }`. */
  body: unknown;
}

/** A background job: a render, an upload, a scan. "none" = no such job since the studio started. */
export interface Job {
  slug?: string;
  kind?: string;
  status: "queued" | "running" | "done" | "error" | "cancelled" | "none" | (string & {});
  /** 0 to 100. */
  pct?: number;
  label?: string;
  /** Place in the render queue. */
  position?: number | null;
  /** Seconds left, when it can be told. */
  eta?: number | null;
}

/** One thing the studio checked about this computer. */
export interface HealthCheck {
  id: string;
  level: "ok" | "warn" | "bad" | (string & {});
  label: string;
  found: string;
  fix?: string;
}

export interface Health {
  ok: boolean;
  version: string;
  build: string;
  /** The code on disk changed since the studio started. */
  stale: boolean;
  started: string | number;
  restartPending: boolean;
  /** running: the slug being rendered, or null. queued: how many wait. */
  queue: { running: string | null; queued: number };
  machine: { threads: number; cpu: string; ramGb: number; platform: string };
  verdict: string;
  checks: HealthCheck[];
  /** The median time a reel takes here. */
  buildSeconds?: number | null;
}

export interface About {
  name: string;
  version: string;
  author: string;
  homepage: string;
  support: string;
  licence: string;
  credit: string;
  node: string;
  platform: string;
}

/** A reel's place in review. Only "approved" ones can be published, and only a person approves. */
export type ReelStatus = "draft" | "rendered" | "approved" | "rejected" | "reroll" | (string & {});

export interface Reel {
  slug: string;
  title: string;
  theme?: string | null;
  status: ReelStatus;
  seconds: number;
  clips: number;
  rendered?: boolean;
  /** Seconds since 1970. */
  updated?: number | null;
  notes?: string | null;
  faces?: number | null;
  consent?: boolean | number | null;
  music?: string | null;
  /** 0 to 100: how unlike the other reels it is. */
  fresh?: number | null;
  job?: Job | null;
}

export interface Overview {
  reels: Reel[];
  library: Record<string, unknown>;
  filmNext: { theme: string; title: string; need: string; needJa?: string; left: number }[];
}

export type PostStatus = "planned" | "queued" | "scheduled" | "posted" | "failed" | "missing" | "dropped" | "replaced" | "skipped" | (string & {});

export interface Post {
  id: number;
  slug: string;
  network: string;
  status: PostStatus;
  /** When it goes out or went out, with its offset when one was given. */
  at: string;
  url: string | null;
  note: string | null;
  remote_id: string | null;
  created: string | null;
}

export interface Theme {
  title: string;
  /** How many shots it holds. */
  slots: number;
  look?: string | null;
  recipe?: string | null;
  own?: boolean;
}

export interface Project {
  id: string;
  name: string;
  /** The first project, which cannot be taken off the list. */
  main?: boolean;
  color?: string | null;
}

export interface Projects {
  /** The project the running studio has open. */
  running: string;
  active?: string;
  list: Project[];
}

export interface Problem {
  id: string;
  level: string;
  title: string;
  detail?: string | null;
  /** What to press, or where to go. */
  fix?: Record<string, unknown> | null;
  /** When it was first and last seen. */
  first?: string;
  last?: string;
  dismissed?: string | boolean | null;
}

export interface StudioClient {
  readonly base: string;
  /** Any route of docs/openapi.yaml; name the answer's type yourself: `request<{ id: number }>("POST", "/api/posts/plan", …)`. */
  request<T = unknown>(method: string, path: `/${string}`, body?: unknown): Promise<T>;
  get<T = unknown>(path: `/${string}`): Promise<T>;
  post<T = unknown>(path: `/${string}`, body?: unknown): Promise<T>;
  health<T = Health>(): Promise<T>;
  about<T = About>(): Promise<T>;
  overview<T = Overview>(): Promise<T>;
  posts<T = Post[]>(): Promise<T>;
  themes<T = Record<string, Theme>>(): Promise<T>;
  projects<T = Projects>(): Promise<T>;
  problems<T = { items: Problem[] }>(): Promise<T>;
}

export declare function createClient(opts?: ClientOptions): StudioClient;
/** @alias the same function, for `import createClient from "lazycow"` */
export default createClient;
