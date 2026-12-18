<template>
  <div class="assistant-empty">
    <div class="welcome-content">
      <div class="lab-mascot" aria-hidden="true">
        <img src="./lab-assistant.webp" width="1312" height="1199" alt="" draggable="false" />
        <i class="lens"></i>
        <i class="fringe"></i>
        <i class="glint"></i>
      </div>
      <h2>你好，我是<span>实验助教</span></h2>
      <p>{{ lab ? '说说你观察到的现象，也可以上传仪器照片，我们一起找原因。' : '实验原理或公式推导有疑问？我们一起理清思路。' }}</p>
      <div class="questions" role="group" aria-label="实验常见问题">
        <button v-for="question in questions" :key="question" type="button" @click="$emit('choose', question)">
          {{ question }}
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M3 13 13 3M4 3h9v9" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({ lab: Boolean, experimentCode: String })
defineEmits(['choose'])
const questions = computed(() => {
  if (props.experimentCode === 'newton_rings') {
    return props.lab
      ? ['看不到干涉环怎么办？', '怎样找到环心？', '如何减小回程误差？']
      : ['牛顿环是怎么形成的？', '为什么中心是暗的？', '为什么要测直径？']
  }
  return props.lab
    ? ['这一步先检查什么？', '怎样判断操作到位？', '哪些读数需要复测？']
    : ['实验要测量什么？', '公式里的量怎么测？', '主要误差来自哪里？']
})
</script>

<style scoped>
.assistant-empty {
  container: assistant / size;
  flex: 1 1 0;
  display: flex;
  min-height: 0;
  overflow: auto;
  background: radial-gradient(ellipse 55% 48% at 50% 45%, #f4f8ff, #fff0);
}
.welcome-content {
  margin: auto;
  width: 100%;
  padding: 12px 16px clamp(14px, 5cqh, 36px);
  text-align: center;
}
.lab-mascot {
  position: relative;
  width: min(226px, 60cqw, 39cqh);
  margin: 0 auto clamp(14px, 3cqh, 24px);
}
.lab-mascot img {
  display: block;
  width: 100%;
  height: auto;
  filter: drop-shadow(0 8px 12px #3957a315);
}
.lab-mascot i { position: absolute; pointer-events: none; opacity: 0; }
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  /* Positions follow the lens and the interference plate in the original 1312 × 1199 illustration. */
  .lens {
    left: 58%; top: 43.5%; width: 21.4%; height: 11%;
    transform: rotate(-49deg);
    border-radius: 50%;
    background: linear-gradient(110deg, transparent 42%, #d1ffff99 46%, white 50%, transparent 57%);
    background-size: 340% 100%;
  }
  .fringe {
    left: 70.2%; top: 51%; width: 15.6%; height: 13%;
    border-radius: 50%;
    border: 1.5px solid #fff;
    box-shadow: inset 0 0 4px #31d2ff, 0 0 4px #66d1ff, 0 0 0 3px #fff9, 0 0 9px #598eff;
  }
  .glint {
    left: 71%; top: 29%; width: 13%; aspect-ratio: 1;
    background: radial-gradient(circle, white 10%, #60dfff 24%, #598bff 60%);
    clip-path: polygon(50% 0,61% 38%,100% 50%,61% 62%,50% 100%,39% 62%,0 50%,39% 38%);
  }
  .lab-mascot:hover .lens { animation: lens-shine .63s ease-in-out; }
  .lab-mascot:hover .fringe { animation: interference .78s .32s ease-out; }
  .lab-mascot:hover .glint { animation: twinkle .7s .16s ease-in-out; }
}
@keyframes lens-shine {
  0% { opacity: 0; background-position: 100% 0; }
  30%, 70% { opacity: 1; }
  100% { opacity: 0; background-position: 0 0; }
}
@keyframes interference {
  0% { opacity: 0; transform: rotate(-34deg) scale(.22); }
  35% { opacity: 1; }
  100% { opacity: 0; transform: rotate(-34deg) scale(1.24); }
}
@keyframes twinkle {
  0%, 100% { opacity: 0; transform: scale(.15) rotate(-25deg); }
  44% { opacity: 1; transform: scale(1.22) rotate(12deg); }
}
h2 { color: #172440; font-size: clamp(22px, 3.45cqw, 29px); font-weight: 700; line-height: 1.4; }
span {
  color: #4659d8;
  background: linear-gradient(106deg, #5644d9, #3b6be0 62%, #187ebf);
  background-clip: text;
  -webkit-text-fill-color: transparent;
}
p { max-width: 100%; color: #65728a; font-size: clamp(13px, 1.9cqw, 15px); line-height: 1.7; margin-top: 9px; text-wrap: balance; }
.questions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin: clamp(20px, 5.5cqh, 36px) auto 0;
}
button {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  padding: 10px 14px;
  background: #ffffffdb;
  border: 1px solid #dfe6f3;
  border-radius: 12px;
  color: #475877;
  font-size: 13px;
  line-height: 1.5;
  transition: background .15s, border-color .15s, color .15s;
}
svg { width: 13px; height: 13px; color: #7686c5; }
button:hover, button:focus-visible { color: #364bc0; background: #f1f5ff; border-color: #bcc9fb; }
@container assistant (max-height: 390px) {
  .lab-mascot { width: min(55cqw, 36cqh); }
  h2 { font-size: 22px; }
  p { margin-top: 5px; font-size: 13px; }
  .welcome-content { padding-bottom: 16px; }
  .questions { margin-top: 14px; gap: 8px; }
  button { padding: 7px 10px; }
}
@container assistant (max-height: 255px) {
  .lab-mascot { display: none; }
}
</style>
