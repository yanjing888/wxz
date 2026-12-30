import { onMounted, onUnmounted, watch } from 'vue'
import { isScheduled } from '../utils/prepSimulation.js'

const pollMs = 12000

// LocalDateTime 是服务器墙上时间。用同一响应的两个时间算间隔，不依赖学生设备的时钟、时区。
function delayUntilCheck(items, serverTime) {
  const waiting = items.filter(isScheduled)
  if (!waiting.length) return null
  let delay = pollMs
  for (const task of waiting) {
    if (!task.startAt || !serverTime) continue
    const remaining = Date.parse(task.startAt + 'Z') - Date.parse(serverTime + 'Z')
    if (Number.isFinite(remaining)) delay = Math.min(delay, Math.max(250, remaining + 100))
  }
  return delay
}

function availabilityChanged(items, assignments) {
  const byCode = new Map(assignments.map(row => [row.experimentCode, row]))
  if (byCode.size !== items.length) return true
  return items.some(item => {
    const row = byCode.get(item.experimentCode)
    return !row || row.open === isScheduled(item) || (row.startAt ?? null) !== (item.startAt ?? null)
  })
}

/** 计时只能触发服务端核对，不能在客户端直接给学生开放实验。 */
export function useExperimentAvailability(tasks, fetchAvailability) {
  let timer, checking = false, disposed = false

  function schedule(serverTime) {
    clearTimeout(timer)
    if (disposed || document.hidden || checking) return
    const delay = delayUntilCheck(tasks.items, serverTime)
    if (delay != null) timer = setTimeout(check, delay)
  }

  async function check() {
    clearTimeout(timer)
    if (disposed || document.hidden || checking || !tasks.loaded) return
    if (tasks.loading) return schedule()
    checking = true
    const items = tasks.items
    const token = localStorage.getItem('wxz_token')
    let serverTime
    try {
      const { data } = await fetchAvailability()
      if (disposed || items !== tasks.items || token !== localStorage.getItem('wxz_token')) return
      if (availabilityChanged(items, data.assignments)) await tasks.load()
      else serverTime = data.serverTime
    } catch {
      // 网络临时中断时保持原权限，等下一次核对或学生手动刷新。
    } finally {
      checking = false
      schedule(items === tasks.items ? serverTime : tasks.items[0]?.serverTime)
    }
  }

  watch(() => tasks.items, items => schedule(items[0]?.serverTime))
  onMounted(() => {
    schedule(tasks.items[0]?.serverTime)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
  })
  onUnmounted(() => {
    disposed = true
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('focus', check)
    window.removeEventListener('online', check)
  })
}
