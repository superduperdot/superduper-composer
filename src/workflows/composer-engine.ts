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

import { WorkflowEntrypoint } from "cloudflare:workers";
import type { WorkflowEvent, WorkflowStep } from "cloudflare:workers";
import {
  executeWorkflow,
  type EnginePayload,
  type EngineEnv,
  type StepRunner,
} from "@/lib/workflow/engine";

export class ComposerEngine extends WorkflowEntrypoint<CloudflareEnv, EnginePayload> {
  async run(event: WorkflowEvent<EnginePayload>, step: WorkflowStep): Promise<void> {
    const engineEnv: EngineEnv = {
      DB: this.env.DB,
      ENCRYPTION_KEY: this.env.ENCRYPTION_KEY,
    };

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

    await executeWorkflow(event.payload, engineEnv, adapter);
  }
}
