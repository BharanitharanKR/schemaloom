import type { TableSchema } from '@schemaloom/introspect';

export interface ColumnAnnotation {
  table: string;
  column: string;
  description?: string;
  pii?: boolean;
  synonyms?: string[];
}

export interface SemanticMetric {
  name: string;
  description: string;
  sqlExpression: string;
  table: string;
  synonyms?: string[];
}

export interface SemanticOntology {
  tables: TableSchema[];
  annotations: ColumnAnnotation[];
  metrics: SemanticMetric[];
}

export function renderOntologyPromptContext(ontology: SemanticOntology): string {
  const piiSet = new Set(
    ontology.annotations.filter((a) => a.pii).map((a) => `${a.table}.${a.column}`)
  );

  const lines: string[] = ['# Semantic Database Context'];
  for (const t of ontology.tables) {
    lines.push(`\n## Table: ${t.name}`);
    for (const c of t.columns) {
      const piiTag = piiSet.has(`${t.name}.${c.name}`) ? ' [PII - RESTRICTED]' : '';
      lines.push(`- ${c.name} (${c.type})${piiTag}`);
    }
    for (const fk of t.foreignKeys) {
      lines.push(`- JOIN: ${t.name}.${fk.fromColumn} -> ${fk.toTable}.${fk.toColumn}`);
    }
  }

  if (ontology.metrics.length > 0) {
    lines.push('\n## Canonical Business Metrics');
    for (const m of ontology.metrics) {
      lines.push(`- ${m.name}: ${m.sqlExpression} (${m.description})`);
    }
  }

  return lines.join('\n');
}

const MUTATION_PATTERN = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|REPLACE|PRAGMA|ATTACH)\b/i;

export function validateOntologySql(
  sql: string,
  ontology: SemanticOntology,
  options: { allowPii?: boolean; maxLimit?: number } = {}
): { valid: boolean; reason?: string; normalizedSql?: string } {
  const trimmed = sql.trim();
  if (!trimmed) {
    return { valid: false, reason: 'SQL query cannot be empty' };
  }
  if (MUTATION_PATTERN.test(trimmed)) {
    return { valid: false, reason: 'Only read-only SELECT queries are permitted' };
  }
  if (!/^(SELECT|WITH)\b/i.test(trimmed)) {
    return { valid: false, reason: 'Query must start with SELECT or WITH' };
  }

  if (!options.allowPii) {
    const piiColumns = ontology.annotations.filter((a) => a.pii);
    for (const col of piiColumns) {
      const colRegex = new RegExp(`\\b${col.column}\\b`, 'i');
      if (colRegex.test(trimmed)) {
        return {
          valid: false,
          reason: `Access denied to PII-annotated column "${col.table}.${col.column}"`,
        };
      }
    }
  }

  const maxLimit = options.maxLimit ?? 100;
  const hasLimit = /\bLIMIT\s+\d+/i.test(trimmed);
  const normalizedSql = hasLimit ? trimmed : `${trimmed.replace(/;+$/, '')} LIMIT ${maxLimit}`;

  return { valid: true, normalizedSql };
}
