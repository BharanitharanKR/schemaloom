#!/usr/bin/env node
import { DatabaseSync } from 'node:sqlite';
import { introspectSqliteSchema } from '@schemaloom/introspect';
import { renderOntologyPromptContext, validateOntologySql } from '@schemaloom/ontology';

const [, , command, dbPath, ...rest] = process.argv;

if (!command || command === '--help' || command === '-h') {
  console.log(`SchemaLoom CLI (v0.1.0)

Usage:
  schemaloom inspect <sqlite.db>          Print introspected tables & foreign keys as JSON
  schemaloom prompt <sqlite.db>           Render semantic LLM prompt context
  schemaloom validate <sqlite.db> <sql>   Validate read-only SQL against schema rules
`);
  process.exit(0);
}

if (!dbPath) {
  console.error('Missing <sqlite.db> path');
  process.exit(1);
}

const db = new DatabaseSync(dbPath);
try {
  const ontology = { tables: introspectSqliteSchema(db), annotations: [], metrics: [] };
  if (command === 'inspect') {
    console.log(JSON.stringify(ontology.tables, null, 2));
  } else if (command === 'prompt') {
    console.log(renderOntologyPromptContext(ontology));
  } else if (command === 'validate') {
    const sql = rest.join(' ');
    const res = validateOntologySql(sql, ontology);
    console.log(JSON.stringify(res, null, 2));
    if (!res.valid) process.exitCode = 1;
  } else {
    console.error(`Unknown command: ${command}`);
    process.exitCode = 1;
  }
} finally {
  db.close();
}
