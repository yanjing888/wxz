export const SUBJECTS = {
  optics: '光学',
  electromagnetism: '电磁学',
  thermal: '热学',
  modern_physics: '近代物理',
  electronics: '电子技术与传感器',
  mechanics: '力学',
  acoustics: '振动与波动（声学）',
  uncategorized: '未分类'
}

const subjectCodes = new Map(Object.entries(SUBJECTS).map(([code, label]) => [label, code]))

// Older editors and standalone labs may provide legacy codes or display labels.
export function subjectKey(value) {
  if (value === 'electricity') return 'electromagnetism'
  if (value === 'thermodynamics') return 'thermal'
  const key = value?.trim() || 'uncategorized'
  return subjectCodes.get(key) ?? key
}

export function categoryLabel(value) {
  const key = subjectKey(value)
  return Object.hasOwn(SUBJECTS, key) ? SUBJECTS[key] : key
}

/** Keep the order of tasks inside each subject, including the student's active task. */
export function groupExperiments(items, preserveOrder = false) {
  const groups = new Map()
  for (const item of items) {
    const key = subjectKey(item.category)
    if (!groups.has(key)) groups.set(key, { key, label: categoryLabel(key), items: [] })
    groups.get(key).items.push(item)
  }
  const result = [...groups.values()]
  if (preserveOrder) return result
  const order = Object.keys(SUBJECTS)
  const rank = ({ key }) => order.includes(key) ? order.indexOf(key) : order.length
  return result.sort((a, b) => rank(a) - rank(b))
}

export function matchesExperiment(item, query) {
  const name = item.experimentName || item.name
  return [name, categoryLabel(item.category), item.experimentCode || item.code]
    .some(text => text?.toLowerCase().includes(query.trim().toLowerCase()))
}
