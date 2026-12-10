// Baca/tulis file .xlsx (ExcelJS). Logika format ada di excel-core.ts.
import ExcelJS from 'exceljs'
import { KOLOM_TEMPLATE } from './excel-core'

function nilaiSel(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return null
  if (typeof v === 'object') {
    if (v instanceof Date) return v.toISOString().slice(0, 10)
    if ('result' in v) return (v as ExcelJS.CellFormulaValue).result ?? null
    if ('richText' in v) return (v as ExcelJS.CellRichTextValue).richText.map((t) => t.text).join('')
    if ('text' in v) return (v as ExcelJS.CellHyperlinkValue).text
  }
  return v
}

/** Baris sheet sebagai array nilai (baris 1 = judul). */
export async function bacaSheet(file: File | Blob, namaSheet: string): Promise<unknown[][]> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await file.arrayBuffer())
  const ws = wb.worksheets.find((w) => w.name.trim().toLowerCase() === namaSheet.toLowerCase()) ?? (wb.worksheets.length === 1 ? wb.worksheets[0] : undefined)
  if (!ws) throw new Error(`Sheet ${namaSheet} tidak ditemukan`)
  const rows: unknown[][] = []
  ws.eachRow({ includeEmpty: true }, (row, no) => {
    const vals = (row.values as ExcelJS.CellValue[]).slice(1).map(nilaiSel)
    rows[no - 1] = vals
  })
  return Array.from(rows, (r) => r ?? [])
}

export function unduhBuffer(buf: ArrayBuffer, namaFile: string): void {
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a')
  a.href = url
  a.download = namaFile
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const CONTOH: Record<keyof typeof KOLOM_TEMPLATE, unknown[]> = {
  SUMBER_DAYA: ['M.01', 'Semen Portland', 'bahan', 'kg', 1300],
  AHSP: ['A.4.4.1', 'Pasangan dinding bata merah 1:4', 'm2', 'M.01', 11.5],
  RAB: ['rehabilitasi', 'Ruang Kelas', 2, 'Ruang', 'A.4.4.1', 'Pasangan dinding bata merah 1:4', 'm2', 12.5, ''],
}

export async function templateXlsx(jenis: keyof typeof KOLOM_TEMPLATE): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(jenis)
  ws.addRow([...KOLOM_TEMPLATE[jenis]])
  ws.addRow(CONTOH[jenis])
  ws.getRow(1).font = { bold: true }
  ws.columns.forEach((c) => (c.width = 20))
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}

export async function unduhTemplate(jenis: keyof typeof KOLOM_TEMPLATE): Promise<void> {
  unduhBuffer(await templateXlsx(jenis), `Template ${jenis.replace('_', ' ')}.xlsx`)
}
