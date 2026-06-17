/**
 * Augment the CloudflareEnv interface declared by @opennextjs/cloudflare.
 * Our custom bindings from wrangler.toml are added here.
 */
declare global {
  interface CloudflareEnv {
    DB: D1Database;
    ENCRYPTION_KEY: string;
    BRALE_ENVIRONMENT: string;
  }
}

export {};
