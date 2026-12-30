import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { Parser, Lexer, Evaluator, data } from '@actions/expressions';

const load = file => parse(readFileSync(new URL('../../' + file + '.yml', import.meta.url), 'utf8'));
const jobs = name => load('.github/workflows/' + name).jobs;
const ci = ['ci-node', 'ci-dotnet', 'ci-java'];
const delivery = ['delivery-container', 'delivery-serverless'];
const enabled = (job, visibility, ref, event, result = 'success') => {
  const context = {
    github: { event: { repository: { visibility } }, event_name: event,
      ref, ref_type: ref.startsWith('refs/tags/') ? 'tag' : 'branch' },
    needs: { check: { result }, summary: { result } }
  };
  const expression = new Parser(new Lexer(job.if).lex().tokens, ['github', 'needs'], []).parse();
  return new Evaluator(expression, JSON.parse(JSON.stringify(context), data.reviver)).evaluate().coerceString() === 'true';
};

for (const name of [...ci, ...delivery, 'release']) {
  test(name + ' enforces caller visibility, trigger and read-only execution', () => {
    const workflow = jobs(name);
    for (const [id, job] of Object.entries(workflow)) {
      for (const visibility of ['private', 'internal', undefined, 'public']) {
        for (const [event, ref] of [['push', 'refs/heads/main'], ['push', 'refs/heads/topic'],
          ['pull_request', 'refs/pull/2/merge'], ['push', 'refs/tags/v1.2.3'], ['workflow_dispatch', 'refs/heads/main']]) {
          const expected = visibility === 'public' && (ci.includes(name) ||
            (event === 'push' && ref === (name === 'release' ? 'refs/tags/v1.2.3' : 'refs/heads/main')));
          assert.equal(enabled(job, visibility, ref, event), expected, [id, visibility, event, ref].join(' '));
        }
      }
      assert(!enabled(job, 'public', 'refs/heads/main', 'pull_request_target'));
      if (job.steps) assert(job['timeout-minutes'] <= 30);
      for (const step of job.steps ?? []) {
        assert.equal(step['continue-on-error'], undefined);
        if (step.run) assert(!step.run.includes('${{'));
      }
    }
  });
}

test('caller summaries stop delivery and release on a failed or missing prerequisite', () => {
  for (const name of ['java', 'lifecycle']) {
    const { summary, delivery, eligibility } = load('examples/' + name).jobs;
    assert.equal(summary.name, 'CI summary');
    for (const job of [delivery, eligibility].filter(Boolean)) {
      assert.equal(job.needs, 'summary');
      const ref = job === delivery ? 'refs/heads/main' : 'refs/tags/v1.0.0';
      for (const result of ['success', 'failure', 'skipped', 'cancelled', '']) {
        assert.equal(enabled(job, 'public', ref, 'push', result), result === 'success');
      }
      assert(!enabled(job, 'private', ref, 'push'));
      assert(!enabled(job, 'public', ref, 'pull_request'));
    }
  }
});

test('container scan receives the producer archive and digest', () => {
  const { scan } = jobs('delivery-container');
  assert.equal(scan.needs, 'check');
  assert.equal(scan.uses, './.github/workflows/image-scan.yml');
  for (const field of ['artifact', 'sha256']) assert.equal(scan.with[field], '${{ needs.check.outputs.' + field + ' }}');
  assert(!enabled(scan, 'public', 'refs/heads/main', 'push', 'failure'));
});

