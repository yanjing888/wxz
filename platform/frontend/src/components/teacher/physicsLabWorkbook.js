import { strToU8, zipSync } from 'fflate'
import { dateTime, statusLabels, statusOf } from '../../utils/physicsLabResults.js'

const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const documentRels = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const packageRels = 'http://schemas.openxmlformats.org/package/2006/relationships'
const contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
const xml = value => strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + value)
const text = value => String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
  .replace(/_x([a-f0-9]{4})_/gi, '_x005F_x$1_').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

function sheet(rows, widths) {
  const columns = widths.map((width, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + width + '" customWidth="1"/>')
  const data = rows.map((row, index) => {
    const cells = row.map((value, i) => {
      const ref = String.fromCharCode(65 + i) + (index + 1)
      if (value == null) return ''
      if (Number.isFinite(value)) return '<c r="' + ref + '"><v>' + value + '</v></c>'
      // Keep student IDs and user-provided text literal, including leading zeros and "=".
      return '<c r="' + ref + '" t="inlineStr" s="' + (index ? 0 : 1) + '"><is><t xml:space="preserve">' + text(value) + '</t></is></c>'
    })
    return '<row r="' + (index + 1) + '" ht="21" customHeight="1">' + cells.join('') + '</row>'
  })
  const range = 'A1:' + String.fromCharCode(64 + widths.length) + rows.length
  return xml('<worksheet xmlns="' + spreadsheet + '">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<cols>' + columns.join('') + '</cols><sheetData>' + data.join('') + '</sheetData><autoFilter ref="' + range + '"/></worksheet>')
}

export function physicsGradesWorkbook(name, rows) {
  const identity = ['实验', '教学班', '学号', '姓名']
  const summary = [[...identity, '考核结果', '成绩（百分制）', '计分记录', '提交时间', '尝试次数', '最近状态']]
  const history = [[...identity, '第几次', '状态', '得分', '是否计分', '完成步骤', '总步骤', '测量次数', '违规次数', '用时（秒）', '开始时间', '更新时间', '提交时间']]
  for (const row of rows) {
    const student = [name, row.studentClass, String(row.username), row.studentName]
    const best = row.best
    summary.push([...student, statusLabels[statusOf(best || row.latest)], best?.score, best?.attemptNo,
      dateTime(best?.submittedAt), row.attempts.length, statusLabels[statusOf(row.latest)]])
    for (const a of row.attempts) {
      history.push([...student, a.attemptNo, statusLabels[statusOf(a)], a.score, best?.id === a.id ? '是' : '否',
        a.completedSteps, a.totalSteps, a.recordCount, a.violationCount, a.durationSeconds,
        dateTime(a.startedAt), dateTime(a.updatedAt), dateTime(a.submittedAt)])
    }
  }
  return zipSync({
    '[Content_Types].xml': xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="' + contentType + 'sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="' + contentType + 'styles+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + contentType + 'worksheet+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="' + contentType + 'worksheet+xml"/></Types>'),
    '_rels/.rels': xml('<Relationships xmlns="' + packageRels + '"><Relationship Id="rId1" Type="' + documentRels + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': xml('<workbook xmlns="' + spreadsheet + '" xmlns:r="' + documentRels + '"><sheets>' +
      '<sheet name="仿真成绩" sheetId="1" r:id="rId1"/><sheet name="历次记录" sheetId="2" r:id="rId2"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': xml('<Relationships xmlns="' + packageRels + '">' +
      '<Relationship Id="rId1" Type="' + documentRels + '/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="' + documentRels + '/worksheet" Target="worksheets/sheet2.xml"/>' +
      '<Relationship Id="rId3" Type="' + documentRels + '/styles" Target="styles.xml"/></Relationships>'),
    'xl/styles.xml': xml('<styleSheet xmlns="' + spreadsheet + '">' +
      '<fonts count="2"><font><sz val="11"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF4F46E5"/></patternFill></fill></fills>' +
      '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'),
    'xl/worksheets/sheet1.xml': sheet(summary, [24, 20, 20, 16, 18, 20, 14, 24, 14, 18]),
    'xl/worksheets/sheet2.xml': sheet(history, [24, 20, 20, 16, 12, 18, 10, 14, 14, 12, 14, 14, 16, 24, 24, 24])
  })
}

export function exportPhysicsGrades(name, scope, rows) {
  const file = new Blob([physicsGradesWorkbook(name, rows)], { type: contentType + 'sheet' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = (name + '-' + scope).replace(/[\\/:*?"<>|]/g, '_') + '-仿真成绩.xlsx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
