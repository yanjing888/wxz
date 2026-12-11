# 每个实验一个完整静态文件夹

```
physics-lab/
  gamma/
    index.html
    experiment.json
    src/
    vendor/
    assets/models/gamma.glb
    assets/models/gamma.json
    assets/reference/
    lab.css
    theme.css
  relativity/
    index.html
    experiment.json
    src/
    vendor/
    assets/models/relativity.glb
    assets/models/relativity.json
    assets/reference/
    lab.css
    theme.css
```

每个文件夹都是完整静态实验包，只加载本文件夹资源。两套资源可分别维护，后续直接修改对应实验文件夹中的 HTML、脚本、样式和模型。不要再用根目录的维护脚本覆盖已经分别修改的两个实验。旧独立服务、启动器和共享 lab.html 页面已移除。根目录 src、vendor、assets 暂留作历史测试、模型导出及资源核对依赖，不是需要运行的服务。

单独复制 gamma 或 relativity 到网站任意路径也可以打开。实验目录链接是可选导航：独立部署时可改 index.html 中“实验目录”的链接，指向物小智的实验列表。

## 接入后无需额外仿真服务

将两个目录放到物小智网站静态资源路径，通过 `/physics-lab/gamma/index.html` 或 `/physics-lab/relativity/index.html` 打开，可直接跳转，也可放在 iframe 中。物小智已有网站提供 HTML、JS 和模型文件，不需另外启动8767端口的仿真服务。

当前物小智前端静态目录为 platform/frontend/public。需要准备接入资源时，可在 physics-lab 运行 `node scripts/build-static-packages.mjs --platform`，复制现有两个独立实验包到其 public/physics-lab。不会改动实验选择页面，不代表已经完成课程、身份和成绩接入。

每个实验 experiment.json 中路径相对于自己的文件夹。index.html 固定对应实验类型，不会因其他实验查询参数加载另一个模型。

已补充本地双击支持：file:// 打开时，src/boot.js 加载普通脚本版 src/offline-runtime.js 和 assets/offline-resources.js，从本文件夹载入预打包模型、参数和脚本，不使用本地 fetch 或外部模块导入。网站 HTTP/HTTPS 打开时仍使用本文件夹中的源码模块及 GLB。

独立修改实验的 src、模型或材料表后，运行 npm run build:offline 更新对应离线打包资源；此步骤只在开发更新时需要。学生双击 index.html 无需 Node、网络或启动服务。请保留整个实验文件夹；单独复制一个 HTML 文件不足以运行。

## 会话与数据

新实验需阅读注意事项15秒后确认。右上角“注意事项”仅供随时查看，不显示倒计时和已读确认，可用关闭按钮或 Esc 返回。未结束且已确认阅读的实验刷新后恢复，采集保持停止，需主动重新开始采集。结束前先确认数据；结束后可查看/导出，再操作需重新开始。重新开始先备份本次完整状态，备份写入失败会阻止重置。

草稿、已读状态和备份目前只保存在同一浏览器与站点，不跨设备。同源 iframe 支持父页面发送 wxz-request-physics-lab-result，接收 wxz-physics-lab-result 及 result。父页面需校验来源、实验编号与 attemptId，并经服务端校验保存。当前不自动提交成绩，课程任务、学生身份和服务端存储仍待接入。
