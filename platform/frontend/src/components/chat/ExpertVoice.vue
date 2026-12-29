<template>
  <button ref="button" type="button" :title="label" :aria-label="label"
    :disabled="disabled || busy" :aria-pressed="recording" @click="recording ? finish() : start()">
    <ExpertIcon :name="recording ? 'stop' : 'mic'" />
  </button>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { voiceApi } from '../../api'
import { createWavRecorder } from '../../utils/voiceRecorder'
import ExpertIcon from './ExpertIcon.vue'

const props = defineProps({ disabled: Boolean })
const emit = defineEmits(['status', 'text'])
const button = ref(null)
const busy = ref(false)
const recording = ref(false)
const label = computed(() => recording.value ? '结束录音并转写' : '语音输入')
let recorder
let generation = 0
let observer

function cancel(message = '') {
  generation++
  recorder?.cancel()
  recorder = null
  busy.value = recording.value = false
  emit('status', message, false)
}

async function start() {
  const turn = ++generation
  busy.value = true
  emit('status', '正在打开麦克风…', true)
  try {
    const current = await createWavRecorder({ onAutoStop: finish })
    if (generation !== turn) return current.cancel()
    recorder = current
    busy.value = false
    recording.value = true
    emit('status', '正在录音，再点一次即可转为文字。', true)
  } catch (error) {
    if (generation === turn) cancel(error.message || '无法打开麦克风')
  }
}

async function finish() {
  if (!recording.value) return
  const turn = generation
  recording.value = false
  busy.value = true
  emit('status', '正在转写…', true)
  try {
    const blob = await recorder.stop()
    if (generation !== turn) return
    if (!blob || blob.size < 1024) throw new Error('录音太短，请重试。')
    const { data } = await voiceApi.transcribe(new File([blob], 'voice.wav', { type: 'audio/wav' }))
    if (generation !== turn) return
    if (!data?.text?.trim()) throw new Error('没有识别到语音，请重试。')
    cancel()
    emit('text', data.text.trim())
  } catch (error) {
    if (generation === turn) cancel(error.message || '语音识别失败')
  }
}

function checkVisibility() {
  if ((busy.value || recording.value) && (document.hidden || !button.value?.offsetWidth)) cancel()
}

watch(() => props.disabled, disabled => { if (disabled) cancel() })
onMounted(() => {
  observer = new ResizeObserver(checkVisibility)
  observer.observe(button.value)
  document.addEventListener('visibilitychange', checkVisibility)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  document.removeEventListener('visibilitychange', checkVisibility)
  cancel()
})
defineExpose({ cancel })
</script>
