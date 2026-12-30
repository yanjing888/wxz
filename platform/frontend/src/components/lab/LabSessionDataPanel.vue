<template>
  <section class="flex-1 min-h-0 overflow-y-auto custom-scroll bg-white px-4 py-4 sm:px-5" aria-label="我的数据">
    <p v-if="!sessionId" class="empty">请先开始实验会话。</p>
    <p v-else-if="pending || (!processState && !loadError)" class="empty" role="status">正在加载步骤记录…</p>
    <template v-else>
      <div v-if="loadError" class="mb-3 flex items-center justify-between gap-3 rounded-lg bg-amber-50 px-4 py-3 text-xs text-amber-900" role="alert">
        <span>{{ records.length ? '更新失败，当前显示上次加载的记录。' : '步骤记录加载失败。' }}</span>
        <button type="button" class="font-semibold underline" @click="$emit('refresh')">重新加载</button>
      </div>
      <div v-if="!records.length && !loadError" class="rounded-xl border border-dashed border-line-soft bg-surface-soft/50 px-5 py-8 text-center">
        <p class="text-sm font-semibold text-ink-strong">还没有提交记录</p>
        <p class="mt-2 text-[13px] leading-relaxed text-ink-muted">在左侧“步骤检查”提交图片、实验数据表格或说明后，可以在这里按步骤查看。</p>
      </div>
      <div v-if="records.length" class="space-y-4">
        <article v-for="item in records" :key="item.id" class="min-w-0 rounded-xl border border-line-soft">
          <header class="flex flex-wrap items-center gap-2 rounded-t-xl border-b border-line-soft bg-surface-soft/50 px-4 py-3">
            <span class="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">第 {{ item.id }} 步</span>
            <h3 class="min-w-0 flex-1 text-sm font-semibold text-ink-strong">{{ item.title }}</h3>
            <span v-if="item.status" class="text-xs text-ink-muted">{{ item.status }}</span>
          </header>
          <div class="min-w-0 space-y-4 px-4 py-3">
            <div v-if="item.images.length">
              <h4 class="mb-2 text-xs font-semibold text-ink-muted">检查图片 · {{ item.images.length }} 张</h4>
              <ProcessEvidenceGallery :images="item.images" :label="'第 ' + item.id + ' 步检查图片'" />
            </div>
            <div v-if="item.table.length">
              <h4 class="text-xs font-semibold text-ink-muted">实验数据</h4>
              <ProcessEvidenceTable :model-value="item.table" />
            </div>
            <div v-if="item.note">
              <h4 class="mb-1 text-xs font-semibold text-ink-muted">提交说明</h4>
              <p class="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink-base">{{ item.note }}</p>
            </div>
            <p v-if="item.submittedAt" class="text-xs text-ink-muted">
              提交于 <time :datetime="item.submittedAt">{{ item.submittedAt.replace('T', ' ').slice(0, 16) }}</time>
            </p>
          </div>
        </article>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import ProcessEvidenceGallery from '../experiment/ProcessEvidenceGallery.vue'
import ProcessEvidenceTable from '../experiment/ProcessEvidenceTable.vue'
import { parseProcessJson, processImages, processStatus, validProcessTable } from '../../utils/processAssessment'

const props = defineProps({
  sessionId: Number,
  processState: Object,
  pending: Boolean,
  loadError: String
})
defineEmits(['refresh'])

// Use the same accepted snapshots as 步骤检查. Drafts, chat attachments and legacy numeric logs stay separate.
const records = computed(() => (props.processState?.steps || []).flatMap(step => {
  const record = step.record
  if (!record) return []
  const evidence = parseProcessJson(record.evidenceJson, {})
  const images = processImages(evidence?.images)
  const table = validProcessTable(evidence?.table) ? evidence.table : []
  const note = record.studentNote?.trim()
  if (!images.length && !table.length && !note) return []
  return [{
    id: step.stepId,
    title: step.title,
    status: processStatus[step.status],
    images, table, note,
    submittedAt: record.submittedAt
  }]
}))
</script>

<style scoped>
.empty { @apply py-12 text-center text-[13px] text-ink-muted; }
</style>