test('release checks the actual tag, designated repository, tip and ancestry in a disposable Git history', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'eligibility-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('commit', '--allow-empty', '-qm', 'one');
  const first = git('rev-parse', 'HEAD');
  const ref = 'refs/tags/v1.2.3';
  const main = 'refs/remotes/origin/main';
  git('update-ref', ref, first);
  git('update-ref', main, first);
  const output = join(cwd, 'result');
  const run = changes => {
    writeFileSync(output, '');
    const p = spawnSync('bash', ['-c', jobs('release').check.steps.at(-1).run], { cwd,
      env: { PATH: process.env.PATH, GITHUB_OUTPUT: output, GITHUB_SHA: first, GITHUB_REF: ref,
        GITHUB_REPOSITORY: 'owner/app', EXPECTED: 'owner/app', POLICY: 'tip',
        CREATED: 'true', DELETED: 'false', FORCED: 'false', ...changes } });
    assert.ifError(p.error);
    assert.equal(readFileSync(output, 'utf8'), p.status === 0 ? 'version=v1.2.3\nrevision=' + first + '\n' : '');
    return p.status === 0;
  };
  assert(run({}));
  for (const change of [{ CREATED: 'false' }, { FORCED: 'true' }, { DELETED: 'true' }, { POLICY: 'unknown' },
    { GITHUB_REPOSITORY: 'fork/app' }, { GITHUB_REF: 'refs/tags/v01.2.3' }, { GITHUB_SHA: 'wrong' }]) assert(!run(change), JSON.stringify(change));
  git('commit', '--allow-empty', '-qm', 'two');
  const second = git('rev-parse', 'HEAD');
  git('update-ref', main, second);
  git('checkout', '-q', '--detach', first);
  assert(!run({}));
  assert(run({ POLICY: 'ancestry' }));
  git('update-ref', ref, second);
  assert(!run({ POLICY: 'ancestry' }));
  git('checkout', '-q', '--detach', second);
  git('update-ref', main, first);
  assert(!run({ POLICY: 'ancestry', GITHUB_SHA: second }));
});

test('SAM handoff hashes the verified build and fails on missing output or lint errors', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'sam-check-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const step = jobs('delivery-serverless').check.steps.find(step => step.id === 'package');
  const output = join(cwd, 'outputs');
  writeFileSync(join(cwd, 'template.yaml'), 'fixture');
  const run = mode => {
    writeFileSync(output, '');
    const fixture = `sam() {
      case "$1" in
        validate) test "$MODE" != invalid ;;
        build) mkdir "$RUNNER_TEMP/build"
          if [[ "$MODE" == valid ]]; then cp template.yaml "$RUNNER_TEMP/build/"; fi ;;
        *) return 1 ;;
      esac
    }\n`;
    const result = spawnSync('bash', ['-c', fixture + step.run], { cwd,
      env: { PATH: process.env.PATH, GITHUB_OUTPUT: output, GITHUB_SHA: 'a'.repeat(40),
        GITHUB_RUN_ATTEMPT: '2', TEMPLATE: 'template.yaml', RUNNER_TEMP: cwd, MODE: mode } });
    assert.ifError(result.error);
    return result.status;
  };
  for (const mode of ['invalid', 'missing']) {
    assert.notEqual(run(mode), 0);
    assert.equal(readFileSync(output, 'utf8'), '');
  }
  rmSync(join(cwd, 'build'), { recursive: true });
  assert.equal(run('valid'), 0);
  const digest = execFileSync('sha256sum', ['delivery/sam.tar.gz'], { cwd, encoding: 'utf8' }).split(' ')[0];
  assert.equal(readFileSync(output, 'utf8'), 'artifact=sam-' + 'a'.repeat(40) + '-2\nsha256=' + digest + '\n');
});

test('container build rejects unknown platforms, unsafe service names and paths outside checkout', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'container-check-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const step = jobs('delivery-container').check.steps.find(step => step.id === 'package');
  writeFileSync(join(cwd, 'Dockerfile'), 'FROM scratch');
  for (const change of [{ ARCH: 'unknown' }, { SERVICE: '../app' }, { CONTEXT: '..' }, { DOCKERFILE: '/etc/hosts' }]) {
    const result = spawnSync('bash', ['-c', 'docker() { exit 99; }\n' + step.run], { cwd,
      env: { PATH: process.env.PATH, GITHUB_WORKSPACE: cwd, RUNNER_TEMP: cwd, GITHUB_SHA: 'a'.repeat(40),
        ARCH: 'amd64', SERVICE: 'frontend', CONTEXT: '.', DOCKERFILE: 'Dockerfile', ...change } });
    assert.equal(result.status, 1, JSON.stringify(change));
  }
});
