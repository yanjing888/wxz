# 物小智大学物理实验目录

内置 45 项常规实验，保留原有 11 项，新增 34 项。加上近代物理的 γ 射线吸收、相对论效应两项仿真实验，教师端共显示 47 项。选题参考[华南师范大学大学物理实验项目](https://pec.scnu.edu.cn/a/20230707/32.html)、[南方科技大学实验课纲](https://mirrors.sustech.edu.cn/courses/syllabus/html/PHY201-15.html)和[西安交通大学近代物理实验讲义](https://epc.xjtu.edu.cn/info/1064/1422.htm)。优先选择常见本科实验、基础仪器和有代表性的不同测量方法。没有全国选课量统计，具体开课范围和仪器适配还需学校确认。

## 师生使用

- 教师在「实验管理」中按学科筛选，或搜索名称、编号和分类。「详情」展示实验内容，「实验步骤」中的「采集与检查」列出读数字段、单位和必交材料。常规实验在「学生管理」中分配。
- 牛顿环和空气劈尖保留原有仿真预习。在「近代物理」中选择 γ 射线吸收或相对论效应实验，点「查看详情」可阅读实验目的、原理、仪器与数据处理要求。点右侧流程中的任一步可直接核对操作和记录要求。
- 两项仿真实验各有六步教学指引，分别按八项和六项必做内容评分。教学指引单独维护在 `simulation.guideSteps`，每次仿真只提交一份记录。教师可直接使用「分配实验」和「查看成绩」入口。
- 新增的 34 项使用手动读数，默认每步 20 分。教师可调整步骤说明、示教材料和检查要求。真实仪器仍需按型号与协议适配。

## 维护与部署

- 五步实验放在 [course-library](../backend/src/main/resources/course-library/) 下，文件名决定分类。每项包括稳定编号、名称、目的、仪器、原理、五个步骤和讨论题。第 2 至 4 步分别定义本步的读数或处理结果。字段依次为编号、名称、单位、可选最小值。同一实验内编号不可重复。第 4 步的操作同时用于数据处理指引。
- [CourseExperiment.java](../backend/src/main/java/com/wuxiaozhi/service/CourseExperiment.java) 将分类文件转换为平台通用配置。内置教学文本用于实验指导和报告。独立 Dify 数据集的导入及课堂回答质量需另行验证。
- [原有实验目录](../backend/src/main/resources/experiments/) 继续使用 manifest 与 Markdown。教师在数据库中保存的配置优先。没有批量改写教师配置、任务或成绩。默认列表不提供力学和声学，原有声速实验保留编号及内容供历史任务读取。学校自建和已编辑的课程可能使实际数量不同。
- 更新后重新构建前后端并重启服务。启动时平台会为缺少实验室的启用实验建立空实验室记录，设备和工位仍需独立配置。学校使用前请逐项核对仪器型号、量程、实验室安全规程和评分标准。

## 清单

45 项常规实验共 224 步，其中 130 步有读数表单，合计 464 个字段。字段数按步骤配置累加，包含计算结果和可重复测量的量，不代表必须测量的组数。

### 光学（14 项）

| 实验 | 编号 | 总步骤 | 读数步骤 | 字段数 |
|---|---|---:|---:|---:|
| 牛顿环法测定平凸透镜曲率半径 | `newton_rings` | 5 | 3 | 12 |
| 空气劈尖干涉测量薄片厚度 | `air_wedge_thickness` | 5 | 2 | 13 |
| 读数显微镜微小长度直接测量练习 | `microscope_length_measurement` | 4 | 2 | 8 |
| 迈克尔逊干涉仪测激光波长（等厚干涉） | `equal_thickness_laser_wavelength` | 5 | 2 | 5 |
| 分光计实验 | `spectrometer` | 5 | 2 | 5 |
| 薄透镜焦距测量 | `thin_lens_focal_length` | 5 | 3 | 8 |
| 迈克尔逊干涉法测空气折射率 | `michelson_air_index` | 5 | 3 | 10 |
| 透射光栅测定谱线波长 | `diffraction_grating` | 5 | 3 | 13 |
| 单缝夫琅禾费衍射与缝宽测定 | `single_slit_diffraction` | 5 | 3 | 11 |
| 杨氏双缝干涉测光波长 | `young_double_slit` | 5 | 3 | 11 |
| 偏振光与马吕斯定律 | `malus_law` | 5 | 3 | 9 |
| 旋光法测蔗糖溶液浓度 | `sucrose_polarimetry` | 5 | 3 | 12 |
| 阿贝折射仪测液体折射率 | `abbe_refractometer` | 5 | 3 | 9 |
| 显微镜组装与放大率测量 | `compound_microscope` | 5 | 3 | 12 |

### 电磁学（14 项）

| 实验 | 编号 | 总步骤 | 读数步骤 | 字段数 |
|---|---|---:|---:|---:|
| 霍尔效应实验 | `hall_effect` | 5 | 3 | 9 |
| 示波器的使用实验 | `oscilloscope_usage` | 5 | 2 | 6 |
| 滑线变阻器特性研究 | `slide_wire_resistor` | 5 | 3 | 9 |
| 伏安法测电阻与电表内阻修正 | `voltmeter_ammeter` | 5 | 3 | 10 |
| 惠斯通电桥测中值电阻 | `wheatstone_bridge` | 5 | 3 | 9 |
| 直流电位差计测电源电动势与内阻 | `dc_potentiometer` | 5 | 3 | 9 |
| 直流电表改装与校准 | `meter_calibration` | 5 | 3 | 12 |
| 模拟法测绘静电场 | `electrostatic_mapping` | 5 | 3 | 13 |
| 亥姆霍兹线圈轴向磁场分布 | `helmholtz_field` | 5 | 3 | 11 |
| RC 电路充放电与时间常数 | `rc_transient` | 5 | 3 | 13 |
| RLC 串联电路谐振与品质因数 | `rlc_resonance` | 5 | 3 | 12 |
| RLC 串联电路的暂态与阻尼 | `rlc_damping` | 5 | 3 | 13 |
| 示波法测铁磁材料动态磁滞回线 | `magnetic_hysteresis` | 5 | 3 | 12 |
| 开尔文双臂电桥测低电阻 | `kelvin_double_bridge` | 5 | 3 | 11 |

### 近代物理（9 项）

| 实验 | 编号 | 总步骤 | 读数步骤 | 字段数 |
|---|---|---:|---:|---:|
| 密立根油滴实验 | `millikan_oil_drop` | 5 | 3 | 7 |
| 光电效应实验测普朗克常量 | `photoelectric_effect` | 5 | 3 | 8 |
| 弗兰克–赫兹实验与氩原子激发能 | `franck_hertz` | 5 | 3 | 9 |
| 氢原子巴耳末线系与里德伯常量 | `hydrogen_balmer` | 5 | 3 | 13 |
| 磁偏转法测电子比荷 | `electron_charge_mass` | 5 | 3 | 11 |
| 电子衍射与德布罗意波长 | `electron_diffraction` | 5 | 3 | 12 |
| 正常塞曼效应与玻尔磁子测量 | `normal_zeeman` | 5 | 3 | 12 |
| γ射线吸收实验 | `gamma` | 仿真 | — | — |
| 相对论效应实验 | `relativity` | 仿真 | — | — |

### 热学（6 项）

| 实验 | 编号 | 总步骤 | 读数步骤 | 字段数 |
|---|---|---:|---:|---:|
| 金属线膨胀系数测量 | `linear_expansion` | 5 | 3 | 9 |
| 稳态平板法测不良导体导热系数 | `thermal_conductivity` | 5 | 3 | 9 |
| 绝热膨胀法测空气比热容比 | `air_heat_capacity_ratio` | 5 | 3 | 9 |
| 热电偶定标与测温 | `thermocouple_calibration` | 5 | 3 | 13 |
| 铜电阻温度系数与电阻测温 | `copper_thermometer` | 5 | 3 | 11 |
| 冷却曲线比较法测金属比热容 | `cooling_specific_heat` | 5 | 3 | 11 |

### 电子技术与传感器（4 项）

| 实验 | 编号 | 总步骤 | 读数步骤 | 字段数 |
|---|---|---:|---:|---:|
| 硅二极管正向伏安特性 | `diode_iv` | 5 | 3 | 11 |
| 负温度系数热敏电阻的温度特性 | `ntc_thermistor` | 5 | 3 | 9 |
| PN 结正向压降与温度传感器标定 | `pn_thermometer` | 5 | 3 | 12 |
| 太阳能电池伏安特性与光电转换效率 | `solar_cell_iv` | 5 | 3 | 11 |

## 验证范围

[目录测试](../backend/src/test/java/com/wuxiaozhi/service/CourseLibraryTest.java)校验分类、教学内容、步骤、报告和读数配置，对新增表单检查合法值与异常输入。学校试点仍需在实际设备和班级环境验证。
