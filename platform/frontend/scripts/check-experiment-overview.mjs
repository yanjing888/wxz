import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse, compileScript } from '@vue/compiler-sfc'
import * as Vue from 'vue'
import * as overview from '../src/utils/experimentOverview.js'
import { labEntryBlockedRoute } from '../src/utils/prepSimulation.js'
import { useExperimentAvailability } from '../src/composables/useExperimentAvailability.js'

const rows = [
  { experimentCode: 'scheduled', experimentName: '油滴实验', currentTask: false, taskState: 'SCHEDULED', startAt: '2035-01-03T08:30:00' },
  { experimentCode: 'current', experimentName: '霍尔效应实验', currentTask: true, activeSessionId: 12 },
  { experimentCode: 'report', experimentName: '薄透镜焦距测量', labCompleted: true },
  { experimentCode: 'submitted', experimentName: '声速测量实验', labCompleted: true, reportCompleted: true },
  { experimentCode: 'done', experimentName: '分光计实验', labCompleted: true, reportCompleted: true, gradingCompleted: true, teacherScore: 0 }
]
assert.deepEqual(overview.orderedExperiments(rows).map(x => x.experimentCode), ['current', 'report', 'scheduled', 'submitted', 'done'])
assert.equal(overview.experimentAction(rows[0]), null, 'Scheduled work must not offer a misleading entry link')
const manual = { ...rows[0], experimentCode: 'gamma', physicsLab: true, startAt: null }
const parallel = { ...manual, currentTask: true, taskState: 'CURRENT' }
for (const item of [rows[0], manual]) {
  assert.deepEqual(labEntryBlockedRoute(item, item.experimentCode), { name: 'experiments' })
  assert.equal(overview.experimentAction(item), null)
}
assert.equal(overview.preparationAction(parallel).to.name, 'physics-lab')
assert.equal(overview.experimentAction(parallel).label, '开始实验')
assert.equal(overview.experimentAction(rows[1]).to.query.exp, 'current')
assert.equal(overview.experimentAction({ ...rows[1], simulationRequired: true }).to.name, 'lab')
assert.equal(overview.experimentAction(rows[2]).to.params.code, 'report')
assert.equal(overview.experimentState(rows[3]), 'submitted', 'Submitted reports are not graded work')
assert.equal(overview.experimentState(rows[4]), 'done', 'Zero score is still a graded result')

const tasks = Vue.reactive({ items: rows, loaded: true, loading: false, error: '', current: rows[1], async load() {} })
const source = readFileSync(new URL('../src/views/experiment/MyExperimentsView.vue', import.meta.url), 'utf8')
const { descriptor } = parse(source)
let code = compileScript(descriptor, { id: 'overview-check' }).content
code = code.replace(/^import (.+?) from ['"](.+?)['"];?$/gm, (_, names, path) => `const ${names} = __deps[${JSON.stringify(path)}]`).replace('export default', 'return')
const component = new Function('__deps', code)({ vue: Vue, '../../stores/tasks': { useTaskStore: () => tasks }, '../../utils/experimentOverview': overview })
component.render = () => null
const renderer = Vue.createRenderer({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}), insert() {}, remove() {}, setElementText() {}, setText() {}, parentNode: () => null, nextSibling: () => null, patchProp() {} })
const app = renderer.createApp(component); app.mount({})
const state = app._instance.setupState
assert.equal(state.counts.all, 5)
assert.equal(Object.entries(state.counts).filter(([key]) => key !== 'all').reduce((sum, [, count]) => sum + count, 0), 5)
state.selected = 'scheduled'; assert.deepEqual(state.visible.map(x => x.experimentCode), ['scheduled'])
assert.equal(state.stateLabel(manual), '待教师开放')
assert.equal(state.stateLabel({ ...parallel, simulationPassed: true, latestSimulation: { status: 'SUBMITTED' } }), '已开放')
assert.equal(state.stateLabel({ ...parallel, activeSessionId: 3, latestSimulation: { status: 'ENDED' } }), '正在进行')
assert.equal(state.stateLabel({ ...rows[2], physicsLab: true, latestSimulation: { status: 'ACTIVE' } }), '待交报告')
assert.equal(state.stateLabel(rows[0]), '待开放')
assert.equal(state.dateText(rows[0].startAt), '2035-01-03 08:30')
tasks.items = [{ ...rows[0], currentTask: true, taskState: 'CURRENT' }, ...rows.slice(1)]
await Vue.nextTick()
assert.equal(state.selected, 'current')
assert.deepEqual(state.visible.map(x => x.experimentCode), ['scheduled', 'current'])
state.selected = 'all'; state.search = '霍尔'; assert.deepEqual(state.visible.map(x => x.experimentCode), ['current'])
state.search = '不存在'; assert.equal(state.visible.length, 0)
state.search = ''; tasks.items = []; assert.equal(state.counts.all, 0); assert.equal(state.visible.length, 0)
app.unmount()

// Fake timers and server clock verify that time alone never grants access.
const originalTimeout = globalThis.setTimeout, originalClear = globalThis.clearTimeout
let timer, checks = 0, refreshes = 0, manualOpen = false, scheduledOpen = false
const serverTime = '2035-01-03T08:29:58'
globalThis.document = new EventTarget()
globalThis.window = new EventTarget()
globalThis.localStorage = { getItem: () => 'test' }
globalThis.setTimeout = (check, ms) => (timer = { check, ms })
globalThis.clearTimeout = handle => { if (timer === handle) timer = null }
const polling = Vue.reactive({
  loaded: true, items: [{ ...rows[0], serverTime }, manual],
  async load() {
    refreshes++
    this.items = this.items.map(item => {
      const open = item.physicsLab ? manualOpen : scheduledOpen
      return { ...item, taskState: open ? 'CURRENT' : 'SCHEDULED', currentTask: open }
    })
  }
})
const clock = renderer.createApp({
  setup() {
    useExperimentAvailability(polling, async () => {
      checks++
      return { data: { serverTime, assignments: polling.items.map(item => ({
        experimentCode: item.experimentCode, startAt: item.startAt, open: item.physicsLab ? manualOpen : scheduledOpen
      })) } }
    })
    return () => null
  }
})
try {
  clock.mount({})
  assert.equal(timer.ms, 2100)
  await timer.check()
  assert.equal(refreshes, 0, 'unchanged opening status does not fetch the full list')
  scheduledOpen = true
  await timer.check()
  assert.equal(refreshes, 1)
  assert.equal(timer.ms, 12000, 'waiting for manual open still polls')
  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(timer, null)
  document.hidden = false
  manualOpen = true
  document.dispatchEvent(new Event('visibilitychange'))
  await Vue.nextTick(); await Vue.nextTick()
  assert.equal(refreshes, 2)
  assert(polling.items.every(item => item.currentTask))
  assert.equal(timer, null, 'stop polling when all tasks have opened')
} finally {
  clock.unmount()
  globalThis.setTimeout = originalTimeout
  globalThis.clearTimeout = originalClear
}
window.dispatchEvent(new Event('focus'))
assert.equal(checks, 3)
console.log('Experiment overview: independent assignments, server-confirmed schedule, manual opening, navigation, filters and counts passed')
