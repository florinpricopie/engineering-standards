import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { checkBaseline } from '../scripts/workflow-policy.mjs';

const workflows = {};
for (const name of ['workflow-policy', 'dependency-audit', 'codeql', 'image-scan']) {
  const source = readFileSync(new URL('../workflows/' + name + '.yml', import.meta.url), 'utf8');
  const workflow = parse(source);
  const [job] = Object.values(workflow.jobs);
  workflows[name] = job.steps;
  test(name + ' is callable only, with bounded permissions and time', () => {
    checkBaseline(source);
    assert.deepEqual(Object.keys(workflow.on), ['workflow_call']);
    assert.equal(Object.keys(workflow.jobs).length, 1);
    assert(job['timeout-minutes'] > 0 && job['timeout-minutes'] <= 30);
    assert.deepEqual(job.permissions, name === 'codeql'
      ? { contents: 'read', actions: 'read', 'security-events': 'write' } : undefined);
    for (const step of [job, ...job.steps]) {
      assert.equal(step['continue-on-error'], undefined);
      if (step.run) assert(!step.run.includes('${{'));
    }
  });
}

test('standards checkout resolves the called workflow revision', () => {
  for (const name of ['workflow-policy', 'image-scan']) {
    const steps = workflows[name];
    const index = steps.findIndex(step => step.with?.repository);
    assert(index > 0);
    assert.equal(steps[index].with.repository, '${{ job.workflow_repository }}');
    assert.equal(steps[index].with.ref, '${{ job.workflow_sha }}');
    assert.deepEqual(steps[index - 1].env, {
      SOURCE: '${{ job.workflow_repository }}', REVISION: '${{ job.workflow_sha }}'
    });
    assert.equal(shell(steps[index - 1], { SOURCE: '', REVISION: '' }).status, 1);
  }
});

test('policy checks job and step references, explicit permissions and credentials', () => {
  const base = "permissions: {contents: read}\njobs:\n  lint:\n    if: github.event.repository.visibility == 'public'\n";
  const pin = 'a'.repeat(40);
  checkBaseline(base + '    uses: ./workflows/lint.yml');
  for (const job of [
    '    uses: org/repo/.github/workflows/test.yml@main',
    '    steps:\n      - uses: actions/checkout@' + pin,
    '    steps:\n      - uses: org/action@v1',
    '    uses: ./local.yml\n    secrets: inherit'
  ]) assert.throws(() => checkBaseline(base + job));
  assert.throws(() => checkBaseline(base.replace('read', 'write') + '    uses: ./local.yml'));
});

function shell(step, env, cwd) {
  const result = spawnSync('bash', ['-eo', 'pipefail', '-c', step.run], {
    cwd, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8'
  });
  assert.ifError(result.error);
  return result;
}

test('CodeQL accepts only the supported single-language inputs', () => {
  const [guard] = workflows.codeql;
  for (const language of ['javascript-typescript', 'csharp', 'java-kotlin', '', 'python', 'csharp,java']) {
    assert.equal(shell(guard, { LANGUAGE_ID: language }).status,
      ['javascript-typescript', 'csharp', 'java-kotlin'].includes(language) ? 0 : 1);
  }
});

function scanner(t, command) {
  const dir = mkdtempSync(join(tmpdir(), 'reports-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'package-lock.json'), '{}');
  const npm = command === 'npm';
  writeFileSync(join(dir, command), '#!/bin/bash\necho "$REPORT"' +
    (npm ? '' : ' > trivy.json') + '\nexit "$STATUS"\n', { mode: 0o755 });
  const steps = workflows[npm ? 'dependency-audit' : 'image-scan'];
  const upload = steps.at(-1);
  assert.equal(upload.if, 'always()');
  assert.equal(upload.with['retention-days'], 7);
  assert.equal(upload.with['if-no-files-found'], 'error');
  return (report, status = 0) => {
    const result = shell(steps.at(-2), {
      DIRECTORY: '.', RUNNER_TEMP: dir, PATH: dir + ':' + process.env.PATH,
      REPORT: JSON.stringify(report), STATUS: String(status)
    }, dir);
    const file = join(dir, npm ? 'npm-audit.json' : 'trivy.json');
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), report);
    return result.status;
  };
}

test('npm audit blocks moderate findings, incomplete output and audit failures', t => {
  const audit = scanner(t, 'npm');
  const counts = { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 };
  const clean = { auditReportVersion: 2, vulnerabilities: {}, metadata: { vulnerabilities: counts } };
  assert.equal(audit(clean), 0);
  assert.notEqual(audit(clean, 1), 0);
  assert.notEqual(audit({}), 0);
  assert.notEqual(audit({ ...clean, error: { code: 'E_AUDIT' } }), 0);
  assert.notEqual(audit({ ...clean, metadata: { vulnerabilities: { ...counts, low: -1, total: -1 } } }), 0);
  for (const severity of ['moderate', 'high', 'critical']) {
    assert.notEqual(audit({ ...clean, metadata: { vulnerabilities: { ...counts, [severity]: 1, total: 1 } } }), 0);
  }
});

test('Trivy requires OS coverage, retains unfixed findings and blocks fixable High or Critical', t => {
  const scan = scanner(t, 'trivy');
  const report = { SchemaVersion: 2, ArtifactType: 'container_image', Results: [] };
  assert.notEqual(scan(report), 0);
  report.Results.push({ Target: 'app', Class: 'lang-pkgs' });
  assert.notEqual(scan(report), 0);
  report.Results.push({ Target: 'base', Class: 'os-pkgs' });
  assert.equal(scan(report), 0);
  assert.notEqual(scan(report, 2), 0);
  for (const Severity of ['HIGH', 'CRITICAL', 'MEDIUM']) {
    const finding = { Severity };
    report.Results[0].Vulnerabilities = [finding];
    assert.equal(scan(report), 0);
    finding.FixedVersion = '1.2.3';
    assert.equal(scan(report), Severity === 'MEDIUM' ? 0 : 1);
  }
});

test('image input guard requires one named archive and a lowercase SHA-256', () => {
  const steps = workflows['image-scan'];
  const guard = steps.find(step => step.env?.ARTIFACT);
  const valid = { ARTIFACT: 'backend-arm64', DIGEST: 'a'.repeat(64) };
  assert.equal(shell(guard, valid).status, 0);
  assert.equal(shell(guard, { ...valid, ARTIFACT: '' }).status, 1);
  assert.equal(shell(guard, { ...valid, DIGEST: 'abc' }).status, 1);
  const verify = steps.findIndex(step => step.uses === './actions/verify-checksums');
  assert(verify > 0 && steps[verify + 1].run.includes('trivy image --input verified/image.tar'));
});

test('CI-04 rejects ungated jobs and private dispatch bypasses', () => {
  const gate = "github.event.repository.visibility == 'public'";
  const dispatch = "github.event_name == 'workflow_dispatch'";
  const workflow = condition => [
    'permissions: {contents: read}', 'jobs:', '  check:',
    ...(condition ? ['    if: ' + condition] : []),
    '    uses: ./.github/workflows/ci.yml'
  ].join('\n');
  for (const condition of ['', dispatch + ' || ' + gate, gate + ' || ' + dispatch,
    gate + ' && success() || ' + dispatch, 'always()']) {
    assert.throws(() => checkBaseline(workflow(condition)), /CI-04/);
  }
  checkBaseline(workflow(gate + ' && (' + dispatch + ' || success())'));
  checkBaseline(workflow('always() && ' + gate));
});
