import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { SchemaLoomServer } from '../server.ts';

describe('SchemaLoomServer end-to-end', () => {
  it('exposes ontology context and executes PII-safe SQL queries over MCP', async () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`
      CREATE TABLE customers (id INTEGER PRIMARY KEY, email TEXT, tier TEXT);
      INSERT INTO customers (id, email, tier) VALUES (1, 'a@b.com', 'pro');
    `);

    const server = new SchemaLoomServer(db, {
      annotations: [{ table: 'customers', column: 'email', pii: true }],
      metrics: [
        {
          name: 'pro_customers',
          description: 'Customers on pro tier',
          sqlExpression: "COUNT(*) FILTER (WHERE tier = 'pro')",
          table: 'customers',
        },
      ],
    });
    const { url } = await server.listen(0, '127.0.0.1');

    try {
      const uiRes = await fetch(`${url}/`);
      assert.equal(uiRes.status, 200);
      assert.match(await uiRes.text(), /SCHEMALOOM/);

      const blocked = (await (
        await fetch(`${url}/mcp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: { name: 'query_safe_sql', arguments: { sql: 'SELECT email FROM customers' } },
          }),
        })
      ).json()) as { error?: { message: string } };
      assert.match(blocked.error?.message ?? '', /PII-annotated column/);

      const allowed = (await (
        await fetch(`${url}/mcp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/call',
            params: { name: 'query_safe_sql', arguments: { sql: 'SELECT id, tier FROM customers' } },
          }),
        })
      ).json()) as { result: { content: Array<{ text: string }> } };
      assert.deepEqual(JSON.parse(allowed.result.content[0].text), [{ id: 1, tier: 'pro' }]);

      await fetch(`${url}/api/ontology/annotations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: 'customers', column: 'tier', pii: true }),
      });
      const nowBlocked = (await (
        await fetch(`${url}/api/sql/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sql: 'SELECT tier FROM customers' }),
        })
      ).json()) as { valid: boolean };
      assert.equal(nowBlocked.valid, false);
    } finally {
      await server.close();
      db.close();
    }
  });
});
