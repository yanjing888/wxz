/** 仿真预习页路由 */
export function simulationPrepRoute(code) {
  return { name: 'prep-simulation', params: { code } }
}

export function physicsLabRoute(code) {
  return { name: 'physics-lab', params: { code } }
}

/** 仿真引擎只决定预习页的呈现方式，实操和报告始终使用同一套入口。 */
export function preparationRoute(item) {
  const code = item.experimentCode
  if (item.physicsLab) return physicsLabRoute(code)
  if (item.simulationUrl) return simulationPrepRoute(code)
  return { name: 'prep-ready', params: { code } }
}

export function isScheduled(progress) {
  return progress?.taskState === 'SCHEDULED' ||
    (progress?.currentTask === false && !progress.labCompleted)
}

/** 仿真预习的完成情况不限制实物实验。 */
export function labEntryBlockedRoute(progress, code) {
  if (!code || !progress) return null
  if (progress.experimentCode && progress.experimentCode !== code) return null
  if (isScheduled(progress)) return { name: 'experiments' }
  return null
}

/** 检查实验类型的学生端路由 */
export const SIMULATION_GATED_ROUTE_NAMES = [
  'lab',
  'lab-monitor'
]

export function experimentCodeFromRoute(to, fallback = '') {
  return String(to.params?.code || to.query?.exp || fallback || '').trim()
}
