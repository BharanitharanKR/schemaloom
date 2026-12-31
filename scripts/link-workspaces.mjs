import { mkdirSync, symlinkSync, unlinkSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scopeDir = resolve(root, 'node_modules/@schemaloom');
mkdirSync(scopeDir, { recursive: true });

for (const pkg of ['introspect', 'ontology']) {
  const linkPath = resolve(scopeDir, pkg);
  try {
    unlinkSync(linkPath);
  } catch {}
  symlinkSync(resolve(root, 'packages', pkg), linkPath, 'dir');
}
