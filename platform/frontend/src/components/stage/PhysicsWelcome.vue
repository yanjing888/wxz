<template>
  <div class="intro-scroll custom-scroll">
    <section class="welcome">
      <!-- Only the bundled SVG is inlined here so its eyes and hand can move independently. -->
      <div class="assistant-icon" aria-hidden="true" v-html="assistantIcon"></div>
      <h2>你好，今天想探究什么？</h2>
      <p class="lead" :title="expertName">@物理专家</p>
      <h3>快速开始</h3>
      <div class="starters">
        <button v-for="item in starters" :key="item.title" type="button"
          :disabled="disabled" :title="item.note" @click="$emit('choose', item.prompt)">
          <span class="symbol" :style="{ background: item.paper, color: item.ink }">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85"
              stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="item.path" /></svg>
          </span>
          <span><b>{{ item.title }}</b><small>{{ item.note }}</small></span>
        </button>
      </div>
    </section>
  </div>
</template>

<script setup>
import assistantIcon from './physics-assistant.svg?raw'

defineProps({ expertName: String, disabled: Boolean })
defineEmits(['choose'])

const starters = [
  { title: '指导实验操作', note: '确认下一步怎么做', paper: '#e9f4ff', ink: '#4d769e',
    path: 'M14 2 3 14h8l-1 8 11-13h-8z',
    prompt: '我正在操作仪器。请帮我确认下一步怎么做、要注意什么，以及如何判断操作到位。' },
  { title: '制定实验计划', note: '梳理步骤和测量顺序', paper: '#e2f8e9', ink: '#51876e',
    path: 'M3 4h6v6H3zM13 5h8m-8 5h6M3 17l2.5 2.5L10 15m3 3h8',
    prompt: '请帮我安排实验步骤，列出每一步需要记录的量、单位和检查方法。' },
  { title: '排查异常现象', note: '从仪器状态找原因', paper: '#fff4cb', ink: '#967434',
    path: 'M2 12h5l3-10 5 20 3-10h4',
    prompt: '请根据现场现象帮我排查原因，先给我一个能验证的检查动作。我观察到的现象是：' },
  { title: '检查实验读数', note: '核对单位和异常值', paper: '#f2eaff', ink: '#8765aa',
    path: 'M5 3h10l4 4v14H5zM14 3v5h5M9 8h1m-1 5h6m-6 4h6',
    prompt: '请核对我提供的读数和单位，指出需要复测的记录并说明理由，保留所有原始值。' },
  { title: '分析误差来源', note: '区分仪器和操作影响', paper: '#e9efff', ink: '#667baa',
    path: 'M3 3v18h18M6 16l4-5 4 2 7-9M6 9V5m-2 0h4m8 15v-3m-2 0h4',
    prompt: '请帮我区分仪器、操作和数据处理可能引入的误差，并建议怎样用一次复测区分它们。' },
  { title: '解释实验原理', note: '把公式与现象联系起来', paper: '#fff1e4', ink: '#a36b50',
    path: 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9H9zm1 4h4m-2-4v-6m-2-2 2 2 2-2',
    prompt: '请从能观察到的实验现象出发，解释相关物理原理、公式中各量的含义和适用条件。' }
]
</script>

<style scoped>
.intro-scroll { display: flex; flex: 1 1 0; min-height: 0; overflow-y: auto; container-type: size; }
.welcome { width: min(100%, 960px); margin: auto; padding: clamp(12px, 3cqh, 30px) 18px clamp(20px, 9cqh, 76px); color: #171e30; }
.assistant-icon { width: clamp(96px, 24cqh, 148px); margin: 0 auto 12px; }
.assistant-icon :deep(svg) { display: block; width: 100%; height: auto; overflow: visible; pointer-events: none; }
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .assistant-icon:hover :deep(.expert-head) {
    transform-origin: 90px 111px;
    animation: greet 1.1s ease-in-out;
  }
  .assistant-icon:hover :deep(.expert-eyes) {
    transform-origin: 90px 71px;
    animation: blink .21s .2s ease-in-out;
  }
  .assistant-icon:hover :deep(.expert-wave) {
    transform-origin: 124px 131px;
    animation: wave 1.1s ease-in-out;
  }
}
@keyframes greet {
  0%, 100% { transform: none; }
  33%, 65% { transform: translateY(-3px) rotate(-6deg); }
}
@keyframes blink {
  0%, 100% { transform: scaleY(1); }
  45%, 55% { transform: scaleY(.09); }
}
@keyframes wave {
  0%, 100% { transform: none; }
  25%, 60% { transform: translate(15px, -21px) rotate(28deg); }
  43%, 77% { transform: translate(10px, -19px) rotate(-22deg); }
}
h2 { margin: 0; font-size: clamp(22px, 3.5cqw, 30px); line-height: 1.38; text-align: center; font-weight: 750; }
.lead { margin: 9px auto 0; color: #5764cd; font-size: 16px; font-weight: 600; line-height: 1.6; text-align: center; }
h3 { margin: clamp(24px, 9cqh, 67px) 0 12px; color: #79859a; font-size: 13px; font-weight: 550; }
.starters { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
button { display: flex; align-items: center; gap: 13px; min-width: 0; padding: 14px 16px; border: 1px solid #dfe3ea; border-radius: 14px; background: #fff; text-align: left; transition: border-color .16s,background .16s; }
button:not(:disabled):hover, button:focus-visible { border-color: #efacb5; background: #fff9fa; outline: none; }
button:disabled { cursor: wait; }
.symbol { width: 40px; height: 40px; flex: none; display: grid; place-items: center; border-radius: 10px; }
svg { height: 23px; width: 23px; }
b, small { display: block; }
b { font-size: 15px; font-weight: 650; line-height: 1.45; }
small { font-size: 13px; line-height: 1.45; margin-top: 3px; color: #758196; }
@container (max-width: 760px) {
  .welcome { max-width: 610px; padding-inline: 8px; }
  .starters { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 9px; }
  button { padding: 11px 12px; gap: 10px; }
  .lead { font-size: 13px; }
  h3 { margin: 24px 0 9px; }
}
@container (max-width: 525px) {
  .welcome { padding-inline: 1px; }
  .assistant-icon { width: 96px; }
  .symbol { width: 32px; height: 32px; border-radius: 9px; }
  svg { width: 19px; height: 19px; }
  b { font-size: 13px; }
  button { gap: 8px; min-height: 55px; padding: 9px; border-radius: 11px; }
  small { display: none; }
  h2 { font-size: 20px; }
  .lead { margin-top: 6px; }
}
@container (max-height: 425px) {
  .welcome { padding-block: 10px 16px; }
  .assistant-icon { width: 80px; margin-bottom: 6px; }
  h2 { font-size: 20px; }
  h3 { margin: 13px 0 7px; }
  button { padding-block: 8px; min-height: 49px; }
}
@container (max-width: 325px) {
  .starters { gap: 6px; }
  .symbol { width: 24px; height: 27px; border-radius: 6px; }
  button { padding-inline: 5px; gap: 5px; }
  b { font-size: 12px; }
}
@container (max-width: 260px) {
  .starters { grid-template-columns: minmax(0,1fr); }
}
</style>
