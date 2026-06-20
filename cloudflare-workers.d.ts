/**
 * Type stubs for Cloudflare Workers virtual modules.
 * These types are provided at runtime by the Wrangler bundler but are not
 * available during plain `tsc` compilation.
 */

declare module "cloudflare:workers" {
  export abstract class WorkflowEntrypoint<Env = unknown, Params = unknown> {
    readonly env: Env;
    abstract run(event: WorkflowEvent<Params>, step: WorkflowStep): Promise<void>;
  }

  export interface WorkflowEvent<T = unknown> {
    payload: T;
    timestamp: Date;
    instanceId: string;
  }

  export interface WorkflowStep {
    do<T>(name: string, callback: () => Promise<T>): Promise<T>;
    do<T>(name: string, config: { retries?: { limit: number; backoff?: string }; timeout?: string }, callback: () => Promise<T>): Promise<T>;
    sleep(name: string, duration: string | number): Promise<void>;
    waitForEvent(name: string, options: { type: string; timeout: string }): Promise<unknown>;
  }
}

interface MessageBatch<T = unknown> {
  readonly messages: Message<T>[];
  readonly queue: string;
  ackAll(): void;
  retryAll(): void;
}

interface Message<T = unknown> {
  readonly body: T;
  readonly id: string;
  readonly timestamp: Date;
  ack(): void;
  retry(): void;
}
