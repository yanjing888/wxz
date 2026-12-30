import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse, compileScript } from '@vue/compiler-sfc'
import { strFromU8, unzipSync } from 'fflate'
import * as Vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import { usePagination } from '../src/composables/usePagination.js'
import * as results from '../src/utils/physicsLabResults.js'
import { physicsGradesWorkbook } from '../src/components/teacher/physicsLabWorkbook.js'

const split = results.rubricRows([{ label: '拟合', done: true, points: 15, maxPoints: 20,
  quality: { label: '测量质量', points: 0, maxPoints: 5 } }])
assert.deepEqual(split.map(r => [r.status, r.points, r.maxPoints]), [['已完成',15,15],['未达标',0,5]])

const student = { userId: 1, studentClass: '一班', username: '0001', studentName: '=1+1 & <A>', experimentCode: 'gamma' }
const students = [
  student, { ...student, studentClass: '二班', experimentCode: 'relativity' },
  { ...student, userId: 2, username: '0002', studentName: '乙' },
  { ...student, userId: 3, username: '0003', studentName: '丙', studentClass: '三班' }
]
const first = { id: 'one', userId: 1, studentClass: '一班', experimentCode: 'gamma', attemptNo: 1, passed: true, score: 90, status: 'SUBMITTED', completedSteps: 8, totalSteps: 8 }
const attempts = [
  { ...first, id: 'other-class', studentClass: '二班', score: 100 },
  { ...first, id: 'other-course', experimentCode: 'relativity', score: 100 },
  { ...first, id: 'three', status: 'ACTIVE', passed: false, score: null, attemptNo: 3, completedSteps: 2, totalSteps: 8 },
  { ...first, id: 'two', passed: false, score: 98, attemptNo: 2 },
  first, { ...first, id: 'four', userId: 3, studentClass: '三班', score: 0, passed: false, completedSteps: 0 }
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
function compile(file, deps = {}, inlineTemplate = false) {
  const { descriptor } = parse(readFileSync(new URL('../src/components/teacher/' + file, import.meta.url), 'utf8'))
  const code = compileScript(descriptor, { id: 'teacher-physics-check', inlineTemplate }).content
    .replace(/^import (.+?) from ['"](.+?)['"];?$/gm, (_, names, source) => 'const ' + names.replace(/ as /g, ': ') + ' = deps[' + JSON.stringify(source) + '];')
    .replace('export default', 'return')
  return new Function('deps', code)({
    vue: Vue, '../../composables/usePagination': { usePagination },
    '../../utils/physicsLabResults.js': results, ...deps
  })
}
function mount(file, props, get) {
  const component = compile(file, { '../../api/http': { get } })
  component.render = () => file === 'PhysicsLabDetail.vue' ? Vue.h('dialog', { ref: 'dialog' }) : null
  const app = renderer.createApp(component, props)
  app.mount({})
  return { app, state: app._instance.setupState, props: app._instance.props }
}

// Render the actual table and progress templates. A lab keeps the original report workflow.
const HistoryDialog = compile('SimulationHistoryDialog.vue', {}, true)
const ReportTable = compile('TeacherReportTable.vue', {
  './SimulationHistoryDialog.vue': HistoryDialog,
  './PhysicsLabProgress.vue': compile('PhysicsLabProgress.vue', {}, true),
  '../common/ListPagination.vue': () => null,
  '../ai/AiContentNotice.vue': () => null,
  '../experiment/ProcessRecordDownload.vue': () => Vue.h('button', '下载过程记录')
}, true)
const textOf = html => html.replace(/<[^>]*>/g, '').replace(/[\s↕↑↓]/g, '')
const cells = (html, tag) => [...html.matchAll(new RegExp('<' + tag + '\\b[^>]*>([\\s\\S]*?)</' + tag + '>', 'g'))].map(match => match[1])
async function evaluation(physicsLab) {
  const saved = [
    { quizDone: true, totalScore: 95, hasResult: true, passed: true },
    { quizDone: true, totalScore: null, hasResult: true, passed: false },
    { quizDone: true, totalScore: 0, hasResult: true, passed: false, completed: true }
  ]
  const regularRows = rows.map(({ userId, username, studentName, studentClass }, index) => ({
    userId, username, studentName, studentClass, simulation: saved[index]
  }))
  const html = await renderToString(Vue.h(ReportTable, { rows: physicsLab ? rows : regularRows, physicsLab, hasSimulation: true }))
  assert.doesNotMatch(html, /预习题/)
  assert.match(html, /查看仿真详情|查看预习计分记录/)
  const empty = await renderToString(Vue.h(ReportTable, { rows: [], physicsLab }))
  const [groupHeader, fieldHeader] = cells(html, 'tr')
  assert.deepEqual(cells(groupHeader, 'th').map(textOf), ['学生信息', '仿真预习', '实验过程', '实验报告'])
  const spans = [...groupHeader.matchAll(/colspan="(\d+)"/g)].map(m => Number(m[1]))
  assert.deepEqual(spans, [2, 4, 3, 5])
  assert.doesNotMatch(textOf(html), /第\d+次|提交次数|历次得分/, 'Keep history out of the main roster')
  const headings = cells(fieldHeader, 'th').map(textOf)
  assert.equal(spans.reduce((sum, span) => sum + span), headings.length)
  assert.ok(empty.includes('colspan="' + headings.length + '"'))
  const toolbar = cells(html.slice(0, html.indexOf('<table')), 'button').map(textOf).filter(Boolean)
  const records = cells(html, 'tr').slice(2).map(row => {
    const values = cells(row, 'td')
    assert.equal(values.length, headings.length)
    return Object.fromEntries(headings.map((name, index) => [name, textOf(values[index])]))
  })
  return { headings, toolbar, records }
}
const regular = await evaluation(false)
const lab = await evaluation(true)
assert.equal(regular.records.length, rows.length)
assert.deepEqual(regular.headings, ['姓名/学号', '教学班', '开始/用时', '仿真进度', '最近得分', '仿真详情',
  '开始/用时', '过程考核', '过程操作', '提交时间', '批改状态', '教师评分', 'AI评分', '报告操作'])
assert.deepEqual(lab.headings, regular.headings.map(name => name === '最近得分' ? '预习成绩' : name))
assert.match(regular.records[0]['姓名/学号'], /^01.*0001/)
assert.equal(lab.records[0].教学班, '一班')
assert.deepEqual(regular.toolbar, ['全部3', '待批改0', '已批改0', '未提交3', '导出成绩', '导出全部报告', '批量批改'])
assert.deepEqual(lab.toolbar, regular.toolbar)
for (const list of [regular, lab]) {
  assert.equal(list.records[0].过程操作, '过程详情下载过程记录')
  assert.equal(list.records[0].报告操作, '去批改下载报告')
}
assert.deepEqual(regular.records.map(row => row.仿真进度), ['已通过', '待提交挑战', '未通过'])
assert.deepEqual(regular.records.map(row => row.最近得分), ['95', '—', '0'])
assert.deepEqual(lab.records.map(row => row.预习成绩), ['90', '—', '0'])
assert.deepEqual(regular.records.map(row => row.仿真详情), ['查看详情', '查看详情', '查看详情'])
assert.deepEqual(lab.records.map(row => row.仿真详情), ['查看详情', '—', '查看详情'])
assert.match(lab.records[0].仿真进度, /2\/8/)
assert.equal(lab.records[1].仿真进度, '未参加')
assert.equal(lab.records[0].批改状态, '未提交', 'A scored simulation is not a submitted report')
async function progressCell(simulation, props = {}) {
  const html = await renderToString(Vue.h(ReportTable, { ...props, rows: [{ ...student, experimentCode: 'another', simulation }] }))
  assert.deepEqual(cells(cells(html, 'tr')[1], 'th').map(textOf), regular.headings)
  return textOf(cells(html, 'td')[regular.headings.indexOf('仿真进度')])
}
assert.equal(await progressCell(null), '—')
assert.equal(await progressCell(null, { hasSimulation: true }), '暂无记录')
assert.equal(await progressCell(null, { hasSimulation: true, simulationPending: true }), '—')
assert.equal(await progressCell(null, { hasSimulation: true, simulationError: 'offline' }), '—')
assert.equal(await progressCell({ completed: true, hasResult: false }), '已完成')
assert.equal(await progressCell({ completedSteps: 2, totalSteps: 7 }), '进行中2/7步')

// A retake, physical session and submitted report need not be on the same day.
const times = {
  ...student, sessionId: 44, startTime: '2026-12-03T09:10:00', minutesOnSession: 31,
  simulation: { startedAt: new Date(2026, 11, 1, 7, 8, 9).getTime(), syncedAt: '2026-12-06T12:00:00' },
  latest: { ...first, startedAt: '2026-12-02T08:15:00', durationSeconds: 180 },
  submitted: true, report: { reportSubmittedAt: '2026-12-04T11:20:00' }
}
for (const physicsLab of [true, false]) {
  const html = await renderToString(Vue.h(ReportTable, { rows: [times], physicsLab }))
  const names = physicsLab ? lab.headings : regular.headings
  const record = cells(html, 'td').map(textOf)
  assert.equal(record[names.indexOf('开始/用时')], physicsLab ? '2026-12-0208:15:0000:03:00' : '2026-12-0107:08:09')
  assert.equal(record[names.lastIndexOf('开始/用时')], '2026-12-0309:10:0031分钟')
  assert.equal(record[names.indexOf('提交时间')], '2026-12-0411:20:00')
}

// A history can contain failed scores, an unfinished run and a different counted result.
const renderHistory = (row, physicsLab) => renderToString(Vue.h(HistoryDialog, { row, physicsLab, experimentName: '测试实验' }))
const labHistory = await renderHistory(rows[0], true)
assert.match(textOf(labHistory), /共3次仿真已提交2次/)
assert.deepEqual(cells(labHistory, 'tr').slice(1).map(textOf),
  ['第3次—进行中—查看', '第2次—未通过98查看', '第1次预习计分—已通过90查看'])
assert.match(textOf(await renderHistory(rows[2], true)), /未通过0查看/)
const optics = { ...student, simulation: { hasResult: true, totalScore: 86, attempts: [
  { revision: 401, score: 0, passed: false }, { revision: 510, score: 86, passed: true }
] } }
const opticsHistory = await renderHistory(optics, false)
assert.match(textOf(opticsHistory), /共2次仿真/)
assert.deepEqual(cells(opticsHistory, 'tr').slice(1).map(textOf), ['第2次—已通过86查看', '第1次—未通过0查看'])
assert.equal(optics.simulation.attempts[0].revision, 401, 'Displaying newest first must not renumber archived reports')
assert.match(textOf(await renderHistory({ ...student, simulation: { hasResult: true, totalScore: 0, passed: false } }, false)), /第1次—未通过0查看/)
let selectedSimulation, selectedLab
const drillDown = mount('TeacherReportTable.vue', {
  rows: [optics], onSimulation: row => { selectedSimulation = row },
  onLabDetail: (row, attempt) => { selectedLab = [row.userId, attempt.id] }
})
drillDown.state.historyRow = optics
drillDown.state.openAttempt(optics.simulation.attempts[0])
assert.equal(selectedSimulation.initialRevision, 401)
drillDown.props.physicsLab = true
drillDown.state.historyRow = rows[0]
drillDown.state.openAttempt(rows[0].attempts[1])
assert.deepEqual(selectedLab, [1, 'two'])
drillDown.app.unmount()
const order = mount('TeacherReportTable.vue', { physicsLab: true, rows: [times, {
  ...times, userId: 5, startTime: '2026-12-01T02:00:00', latest: { ...first, startedAt: '2026-12-05T01:00:00' }
}] })
order.state.sort('simulationStartedAt')
assert.equal(order.state.visibleRows[0].userId, 5)
order.state.sort('startTime')
assert.equal(order.state.visibleRows[0].userId, 1)
order.app.unmount()

const settle = async () => { await Vue.nextTick(); await Promise.resolve(); await Vue.nextTick() }
const table = mount('TeacherReportTable.vue', { physicsLab: true, rows })
await settle()
const retake = table.state.reportItems[0]
assert.equal(retake.latest.id, 'three')
assert.equal(retake.latestStatus, 'active')
assert.equal(retake.simulation.totalScore, 90)
assert.equal(retake.best.id, 'one')
assert.equal(retake.userId, student.userId)
assert.equal(retake.studentName, student.studentName)
assert.equal(table.state.reportItems[2].simulation.totalScore, 0)
assert.equal(table.state.reportItems[1].simulation.totalScore, undefined)
assert.deepEqual(table.state.statuses.map(item => item.key), ['all', 'pending', 'graded', 'missing'])
table.state.status = 'missing'
assert.equal(table.state.reportTotal, 3)
table.props.rows = [{ ...rows[0], submitted: true, report: { gradingCompleted: true } },
  { ...rows[1], submitted: true, report: { gradingCompleted: false } }, rows[2]]
for (const [status, userId] of [['graded', 1], ['pending', 2], ['missing', 3]]) {
  table.state.status = status
  assert.deepEqual(table.state.visibleRows.map(row => row.userId), [userId])
}
table.props.rows = rows
table.state.status = 'all'
table.state.sort('totalScore')
assert.deepEqual(table.state.reportItems.map(row => row.username), ['0001', '0003', '0002'])
table.state.reportSize = 1
assert.equal(table.state.visibleRows.length, 3, 'Filtering keeps all pages')
table.state.search = '0001'
assert.deepEqual(table.state.visibleRows.map(row => row.best.id), ['one'])
table.state.search = ''
table.state.className = '三班'
assert.equal(table.state.reportTotal, 1)
assert.deepEqual(table.state.visibleRows.map(row => row.userId), [3])
table.props.rows = []
await settle()
assert.deepEqual(table.state.classes, ['三班'])
table.props.rows = rows
await settle()
assert.deepEqual(table.state.visibleRows.map(row => row.userId), [3])
table.state.className = ''
const fullCourse = await renderToString(Vue.h(ReportTable, { physicsLab: true, rows: [{
  ...rows[0], sessionId: 720, status: 'FINISHED', startTime: '2026-12-03T08:15:00', processScore: 73,
  submitted: true, report: { sessionId: 720, gradingCompleted: true, teacherScore: 84, aiReviewScore: 81 }
}] }))
const values = cells(fullCourse, 'td').map(textOf)
assert.equal(values[lab.headings.indexOf('预习成绩')], '90')
assert.equal(values[lab.headings.indexOf('过程考核')], '73')
assert.equal(values[lab.headings.indexOf('教师评分')], '84')
assert.equal(values[lab.headings.indexOf('批改状态')], '已批改')
assert.match(values[lab.headings.indexOf('报告操作')], /查看报告/)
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
assert.equal(detail.state.actionNames['dose-off'], '关闭剂量仪')
assert.equal(detail.state.actionNames['dose-on'], '重新开启剂量仪')
detail.app.unmount()
table.app.unmount()
console.log('PASS: shared evaluation layout, report filters, physics roster, progress vs grades, zero and missing scores, attempt selection, stale detail protection and XLSX')
