import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { groupExperiments, matchesExperiment } from '../src/utils/experimentCategories.js'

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
assert.deepEqual(modern.items.filter(item => item.simulation?.standalone).map(item => item.code).sort(),
  ['gamma', 'relativity'])
assert.equal(modern.items.filter(item => matchesExperiment(item, '近代物理')).length, 9)
assert.equal(modern.items.find(item => matchesExperiment(item, ' GAMMA ')).name, 'γ射线吸收实验')
assert.equal(groupExperiments([{ category: 'electricity' }, { category: '电磁学' }]).length, 1)
console.log('PASS: 47 experiments across five subjects, including both modern physics simulations')
