import assert from 'node:assert/strict'
import { experimentAction, experimentState, preparationAction } from '../src/utils/experimentOverview.js'
import { pendingLearning, recordRoute } from '../src/utils/learning.js'
import { labEntryBlockedRoute } from '../src/utils/prepSimulation.js'
import { createPhysicsLabSync } from '../src/utils/physicsLabSync.js'

for (const code of ['gamma', 'relativity']) {
  const current = { experimentCode: code, physicsLab: true, currentTask: true, simulationRequired: true }
  const passed = { ...current, simulationPassed: true, simulationCompleted: true, simulationScore: 100 }
  const waiting = { ...current, currentTask: false, taskState: 'SCHEDULED' }
  const finished = { ...passed, currentTask: false, labCompleted: true, latestSimulation: { status: 'SUBMITTED' } }
  assert.equal(experimentState(passed), 'current')
  assert.equal(experimentAction(waiting), null)
  assert.equal(preparationAction(waiting), null)
  assert.deepEqual(labEntryBlockedRoute(waiting, code), { name: 'experiments' })
  for (const item of [current, passed, { ...passed, latestSimulation: { status: 'ACTIVE' } }, { ...current, latestSimulation: { status: 'ENDED' } }]) {
    const lab = { name: 'lab', query: { exp: code } }
    assert.deepEqual(preparationAction(item), { label: '仿真预习', to: { name: 'physics-lab', params: { code } } })
    assert.deepEqual(experimentAction(item), { label: '开始实验', to: lab })
    assert.equal(labEntryBlockedRoute(item, code), null)
    assert.deepEqual(recordRoute({ ...item, code }), lab)
  }
  assert.equal(experimentState(finished), 'report')
  assert.equal(experimentAction(finished).label, '继续写报告')
  assert.equal(preparationAction(finished).to.name, 'physics-lab')
  assert.equal(experimentState({ ...finished, reportCompleted: true }), 'submitted')
  assert.equal(experimentState({ ...finished, reportCompleted: true, gradingCompleted: true }), 'done')
  const graded = { ...finished, code, finished: true, submitted: true, graded: true, reflectionCurrent: true }
  assert.equal(recordRoute(graded).name, 'after-center')
  assert.deepEqual(pendingLearning([passed, graded]), [passed])
}
assert.equal(labEntryBlockedRoute({ simulationRequired: true }, 'newton_rings'), null)
assert.equal(preparationAction({ experimentCode: 'newton_rings', currentTask: true, simulationUrl: '/example' }).to.name, 'prep-simulation')
assert.equal(preparationAction({ experimentCode: 'no-simulator', currentTask: true }).to.name, 'prep-ready')

const origin = 'http://localhost'
const attempt = { id: 'server-id', experimentCode: 'gamma', revision: 0, result: null }
const messages = [], calls = [], statuses = [], submitted = []
const source = { postMessage(message, target) { assert.equal(target, origin); messages.push(message) } }
function connect() {
  return createPhysicsLabSync({
    attempt, origin, frame: () => source,
    save: payload => new Promise((resolve, reject) => calls.push({ payload, resolve, reject })),
    onStatus: status => statuses.push(status), onSubmitted: row => submitted.push(row), onSaved() {}
  })
}
const message = (type, data) => ({
  origin, source, data: { type: 'wxz-physics-lab-' + type, experiment: 'gamma', attemptId: attempt.id, ...data }
})
const draft = (revision, submit = false) => message('save', {
  revision, submit,
  result: {
    schema: 'wxz-modern-physics-v1', experiment: 'gamma', simulation: true, generatedAt: new Date().toISOString(),
    state: { kind: 'gamma', attemptId: attempt.id, sessionEnded: revision >= 3 }
  }
})
async function confirm(call) {
  const { revision, submit, result } = call.payload
  call.resolve({ ...attempt, revision, status: submit ? 'SUBMITTED' : result.state.sessionEnded ? 'ENDED' : 'ACTIVE' })
  await Promise.resolve()
}
let bridge = connect()
bridge.receive(message('ready'))
assert.equal(messages.at(-1).type, 'wxz-physics-lab-init')
assert.equal(messages.at(-1).attemptId, attempt.id)
bridge.receive({ ...draft(1), origin: 'https://other' })
bridge.receive({ ...draft(1), source: {} })
bridge.receive(message('save', { ...draft(1).data, attemptId: 'different' }))
bridge.receive(message('save', { ...draft(1).data, experiment: 'relativity' }))
bridge.receive(draft(1, true)) // an unfinished lab cannot be submitted
assert.equal(calls.length, 0)

bridge.receive(draft(1))
calls[0].reject(new Error('offline'))
await Promise.resolve()
assert.equal(statuses.at(-1), 'failed')
assert.equal(bridge.hasPending(), true)
const retry = bridge.sync()
assert.strictEqual(calls[0].payload, calls[1].payload)
bridge.receive(draft(2))
bridge.receive(draft(3))
assert.equal(calls.length, 2)
await confirm(calls[1])
await retry
assert.equal(calls[2].payload.revision, 3)
assert.equal(messages.at(-1).revision, 1)
await confirm(calls[2])
assert.equal(bridge.hasPending(), false)
assert.equal(submitted.length, 0)
const leave = bridge.flush()
assert.equal(messages.at(-1).type, 'wxz-physics-lab-flush')
bridge.receive(message('clean'))
assert.equal(await leave, true)

bridge.receive(draft(4, true))
bridge.receive(draft(5))
await confirm(calls[3])
assert.equal(messages.at(-1).type, 'wxz-physics-lab-ack')
bridge.receive(message('submitted'))
assert.equal(submitted.length, 1)
assert.equal(submitted[0].revision, 4)
assert.equal(calls.length, 4)

bridge = connect()
bridge.receive(draft(1))
const leaveDuringConflict = bridge.flush()
calls[4].reject({ response: { status: 409 } })
await Promise.resolve()
assert.equal(await leaveDuringConflict, false)
assert.equal(messages.at(-1).type, 'wxz-physics-lab-conflict')
assert.equal(statuses.at(-1), 'conflict')
bridge.receive(draft(2))
assert.equal(calls.length, 5)
const count = messages.length
bridge = connect()
bridge.receive(draft(1))
bridge.dispose()
await confirm(calls[5])
assert.equal(messages.length, count, 'An old response cannot acknowledge the next frame')
console.log('Passed: prelab and practical navigation, trusted frame, retries, ordered drafts, explicit submission, conflict, disposal')
