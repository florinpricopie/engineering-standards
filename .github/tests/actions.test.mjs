import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'actions test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Run the actual shell step with isolated runner files and mapped inputs.
function run(dir, name, inputs = {}, extra = {}) {
  const path = fileURLToPath(new URL('../../actions/' + name + '/', import.meta.url));
  const spec = parse(readFileSync(join(path, 'action.yml'), 'utf8'));
  assert.equal(spec.runs.using, 'composite');
  assert.equal(spec.runs.steps.length, 1);
  const [step] = spec.runs.steps;
  assert.equal(step.shell, 'bash');
  assert(!step.run.includes('${{'));
  const env = {
    PATH: process.env.PATH, GITHUB_ACTION_PATH: path, RUNNER_TEMP: dir,
    GITHUB_OUTPUT: join(dir, 'output'), GITHUB_PATH: join(dir, 'path'), ...extra
  };
  for (const file of [env.GITHUB_OUTPUT, env.GITHUB_PATH]) writeFileSync(file, '');
  for (const [key, expression] of Object.entries(step.env ?? {})) {
    const [, id] = expression.match(/^\$\{\{ inputs\.(\w+) \}\}$/);
    assert.equal(spec.inputs[id].required, true);
    env[key] = inputs[id];
  }
  const result = spawnSync('bash', ['-eo', 'pipefail', '-c', step.run], { cwd: dir, env, encoding: 'utf8' });
  assert.ifError(result.error);
  return { ...result, spec, output: readFileSync(env.GITHUB_OUTPUT, 'utf8'), path: readFileSync(env.GITHUB_PATH, 'utf8') };
}

test('REL-01 preserves stable versions and leaves length policy to callers', t => {
  const dir = sandbox(t);
  for (const version of ['v0.0.0', 'v1.2.3', 'v10.20.300', 'v' + '1'.repeat(116) + '.2.3']) {
    const result = run(dir, 'validate-version', { version });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.spec.outputs.version.value, '${{ steps.validate.outputs.version }}');
    assert.equal(result.spec.runs.steps[0].id, 'validate');
    assert.equal(result.output, 'version=' + version + '\n');
  }
});

test('invalid versions leave no output', t => {
  const dir = sandbox(t);
  for (const version of ['', '1.2.3', 'V1.2.3', 'v1.2', 'v1.2.3.4', 'v01.2.3', 'v1.02.3',
    'v1.2.03', 'v1.2.3-rc.1', 'v1.2.3+build', ' v1.2.3', 'v1.2.3\t', 'v1.2.3\n', 'v1.2.3\nvalue=x']) {
    const result = run(dir, 'validate-version', { version });
    assert.equal(result.status, 1);
    assert.equal(result.output, '');
  }
});

const hash = createHash('sha256').update('data').digest('hex');
const manifest = hash + '  api.zip\n' + hash + ' *app.apk\n';
function verify(directory, text = manifest, files = 'api.zip\napp.apk\n') {
  writeFileSync(join(directory, 'SHA256SUMS'), text);
  return run(directory, 'verify-checksums', { directory, files });
}

test('checks every listed file and rejects missing or corrupted assets', t => {
  const dir = sandbox(t);
  writeFileSync(join(dir, 'api.zip'), 'data');
  assert.match(verify(dir).stderr, /Missing or unsafe/);
  writeFileSync(join(dir, 'app.apk'), 'data');
  const ok = verify(dir);
  assert.equal(ok.status, 0, ok.stderr);
  writeFileSync(join(dir, 'app.apk'), 'changed');
  assert.match(verify(dir).stderr, /Checksum mismatch/);
});

test('rejects ambiguous manifests, missing entries, traversal and symlinks', t => {
  const dir = sandbox(t);
  writeFileSync(join(dir, 'api.zip'), 'data');
  symlinkSync('api.zip', join(dir, 'app.apk'));
  assert.match(verify(dir).stderr, /Missing or unsafe/);
  assert.match(verify(dir, manifest + manifest).stderr, /Duplicate/);
  assert.match(verify(dir, manifest + 'junk').stderr, /Malformed/);
  assert.match(verify(dir, hash + '  api.zip').stderr, /missing/);
  assert.match(verify(dir, manifest, 'api.zip').stderr, /Unexpected/);
  assert.match(verify(dir, manifest, '').stderr, /Empty/);
  assert.match(verify(dir, manifest, '../api.zip').stderr, /plain release filename/);
});

test('Trivy selects the runner archive and blocks corrupt downloads', t => {
  const dir = sandbox(t);
  writeFileSync(join(dir, 'curl'), '#!/bin/bash\necho "${!#}"\necho corrupt > trivy.tgz\n', { mode: 0o755 });
  for (const [arch, suffix] of [['X64', '64bit'], ['ARM64', 'ARM64']]) {
    const result = run(dir, 'install-trivy', {}, {
      PATH: dir + ':' + process.env.PATH, RUNNER_OS: 'Linux', RUNNER_ARCH: arch
    });
    assert(result.stdout.trim().endsWith('Linux-' + suffix + '.tar.gz'));
    assert.equal(result.status, 1);
    assert.match(result.stderr, /checksum mismatch/);
    assert.equal(result.path, '');
  }
});

test('Trivy rejects unsupported runners before downloading', t => {
  const result = run(sandbox(t), 'install-trivy', {}, { RUNNER_OS: 'macOS', RUNNER_ARCH: 'ARM64' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /requires a Linux/);
  assert.equal(result.path, '');
});
