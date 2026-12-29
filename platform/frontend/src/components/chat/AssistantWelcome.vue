<template>
  <div class="assistant-empty">
    <div class="welcome-content">
      <div class="lab-mascot" aria-hidden="true">
        <img src="./lab-assistant.webp" width="1536" height="1024" alt="" draggable="false" />
        <svg class="orbit" viewBox="0 0 1536 1024" fill="none">
          <path pathLength="1" d="M327 542C154 654 118 768 292 802C460 844 844 765 1157 611C1407 490 1484 340 1325 291" />
        </svg>
        <i class="electron"></i>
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
  width: min(294px, 60cqw, 51cqh);
  margin: 0 auto clamp(14px, 3cqh, 24px);
}
.lab-mascot img {
  display: block;
  width: 100%;
  height: auto;
  filter: drop-shadow(0 8px 12px #3957a315);
}
.orbit, .lab-mascot i { position: absolute; pointer-events: none; opacity: 0; }
.orbit { inset: 0; width: 100%; height: 100%; }
/* A remote mouse can trigger :hover even when the primary input reports hover: none. */
@media (prefers-reduced-motion: no-preference) {
  .orbit path {
    stroke: #fff;
    stroke-width: 18;
    stroke-linecap: round;
    stroke-dasharray: .085 1.1;
    filter: drop-shadow(0 0 14px #6bfaff);
  }
  .electron {
    left: 84.6%; top: 27.9%; width: 8.5%; aspect-ratio: 1;
    border-radius: 50%;
    border: 1.5px solid #ffcb57;
    box-shadow: 0 0 6px #ffcf65;
  }
  .glint {
    left: 80.4%; top: 16.8%; width: 9%; aspect-ratio: 1;
    background: radial-gradient(circle, white 15%, #ffe99e 44%, #ffb431 68%);
    clip-path: polygon(50% 0,61% 38%,100% 50%,61% 62%,50% 100%,39% 62%,0 50%,39% 38%);
  }
  .lab-mascot:hover .orbit { animation: orbit-light .88s ease-in-out; }
  .lab-mascot:hover .electron { animation: electron-pulse .55s .72s ease-out; }
  .lab-mascot:hover .glint { animation: twinkle .6s .61s ease-in-out; }
}
@keyframes orbit-light {
  0% { opacity: 0; stroke-dashoffset: .09; }
  14%, 84% { opacity: 1; }
  100% { opacity: 0; stroke-dashoffset: -1; }
}
@keyframes electron-pulse {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(.8); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.9); }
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
.questions svg { width: 13px; height: 13px; color: #7686c5; }
button:hover, button:focus-visible { color: #364bc0; background: #f1f5ff; border-color: #bcc9fb; }
@container assistant (max-height: 390px) {
  .lab-mascot { width: min(55cqw, 47cqh); }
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
