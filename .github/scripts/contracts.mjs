import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';

const root = new URL('../../', import.meta.url);
const read = path => parse(readFileSync(new URL(path, root), 'utf8'));
export const contract = read('contracts/v1.yml');

export function verifyInterface(kind, name, spec) {
  const expected = contract[kind][name];
  assert(expected, 'Undeclared component: ' + name);
  const action = kind === 'actions';
  if (action) assert.equal(spec.runs.using, 'composite');
  else {
    assert.deepEqual(Object.keys(spec.on), ['workflow_call']);
    assert.deepEqual(spec.permissions, { contents: 'read' });
    assert(Object.keys(spec.jobs).length);
    for (const job of Object.values(spec.jobs)) {
      assert.deepEqual(job.permissions ?? spec.permissions, expected.permissions, name + ' permissions');
    }
  }
  const api = action ? spec : spec.on.workflow_call ?? {};
  const inputs = {};
  for (const [key, input] of Object.entries(api.inputs ?? {})) {
    const { description, ...signature } = input;
    inputs[key] = action ? { type: 'string', ...signature } : signature;
  }
  assert.deepEqual(inputs, expected.inputs ?? {}, name + ' inputs');
  assert.deepEqual(Object.keys(api.outputs ?? {}).sort(), expected.outputs ?? [], name + ' outputs');
  assert.deepEqual(api.secrets ?? {}, {}, name + ' secrets');
}

export function verifyContracts() {
  assert.equal(contract.version, 'v1.0.0');
  const actions = readdirSync(new URL('actions/', root), { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => entry.name);
  const workflows = readdirSync(new URL('.github/workflows/', root))
    .filter(file => file !== 'ci.yml' && /\.ya?ml$/.test(file));
  assert.deepEqual(actions.sort(), Object.keys(contract.actions).sort());
  assert.deepEqual(workflows.sort(), Object.keys(contract.workflows).map(name => name + '.yml').sort());
  for (const name of actions) verifyInterface('actions', name, read('actions/' + name + '/action.yml'));
  for (const name of Object.keys(contract.workflows)) {
    verifyInterface('workflows', name, read('.github/workflows/' + name + '.yml'));
  }
}
