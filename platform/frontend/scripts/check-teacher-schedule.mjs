import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse, compileScript } from '@vue/compiler-sfc'
import * as Vue from 'vue'
import { usePagination } from '../src/composables/usePagination.js'

const { descriptor } = parse(readFileSync(new URL('../src/components/teacher/StudentManagePanel.vue', import.meta.url), 'utf8'))
const source = compileScript(descriptor, { id: 'schedule-check' }).content
  .replace(/^import (.+?) from ['"](.+?)['"];?$/gm, (_, names, path) => `const ${names} = deps[${JSON.stringify(path)}]`)
  .replace('export default', 'return')
const calls = []
const teacherApi = {
  bulkAssignExperiments: async data => calls.push(['assign', data]),
  createStudent: async data => calls.push(['create', data]),
  openAssignmentsNow: async data => {
    calls.push(['open', data])
    return { data: { count: data.userIds.length } }
  }
}
const component = new Function('deps', source)({
  vue: Vue, '../../api': { teacherApi }, '../../composables/usePagination': { usePagination }
})
component.render = () => null
const renderer = Vue.createRenderer({ createComment: () => ({}), insert() {}, remove() {} })
const code = 'newton_rings'
const future = '2099-09-01T09:00'
const rows = Array.from({ length: 14 }, (_, index) => ({
  userId: index + 1,
  displayName: '同学' + (index + 1),
  studentClass: index < 12 ? '一班' : '二班',
  assignedExperimentCodes: index === 1 ? [] : [code],
  assignmentSchedules: index === 1 ? {} : { [code]: { open: index === 2, startAt: index % 2 ? future : null } }
}))
const app = renderer.createApp(component, { allStudents: rows, experimentCode: code })
app.mount({})
const { setupState: panel, props } = app._instance
let accepted = false
let prompt
globalThis.confirm = text => { prompt = text; return accepted }
try {
  assert.match(panel.selectionHint, /点击学生姓名/)
  panel.toggleStudent(rows[0])
  assert.equal(panel.selectedRows.length, 1)
  assert(panel.isSelected(rows[0]))
  assert.equal(panel.saveLabel, '保存开放时间')
  assert.equal(panel.canSave, false)
  panel.toggleStudent(rows[0])
  assert.equal(panel.selectedRows.length, 0)
  panel.toggleStudent(rows[2])
  assert.equal(panel.openCount, 0)
  assert.match(panel.selectionHint, /均已开放/)
  panel.toggleStudent(rows[2])
  panel.togglePageSelection(true)
  assert.equal(panel.scheduledSelection.length, 8)
  assert.equal(panel.studentGroups[0].scheduled.length, 10, 'whole-class opening spans all pages')
  await panel.openNow(panel.selectedRows)
  assert.equal(calls.length, 0, 'cancelling leaves all tasks untouched')
  assert.match(prompt, /新分配并立即开放 1 人，已分配待开放 8 人，已开放跳过 1 人/)
  accepted = true
  panel.studentPage = 2
  panel.togglePageSelection(true)
  await panel.openNow(panel.selectedRows)
  assert.deepEqual(calls.splice(0), [
    ['assign', { className: '一班', experimentCodes: [code], userIds: [2], mode: 'append',
      startAt: null, openImmediately: true, reportDueAt: null, instructions: null }],
    ['open', { className: '一班', experimentCode: code, userIds: [1, 4, 5, 6, 7, 8, 9, 10, 11, 12] }],
    ['open', { className: '二班', experimentCode: code, userIds: [13, 14] }]
  ], 'bulk opening separates new and existing tasks by class and skips open rows')
  assert.deepEqual(panel.selectedRows.map(s => s.userId), [3])
  assert.equal(panel.messageType, 'info', 'wait for the server roster before claiming success')
  props.allStudents = [...rows]
  await Vue.nextTick()
  assert.equal(panel.messageType, 'error', 'a stale server that ignores opening cannot claim success')
  await panel.openNow([rows[1], { ...rows[1], studentClass: '二班' }])
  assert.equal(calls.length, 0, 'reject the same student in multiple classes before writing')
  await panel.openNow([rows[2]])
  assert.equal(calls.length, 0, 'already open rows do not trigger an API call')
  panel.startAt = future
  await panel.openNow([rows[1]])
  assert.deepEqual(calls.pop(), ['assign', { className: '一班', userIds: [2], mode: 'append',
    startAt: null, openImmediately: true, reportDueAt: null, instructions: null, experimentCodes: [code] }])
  props.allStudents = rows.map(row => row.userId === 2
    ? { ...row, assignedExperimentCodes: [code], assignmentSchedules: { [code]: { open: true } } } : row)
  await Vue.nextTick()
  assert.equal(panel.messageType, 'success')
  props.allStudents = rows
  panel.startAt = ''
  await Vue.nextTick()
  await panel.assignSelected([rows[1]])
  assert.equal(calls.pop()[1].startAt, null, 'new tasks without a date wait for manual opening')
  panel.startAt = future
  panel.reportDueAt = '2099-09-01T08:59'
  await panel.assignSelected([rows[1]])
  assert.equal(calls.length, 0)
  assert.match(panel.message, /截止时间/)
  panel.reportDueAt = '2099-09-01T10:00'
  panel.taskInstructions = '保留原始数据'
  await panel.assignSelected([rows[1]])
  assert.deepEqual(calls.pop(), ['assign', {
    experimentCodes: [code], className: '一班', userIds: [2], mode: 'append',
    startAt: future, reportDueAt: panel.reportDueAt, instructions: panel.taskInstructions
  }])
  panel.checkedStudents = []
  panel.toggleStudent(rows[0])
  assert.equal(panel.saveLabel, '保存开放时间')
  assert.match(panel.selectionHint, /保存开放时间/)
  await panel.assignSelected(panel.selectedRows)
  assert.deepEqual(calls.pop()[1].userIds, [1])
  props.allStudents = [...rows]
  await Vue.nextTick()
  assert.equal(panel.messageType, 'error', 'a server ignoring the requested time triggers a warning')
  await panel.assignSelected([rows[0]])
  assert.equal(calls.pop()[1].startAt, future)
  props.allStudents = rows.map(row => row.userId === 1
    ? { ...row, assignmentSchedules: { [code]: { open: false, startAt: future + ':00' } } } : row)
  await Vue.nextTick()
  assert.match(panel.message, /保存开放时间 2099-09-01 09:00/)
  props.allStudents = rows.map(({ assignmentSchedules, ...row }) => row)
  await Vue.nextTick()
  assert.equal(panel.supportsSchedule, false)
  await panel.assignSelected([rows[1]])
  await panel.openNow([rows[0]])
  assert.match(panel.message, /更新并重启/)
  assert.equal(calls.length, 0)
  props.allStudents = rows
  await Vue.nextTick()
  panel.addForm.joinCurrent = true
  await panel.submitAddStudent()
  assert.equal(calls.pop()[1].startAt, future, 'adding a student respects the same timing')
  props.experimentCode = 'gamma'
  await Vue.nextTick()
  assert.equal(panel.startAt + panel.reportDueAt + panel.taskInstructions, '')
  assert.equal(panel.selectedRows.length, 0)
  panel.startAt = future
  panel.reportDueAt = '2099-12-30T20:00'
  await panel.assignSelected([rows[1]])
  const [, simulation] = calls.pop()
  assert.deepEqual(simulation.experimentCodes, ['gamma'])
  assert.equal(simulation.startAt, future)
  assert.equal(simulation.reportDueAt, panel.reportDueAt)
} finally {
  app.unmount()
  delete globalThis.confirm
}
console.log('PASS: teacher scheduling, manual and early opening, class scope, confirmation, pagination and simulations')
