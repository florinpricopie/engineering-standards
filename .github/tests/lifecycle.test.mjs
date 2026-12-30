import test from 'node:test';
import assert from 'node:assert/strict';

// Model the maximum permitted outcome, with no side effects or GitHub credentials.
function outcome(event) {
  if (event.visibility !== 'public' || event.summary !== 'success') return 'stop';
  if (event.kind === 'pull_request') return event.approved === true ? 'merge' : 'feedback';
  if (event.kind === 'workflow_dispatch') return 'rehearsal';
  if (event.kind !== 'push') return 'stop';
  if (event.ref.startsWith('refs/heads/') && event.ref !== 'refs/heads/main') return 'feedback';
  const { candidate, sha, targets } = event;
  if (!sha || candidate?.sha !== sha || !targets?.length ||
      !targets.every(target => {
        const asset = candidate.assets?.[target];
        return asset?.verified === true && /^[a-f0-9]{64}$/.test(asset.digest) &&
          asset.digest === asset.observed;
      })) return 'stop';
  if (event.ref === 'refs/heads/main') return 'candidate';
  const eligible = event.policy === 'tip' ? event.tip === sha :
    event.policy === 'ancestry' && event.reachable === true;
  return eligible && event.designatedRepo === true && event.created === true &&
    event.forced === false && event.deleted === false && event.tagSha === sha &&
    /^v(0|[1-9][0-9]*)(\.(0|[1-9][0-9]*)){2}$/.test(candidate.version) &&
    event.ref === 'refs/tags/' + candidate.version ? 'publish' : 'stop';
}

const sha = 'a'.repeat(40);
const digest = 'b'.repeat(64);
const asset = { verified: true, digest, observed: digest };
const candidate = { sha, version: 'v1.2.3', assets: { amd64: asset, arm64: asset } };
const tag = {
  kind: 'push', ref: 'refs/tags/v1.2.3', visibility: 'public', summary: 'success',
  designatedRepo: true, created: true, forced: false, deleted: false, tagSha: sha,
  policy: 'tip', tip: sha, reachable: true, sha, targets: ['amd64', 'arm64'], candidate
};
const main = { ...tag, ref: 'refs/heads/main' };

test('branch, PR and manual runs cannot publish even with complete release evidence', () => {
  assert.equal(outcome({ ...tag, ref: 'refs/heads/topic' }), 'feedback');
  assert.equal(outcome({ ...tag, kind: 'pull_request' }), 'feedback');
  assert.equal(outcome({ ...tag, kind: 'pull_request', approved: true }), 'merge');
  assert.equal(outcome({ ...tag, kind: 'workflow_dispatch' }), 'rehearsal');
  assert.equal(outcome({ ...tag, kind: 'unknown' }), 'stop');
});

test('main produces a candidate and only an eligible stable tag can publish', () => {
  assert.equal(outcome({ ...main, candidate: { ...candidate, version: undefined } }), 'candidate');
  assert.equal(outcome(tag), 'publish');
  for (const change of [{ designatedRepo: false }, { created: false }, { forced: true },
    { deleted: true }, { tagSha: 'moved' }, { ref: 'refs/tags/v1.2.4' }, { policy: undefined },
    { ref: 'refs/tags/v1.2.3-rc', candidate: { ...candidate, version: 'v1.2.3-rc' } }])
    assert.equal(outcome({ ...tag, ...change }), 'stop', JSON.stringify(change));
});

test('ServiceDesk requires main tip while SGR also permits ancestors', () => {
  const older = { ...tag, tip: 'c'.repeat(40) };
  assert.equal(outcome(older), 'stop');
  assert.equal(outcome({ ...older, policy: 'ancestry' }), 'publish');
  assert.equal(outcome({ ...older, policy: 'ancestry', reachable: false }), 'stop');
});

test('hosted checks fail closed on visibility and CI status', () => {
  for (const event of [main, tag, { ...tag, kind: 'pull_request' }, { ...tag, kind: 'workflow_dispatch' }]) {
    for (const visibility of ['private', 'internal', undefined])
      assert.equal(outcome({ ...event, visibility }), 'stop');
    for (const summary of ['failure', 'cancelled', 'skipped', undefined])
      assert.equal(outcome({ ...event, summary }), 'stop');
  }
});

test('main and release reject stale, incomplete or damaged artifacts', () => {
  for (const event of [main, tag]) {
    for (const invalid of [undefined, { ...candidate, sha: 'stale' },
      ...[undefined, { ...asset, verified: false }, { ...asset, observed: 'd'.repeat(64) }]
        .map(arm64 => ({ ...candidate, assets: { amd64: asset, arm64 } }))])
      assert.equal(outcome({ ...event, candidate: invalid }), 'stop');
  }
});
