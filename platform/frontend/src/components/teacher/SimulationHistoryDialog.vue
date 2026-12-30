<template>
  <dialog ref="dialog" class="simulation-history" aria-labelledby="history-title" @close="emit('close')">
    <header>
      <div>
        <h2 id="history-title">{{ row.studentName }}的仿真预习详情</h2>
        <p>{{ row.username }} · {{ row.studentClass }} · {{ experimentName }}</p>
      </div>
      <button type="button" class="close" autofocus aria-label="关闭仿真详情" @click="dialog.close()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
      </button>
    </header>
    <div class="summary">
      <span>共 <strong>{{ records.length }}</strong> 次仿真</span>
      <span v-if="submittedCount !== records.length">已提交 {{ submittedCount }} 次</span>
    </div>
    <div class="history-scroll">
      <table aria-label="历次仿真记录">
        <thead>
          <tr><th scope="col">仿真次数</th><th scope="col">记录时间</th><th scope="col">状态</th><th scope="col">得分</th><th scope="col">操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="item in records" :key="item.attemptNo">
            <th scope="row">
              第 {{ item.attemptNo }} 次
              <span v-if="physicsLab && item.id === row.best?.id" class="counted">预习计分</span>
            </th>
            <td class="when">{{ dateTime(item.submittedAt || item.syncedAt || item.updatedAt || item.startedAt) || '—' }}</td>
            <td v-if="item.status === 'SUBMITTED' && item.passed == null">已提交</td>
            <td v-else :class="statusOf(item)">{{ statusLabels[statusOf(item)] }}</td>
            <td class="score">
              <strong v-if="item.status === 'SUBMITTED' && item.score != null">{{ item.score }}</strong>
              <span v-else>—</span>
            </td>
            <td>
              <button type="button" :aria-label="'查看第 ' + item.attemptNo + ' 次仿真记录'" @click="emit('select', item)">
                查看<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </dialog>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { dateTime, statusLabels, statusOf } from '../../utils/physicsLabResults.js'

const props = defineProps({
  row: { type: Object, required: true },
  experimentName: String,
  physicsLab: Boolean
})
const emit = defineEmits(['select', 'close'])
const dialog = ref(null)
const records = computed(() => {
  // Physics labs include ongoing runs, already numbered and sorted newest first.
  if (props.physicsLab) return props.row.attempts
  const result = props.row.simulation
  // The optics archive is oldest first. Older deployments only return the current result.
  const attempts = result.attempts?.length ? result.attempts : [{ ...result, score: result.totalScore }]
  return attempts.map((item, i) => ({
    ...item, attemptNo: i + 1, status: item.score == null ? 'ACTIVE' : 'SUBMITTED'
  })).reverse()
})
const submittedCount = computed(() => records.value.filter(item => item.status === 'SUBMITTED').length)
onMounted(() => dialog.value.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<style scoped>
.simulation-history {
  width: min(600px, 94vw); max-height: 82dvh; padding: 0; margin: auto; overflow: hidden;
  border: 1px solid #dce3ee; border-radius: 14px; background: white; color: #243450;
  box-shadow: 0 20px 64px #13224529; font-size: 14px; font-variant-numeric: tabular-nums;
}
.simulation-history[open] { display: flex; flex-direction: column; }
.simulation-history::backdrop { background: #15243e66; }
header, .summary { display: flex; align-items: center; gap: 12px; padding-inline: 22px; }
header { justify-content: space-between; padding-top: 20px; overflow-wrap: anywhere; }
h2 { font-size: 18px; font-weight: 650; }
p { margin-top: 5px; font-size: 13px; color: #64748b; }
.summary { padding-block: 14px; color: #536580; }
.summary strong { font-size: 18px; color: #4338ca; }
.summary span + span { padding-left: 12px; border-left: 1px solid #dbe3ed; font-size: 13px; }
.history-scroll { min-height: 0; overflow: auto; scrollbar-width: thin; }
table { width: 100%; border-collapse: separate; border-spacing: 0; text-align: center; }
thead { position: sticky; top: 0; z-index: 1; background: #f2f5fa; color: #546681; font-size: 13px; }
th, td { height: 48px; padding: 4px 8px; font-weight: 400; }
th:first-child { text-align: left; padding-left: 22px; white-space: nowrap; }
thead th { height: 38px; font-weight: 500; }
tbody tr + tr > * { border-top: 1px solid #e8edf4; }
tbody tr:hover, tbody tr:focus-within { background: #f7f9ff; }
.counted { margin-left: 4px; padding: 2px 5px; border-radius: 4px; color: #4338ca; background: #eeedff; font-size: 12px; }
.when { color: #586981; font-size: 13px; }
.passed { color: #067457; }
.failed { color: #ad452e; }
.active, .ended { color: #935911; }
.score strong { font-size: 16px; font-weight: 600; }
.score span { color: #94a3b8; }
button { display: inline-flex; align-items: center; justify-content: center; padding: 0 5px; min-height: 34px; color: #4338ca; font-weight: 500; cursor: pointer; border-radius: 6px; white-space: nowrap; }
button:hover { background: #ebefff; }
button:focus-visible { outline: 2px solid #818cf8; }
svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.close { align-self: flex-start; flex: 0 0 34px; color: #536580; }
.close svg { width: 20px; height: 20px; }
@media (max-width: 560px) {
  .simulation-history { font-size: 13px; }
  header, .summary { padding-inline: 14px; }
  th, td { padding: 6px 2px; }
  th:first-child { padding-left: 8px; }
  .when { width: 86px; font-size: 12px; }
  .counted { display: block; width: max-content; margin: 2px 0 0; }
  .score strong { font-size: 14px; }
  button { padding: 0 2px; }
}
</style>
