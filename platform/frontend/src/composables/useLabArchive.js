import { onScopeDispose, reactive, watch } from 'vue'
import { sessionApi } from '../api'
import { useLabStore } from '../stores/lab'

// Archived chats are previews, separate from the active lab session and its draft.
export function useLabArchive(props) {
  const lab = useLabStore()
  const empty = () => ({ open: false, items: [], selectedId: null, messages: [], busy: false, error: '' })
  const state = reactive(empty())
  let revision = 0

  function close() {
    revision++
    Object.assign(state, empty())
  }
  watch(() => [props.experimentCode, props.sessionId], close)
  onScopeDispose(close)

  async function browse(open) {
    close()
    const code = props.experimentCode
    if (!open || !code) return
    const request = revision
    state.open = true
    state.busy = true
    try {
      const { data } = await sessionApi.archived(code)
      if (request !== revision) return
      state.items = data.filter(item => item.historyArchived && item.experimentCode === code)
    } catch {
      if (request === revision) state.error = '已归档对话加载失败，请重试。'
    } finally {
      if (request === revision) state.busy = false
    }
  }

  async function select(item, restore = false) {
    if (state.busy || !state.items.some(row => row.id === item?.id)) return
    const request = revision
    state.busy = true
    state.error = ''
    try {
      if (restore) {
        await lab.restoreToHistory(item)
        if (request === revision) close()
      } else {
        const messages = await lab.fetchSessionMessages(item.id)
        if (request !== revision) return
        state.selectedId = item.id
        state.messages = messages
      }
    } catch {
      if (request === revision) state.error = restore ? '恢复失败，请重试。' : '读取消息失败，请重试。'
    } finally {
      if (request === revision) state.busy = false
    }
  }

  return { archive: state, browse, select, close }
}
