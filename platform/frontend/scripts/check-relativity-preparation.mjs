// Exercise the same state transitions used by the WebGL hit targets.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const load = file => readFileSync(new URL(file, import.meta.url))
for (const kind of ['gamma', 'relativity']) await verifyPreparation(kind)
console.log('PASS: both GLB preparation rigs, bench access, cabinet retries, saved spectra and dose readings')

async function verifyPreparation(kind) {
  const root = '../public/physics-lab/' + kind
  const { Lab } = await import(root + '/src/lab-state.js')
  const { preparationStage } = await import(root + '/src/preparation.js')
  const { stepCompletion } = await import(root + '/src/step-progress.js')
  const { EXPERIMENTS } = await import(root + '/src/curriculum.js')
  const manifest = JSON.parse(load('../../backend/src/main/resources/experiments/' + kind + '/manifest.json'))
  assert.deepEqual(manifest.simulation.guideSteps.map(step => step.title), EXPERIMENTS[kind].steps.map(([title]) => title))
  const model = load(root + '/assets/models/' + kind + '.glb')
  const nodes = JSON.parse(model.toString('utf8', 20, 20 + model.readUInt32LE(12))).nodes
  const metadata = JSON.parse(load(root + '/assets/models/' + kind + '.json'))
  for (const role of ['wear-suit', 'wear-visor', 'wear-gloves', 'dose', 'dose-button', 'cabinet-door',
    'take-cs', 'cs-tray', 'source-slot', 'mounted-source']) {
    const parts = nodes.filter(node => node.name === 'PART_' + role && node.extras?.interaction === role)
    assert.equal(parts.length, 1, kind + ' ' + role)
    assert.ok(metadata.rigs[role])
  }
  if (kind === 'relativity') {
    assert.ok(metadata.rigs['beta-slot'].pivot[0] < metadata.rigs['source-slot'].pivot[0])
    const lid = nodes.find(node => node.name === 'PART_cover')
    assert.ok(lid.extras.initiallyOpen && lid.rotation[0] < 0)
    assert.equal(metadata.rigs.cover.safetyInterlock, false)
  }
  const sample = JSON.parse(load('../../backend/src/test/resources/physics-lab/' + kind + '-pass.json'))
  assert.ok(stepCompletion(new Lab(kind, sample.state)).every(Boolean))
  assert.ok(Number.isFinite(sample.state.dose.recordedUSv))
  assert.equal(sample.state.dose.recordedUSv, sample.state.dose.endUSv)

  let lab = new Lab(kind)
  const act = (...args) => lab.act(...args)
  const restore = () => { lab = new Lab(kind, lab.result().state) }
  const blocked = () => {
    assert.throws(() => act('place-source'), /穿戴|剂量仪|柜/)
    assert.throws(() => act('start'), /穿戴|剂量仪|柜/)
    assert.throws(() => act('dose-read'))
    assert.throws(() => lab.endSession())
    assert.equal(stepCompletion(lab)[0], false)
  }
  assert.throws(() => act('wear-gloves'))
  lab.acknowledgeEntry({ revision: kind === 'gamma' ? 'admission-r3-no-door' : 'admission-r5-scene', minimumReadSeconds: 10, kind })
  act('computer')
  act('power')
  lab.change('hv', 600)
  if (kind === 'relativity') {
    assert.equal(lab.s.cover, false)
    act('check-safety')
    assert.throws(() => lab.change('x', 16), { severity: 'critical', destination: 'ppe' })
    act('pump')
    act('pump')
  } else {
    for (let i = 0; i < 60; i++) lab.tick(1)
    assert.equal(lab.s.warm, 1200)
  }
  for (const action of ['wear-visor', 'wear-suit', 'wear-gloves']) {
    blocked()
    assert.throws(() => act('cabinet-open'))
    act(action)
    restore()
  }
  assert.equal(preparationStage(lab.s), 'dose')
  blocked()
  assert.throws(() => act('cabinet-open'))
  act('dose-start')
  assert.throws(() => act('dose-start'))
  const beforePowerOff = lab.s.dose.elapsedSeconds
  act('dose-off')
  restore()
  lab.tick(1)
  assert.equal(lab.s.dose.elapsedSeconds, beforePowerOff)
  assert.equal(preparationStage(lab.s), 'dose')
  assert.throws(() => act('cabinet-open'), /开启剂量仪/)
  act('dose-on')
  assert.throws(() => act('take-cs'))
  act('cabinet-open')
  assert.throws(() => act('dose-off'), /关好放射源柜柜门/)
  act('cabinet-close')
  blocked()
  act('cabinet-open')
  act('take-cs')
  restore()
  assert.equal(preparationStage(lab.s), 'cabinet')
  blocked()
  act('cabinet-close')
  assert.equal(preparationStage(lab.s), null)
  assert.equal(stepCompletion(lab)[0], true)
  for (const item of ['suit', 'visor', 'gloves']) {
    act('remove-' + item)
    restore()
    assert.equal(lab.s.ppe[item], false)
    assert.throws(() => act('place-source'))
    act('wear-' + item)
  }
  assert.throws(() => act('start'))
  const closed = { severity: 'critical', destination: 'cover' }
  if (kind === 'relativity') {
    assert.throws(() => lab.change('x', 16), { severity: 'critical', destination: 'source' })
    act('cover')
    assert.throws(() => act('place-source'), closed)
    assert.equal(lab.s.sourceOpen, false)
    act('cover')
  }
  act('place-source')
  restore()
  assert.equal(lab.s.sourceOpen, true)
  assert.throws(() => act('remove-suit'))
  assert.throws(() => lab.endSession())
  if (kind === 'relativity') {
    const x = lab.s.x
    act('cover')
    assert.throws(() => lab.change('x', 16), closed)
    assert.throws(() => act('remove-source'), closed)
    assert.equal(lab.s.x, x)
    assert.equal(lab.s.sourceOpen, true)
    act('cover')
    lab.change('x', 16.06)
    assert.equal(lab.s.x, 16.05)
  }
  act('start')
  lab.tick(.1)
  const before = lab.s.counts.slice()
  if (kind === 'relativity') {
    assert.throws(() => lab.change('x', 17), { severity: 'critical', destination: 'monitor' })
    act('cover')
    act('cover')
    assert.deepEqual(lab.s.counts, before)
    assert.ok(lab.s.running && lab.s.sourceOpen && lab.s.safetyChecked && lab.s.spectrumSafetyValid)
  }
  assert.equal(lab.s.events.filter(e => e.action === 'safety-violation').length, 0)
  restore()
  if (kind === 'relativity') {
    assert.equal(lab.s.cover, false)
    assert.ok(lab.s.safetyChecked)
  }
  assert.ok(!lab.s.running && lab.s.sourceOpen)
  assert.deepEqual(lab.s.counts, before)
  assert.throws(() => act('dose-read'))
  act('remove-source')
  assert.equal(lab.s.sourceOpen, false)
  for (const item of ['suit', 'visor', 'gloves']) act('remove-' + item)
  assert.equal(stepCompletion(lab)[0], true)
  assert.throws(() => act('dose-read'), /高压归零/)
  lab.change('hv', 0)
  assert.throws(() => act('dose-read'), /关闭/)
  act('power')
  for (let i = 0; i < 65; i++) lab.tick(1)
  assert.throws(() => lab.endSession(), /登记/)
  act('dose-read')
  assert.equal(lab.s.dose.endUSv, .09)
  assert.throws(() => act('dose-record', .25))
  assert.throws(() => lab.endSession())
  act('dose-record', .09)
  restore()
  act('dose-resume')
  assert.equal(lab.s.dose.recordedUSv, null)
  assert.throws(() => lab.endSession())
  assert.throws(() => act('dose-record', .09), /读取/)
  act('dose-read')
  act('dose-record', lab.s.dose.endUSv)
  lab.endSession()
  assert.throws(() => act('dose-resume'))
  if (kind === 'relativity') assert.equal(sample.state.discussion, '')
}
