import { preparationRoute } from './prepSimulation.js'

export const EXPERIMENT_FILTERS = [
  { key: 'all', label: '全部实验' }, { key: 'current', label: '已开放' },
  { key: 'scheduled', label: '待开放' }, { key: 'report', label: '待交报告' },
  { key: 'submitted', label: '待批阅' }, { key: 'done', label: '已完成' }
]
export function experimentState(item) {
  if (item.labCompleted) {
    if (!item.reportCompleted) return 'report'
    return item.gradingCompleted ? 'done' : 'submitted'
  }
  return item.currentTask ? 'current' : 'scheduled'
}
export function preparationAction(item) {
  if (!item.currentTask && !(item.labCompleted && item.physicsLab && item.latestSimulation)) return null
  const label = item.physicsLab || item.simulationUrl ? '仿真预习' : '预习自测'
  return { label, to: preparationRoute(item) }
}
export function experimentAction(item) {
  const state = experimentState(item)
  if (state === 'scheduled') return null
  if (state !== 'current') return {
    label: state === 'report' ? '继续写报告' : state === 'done' ? '查看评价' : '查看报告',
    to: { name: 'after-center', params: { code: item.experimentCode } }
  }
  return { label: item.activeSessionId ? '继续实验' : '开始实验', to: { name: 'lab', query: { exp: item.experimentCode } } }
}
export function orderedExperiments(items) {
  const priority = { current: 0, report: 1, scheduled: 2, submitted: 3, done: 4 }
  return [...items].sort((a, b) => {
    const state = experimentState(a)
    return priority[state] - priority[experimentState(b)] ||
      (state === 'scheduled' ? (a.startAt || '').localeCompare(b.startAt || '') : 0)
  })
}
