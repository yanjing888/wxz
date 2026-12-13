export const statusLabels = {
  missing: '未参加', active: '进行中', ended: '已结束未提交', passed: '已通过', failed: '未通过'
}

export function statusOf(attempt) {
  if (!attempt) return 'missing'
  if (attempt.status === 'SUBMITTED') return attempt.passed ? 'passed' : 'failed'
  return attempt.status === 'ENDED' ? 'ended' : 'active'
}

// A mandatory step can be complete even when the data quality points were not earned.
export function rubricRows(rubric = []) {
  return rubric.flatMap(step => {
    const row = { ...step, status: step.done ? '已完成' : '未完成' }
    const quality = step.quality
    if (!quality) return [row]
    row.points -= quality.points
    row.maxPoints -= quality.maxPoints
    const done = quality.points === quality.maxPoints
    return [row, { ...quality, done, status: done ? '达标' : '未达标' }]
  })
}

// Match PhysicsLabService.updateBest: an equal score keeps the original submission.
export function bestAttempt(list) {
  return list.filter(a => a.status === 'SUBMITTED' && a.score != null)
    .sort((a, b) => Number(b.passed) - Number(a.passed) || b.score - a.score || a.attemptNo - b.attemptNo)[0]
}

// The roster may contain the same student in several teaching classes.
const key = row => JSON.stringify([row.studentClass || '未分班', row.userId])

export function studentResults(students, attempts, code) {
  const history = new Map()
  for (const attempt of attempts) {
    if (attempt.experimentCode !== code) continue
    const id = key(attempt)
    if (!history.has(id)) history.set(id, [])
    history.get(id).push(attempt)
  }
  return students.filter(s => s.assignedExperimentCodes?.includes(code)).map(student => {
    const list = (history.get(key(student)) || []).sort((a, b) => b.attemptNo - a.attemptNo)
    const latest = list[0], best = bestAttempt(list)
    return {
      userId: student.userId, studentClass: student.studentClass || '未分班',
      studentName: student.displayName || student.username, username: student.username,
      attempts: list, latest, best,
      // A new attempt changes progress immediately, but only a submission can change the grade.
      latestStatus: statusOf(latest),
      simulation: { totalScore: best?.score, passed: best?.passed }
    }
  })
}

const pad = value => String(value).padStart(2, '0')
export function duration(value) {
  if (value == null) return '—'
  const seconds = Math.floor(value)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(':')
}

export function dateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-') + ' ' +
    [date.getHours(), date.getMinutes(), date.getSeconds()].map(pad).join(':')
}
