import {
  AlignmentType, Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType
} from 'docx'

function measurements(wedge, rows) {
  const headings = wedge
    ? ['组', 'x₁', 'x₂', 'x棱', 'x片', 'n′', 'L′', 'L', 'd (μm)']
    : ['暗环级数', '左读数 (mm)', '右读数 (mm)', '直径 (mm)']
  const values = rows.map(row => row.trim().split(/\s+/))
  const widths = wedge ? [620, 1050, 1050, 950, 1050, 630, 1000, 1050, 1450] : [1850, 2300, 2300, 2400]
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: widths,
    rows: [headings, ...values].map((row, i) => new TableRow({
      tableHeader: i === 0, cantSplit: true,
      children: row.map((text, j) => new TableCell({
        width: { size: widths[j], type: WidthType.DXA },
        shading: { fill: i === 0 ? 'D9EBEF' : i%2 ? 'FFFFFF' : 'F3F8F9' },
        children: [new Paragraph({
          alignment: AlignmentType.CENTER, spacing: { before: 55, after: 55 },
          children: [new TextRun({ text, bold: i === 0, size: wedge ? 17 : 19, font: 'Microsoft YaHei' })]
        })]
      }))
    }))
  })
}

export async function createReportDocx({ data, row }) {
  const url = new URL('/physics-lab/optics/course.js', location.origin).href
  const { report } = await import(/* @vite-ignore */ url)
  const wedge = data.experiment === 'air_wedge_thickness'
  const lines = report(wedge, data)
  lines.splice(1, 0, [row.studentName, row.username, row.studentClass, data.syncedAt?.slice(0,19).replace('T',' ')].filter(Boolean).join('　'))
  const start = lines.findIndex(s => s.startsWith(wedge ? '组　' : '环级　'))
  const rows = lines.splice(start + 1, wedge ? 5 : 8)
  const children = lines.flatMap((text, i) => {
    const heading = !i || /^[一二三四五]、/.test(text)
    if (i === start) return [
      ...(wedge ? [new Paragraph('位置和长度均以 mm 记录，n′ 为暗纹间隔数。')] : []),
      measurements(wedge, rows)
    ]
    return [new Paragraph({
      keepNext: heading, spacing: { before: heading ? 160 : 0, after: 80 },
      children: [new TextRun({ text, bold: heading, size: !i ? 30 : heading ? 24 : 20, font: 'Microsoft YaHei' })]
    })]
  })
  return Packer.toBlob(new Document({ creator: '物小智', title: lines[0], sections: [{ children }] }))
}
