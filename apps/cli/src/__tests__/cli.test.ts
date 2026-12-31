import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliEntry = resolve(__dirname, '../index.ts');

describe('schemaloom cli', () => {
  it('inspects SQLite schema and validates SQL via CLI', () => {
    const dir = mkdtempSync(resolve(tmpdir(), 'sl-cli-'));
    const dbFile = resolve(dir, 'test.db');
    try {
      const db = new DatabaseSync(dbFile);
      db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, total INTEGER);');
      db.close();

      const out = execFileSync(
        process.execPath,
        ['--conditions=development', cliEntry, 'inspect', dbFile],
        { encoding: 'utf8' }
      );
      const tables = JSON.parse(out) as Array<{ name: string }>;
      assert.equal(tables[0].name, 'orders');

      const valOut = execFileSync(
        process.execPath,
        ['--conditions=development', cliEntry, 'validate', dbFile, 'SELECT id FROM orders'],
        { encoding: 'utf8' }
      );
      const verdict = JSON.parse(valOut) as { valid: boolean; normalizedSql: string };
      assert.equal(verdict.valid, true);
      assert.equal(verdict.normalizedSql, 'SELECT id FROM orders LIMIT 100');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
