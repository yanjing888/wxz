// A lab snapshot includes all prior operations. Coalesce drafts while the previous
// request runs, but never let a later draft replace an explicit submission.
export function createPhysicsLabSync({ attempt, origin, frame, save, onStatus, onSaved, onSubmitted, onConflict }) {
  const { id, experimentCode } = attempt
  let revision = attempt.revision, result = attempt.result
  let pending = null, saving = false, stopped = false, submitted = null
  let retryTimer, submitTimer, leaveTimer, waitingForFrame = false, finishLeave

  function send(type, details = {}) {
    frame()?.postMessage({ type: 'wxz-physics-lab-' + type, experiment: experimentCode, attemptId: id, ...details }, origin)
  }

  function resolveLeave(ok) {
    if (ok && (pending || waitingForFrame)) return
    clearTimeout(leaveTimer)
    finishLeave?.(ok)
    finishLeave = null
  }

  function complete() {
    if (!submitted || stopped) return
    dispose()
    onSubmitted(submitted)
  }

  async function sync() {
    if (saving || stopped || !pending) return
    clearTimeout(retryTimer)
    const payload = pending
    saving = true
    onStatus(payload.submit ? 'submitting' : 'saving')
    try {
      const row = await save(payload)
      if (stopped) return
      if (row.id !== id || row.experimentCode !== experimentCode || row.revision !== payload.revision ||
          (row.status === 'SUBMITTED') !== payload.submit) throw new Error('保存结果不匹配')
      revision = row.revision
      result = payload.result
      if (pending === payload) pending = null
      send('ack', { revision })
      onSaved(row)
      if (row.status === 'SUBMITTED') {
        submitted = row
        // Allow the frame to clear its local queue before it is removed.
        submitTimer = setTimeout(complete, 500)
      } else {
        if (!pending) onStatus('saved')
        resolveLeave(true)
      }
    } catch (error) {
      if (stopped) return
      const status = error.response?.status
      if (status === 409) {
        onConflict?.(pending.result)
        resolveLeave(false)
        send('conflict')
        dispose()
        onStatus('conflict', '另一窗口已更新本次仿真，请重新加载。')
        return
      }
      if (pending === payload) {
        onStatus('failed', error.response?.data?.message || (payload.submit ? '成绩尚未提交' : '进度尚未保存'))
        if (!status || status >= 500 || [408, 429].includes(status)) retryTimer = setTimeout(sync, 8000)
        resolveLeave(false)
      }
    } finally {
      saving = false
      if (pending && pending !== payload) sync()
    }
  }

  function receive(event) {
    if (stopped || event.origin !== origin || !event.source || event.source !== frame()) return
    const data = event.data
    if (data?.experiment !== experimentCode) return
    if (data.type === 'wxz-physics-lab-ready') {
      send('init', { revision, result })
      return
    }
    if (data.attemptId !== id) return
    if (submitted) {
      if (data.type === 'wxz-physics-lab-submitted') complete()
      return
    }
    if (data.type === 'wxz-physics-lab-started') {
      if (!pending) onStatus('ready')
      return
    }
    if (data.type === 'wxz-physics-lab-error') {
      onStatus('error', data.message || '仿真加载失败')
      return
    }
    if (data.type === 'wxz-physics-lab-clean') {
      waitingForFrame = false
      resolveLeave(true)
      return
    }
    if (data.type !== 'wxz-physics-lab-save') return
    const { result: snapshot, revision: next, submit } = data
    if (!Number.isSafeInteger(next) || next <= 0 || typeof submit !== 'boolean' ||
        snapshot?.schema !== 'wxz-modern-physics-v1' || !snapshot.simulation || snapshot.experiment !== experimentCode ||
        snapshot.state?.kind !== experimentCode || snapshot.state.attemptId !== id || (submit && !snapshot.state.sessionEnded)) return
    waitingForFrame = false
    if (next <= revision) {
      if (next === revision) send('ack', { revision })
      resolveLeave(true)
      return
    }
    if (!pending || (!pending.submit && next > pending.revision)) {
      pending = { revision: next, result: snapshot, submit }
    }
    sync()
  }

  function flush() {
    if (stopped || submitted || !frame()) return Promise.resolve(true)
    resolveLeave(false)
    return new Promise(resolve => {
      finishLeave = resolve
      waitingForFrame = true
      leaveTimer = setTimeout(() => resolveLeave(false), 5000)
      send('flush')
      sync()
    })
  }

  function dispose() {
    stopped = true
    clearTimeout(retryTimer)
    clearTimeout(submitTimer)
    pending = null
    waitingForFrame = false
    resolveLeave(true)
  }
  return { receive, sync, flush, dispose, hasPending: () => !!pending }
}
