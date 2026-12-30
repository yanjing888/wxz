<template>
  <div class="physics-lab">
    <header class="lab-bar">
      <img src="/images/jyd-logo.png" alt="竞业达 JYD" />
      <router-link class="back" :to="{ name: 'experiments' }" aria-label="返回我的实验">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 4 6 10l6 6" /></svg>
        <span>我的实验</span>
      </router-link>
      <h1>{{ title }} · 仿真预习</h1>
      <span v-if="active" class="round">第 {{ active.attemptNo }} 次</span>
      <div class="actions">
        <span v-if="active && active.totalSteps" class="steps">必做项 {{ active.completedSteps }}/{{ active.totalSteps }}</span>
        <span v-if="active" class="sync-state" role="status">{{ syncText }}</span>
        <button v-if="active && mentorAvailable" type="button" @click="openMentor">物理专家</button>
        <button v-if="active && attempts.length" class="history" type="button" @click="history.showModal()">历史成绩</button>
        <router-link v-if="task?.currentTask" class="next-stage" :to="{ name: 'lab', query: { exp: code } }">进入实验台</router-link>
        <router-link v-else-if="task?.labCompleted" class="next-stage" :to="{ name: 'after-center', params: { code }, query: { tab: 'report' } }">实验报告</router-link>
        <span class="user">{{ auth.displayName || auth.username }}</span>
      </div>
    </header>

    <div v-if="error" class="notice" role="alert">
      <span>{{ error }}</span>
      <button v-if="conflict" type="button" @click="exportDraft">导出本机记录</button>
      <button v-if="status === 'failed'" type="button" @click="retry">重试同步</button>
      <button v-else type="button" @click="load">重新加载</button>
    </div>
    <p v-if="loading" class="loading" role="status">正在加载仿真…</p>
    <iframe v-if="active" ref="frame" :key="active.id" :src="source" :title="title"
      :inert="blocked" :class="{ blocked }" allow="fullscreen" />
    <PhysicsLabResults v-else-if="attempts.length" :attempts="attempts" :busy="starting" @start="start" />
    <dialog v-if="active && mentorAvailable" ref="mentor" class="mentor" aria-label="仿真实验导师"
      @click.self="mentor.close()" @close="mentorOpen = false">
      <div class="mentor-body">
        <div class="mentor-heading"><strong>仿真实验导师</strong><button type="button" @click="mentor.close()">返回仿真</button></div>
        <OctopTutorPanel :key="active.id" :active="mentorOpen" :experiment-code="code" :experiment-name="title"
          :attempt-id="active.id" :student-name="auth.displayName || auth.username" />
      </div>
    </dialog>
    <dialog ref="history" aria-label="历史成绩" @click.self="history.close()">
      <PhysicsLabResults v-if="active && attempts.length" :attempts="attempts" reviewing @close="history.close()" />
    </dialog>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { experimentApi } from '../../api'
import http from '../../api/http'
import { useAuthStore } from '../../stores/auth'
import { useTaskStore } from '../../stores/tasks'
import { createPhysicsLabSync } from '../../utils/physicsLabSync'
import PhysicsLabResults from './PhysicsLabResults.vue'
import OctopTutorPanel from '../../components/stage/OctopTutorPanel.vue'

const props = defineProps({ code: { type: String, required: true } })
// StudentLayout keys this view by experiment. Never reuse an attempt across routes.
const code = props.code
const auth = useAuthStore(), tasks = useTaskStore()
const task = computed(() => tasks.items.find(item => item.experimentCode === code))
const userId = String(auth.userId)
const endpoint = '/api/student/experiments/' + encodeURIComponent(code) + '/physics-lab'
const title = ref('实验'), source = ref('')
const frame = ref(null), history = ref(null)
const mentor = ref(null), mentorAvailable = ref(false)
const mentorOpen = ref(false)
function openMentor() {
  mentor.value.showModal()
  mentorOpen.value = true
}
const loading = ref(true), starting = ref(false), error = ref(''), status = ref('')
const active = shallowRef(null), attempts = shallowRef([])
const conflict = shallowRef(null)
function exportDraft() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(conflict.value)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = code + '-' + active.value.id + '-未同步.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const blocked = computed(() => ['error', 'conflict'].includes(status.value))
const syncText = computed(() => ({
  loading: '加载中…', saving: '正在保存…', submitting: '正在提交…', failed: '未同步',
  saved: active.value?.status === 'ENDED' ? '待提交' : '已保存', error: '加载失败', conflict: '版本冲突'
})[status.value] || (active.value?.status === 'ENDED' ? '待提交' : '进行中'))
let generation = 0, bridge, timer

