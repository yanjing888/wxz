<template>
  <dialog ref="dialog" aria-labelledby="guide-name" @close="emit('close')" @click.self="dialog.close()">
    <header><h2 id="guide-name">{{ item.experimentName }}</h2><button type="button" @click="dialog.close()">关闭</button></header>
    <article>
      <p v-if="error" role="alert">{{ error }} <button type="button" @click="load">重试</button></p>
      <p v-else-if="!config" role="status">正在读取实验内容…</p>
      <template v-else>
        <div v-if="config.teachingContent" class="guide-text" v-html="safeContent" />
        <p v-else>{{ config.description || config.reportKnowledge?.join(' ') }}</p>
        <h3>实验步骤</h3>
        <details v-for="(step, id) in config.steps" :key="id" :open="id === '1'">
          <summary>{{ id }}　{{ step.title }}</summary>
          <p v-if="!step.tut?.steps?.length">{{ step.desc }}</p>
          <ol><li v-for="(line, i) in step.tut?.steps" :key="i">{{ line }}</li></ol>
          <p v-if="step.dataFields?.length" class="measurements">{{ step.dataSource === 'device' ? '仪器采集' : '手动记录' }} · {{ step.dataFields.map(label).join('、') }}</p>
          <p v-for="(line, i) in step.tut?.warnings" :key="i" class="warning">{{ line }}</p>
        </details>
      </template>
    </article>
  </dialog>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import DOMPurify from 'dompurify'
import { experimentApi } from '../../api'
import { renderChatMarkdown } from '../../utils/markdown'
const props = defineProps({ item: { type: Object, required: true } })
const emit = defineEmits(['close'])
const dialog = ref(null), config = ref(null), error = ref('')
const safeContent = computed(() => DOMPurify.sanitize(renderChatMarkdown(config.value.teachingContent, { normalize: false })))
const label = field => field.unit ? field.label + '（' + field.unit + '）' : field.label
async function load() {
  error.value = ''
  try { config.value = (await experimentApi.get(props.item.experimentCode)).data }
  catch (e) { error.value = e.response?.data?.message || '实验内容加载失败' }
}
onMounted(() => { dialog.value.showModal(); load() })
</script>

<style scoped>
dialog { margin:auto; width:min(720px,94vw); max-height:90dvh; border-radius:10px; color:#1b2a40; padding:0 }
dialog::backdrop { background:rgba(15,23,42,.4) }
header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 18px; border-bottom:1px solid #e4e9f1; position:sticky; top:0; background:white; z-index:1 }
h2 { font-size:18px; font-weight:600 } button { flex:none; font-size:14px; min-height:36px; padding:4px 12px; border:1px solid #dbe1ea; border-radius:6px }
article { padding:4px 18px 20px; line-height:1.75; color:#1b2a40; font-size:14px; overflow-wrap:anywhere }
h3,.guide-text :deep(:is(h1,h2,h3)) { font-size:16px; color:#1b2a40; font-weight:600; margin:14px 0 4px }
.guide-text :deep(ul),ol { list-style:disc; padding-left:20px }
ol { list-style:decimal } details { border-top:1px solid #e4e9f1; padding-bottom:6px }
summary { cursor:pointer; padding:10px 0 6px; color:#1b2a40; font-weight:500 }
.warning { color:#8e5014; margin-top:6px }
.measurements { color:#53647b; margin-top:6px }
@media(max-width:640px) {
  header { padding:8px 14px }
  article { padding:2px 14px 18px }
  header h2 { font-size:16px; overflow-wrap:anywhere }
  button,summary { min-height:44px }
}
</style>
