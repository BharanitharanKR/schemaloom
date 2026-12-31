# SchemaLoom

> **Open-source semantic ontology layer and PII-safe SQL validator for AI agents.**

AI agents know SQL syntax, not your business definitions. **SchemaLoom** introspects your database schema, layers on canonical metrics, entity synonyms, and PII column flags, and exposes a safe MCP + HTTP API so agents never hallucinate joins or leak sensitive columns.

## Quickstart

```bash
node scripts/link-workspaces.mjs
node --conditions=development --test packages/*/src/__tests__/*.test.ts apps/*/src/__tests__/*.test.ts
node --conditions=development apps/server/src/index.ts
```

## License

Apache-2.0
