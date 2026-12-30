import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { Lexer } from '@actions/expressions';

// Require a mandatory public gate before any optional clauses. A top-level
// disjunction would allow events to bypass the gate, including dispatch.
function publicOnly(condition) {
  if (typeof condition !== 'string') return false;
  const source = condition.trim().replace(/^always\(\)\s*&&\s*/, '');
  const guard = "github.event.repository.visibility == 'public'";
  if (source === guard) return true;
  if (!source.startsWith(guard) || !source.slice(guard.length).trimStart().startsWith('&&')) return false;
  let depth = 0;
  for (const { lexeme } of new Lexer(source).lex().tokens) {
    if (lexeme === '(') depth++;
    if (lexeme === ')') depth--;
    if (depth < 0 || (depth === 0 && lexeme === '||')) return false;
  }
  return depth === 0;
}

export function checkBaseline(source) {
  const workflow = parse(source, { merge: true });
  assert.deepEqual(workflow.permissions, { contents: 'read' }, 'Expected read-only workflow defaults');
  assert(workflow.jobs && Object.keys(workflow.jobs).length, 'Missing jobs');
  for (const [id, job] of Object.entries(workflow.jobs)) {
    assert(publicOnly(job.if), id + ': CI-04 requires a public-only job condition');
    assert.notEqual(job.secrets, 'inherit', id + ': pass named secrets only');
    for (const step of [job, ...(job.steps ?? [])]) {
      if (!step.uses || step.uses.startsWith('./')) continue;
      assert.match(step.uses, /^[^@]+@[a-f0-9]{40}$/, id + ': pin external actions and workflows');
      if (/^actions\/checkout@/i.test(step.uses)) {
        assert.equal(step.with?.['persist-credentials'], false, id + ': disable checkout credentials');
      }
    }
  }
}

export function checkDirectory(directory) {
  const files = readdirSync(directory).filter(name => /\.ya?ml$/.test(name));
  assert(files.length, 'No workflows to check');
  for (const file of files) {
    try {
      checkBaseline(readFileSync(join(directory, file), 'utf8'));
    } catch (error) {
      throw new Error(file + ': ' + error.message, { cause: error });
    }
  }
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  checkDirectory(process.argv[2]);
}
