/** 仿真预习页路由 */
export function simulationPrepRoute(code) {
  return { name: 'prep-simulation', params: { code } }
}

export function physicsLabRoute(code) {
  return { name: 'physics-lab', params: { code } }
}

/** 仅独立仿真没有实物实验台。预习进度不限制实物实验。 */
export function labEntryBlockedRoute(progress, code) {
  if (!code || !progress) return null
  if (progress.experimentCode && progress.experimentCode !== code) return null
  if (progress.simulationOnly) return physicsLabRoute(code)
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
