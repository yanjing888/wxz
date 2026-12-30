import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { groupExperiments, matchesExperiment } from '../src/utils/experimentCategories.js'
import { experimentFlow, simulationFlow } from '../src/utils/experimentPreview.js'

const resources = new URL('../../backend/src/main/resources/', import.meta.url)
const read = path => JSON.parse(readFileSync(new URL(path, resources), 'utf8'))
const bundled = readdirSync(new URL('experiments/', resources), { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => read(`experiments/${entry.name}/manifest.json`))
  .filter(item => item.enabled !== false)
const library = readdirSync(new URL('course-library/', resources))
  .filter(file => file.endsWith('.json'))
  .flatMap(file => read('course-library/' + file).map(item => ({ ...item, category: file.slice(0, -5) })))

const groups = groupExperiments([...bundled, ...library])
assert.deepEqual(groups.map(group => [group.label, group.items.length]), [
  ['光学', 14], ['电磁学', 14], ['热学', 6], ['近代物理', 9], ['电子技术与传感器', 4]
])
const modern = groups.find(group => group.key === 'modern_physics')
assert.ok(groups.every(group => group.items.every(item => !item.simulation?.standalone)))
assert.deepEqual(modern.items.filter(item => item.simulation?.engine === 'physics-lab').map(item => item.code).sort(),
  ['gamma', 'relativity'])
assert.equal(modern.items.filter(item => matchesExperiment(item, '近代物理')).length, 9)
assert.equal(modern.items.find(item => matchesExperiment(item, ' GAMMA ')).name, 'γ射线吸收实验')
assert.equal(groupExperiments([{ category: 'electricity' }, { category: '电磁学' }]).length, 1)
const oilDrop = experimentFlow(bundled.find(item => item.code === 'millikan_oil_drop')).rows
assert.deepEqual(oilDrop.map(step => step.points), [20, 20, 20, 20, 20])
assert.equal(oilDrop.filter(step => step.photo).length, 5)
assert.equal(oilDrop.filter(step => step.reading).length, 3)

const fixtures = {
  gamma: {
    rules: [['防护、取源与预热', 10], ['标定四个谱特征', 20], ['Al 基准与逐片测量', 15],
      ['Cu 基准与逐片测量', 15], ['Pb 基准与逐片测量', 15], ['吸收曲线分析', 15], ['填写误差分析与讨论', 5], ['整理仪器并登记累计剂量', 5]],
    points: [10, 20, null, 45, 15, 10], readings: 4
  },
  relativity: {
    rules: [['四点能量定标', 20], ['平均场测量', 25], ['等效场测量', 25], ['拟合比较与独立绘图确认', 20], ['防护、取源与剂量登记', 5], ['整理仪器并关机', 5]],
    points: [null, 20, 50, null, 20, 10], readings: 3
  }
}
for (const [code, { rules, points, readings }] of Object.entries(fixtures)) {
  const item = structuredClone(bundled.find(entry => entry.code === code))
  const rubric = [...rules].reverse().map(([label, maxPoints]) => ({ label, maxPoints }))
  item.simulation.rubric = rubric
  const practical = experimentFlow(item).rows
  assert.ok(practical.length > 1 && practical.some(step => step.reviewed))
  assert.deepEqual(practical.map(step => step.title), Object.values(item.steps).map(step => step.title))
  const { rows, extraRules } = simulationFlow(item)
  assert.deepEqual(rows.map(step => step.points), points)
  assert.equal(rows.filter(step => step.reading).length, readings)
  assert.equal(rows.flatMap(step => step.rules).length, rubric.length)
  assert.equal(extraRules.length, 0)
  assert.equal(rows.filter(step => step.photo || step.reviewed).length, 0)
  assert.equal(Object.keys(item.steps).length, practical.length, 'The preview must not change the assigned task')
  rubric[0].maxPoints += 1
  assert.equal(simulationFlow(item).rows.at(-1).points, 11, 'Use server scores even if the rubric changes')
}
console.log('PASS: 47 experiments across five subjects, including both modern physics simulations')
