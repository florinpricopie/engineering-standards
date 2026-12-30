import { verifyContracts } from './contracts.mjs';
import { checkDirectory } from './workflow-policy.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { checkLinks, checkMatrix, checkWorkflow } from './policy.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = file => readFileSync(join(root, file), 'utf8');

function scan(directory) {
  for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
    if (['.git', 'node_modules'].includes(entry.name)) continue;
    const file = join(directory, entry.name);
    if (entry.isDirectory()) scan(file);
    else if (file.endsWith('.md')) checkLinks(root, file, read(file));
  }
}

verifyContracts();
scan('');
checkDirectory(join(root, '.github/workflows'));
const profiles = readdirSync(join(root, 'profiles/delivery'))
  .filter(name => name.endsWith('.md'))
  .map(name => read(join('profiles/delivery', name)));
checkMatrix(read('standards/ci-cd.md'), read('docs/assessment.md'), profiles);
checkWorkflow(read('.github/workflows/ci.yml'));
console.log('v1 contracts, local Markdown targets, rule matrix and CI policy passed.');
