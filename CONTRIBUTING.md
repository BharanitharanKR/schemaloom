# Contributing to SchemaLoom

```bash
node scripts/link-workspaces.mjs
node --conditions=development --test packages/*/src/__tests__/*.test.ts apps/*/src/__tests__/*.test.ts
```

Use Conventional Commits (`feat(scope): ...`, `fix(scope): ...`, `test(scope): ...`, `docs: ...`).
