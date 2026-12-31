import type { DatabaseSync } from 'node:sqlite';

export interface ColumnSchema {
  name: string;
  type: string;
  notNull: boolean;
  primaryKey: boolean;
}

export interface ForeignKeyEdge {
  fromColumn: string;
  toTable: string;
  toColumn: string;
}

export interface TableSchema {
  name: string;
  columns: ColumnSchema[];
  foreignKeys: ForeignKeyEdge[];
}

/**
 * Introspect tables, columns, and foreign-key relationships from a SQLite database.
 */
export function introspectSqliteSchema(db: DatabaseSync): TableSchema[] {
  const tables = db
    .prepare(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
       ORDER BY name ASC`
    )
    .all() as Array<{ name: string }>;

  return tables.map(({ name }) => {
    const safeName = name.replace(/"/g, '""');
    const colRows = db.prepare(`PRAGMA table_info("${safeName}")`).all() as Array<{
      name: string;
      type: string;
      notnull: number;
      pk: number;
    }>;
    const fkRows = db.prepare(`PRAGMA foreign_key_list("${safeName}")`).all() as Array<{
      from: string;
      table: string;
      to: string;
    }>;

    return {
      name,
      columns: colRows.map((c) => ({
        name: c.name,
        type: c.type || 'TEXT',
        notNull: Boolean(c.notnull),
        primaryKey: Boolean(c.pk),
      })),
      foreignKeys: fkRows.map((f) => ({
        fromColumn: f.from,
        toTable: f.table,
        toColumn: f.to,
      })),
    };
  });
}
