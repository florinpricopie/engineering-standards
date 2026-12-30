import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { contract, verifyContracts, verifyInterface } from '../scripts/contracts.mjs';
import { checkBaseline } from '../scripts/workflow-policy.mjs';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
test('all v1 components match the published interface', verifyContracts);

for (const [field, mutate] of [
  ['required input', api => { api.inputs.directory.required = true; }],
  ['input type', api => { api.inputs.directory.type = 'number'; }],
  ['default', api => { api.inputs.directory.default = 'src'; }],
  ['secret', api => { api.secrets = { token: { required: true } }; }],
  ['permission', (_, spec) => { spec.jobs.audit.permissions = { contents: 'write' }; }]
]) {
  test('detects workflow change to ' + field, () => {
    const spec = parse(read('.github/workflows/dependency-audit.yml'));
    mutate(spec.on.workflow_call, spec);
    assert.throws(() => verifyInterface('workflows', 'dependency-audit', spec), assert.AssertionError);
  });
}

test('removing the version output breaks the contract', () => {
  const spec = parse(read('actions/validate-version/action.yml'));
  delete spec.outputs.version;
  assert.throws(() => verifyInterface('actions', 'validate-version', spec), /outputs/);
});

function checkExample(source) {
  checkBaseline(source.replaceAll('@REVIEWED_SHA', '@' + 'a'.repeat(40)));
  const workflow = parse(source);
  let calls = 0;
  for (const job of Object.values(workflow.jobs)) {
    for (const call of [job, ...(job.steps ?? [])]) {
      if (!call.uses || call.uses.startsWith('actions/')) continue;
      const match = call.uses.match(/^florinpricopie\/engineering-standards\/(?:actions\/([\w-]+)|\.github\/workflows\/([\w-]+)\.yml)@REVIEWED_SHA$/);
      assert(match, call.uses);
      const api = match[1] ? contract.actions[match[1]] : contract.workflows[match[2]];
      assert(api, 'Unknown component');
      if (api.permissions) assert.deepEqual(job.permissions ?? workflow.permissions, api.permissions);
      const args = call.with ?? {};
      for (const key of Object.keys(args)) {
        assert(Object.hasOwn(api.inputs ?? {}, key), 'Unknown input ' + key);
        assert.equal(typeof args[key], api.inputs[key].type);
      }
      for (const [key, input] of Object.entries(api.inputs ?? {})) {
        if (input.required) assert(Object.hasOwn(args, key), 'Missing input ' + key);
      }
      calls++;
    }
  }
  assert(calls > 0);
}

for (const name of ['node', 'dotnet', 'lifecycle', 'java']) {
  test(name + ' example matches v1 input names and permissions', () => checkExample(read('examples/' + name + '.yml')));
}

test('rejects invalid adoption examples', () => {
  const source = read('examples/node.yml');
  assert.throws(() => checkExample(source.replace('report-name:', 'report:')), /Unknown input/);
  assert.throws(() => checkExample(source.replace('language: javascript-typescript', '{}')), /Missing input/);
  assert.throws(() => checkExample(source.replace('security-events: write', 'security-events: read')));
  assert.throws(() => checkExample(source.replace('@REVIEWED_SHA', '@main')));
});