function setStatus(next, message = '') {
  clearTimeout(timer)
  status.value = next
  error.value = message
}

function owns(row) {
  return row?.experimentCode === code && String(row.userId) === userId &&
    localStorage.getItem('wxz_userId') === userId
}

function open(attempt) {
  if (!owns(attempt) || !attempt.id || !['ACTIVE', 'ENDED'].includes(attempt.status)) {
    throw new Error('仿真记录与当前任务不匹配')
  }
  setStatus('loading')
  active.value = attempt
  timer = setTimeout(() => setStatus('error', '仿真加载超时'), 30000)
  bridge = createPhysicsLabSync({
    attempt, origin: window.location.origin, frame: () => frame.value?.contentWindow,
    async save(payload) {
      if (!owns(attempt)) throw new Error('登录账号已变更')
      const { data } = await http.put(endpoint + '/' + encodeURIComponent(attempt.id), payload)
      if (!owns(data)) throw new Error('仿真记录与当前账号不匹配')
      return data
    },
    onStatus: setStatus,
    onConflict(snapshot) { conflict.value = snapshot },
    onSaved(row) { active.value = row },
    onSubmitted(row) {
      history.value?.close()
      attempts.value = [row, ...attempts.value.filter(item => item.id !== row.id)]
      active.value = null
      setStatus('')
      tasks.load().catch(() => {})
    }
  })
}

async function start() {
  if (starting.value || active.value) return
  const run = generation
  starting.value = true
  try {
    const { data } = await http.post(endpoint)
    if (run === generation) open(data)
  } catch (e) {
    if (run === generation) setStatus('error', e.response?.data?.message || '仿真启动失败')
  } finally {
    if (run === generation) starting.value = false
  }
}

async function load() {
  const run = ++generation
  reset()
  loading.value = true
  attempts.value = []
  setStatus('')
  try {
    const [{ data: config }, { data }] = await Promise.all([experimentApi.get(code), http.get(endpoint)])
    if (run !== generation) return
    const simulation = config?.simulation
    if (simulation?.engine !== 'physics-lab' || !/^[a-z0-9_-]+$/i.test(code) || simulation.url !== '/physics-lab/' + code + '/index.html') {
      setStatus('error', '该实验尚未配置三维仿真预习')
      return
    }
    title.value = simulation.title || config.name
    const base = new URL(import.meta.env.BASE_URL, window.location.origin + '/')
    source.value = new URL(simulation.url.slice(1) + '?embedded=1', base).href
    if (!data.attempts.every(owns)) throw new Error('任务记录不匹配')
    attempts.value = data.attempts.filter(row => row.status === 'SUBMITTED')
    if (data.active) open(data.active)
    else if (!attempts.value.length) await start()
  } catch (e) {
    if (run === generation) setStatus('error', e.response?.data?.message || '仿真记录加载失败')
  } finally {
    if (run === generation) loading.value = false
  }
}

