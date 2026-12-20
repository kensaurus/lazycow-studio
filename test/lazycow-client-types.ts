/**
 * FILE: test/lazycow-client-types.ts
 * PURPOSE: `npm run typecheck` reads the npm package's types through this file, the way a script that uses them does.
 *          Never run: each line must compile, and each @ts-expect-error must be an error.
 */
import createClient, { StudioError, type Post } from "../packages/lazycow/lib/client";

export async function sample(): Promise<string[]> {
  const studio = createClient({ port: 4317 });
  const { reels } = await studio.overview();
  const approved = reels.filter((r) => r.status === "approved" && r.seconds < 60).map((r) => r.slug);
  const posts: Post[] = await studio.posts();
  const failed = posts.filter((p) => p.status === "failed").map((p) => `${p.network}: ${p.note ?? ""}`);
  const health = await studio.health();
  const waiting: number = health.queue.queued;
  const planned = await studio.post<{ id: number }>("/api/posts/plan", { slug: approved[0], network: "youtube", at: "2027-01-05T19:00" });
  // @ts-expect-error a reel has no such field: a typing mistake is caught
  const typo = reels[0]?.stauts;
  // @ts-expect-error a path starts with a slash
  await studio.get("api/posts");
  const err: unknown = null;
  if (err instanceof StudioError && err.status === 409) failed.push(err.path);
  return [...approved, ...failed, String(waiting + planned.id), String(typo)];
}
