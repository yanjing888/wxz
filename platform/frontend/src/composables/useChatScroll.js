import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export function chatTurns(messages) {
  const turns = []
  for (const [index, message] of messages.entries()) {
    if (message.role === 'user') {
      turns.push({ index, question: message, answer: null })
    } else if (message.role === 'ai' && !message.localWelcome && turns.length) {
      const turn = turns[turns.length - 1]
      if (!turn.answer) turn.answer = message
    }
  }
  return turns
}

export function useChatScroll(props) {
  const scrollEl = ref(null)
  const turns = computed(() => chatTurns(props.messages))
  const activeTurn = ref(0)
  const showLatest = ref(false)
  let following = true
  let pinnedTop = null
  let frame
  let observer

  function onScroll() {
    const el = scrollEl.value
    if (!el?.clientHeight) return
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight
    showLatest.value = remaining > 32
    // Several short turns can share the last scroll position. Keep the one clicked.
    if (pinnedTop !== null && Math.abs(el.scrollTop - pinnedTop) < 1) return
    pinnedTop = null
    following = remaining <= 12
    if (following) {
      activeTurn.value = Math.max(0, turns.value.length - 1)
      return
    }
    const threshold = el.scrollTop + Math.min(72, el.clientHeight / 4)
    // Rendered message rows are in source order, including unpaired notices.
    let low = 0
    let high = turns.value.length - 1
    while (low < high) {
      const mid = Math.ceil((low + high) / 2)
      const row = el.children[turns.value[mid].index]
      if (row && row.offsetTop <= threshold) low = mid
      else high = mid - 1
    }
    activeTurn.value = low
  }

  function jumpToTurn(ordinal) {
    const el = scrollEl.value
    const turn = turns.value[ordinal]
    if (!el || !turn) return
    const row = el.querySelector('[data-question="' + turn.index + '"]')
    if (!row) return
    following = false
    el.scrollTop = Math.max(0, row.offsetTop - 12)
    pinnedTop = el.scrollTop
    activeTurn.value = ordinal
    onScroll()
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      row.querySelector('.chat-md')?.animate([
        { boxShadow: '0 0 0 3px #818cf880' }, { boxShadow: '0 0 0 6px #818cf800' }
      ], { duration: 1000, easing: 'ease-out' })
    }
  }

  function followLatest() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      const el = scrollEl.value
      if (!el?.clientHeight) return
      if (following) el.scrollTop = el.scrollHeight
      onScroll()
    })
  }

  function goLatest() {
    pinnedTop = null
    following = true
    followLatest()
  }

  onMounted(() => {
    observer = new ResizeObserver(followLatest)
    observer.observe(scrollEl.value)
    followLatest()
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    cancelAnimationFrame(frame)
  })

  // Only a newly submitted question resumes following. Delayed replies, images
  // and streaming updates must not pull a reader away from an earlier turn.
  watch(() => turns.value.length, (count, previous) => {
    if (count > previous || !count) goLatest()
  })
  watch([
    () => props.messages.length,
    () => props.loading,
    () => props.messages.at(-1)?.text,
    () => props.messages.at(-1)?.streaming,
    () => props.messages.at(-1)?.activity?.length
  ], followLatest)

  return { scrollEl, turns, activeTurn, showLatest, onScroll, jumpToTurn, followLatest, goLatest }
}