function receive(event) { bridge?.receive(event) }
function retry() { bridge?.sync() }
function reset() {
  conflict.value = null
  clearTimeout(timer)
  bridge?.dispose()
  bridge = null
  active.value = null
  starting.value = false
}
function changedAccount(event) {
  if ((!event.key || event.key === 'wxz_userId') && localStorage.getItem('wxz_userId') !== userId) {
    reset()
    window.location.reload()
  }
}
function beforeUnload(event) {
  if (bridge?.hasPending()) {
    event.preventDefault()
    event.returnValue = true
  }
}
async function leave() {
  if (!active.value || blocked.value || status.value === 'loading') return true
  return await bridge.flush() || window.confirm('仿真进度尚未同步，仍要离开吗？')
}
onBeforeRouteLeave(leave)
onBeforeRouteUpdate(to => to.params.code === code || leave())
onMounted(() => {
  http.get('/api/ai/octop-preview').then(({ data }) => { mentorAvailable.value = !!data?.enabled }).catch(() => {})
  window.addEventListener('message', receive)
  window.addEventListener('online', retry)
  window.addEventListener('storage', changedAccount)
  window.addEventListener('beforeunload', beforeUnload)
  load()
})
onBeforeUnmount(() => {
  generation++
  reset()
  window.removeEventListener('message', receive)
  window.removeEventListener('online', retry)
  window.removeEventListener('storage', changedAccount)
  window.removeEventListener('beforeunload', beforeUnload)
})
</script>

<style scoped>
:global(#app:has(.physics-lab)) { background:var(--bg-soft); }
.physics-lab { min-width:0; background:var(--bg-soft); color:var(--text-base); font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif; font-size:14px; font-variant-numeric:tabular-nums; }
.mentor { width:min(680px, 96vw); height:min(820px, 94dvh); padding:0; border:0; border-radius:16px; }
.mentor-body { display:flex; flex-direction:column; height:100%; min-height:0; background:white; }
.mentor-heading { display:flex; align-items:center; justify-content:space-between; padding:10px 16px; border-bottom:1px solid var(--border-soft); }
.lab-bar,.actions,.back,.notice { display:flex; align-items:center; gap:16px; }
.lab-bar { flex:none; min-height:48px; background:white; padding:0 20px; border-bottom:1px solid var(--border-soft); }
.lab-bar img { height:26px; }
.back { gap:3px; color:var(--text-muted); min-height:44px; flex:none; }
.back svg { width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:1.7; }
h1,.user { white-space:nowrap; text-overflow:ellipsis; overflow:hidden; }
h1 { font-size:16px; font-weight:600; color:var(--text-strong); }
.actions,.round { flex:none; color:var(--text-muted); white-space:nowrap; font-size:13px; }
.actions { margin-left:auto; }
.next-stage { display:inline-flex; align-items:center; padding:0 10px; min-height:32px; color:white; background:var(--brand-600); border-radius:6px; }
.next-stage:hover { background:var(--brand-700); }
.user { max-width:9em; border-left:1px solid var(--border-soft); padding-left:16px; }
button { min-height:32px; padding:0 10px; border:1px solid var(--border-strong); border-radius:6px; background:white; }
.back:hover,button:hover { color:var(--brand-700); }
button:focus-visible,.back:focus-visible { outline:2px solid var(--brand-600); outline-offset:1px; }
.notice { justify-content:center; flex:none; padding:8px 16px; color:#873e10; background:#fff6e8; }
.notice button { flex:none; }
.loading { padding:32px; text-align:center; color:var(--text-muted); }
iframe { width:100%; flex:1; min-height:0; border:0; }
.blocked { opacity:.6; pointer-events:none; }
dialog { width:min(1024px,96vw); max-height:92dvh; margin:auto; padding:0; border-radius:8px; background:var(--bg-soft); }
dialog::backdrop { background:rgb(15 23 42 / .35); }
@media(max-width:1050px) { .lab-bar,.actions { gap:10px; } .user,.steps { display:none; } .lab-bar { padding:0 12px; } }
@media(max-width:760px) {
  .back span,.round { display:none; }
  .back { width:44px; justify-content:center; }
  .lab-bar,.actions { gap:6px; }
  .lab-bar { padding:0 8px; }
  .lab-bar img { display:none; }
  h1 { font-size:14px; }
  .history { border:0; min-height:44px; padding:0 6px; color:var(--brand-700); }
}
@media(max-width:510px) {
  .lab-bar { flex-wrap:wrap; gap:0; }
  .lab-bar h1 { max-width:calc(100% - 46px); }
  .actions { width:100%; padding-bottom:6px; gap:4px; justify-content:space-between; flex-wrap:wrap; }
  .next-stage, .actions button { padding-inline:6px; }
}
</style>
