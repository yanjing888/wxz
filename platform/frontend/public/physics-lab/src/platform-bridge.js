// Loaded only for the same-origin teaching platform. No account or token is accepted from the URL.
export function connect(experiment) {
  const origin = location.origin
  if (parent === window || origin === 'null') throw new Error('请从物小智实验任务进入')
  return new Promise(resolve => {
    function init(event) {
      const data = event.data
      if (event.source !== parent || event.origin !== origin || data?.type !== 'wxz-physics-lab-init'
          || data.experiment !== experiment || !data.attemptId || !Number.isSafeInteger(data.revision)) return
      window.removeEventListener('message', init)
      resolve(attemptChannel(data))
    }
    window.addEventListener('message', init)
    parent.postMessage({ type: 'wxz-physics-lab-ready', experiment }, origin)
  })
}

function attemptChannel(init) {
  const { attemptId, experiment } = init
  const key = 'wxz-lab-draft-' + experiment + '-' + attemptId
  let revision = init.revision, pending, stopped = false, lab
  let lastSentAt = 0, lastEventCount = -1
  const send = (type, data = {}) => parent.postMessage({
    type: 'wxz-physics-lab-' + type, experiment, attemptId, ...data
  }, location.origin)
  const fail = message => send('error', { message })
  function forget(through) {
    try {
      const stored = JSON.parse(localStorage.getItem(key))
      if (stored && stored.revision <= through && (!pending || stored.result?.generatedAt === pending.result.generatedAt))
        localStorage.removeItem(key)
    } catch { /* A storage-restricted browser can still save online. */ }
  }
  try {
    const cached = JSON.parse(localStorage.getItem(key))
    if (cached?.result?.state?.attemptId === attemptId && cached.result.experiment === experiment
        && Number.isSafeInteger(cached.revision) && cached.revision > revision) {
      revision = cached.revision
      pending = cached
    } else forget(revision)
  } catch { /* Fall back to the authenticated server snapshot. */ }

  function checkpoint(submit = false, force = false) {
    if (stopped || !lab) return
    if (pending?.submit) {
      if (force) send('save', pending)
      return
    }
    const s = lab.s
    const changed = s.events.length !== lastEventCount
    if (!force && !submit && !changed && (s.sessionEnded || Date.now() - lastSentAt < 15000)) return
    if (force && !changed && !submit && (s.sessionEnded || !s.sessionSeconds || Date.now() - lastSentAt < 1000)) {
      if (pending) send('save', pending)
      else send('clean')
      return
    }
    const result = lab.result()
    result.state.running = false
    result.state.manipulating = false
    pending = { result, revision: ++revision, submit }
    lastSentAt = Date.now()
    lastEventCount = s.events.length
    try { localStorage.setItem(key, JSON.stringify(pending)) }
    catch { document.getElementById('save-state').textContent = '本机无法暂存，请保持联网' }
    send('save', pending)
  }

  function submit() {
    if (!lab?.s.sessionEnded || stopped) return
    checkpoint(true, true)
    const button = document.getElementById('submit-attempt')
    button.disabled = true
    button.textContent = '提交中…'
  }

  function attach(instance) {
    lab = instance
    lab.s.attemptId = attemptId
    const css = document.createElement('link')
    css.rel = 'stylesheet'
    css.href = new URL('./platform-session.css', import.meta.url).href
    document.head.append(css)
    const button = document.getElementById('restart-session')
    // The teaching platform owns navigation and starts each new attempt.
    document.querySelectorAll('a[href="../index.html"]').forEach(el => el.remove())
    const actions = button.closest('.form-actions')
    const body = actions.closest('.window-body')
    body.classList.add('submit-sheet')
    actions.nextElementSibling?.remove()
    const statistics = document.createElement('dl')
    const items = document.createElement('ul')
    body.insertBefore(statistics, actions)
    body.insertBefore(items, actions)
    button.id = 'submit-attempt'
    button.textContent = '提交成绩'
    button.classList.add('primary')
    button.onclick = submit
    document.getElementById('session-end-save').hidden = true
    document.getElementById('save-state').textContent = lab.s.records.length + ' 次测量'
    const labels = experiment === 'gamma'
      ? [lab.s.doseWorkflow === 2 ? '防护、取源与预热' : '防护与预热', '四个谱特征', '铝片测量', '铜片测量', '铅片测量', '曲线分析', '误差讨论', lab.s.sessionEnded && lab.s.dose?.recordedUSv == null ? '仪器整理' : '仪器整理与剂量登记']
      : ['四点定标', '平均场测量', '等效场测量', '拟合与绘图', lab.s.doseWorkflow === 2 ? '防护、取源与剂量登记' : '误差讨论', '仪器整理']
    function updateEnd() {
      const checks = lab.checklist().filter(c => !c.optional)
      const done = checks.filter(c => c.done).length
      const message = document.getElementById('end-confirm-description')
      message.textContent = (Number.isFinite(lab.s.dose?.recordedUSv) ? '结束累计剂量 ' + lab.s.dose.recordedUSv.toFixed(2) + ' μSv。' : '')
        + (lab.s.records.length ? '' : '本次未保存任何测量记录。')
        + (done === checks.length ? '必做项已完成。' : '还有 ' + (checks.length - done) + ' 项未完成。')
        + '确认后将结束实验并提交本次记录，不能继续测量。'
      if (!lab.s.sessionEnded) return
      const seconds = Math.floor(lab.s.sessionSeconds)
      const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map(x => String(x).padStart(2, '0')).join(':')
      statistics.replaceChildren()
      for (const [name, value] of [['实验用时', time], ['测量记录', lab.s.records.length + ' 次'], ['必做项', done + ' / ' + checks.length]]) {
        const pair = document.createElement('div')
        const dt = document.createElement('dt'), dd = document.createElement('dd')
        dt.textContent = name
        dd.textContent = value
        pair.append(dt, dd)
        statistics.append(pair)
      }
      items.replaceChildren(...checks.map((check, index) => {
        const li = document.createElement('li'), status = document.createElement('span')
        status.textContent = check.done ? '已完成' : '未完成'
        status.className = check.done ? 'done' : ''
        li.append(labels[index], status)
        return li
      }))
    }
    document.querySelector('.session-confirmation').addEventListener('beforetoggle', updateEnd)
    lab.on(s => { if (s.sessionEnded) updateEnd() })
    updateEnd()
    document.getElementById('confirm-end-session').textContent = '结束并提交'
    window.addEventListener('message', event => {
      const data = event.data
      if (stopped || event.origin !== location.origin || event.source !== parent
          || data?.experiment !== experiment || data.attemptId !== attemptId) return
      if (data.type === 'wxz-physics-lab-flush') checkpoint(false, true)
      if (data.type === 'wxz-physics-lab-conflict') {
        stopped = true
        forget(revision)
      }
      if (data.type === 'wxz-physics-lab-ack' && pending && data.revision === pending.revision) {
        forget(data.revision)
        if (pending.submit) {
          stopped = true
          send('submitted')
        }
        pending = null
      }
    })
    window.addEventListener('pagehide', () => checkpoint(false, true))
    if (pending) {
      lastEventCount = pending.result.state.events.length
      if (pending.submit) button.disabled = true
      send('save', pending)
    }
  }
  return {
    attemptId, attach, checkpoint, submit, fail,
    state: pending?.result.state || init.result?.state || null,
    started: () => send('started')
  }
}
