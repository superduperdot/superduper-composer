import { vi } from "vitest";
import type { Database } from "@/lib/db";

interface MockQueryBuilder {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
}

function createChainableMock(terminal: unknown = []) {
  const chain: Record<string, ReturnType<typeof vi.fn>> = {};
  const handler = () =>
    new Proxy(
      {},
      {
        get(_, prop) {
          if (prop === "then") return undefined;
          if (!chain[prop as string]) {
            chain[prop as string] = vi.fn().mockReturnValue(handler());
          }
          return chain[prop as string];
        },
      },
    );

  const proxy = new Proxy(
    {},
    {
      get(_, prop) {
        if (prop === "then") {
          return (resolve: (v: unknown) => void) => resolve(terminal);
        }
        if (!chain[prop as string]) {
          chain[prop as string] = vi.fn().mockReturnValue(handler());
        }
        return chain[prop as string];
      },
    },
  );

  return proxy;
}

/**
 * Creates a mock Database object that tracks calls without hitting D1.
 * Chain methods (`.from()`, `.where()`, `.limit()`) are automatically mocked.
 * Override return values by configuring the mock before use.
 */
export function createTestDb(overrides?: Partial<MockQueryBuilder>): Database {
  const db = {
    select: overrides?.select ?? vi.fn(() => createChainableMock([])),
    insert: overrides?.insert ?? vi.fn(() => createChainableMock()),
    update: overrides?.update ?? vi.fn(() => createChainableMock()),
    delete: overrides?.delete ?? vi.fn(() => createChainableMock()),
  };

  return db as unknown as Database;
}

/**
 * Configures a select mock to return specific rows.
 */
export function mockSelectResult(db: Database, rows: unknown[]) {
  (db.select as ReturnType<typeof vi.fn>).mockReturnValue(
    createChainableMock(rows),
  );
}

/**
 * Pre-populated record helpers for common test scenarios.
 */
export function createPopulatedDb(records: {
  workflows?: unknown[];
  wallets?: unknown[];
  connections?: unknown[];
  sessions?: unknown[];
}) {
  const db = createTestDb();
  const selectFn = db.select as ReturnType<typeof vi.fn>;

  selectFn.mockImplementation(() => {
    const allRecords = [
      ...(records.workflows ?? []),
      ...(records.wallets ?? []),
      ...(records.connections ?? []),
      ...(records.sessions ?? []),
    ];
    return createChainableMock(allRecords);
  });

  return db;
}
