import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderOntologyPromptContext, validateOntologySql, type SemanticOntology } from '../index.ts';

const sampleOntology: SemanticOntology = {
  tables: [
    {
      name: 'users',
      columns: [
        { name: 'id', type: 'INTEGER', notNull: true, primaryKey: true },
        { name: 'email', type: 'TEXT', notNull: true, primaryKey: false },
        { name: 'plan', type: 'TEXT', notNull: false, primaryKey: false },
      ],
      foreignKeys: [],
    },
  ],
  annotations: [{ table: 'users', column: 'email', pii: true, description: 'User email' }],
  metrics: [
    {
      name: 'active_pro_users',
      description: 'Count of users on pro plan',
      sqlExpression: "COUNT(*) FILTER (WHERE plan = 'pro')",
      table: 'users',
    },
  ],
};

describe('@schemaloom/ontology', () => {
  it('renders PII tags and canonical metrics into prompt context', () => {
    const prompt = renderOntologyPromptContext(sampleOntology);
    assert.match(prompt, /email \(TEXT\) \[PII - RESTRICTED\]/);
    assert.match(prompt, /active_pro_users/);
  });

  it('blocks PII column reads, blocks mutations, and injects safe LIMIT', () => {
    assert.equal(validateOntologySql('SELECT email FROM users', sampleOntology).valid, false);
    assert.equal(validateOntologySql('DROP TABLE users', sampleOntology).valid, false);

    const ok = validateOntologySql('SELECT id, plan FROM users', sampleOntology, { maxLimit: 50 });
    assert.equal(ok.valid, true);
    assert.equal(ok.normalizedSql, 'SELECT id, plan FROM users LIMIT 50');
  });
});
