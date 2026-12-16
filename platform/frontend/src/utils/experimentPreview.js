// The simulation guide follows the lesson. Scores come from the server rubric,
// where a single criterion can cover several stages and is shown only once.
const simulationStages = {
  gamma: [
    { submission: '穿戴、监测、取源与预热', criteria: ['防护、取源与预热'] },
    { submission: '能谱读数', reading: true, criteria: ['标定四个谱特征'] },
    { submission: '基准读数', reading: true, scoreNote: '与第 4 步合评' },
    { submission: '逐片测量', reading: true, criteria: ['Al 基准与逐片测量', 'Cu 基准与逐片测量', 'Pb 基准与逐片测量'] },
    { submission: '曲线拟合', criteria: ['吸收曲线分析'] },
    { submission: '讨论与剂量登记', reading: true, criteria: ['填写误差分析与讨论', '整理仪器并登记累计剂量'] }
  ],
  relativity: [
    { submission: '穿戴、监测与取源', scoreNote: '与第 6 步合评' },
    { submission: '定标读数', reading: true, criteria: ['四点能量定标'] },
    { submission: '七组测量 · 两种方法', reading: true, criteria: ['平均场测量', '等效场测量'] },
    { submission: '动能与动量计算', scoreNote: '与第 3 步合评' },
    { submission: '拟合 · 绘图确认', criteria: ['拟合比较与独立绘图确认'] },
    { submission: '关机与剂量记录', reading: true, criteria: ['防护、取源与剂量登记', '整理仪器并关机'] }
  ]
}

function simulationFlow(item) {
  const { guideSteps = [], rubric = [] } = item.simulation
  const stages = simulationStages[item.code] || []
  const remaining = new Map(rubric.map(rule => [rule.label, rule]))
  const rows = guideSteps.map((step, index) => {
    const stage = stages[index] || {}
    const rules = []
    for (const label of stage.criteria || []) {
      if (remaining.has(label)) rules.push(remaining.get(label))
      remaining.delete(label)
    }
    const complete = rules.length && rules.length === stage.criteria.length
    return {
      id: String(index + 1), title: step.title, desc: step.instruction, record: step.record,
      submission: stage.submission || '仿真记录', reading: stage.reading, rules,
      points: complete ? rules.reduce((sum, rule) => sum + rule.maxPoints, 0) : null,
      scoreNote: stage.scoreNote || '—'
    }
  })
  return { rows, extraRules: [...remaining.values()] }
}

export function experimentFlow(item) {
  if (item.simulation?.standalone) return simulationFlow(item)
  const rows = Object.entries(item.steps || {}).map(([id, step]) => {
    const reading = step.dataSource === 'device' || !!step.dataFields?.length
    const data = step.dataSource === 'device' ? '仪器采集' : step.dataSource === 'image' ? '图像读数' : '手动记录'
    const photo = step.imageRequired !== false
    const reviewed = step.assessmentRequired !== false
    // Mirrors ProcessAssessmentService.maxScore for older configurations.
    const maxScore = step.assessmentMaxScore > 0 ? step.assessmentMaxScore : 10
    return {
      ...step, id, reading, photo, reviewed,
      submission: [reading && data, photo && '图片', step.tableRequired && '表格'].filter(Boolean).join(' · ') || '—',
      points: reviewed ? maxScore : null, scoreNote: '不计分'
    }
  })
  return { rows, extraRules: [] }
}
