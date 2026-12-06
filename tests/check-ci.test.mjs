import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkWorkflows } from '../scripts/check-ci.mjs'

const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const realDir = fileURLToPath(new URL('../.github/workflows/', import.meta.url))
const sha = 'a'.repeat(40)

function workspace(files) {
  const dir = mkdtempSync(join(tmpdir(), 'check-ci-'))
  for (const [name, source] of Object.entries(files)) writeFileSync(join(dir, name), source)
  return dir
}

const mainWorkflow = readFileSync(join(realDir, 'ci.yml'), 'utf8')

test('the repository workflows pass every rule', () => {
  assert.deepEqual(checkWorkflows(realDir, packageJson).errors, [])
})

test('only the main workflow must contain the full check pipeline', () => {
  const extra = `name: Extra\non: push\npermissions:\n  contents: read\njobs:\n  x:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@${sha} # v7\n`
  assert.deepEqual(checkWorkflows(workspace({ 'ci.yml': mainWorkflow, 'extra.yml': extra }), packageJson).errors, [])
})

test('every step of npm run check must appear in the main workflow', () => {
  const dir = workspace({ 'ci.yml': mainWorkflow.replace('npm run typecheck', 'echo skipped') })
  assert.ok(checkWorkflows(dir, packageJson).errors.some(message => message.includes('npm run typecheck')))
})

test('unpinned actions, missing permissions and pull_request_target are rejected', () => {
  const bad = 'name: Bad\non: pull_request_target\njobs:\n  x:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v7\n'
  const { errors } = checkWorkflows(workspace({ 'ci.yml': mainWorkflow, 'bad.yml': bad }), packageJson)
  assert.ok(errors.some(message => message.includes('dipin ke SHA')))
  assert.ok(errors.some(message => message.includes('permissions tingkat atas')))
  assert.ok(errors.some(message => message.includes('pull_request_target')))
})

test('hosted secrets require an environment and no pull_request trigger', () => {
  const leaky = `name: Leaky\non:\n  pull_request:\npermissions:\n  contents: read\njobs:\n  x:\n    runs-on: ubuntu-latest\n    env:\n      TOKEN: \${{ secrets.SUPABASE_ACCESS_TOKEN }}\n    steps:\n      - run: echo hi\n`
  const { errors } = checkWorkflows(workspace({ 'ci.yml': mainWorkflow, 'leaky.yml': leaky }), packageJson)
  assert.ok(errors.some(message => message.includes('tanpa environment')))
  assert.ok(errors.some(message => message.includes('dipicu pull_request')))
})

test('a missing gate job or unknown npm script is reported', () => {
  const dir = workspace({ 'ci.yml': mainWorkflow.replace(/^ {2}verify:\s*$/m, '  gate:') + '\n# npm run tidak-ada\n' })
  const { errors } = checkWorkflows(dir, packageJson)
  assert.ok(errors.some(message => message.includes('gerbang "verify"')))
  assert.ok(errors.some(message => message.includes('tidak-ada')))
})
