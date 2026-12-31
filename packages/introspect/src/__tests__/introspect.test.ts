import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { introspectSqliteSchema } from '../index.ts';

describe('@schemaloom/introspect', () => {
  it('extracts tables, columns, primary keys, and foreign key edges', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`
      CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL);
      CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), amount_cents INTEGER);
    `);

    const schema = introspectSqliteSchema(db);
    assert.equal(schema.length, 2);
    const orders = schema.find((t) => t.name === 'orders')!;
    assert.equal(orders.columns.length, 3);
    assert.deepEqual(orders.foreignKeys[0], {
      fromColumn: 'user_id',
      toTable: 'users',
      toColumn: 'id',
    });
    db.close();
  });
});
