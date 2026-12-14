---
kb_type: teaching
experiment_code: air_wedge_thickness
experiment_name: 空气劈尖干涉测量薄片厚度
category: optics
doc: air_wedge_thickness/teaching-knowledge.md
sectionKey: air_wedge_thickness
document_type: lecture_and_report_guide
version: v1.0
---

# 空气劈尖干涉测量薄片厚度教学知识库

## 一、实验目的

1. 观察空气劈尖形成的等厚干涉直条纹。
2. 掌握利用劈尖干涉条纹测量微小厚度的方法。
3. 根据劈尖棱边到薄片的距离、选定区间长度和条纹数计算薄片厚度 d。

## 仪器与材料

读数显微镜、单色光源、玻璃平板、待测薄片、劈尖架

## 数据处理

选同类条纹计算间距，用跨越的间隔数而非条纹总条数计算厚度。统一波长和位置单位，比较不同区段的厚度估计。

## 二、实验原理

空气劈尖由两片玻璃夹出微小楔角，入射单色光在空气膜上下表面反射后产生等厚干涉条纹。

```text
d = (L / L′) · (n′λ / 2)
```

式中，L 为玻璃交棱到薄片处的距离；L′ 为测量选取的一段长度；n′ 为该区间 L′ 内的条纹数；λ 为钠黄光波长。

## Step 1：器件安放与光路调节

> **section_key:** `air_wedge_thickness.step.1.teaching`

- 从工作台上取下牛顿环组件，放上空气劈尖装置，并用压片压稳。
- 钠光经 45° 半反镜入射，底座反光镜向内收起。
- 不要触碰光学玻璃表面。

## Step 2：调焦与条纹校正

> **section_key:** `air_wedge_thickness.step.2.teaching`

- 先调清十字叉丝，再由低到高抬升镜筒找直条纹。
- 条纹相对水平叉丝倾斜时，调节劈尖夹座四颗螺钉，不旋转显微镜主体。
- 条纹略虚属于正常现象。

## Step 3：测量数据采集

> **section_key:** `air_wedge_thickness.step.3.teaching`

- 转动测微鼓轮记录 x₁、x₂、x棱、x片，并保持同一转向。
- 统一数暗纹或统一数明纹，不能混用。
- L′ = |x₂ - x₁|，L = |x片 - x棱|。

## Step 4：薄片厚度计算

> **section_key:** `air_wedge_thickness.step.4.teaching`

- 将 λ = 589.3 nm 换算到与长度一致的单位后再计算。
- 确认 L 是棱边到薄片的总距离，L′ 是选定条纹区间长度。
- 可对多组数据求平均厚度。

## Step 5：仪器复原

> **section_key:** `air_wedge_thickness.step.5.teaching`

- 关闭光源、CCD 与监视器电源。
- 取下空气劈尖装置，整理附件与线缆。

## 四、注意事项

- 空气劈尖条纹对比度偏低、画面略虚属于正常情况。
- 不要用力按压劈尖压片，避免改变空气楔角。
- 棱边和薄片边缘模糊时，可选条纹刚消失或变化明显的位置作为读数标记。
