/**
 * ComposerEngine WorkflowEntrypoint.
 *
 * This is the Cloudflare Workflows V2 class that gets bound in wrangler.toml.
 * It delegates to the engine logic in src/lib/workflow/engine.ts.
 *
 * Each workflow run becomes a Workflow instance with:
 * - Steps that are automatically retried and memoized
 * - Sleep that survives process restarts
 * - waitForEvent for approval gates
 */

import {
  executeWorkflow,
  type EnginePayload,
  type StepRunner,
} from "@/lib/workflow/engine";

// WorkflowEntrypoint is available as a global in the Cloudflare Workers runtime
// when using Workflows V2. The types come from wrangler/cloudflare-workers-types.

interface WorkflowEvent<T = unknown> {
  payload: T;
  timestamp: Date;
  id: string;
}

interface WorkflowStep {
  do<T>(name: string, callback: () => Promise<T>): Promise<T>;
  do<T>(name: string, config: { retries?: { limit: number; backoff: string; delay?: string } }, callback: () => Promise<T>): Promise<T>;
  sleep(name: string, duration: string): Promise<void>;
  sleepUntil(name: string, timestamp: Date | string): Promise<void>;
  waitForEvent(name: string, options: { type: string; timeout: string | number }): Promise<unknown>;
}

interface Env {
  DB: CloudflareEnv["DB"];
  ENCRYPTION_KEY: string;
  COMPOSER_ENGINE: unknown;
}

export class ComposerEngine {
  private env: Env;

  constructor(env: Env) {
    this.env = env;
  }

  async run(event: WorkflowEvent<EnginePayload>, step: WorkflowStep): Promise<void> {
    const adapter: StepRunner = {
      doStep: async <T>(name: string, fn: () => Promise<T>, opts?: { retries?: { limit: number; backoff: string } }): Promise<T> => {
        if (opts?.retries) {
          return step.do(name, { retries: opts.retries }, fn);
        }
        return step.do(name, fn);
      },
      sleep: async (name: string, duration: string) => {
        await step.sleep(name, duration);
      },
      waitForEvent: async (name: string, opts: { event: string; timeout: string }) => {
        return step.waitForEvent(name, { type: opts.event, timeout: opts.timeout });
      },
    };

    await executeWorkflow(event.payload, this.env, adapter);
  }
}
