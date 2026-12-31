import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import { introspectSqliteSchema } from '@schemaloom/introspect';
import {
  renderOntologyPromptContext,
  validateOntologySql,
  type ColumnAnnotation,
  type SemanticMetric,
  type SemanticOntology,
} from '@schemaloom/ontology';

async function readJson<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return (raw ? JSON.parse(raw) : {}) as T;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function renderUiHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>SchemaLoom — Semantic Ontology & Safe SQL Layer</title>
  <style>
    body { margin: 0; font-family: ui-sans-serif, system-ui, sans-serif; background: #090c10; color: #e5e7eb; padding: 24px; }
    .card { background: #11161d; border: 1px solid #1f2937; border-radius: 12px; padding: 16px; margin-bottom: 16px; }
    pre { background: #0b1017; border: 1px solid #1f2937; border-radius: 8px; padding: 12px; color: #93c5fd; }
  </style>
</head>
<body>
  <h1>SCHEMALOOM — Semantic SQL Ontology</h1>
  <div class="card"><pre id="ctx">Loading ontology...</pre></div>
  <script>
    fetch('/api/ontology').then(r => r.json()).then(d => {
      document.getElementById('ctx').textContent = d.promptContext;
    });
  </script>
</body>
</html>`;
}

export class SchemaLoomServer {
  private readonly db: DatabaseSync;
  private readonly annotations: ColumnAnnotation[];
  private readonly metrics: SemanticMetric[];
  private server?: Server;

  constructor(
    db: DatabaseSync,
    options: { annotations?: ColumnAnnotation[]; metrics?: SemanticMetric[] } = {}
  ) {
    this.db = db;
    this.annotations = options.annotations ?? [];
    this.metrics = options.metrics ?? [];
  }

  getOntology(): SemanticOntology {
    return {
      tables: introspectSqliteSchema(this.db),
      annotations: this.annotations,
      metrics: this.metrics,
    };
  }

  async listen(port = 4530, host = '127.0.0.1'): Promise<{ port: number; url: string }> {
    this.server = createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const path = url.pathname;

      try {
        if (req.method === 'GET' && path === '/') {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(renderUiHtml());
          return;
        }
        if (req.method === 'GET' && path === '/api/ontology') {
          const ontology = this.getOntology();
          sendJson(res, 200, {
            ontology,
            promptContext: renderOntologyPromptContext(ontology),
          });
          return;
        }
        if (req.method === 'POST' && path === '/api/ontology/metrics') {
          const metric = await readJson<SemanticMetric>(req);
          this.metrics.push(metric);
          sendJson(res, 201, { metric });
          return;
        }
        if (req.method === 'POST' && path === '/api/ontology/annotations') {
          const annotation = await readJson<ColumnAnnotation>(req);
          this.annotations.push(annotation);
          sendJson(res, 201, { annotation });
          return;
        }
        if (req.method === 'POST' && path === '/api/sql/validate') {
          const body = await readJson<{ sql: string }>(req);
          sendJson(res, 200, validateOntologySql(body.sql, this.getOntology()));
          return;
        }
        if (req.method === 'POST' && path === '/mcp') {
          const rpc = await readJson<{
            id?: number | string;
            method: string;
            params?: { name?: string; arguments?: Record<string, unknown> };
          }>(req);

          if (rpc.method === 'tools/list') {
            sendJson(res, 200, {
              jsonrpc: '2.0',
              id: rpc.id,
              result: {
                tools: [
                  { name: 'describe_ontology', inputSchema: { type: 'object', properties: {} } },
                  {
                    name: 'query_safe_sql',
                    inputSchema: {
                      type: 'object',
                      properties: { sql: { type: 'string' } },
                      required: ['sql'],
                    },
                  },
                ],
              },
            });
            return;
          }

          if (rpc.method === 'tools/call') {
            const name = rpc.params?.name;
            if (name === 'describe_ontology') {
              const ctx = renderOntologyPromptContext(this.getOntology());
              sendJson(res, 200, {
                jsonrpc: '2.0',
                id: rpc.id,
                result: { content: [{ type: 'text', text: ctx }] },
              });
              return;
            }
            if (name === 'query_safe_sql') {
              const sql = String(rpc.params?.arguments?.sql ?? '');
              const check = validateOntologySql(sql, this.getOntology());
              if (!check.valid || !check.normalizedSql) {
                sendJson(res, 200, {
                  jsonrpc: '2.0',
                  id: rpc.id,
                  error: { code: -32003, message: check.reason ?? 'Blocked by SchemaLoom' },
                });
                return;
              }
              const rows = this.db.prepare(check.normalizedSql).all();
              sendJson(res, 200, {
                jsonrpc: '2.0',
                id: rpc.id,
                result: { content: [{ type: 'text', text: JSON.stringify(rows) }] },
              });
              return;
            }
          }
        }
        sendJson(res, 404, { error: 'Not found' });
      } catch (err) {
        sendJson(res, 500, { error: (err as Error).message });
      }
    });

    await new Promise<void>((resolve) => this.server!.listen(port, host, resolve));
    const addr = this.server.address() as { port: number };
    return { port: addr.port, url: `http://${host}:${addr.port}` };
  }

  async close(): Promise<void> {
    if (this.server) {
      await new Promise<void>((resolve, reject) =>
        this.server!.close((e) => (e ? reject(e) : resolve()))
      );
    }
  }
}
