import assert from 'node:assert/strict';
import { realpathSync, statSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import MarkdownIt from 'markdown-it';
import { parse } from 'yaml';

const markdown = new MarkdownIt();

export function checkLinks(root, file, source) {
  for (const block of markdown.parse(source, {})) {
    for (const token of block.children ?? []) {
      const url = token.attrGet('href') ?? token.attrGet('src');
      if (!url || /^(https?:|mailto:|#)/i.test(url)) continue;
      const path = decodeURIComponent(url.split(/[?#]/)[0]);
      const target = realpathSync(resolve(root, dirname(file), path));
      const local = relative(realpathSync(root), target);
      assert(!local.split(sep).includes('..'), file + ': outside repository ' + url);
      assert(statSync(target).isFile(), file + ': expected file ' + url);
    }
  }
}

function ruleIds(source) {
  const ids = [];
  const tokens = markdown.parse(source, {});
  let columns = 0;
  for (const [i, token] of tokens.entries()) {
    if (token.type !== 'tr_open') continue;
    if (tokens[i + 1]?.type === 'th_open') {
      columns = 0;
      if (['ID', 'Rule'].includes(tokens[i + 2].content.trim())) {
        for (let j = i + 1; tokens[j].type !== 'tr_close'; j++) {
          if (tokens[j].type === 'th_open') columns++;
        }
      }
      continue;
    }
    if (!columns) continue;
    const cells = [];
    for (let j = i + 1; tokens[j].type !== 'tr_close'; j++) {
      if (tokens[j].type === 'inline') cells.push(tokens[j].content.trim());
    }
    assert(cells.length === columns && cells.every(Boolean), 'Empty cell for ' + cells[0]);
    const [id] = cells;
    assert.match(id, /^[A-Z]+-\d{2}$/, 'Invalid rule ID: ' + id);
    assert(!ids.includes(id), 'Duplicate rule: ' + id);
    ids.push(id);
  }
  assert(ids.length, 'Missing rules');
  return ids.sort();
}

export function checkMatrix(standard, assessment, profiles = []) {
  const ids = [standard, ...profiles].flatMap(ruleIds);
  assert.equal(new Set(ids).size, ids.length, 'Duplicate rule across documents');
  assert.deepEqual(ruleIds(assessment), ids.sort(), 'Rule IDs differ');
}

export function checkWorkflow(source) {
  const workflow = parse(source);
  assert.deepEqual(workflow.on, { push: { branches: ['main'] }, pull_request: null, workflow_dispatch: null });
  assert.deepEqual(workflow.permissions, { contents: 'read' });
  assert.deepEqual(Object.keys(workflow.jobs).sort(), ['checks', 'summary']);
  const { checks, summary } = workflow.jobs;
  const enabled = "github.event.repository.visibility == 'public'";
  assert.equal(checks.if, enabled);
  assert.equal(summary.if, 'always() && ' + enabled);
  assert.equal(summary.name, 'CI summary');
  assert.equal(summary.needs, 'checks');
  assert.deepEqual(summary.steps, [{
    env: { RESULT: '${{ needs.checks.result }}' },
    run: 'test "$RESULT" = success'
  }]);
  for (const job of [checks, summary]) {
    assert.equal(job.permissions, undefined, 'Unexpected job permissions');
    assert(Number.isInteger(job['timeout-minutes']) && job['timeout-minutes'] > 0);
    for (const item of [job, ...job.steps]) {
      assert.equal(item['continue-on-error'], undefined, 'Checks must block on failure');
    }
  }
  const [checkout, setup, ...commands] = checks.steps;
  assert.match(checkout.uses, /^actions\/checkout@[a-f0-9]{40}$/);
  assert.equal(checkout.with['persist-credentials'], false);
  assert.match(setup.uses, /^actions\/setup-node@[a-f0-9]{40}$/);
  assert.equal(setup.with['node-version'], '24');
  assert.deepEqual(commands, [
    { run: 'npm ci --prefix .github --ignore-scripts' },
    { run: 'npm test --prefix .github' },
    { run: 'npm run check --prefix .github' },
    { run: 'npm audit --prefix .github --audit-level=moderate' }
  ]);
}
