export function csvCell(value: string | number): string {
  const text = String(value)

  const safeText = /^[\t\r\n \uFEFF]*[=+\-@]/.test(text) ? `'${text}` : text

  return `"${safeText.replace(/"/g, '""')}"`
}
