import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { Parser, Lexer, Evaluator, data } from '@actions/expressions';
import { checkLinks, checkMatrix, checkWorkflow } from '../scripts/policy.mjs';

const source = readFileSync(new URL('../workflows/ci.yml', import.meta.url), 'utf8');

test('repository workflow satisfies the policy', () => checkWorkflow(source));

for (const [name, pattern, replacement] of [
  ['mutable action', /checkout@[a-f0-9]+/, 'checkout@main'],
  ['persisted token', 'persist-credentials: false', 'persist-credentials: true'],
  ['write permission', 'contents: read', 'contents: write'],
  ['job override', '  checks:', '  checks:\n    permissions: write-all'],
  ['skipped audit', 'npm audit', 'echo audit'],
  ['ignored failure', '- run: npm test', '- continue-on-error: true\n        run: npm test'],
  ['missing dependency', 'needs: checks', 'needs: another'],
  ['unexpected skip accepted', '= success', '!= failure'],
  ['privileged event', 'pull_request:', 'pull_request_target:']
]) {
  test('rejects ' + name, () => {
    const changed = source.replace(pattern, replacement);
    assert.notEqual(changed, source);
    parse(changed);
    assert.throws(() => checkWorkflow(changed));
  });
}

const jobs = ['ci', 'codeql', 'workflow-policy', 'dependency-audit', 'image-scan'].flatMap(name => {
  const file = new URL('../workflows/' + name + '.yml', import.meta.url);
  return Object.values(parse(readFileSync(file, 'utf8')).jobs).map(job => {
    // Assume always() succeeds, including when every dependency was skipped.
    const condition = job.if.replace(/^always\(\) && /, '');
    return new Parser(new Lexer(condition).lex().tokens, ['github'], []).parse();
  });
});
for (const visibility of ['private', 'internal', undefined, 'public']) {
  for (const event_name of ['push', 'pull_request', 'workflow_dispatch', 'workflow_call', 'tag push']) {
    test('CI-04 ' + visibility + ' ' + event_name, () => {
      const tag = event_name === 'tag push';
      const github = { event_name: tag ? 'push' : event_name, ref_type: tag ? 'tag' : 'branch',
        event: { repository: { visibility } } };
      const context = JSON.parse(JSON.stringify({ github }), data.reviver);
      for (const expression of jobs) {
        const result = new Evaluator(expression, context).evaluate();
        assert.equal(result.coerceString(), String(visibility === 'public'));
      }
    });
  }
}

const table = '| ID | Description |\n| --- | --- |\n| CI-01 | First |\n';
test('compares rule tables independently of project inventory', () => {
  const inventory = '| Project | URL |\n| --- | --- |\n| Example | example |\n\n';
  checkMatrix(table, inventory + table.replace('ID', 'Rule'));
});
test('rejects missing, duplicate and malformed rules', () => {
  assert.throws(() => checkMatrix(table + '| CI-02 | Second |', table), /Rule IDs differ/);
  assert.throws(() => checkMatrix(table, table + '| CI-01 | Again |'), /Duplicate/);
  assert.throws(() => checkMatrix(table, table.replace('CI-01', 'CI-X')), /Invalid/);
  assert.throws(() => checkMatrix('', ''), /Missing/);
});
test('checks relative links and images, ignoring inline code', () => {
  checkLinks(process.cwd(), 'tests/example.md', '[file](../package.json) `[ignored](missing)`');
  assert.throws(() => checkLinks(process.cwd(), 'example.md', '![image](missing.png)'), /ENOENT/);
  assert.throws(() => checkLinks(process.cwd(), 'example.md', '[outside](../README.md)'), /outside repository/);
});

const profile = table.replace('CI-01', 'AWS-01');
const matrix = table.replace('ID', 'Rule') + '| AWS-01 | N/A |\n';

test('includes delivery rules alongside common rules', () => {
  checkMatrix(table, matrix, [profile]);
  assert.throws(() => checkMatrix(table, table, [profile]), /Rule IDs differ/);
  assert.throws(() => checkMatrix(table, matrix, []), /Rule IDs differ/);
});

test('rejects duplicate IDs across profiles and the common standard', () => {
  assert.throws(() => checkMatrix(table, matrix, [table]), /Duplicate rule across/);
  assert.throws(() => checkMatrix(table, matrix, [profile, profile]), /Duplicate rule across/);
});

test('requires a rule table in each profile and evidence in every project cell', () => {
  assert.throws(() => checkMatrix(table, matrix, ['# Empty']), /Missing rules/);
  assert.throws(() => checkMatrix(table, matrix.replace('N/A', ''), [profile]), /Empty cell/);
});
