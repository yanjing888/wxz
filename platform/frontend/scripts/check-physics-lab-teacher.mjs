import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse, compileScript } from '@vue/compiler-sfc'
import { strFromU8, unzipSync } from 'fflate'
import * as Vue from 'vue'
import { usePagination } from '../src/composables/usePagination.js'
import * as results from '../src/utils/physicsLabResults.js'
import { physicsGradesWorkbook } from '../src/components/teacher/physicsLabWorkbook.js'

const split = results.rubricRows([{ label: '拟合', done: true, points: 15, maxPoints: 20,
  quality: { label: '测量质量', points: 0, maxPoints: 5 } }])
assert.deepEqual(split.map(r => [r.status, r.points, r.maxPoints]), [['已完成',15,15],['未达标',0,5]])

const student = { userId: 1, studentClass: '一班', username: '0001', displayName: '=1+1 & <A>', assignedExperimentCodes: ['gamma'] }
const students = [
  student, { ...student, studentClass: '二班', assignedExperimentCodes: [] },
  { ...student, userId: 2, username: '0002', displayName: '乙' },
  { ...student, userId: 3, username: '0003', displayName: '丙', studentClass: '三班' }
]
const first = { id: 'one', userId: 1, studentClass: '一班', experimentCode: 'gamma', attemptNo: 1, passed: true, score: 90, status: 'SUBMITTED' }
const attempts = [
  { ...first, id: 'other-class', studentClass: '二班', score: 100 },
  { ...first, id: 'other-course', experimentCode: 'relativity', score: 100 },
  { ...first, id: 'three', status: 'ACTIVE', passed: false, score: null, attemptNo: 3 },
  { ...first, id: 'two', passed: false, score: 98, attemptNo: 2 },
  first, { ...first, id: 'four', userId: 3, studentClass: '三班', score: 0, passed: false }
]
const rows = results.studentResults(students, attempts, 'gamma')
assert.equal(rows.length, 3)
assert.deepEqual(rows[0].attempts.map(a => a.id), ['three', 'two', 'one'])
assert.equal(rows[0].best.id, 'one')
assert.equal(rows[1].best, undefined)
assert.equal(rows[2].best.score, 0)
assert.equal(results.bestAttempt([{ ...first, attemptNo: 2 }, first]), first)
assert.equal(results.duration(4120), '01:08:40')
const workbook = unzipSync(physicsGradesWorkbook('γ射线吸收实验', rows))
const summary = strFromU8(workbook['xl/worksheets/sheet1.xml'])
const history = strFromU8(workbook['xl/worksheets/sheet2.xml'])
assert.equal(history.match(/<row /g).length, 5)
assert.ok(!summary.includes('<f>') && summary.includes('=1+1 &amp; &lt;A&gt;') && summary.includes('0001'))
assert.ok(summary.includes('<c r="F2"><v>90</v>') && summary.includes('<c r="F4"><v>0</v>'))
assert.ok(!summary.includes('r="F3"'), 'An unsubmitted attempt must not become a zero')

// Run the teacher components with synthetic responses only, including out-of-order detail requests.
const renderer = Vue.createRenderer({
  createElement: () => ({ showModal() {}, close() {} }), createComment: () => ({}),
  insert() {}, remove() {}, parentNode() {}, nextSibling() {}, patchProp() {}
})
function mount(file, props, get) {
  const { descriptor } = parse(readFileSync(new URL('../src/components/teacher/' + file, import.meta.url), 'utf8'))
  const code = compileScript(descriptor, { id: 'teacher-physics-check' }).content
    .replace(/^import (.+?) from ['"](.+?)['"];?$/gm, (_, names, source) => 'const ' + names + ' = deps[' + JSON.stringify(source) + ']')
    .replace('export default', 'return')
  const component = new Function('deps', code)({
    vue: Vue, '../../api/http': { get }, '../../composables/usePagination': { usePagination },
    '../../utils/physicsLabResults.js': results
  })
  component.render = () => file === 'PhysicsLabDetail.vue' ? Vue.h('dialog', { ref: 'dialog' }) : null
  const app = renderer.createApp(component, props)
  app.mount({})
  return { app, state: app._instance.setupState, props: app._instance.props }
}
const settle = async () => { await Vue.nextTick(); await Promise.resolve(); await Vue.nextTick() }
let exported
const table = mount('TeacherReportTable.vue', { standalone: true, rows, onExportGrades: selection => { exported = selection } })
await settle()
const retake = table.state.reportItems[0]
assert.equal(retake.latest.id, 'three')
assert.equal(retake.latestStatus, 'active')
assert.equal(retake.simulation.totalScore, 90)
assert.equal(retake.best.id, 'one')
assert.equal(retake.userId, student.userId)
assert.equal(retake.studentName, student.displayName)
assert.equal(table.state.reportItems[2].simulation.totalScore, 0)
assert.equal(table.state.reportItems[1].simulation.totalScore, undefined)
table.state.status = 'passed'
assert.deepEqual(table.state.visibleRows.map(r => r.userId), [1], 'A retake must not invalidate the graded submission')
table.state.status = 'missing'
assert.equal(table.state.reportTotal, 1)
table.state.status = 'all'
table.state.sort('totalScore')
assert.deepEqual(table.state.reportItems.map(row => row.username), ['0001', '0003', '0002'])
table.state.reportSize = 1
table.state.exportGrades()
assert.equal(exported.rows.length, 3, 'Export includes every filtered page')
table.state.className = '三班'
assert.equal(table.state.reportTotal, 1)
table.state.exportGrades()
assert.equal(exported.scope, '三班')
assert.deepEqual(exported.rows.map(row => row.userId), [3])
exported = null
table.props.loadError = '名单加载失败'
table.props.rows = []
await settle()
table.state.exportGrades()
assert.equal(exported, null)
assert.deepEqual(table.state.classes, ['三班'])
table.props.rows = rows
table.props.loadError = ''
await settle()
table.state.exportGrades()
assert.equal(exported.scope, '三班')
assert.deepEqual(exported.rows.map(row => row.userId), [3])
table.state.className = ''
let complete
const waiting = new Promise(resolve => { complete = resolve })
const detail = mount('PhysicsLabDetail.vue', { row: { ...retake, current: retake.best }, experimentName: '仿真' },
  async url => url.endsWith('/one') ? waiting : { data: { ...attempts[2], result: null } })
detail.state.id = 'three'
await settle()
complete({ data: { ...first, result: { state: { events: [{ action: 'start' }] } } } })
await settle()
assert.equal(detail.state.detail.id, 'three')
assert.deepEqual(detail.state.events, [])
detail.app.unmount()
table.app.unmount()
console.log('PASS: physics roster, progress vs grades, zero and missing scores, attempt selection, stale detail protection and XLSX')
