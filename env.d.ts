/**
 * Augment the CloudflareEnv interface declared by @opennextjs/cloudflare.
 * Our custom bindings from wrangler.toml are added here.
 */
declare global {
  interface CloudflareEnv {
    DB: D1Database;
    ENCRYPTION_KEY: string;
    BRALE_ENVIRONMENT: string;
    COMPOSER_ENGINE: Workflow;
    TRIGGER_QUEUE: Queue;
    NEXT_INC_CACHE_KV: KVNamespace;
    WORKER_SELF_REFERENCE: Fetcher;
  }
}

export {};
