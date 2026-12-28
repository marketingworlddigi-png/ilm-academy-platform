/**
 * The Cloudflare Worker entry point.
 *
 * OpenNext builds the site into `.open-next/worker.js`, which only knows how to answer web requests. The site also has to do work on a
 * timer (queue class and fee reminders, send waiting email, tidy old rows), and a Worker is only woken by a timer if it exports a
 * `scheduled` handler. So this file passes every web request to OpenNext's handler unchanged and adds `scheduled`, which calls the
 * site's own /api/jobs/notifications route with the shared secret. All the real work stays in ordinary, tested site code
 * (src/lib/scheduled.ts and the job route); this file stays small on purpose.
 *
 * This folder is left out of the TypeScript check (tsconfig.json): wrangler bundles it with its own compiler, and `.open-next/worker.js`
 * does not exist until `npm run cf:build` has run, so a check here would pass or fail depending on whether the site was built yet.
 */
import { runScheduled } from "../src/lib/scheduled";

import openNext from "../.open-next/worker.js";

// OpenNext's own Durable Object classes. Nothing is bound to them (the site does not use its cache), but the generated worker exports
// them and this file stays a drop-in replacement for it, so turning that on later is a config change rather than a code change.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "../.open-next/worker.js";

type WorkerEnv = { CRON_SECRET?: string } & Record<string, unknown>;
type WorkerContext = { waitUntil(promise: Promise<unknown>): void; passThroughOnException(): void };
type ScheduledEvent = { cron: string; scheduledTime: number };

const worker = {
  fetch(request: Request, env: WorkerEnv, ctx: WorkerContext): Promise<Response> {
    return openNext.fetch(request, env, ctx);
  },

  /**
   * Awaited, not handed to waitUntil: when this throws, Cloudflare marks the trigger as failed and shows it in the dashboard, which is
   * where a silent scheduler would otherwise go unnoticed.
   */
  async scheduled(event: ScheduledEvent, env: WorkerEnv, ctx: WorkerContext): Promise<void> {
    await runScheduled(event.cron, env.CRON_SECRET, (request) => openNext.fetch(request, env, ctx));
  },
};

export default worker;
