import type { Env } from '../server/store';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SQLInputValue } from 'node:sqlite';

type Sqlite = typeof import('node:sqlite');
/** A small D1 stand-in over Node's SQLite that applies the real migrations. */
export function database(onRead?: (sql: string, rows: unknown[]) => void) {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as Sqlite;
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON');
  const dir = resolve(import.meta.dirname, '../migrations');
  for (const file of readdirSync(dir).sort()) db.exec(readFileSync(resolve(dir, file), 'utf8'));
  const statement = (sql: string, values: SQLInputValue[] = []) => ({
    bind: (...v: (SQLInputValue | ArrayBuffer)[]) =>
      statement(sql, v.map((value) => value instanceof ArrayBuffer ? new Uint8Array(value) : value)),
    first: async () => db.prepare(sql).get(...values) ?? null,
    all: async () => {
      const results = db.prepare(sql).all(...values);
      onRead?.(sql, results);
      return { results };
    },
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...values).changes) } }),
  });
  return {
    prepare: (sql: string) => statement(sql),
    batch: async (list: { run: () => Promise<unknown> }[]) => {
      const out = [];
      for (const s of list) out.push(await s.run());
      return out;
    },
  } as unknown as Env['DB'];
}
