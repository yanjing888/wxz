/** 判断是否必须先完成虚拟仿真才能进入实验台 */
export function requiresSimulation(progress) {
  return !!progress?.simulationRequired && !progress?.simulationCompleted
}

/** 仿真预习页路由 */
export function simulationPrepRoute(code) {
  return { name: 'prep-simulation', params: { code } }
}

export function physicsLabRoute(code) {
  return { name: 'physics-lab', params: { code } }
}

/** 进入实验台前的仿真拦截：未完成则返回跳转目标 */
export function labEntryBlockedRoute(progress, code) {
  if (!code || !progress) return null
  if (progress.experimentCode && progress.experimentCode !== code) return null
  if (progress.simulationOnly) return physicsLabRoute(code)
  return !progress.labCompleted && requiresSimulation(progress) ? simulationPrepRoute(code) : null
}

/** 仿真未完成时需拦截的学生端路由 */
export const SIMULATION_GATED_ROUTE_NAMES = [
  'lab',
  'lab-monitor'
]

export function experimentCodeFromRoute(to, fallback = '') {
  return String(to.params?.code || to.query?.exp || fallback || '').trim()
}
