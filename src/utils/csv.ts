export function csvCell(value: unknown): string {
  if (typeof value === 'number') return String(value)
  let text = value == null ? '' : String(value)
  if (/^[=+@\t\r]|^-[^\d]/.test(text)) text = "'" + text
  if (/[",\n]/.test(text)) text = '"' + text.replaceAll('"', '""') + '"'
  return text
}
export function toCsv(headers: string[], rows: unknown[][]): string { return '\uFEFF' + [headers, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') }
export function downloadCsv(filename: string, csv: string) { const blob = new Blob([csv], { type:'text/csv;charset=utf-8' }); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000) }
