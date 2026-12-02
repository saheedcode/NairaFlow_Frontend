import { describe, expect, it } from 'vitest'
import { CSV_HEADERS, buildCsv, csvCell, csvFileName, koboToDecimal } from './csv.js'

describe('csvCell: CSV injection', () => {
  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '=HYPERLINK("http://evil","x")', '\tcmd', '\rcmd', '  =1+1'])('neutralises %j', (v) => {
    expect(csvCell(v).startsWith(`"'`)).toBe(true)
  })
  it('leaves normal text alone and quotes it', () => {
    expect(csvCell('Bola Ade')).toBe('"Bola Ade"')
    expect(csvCell('Pay = rent')).toBe('"Pay = rent"') // only a LEADING = is dangerous
  })
  it('doubles embedded quotes and keeps commas and newlines inside the quotes', () => {
    expect(csvCell('say "hi", ok\nbye')).toBe('"say ""hi"", ok\nbye"')
  })
  it('null and undefined become empty cells', () => {
    expect(csvCell(null)).toBe('""')
    expect(csvCell(undefined)).toBe('""')
  })
})

describe('koboToDecimal', () => {
  it('is exact integer maths', () => {
    expect(koboToDecimal(1050050)).toBe('10500.50')
    expect(koboToDecimal(5)).toBe('0.05')
    expect(koboToDecimal(0)).toBe('0.00')
    expect(koboToDecimal(Number.MAX_SAFE_INTEGER)).toBe('90071992547409.91')
  })
  it('invalid input is an empty cell, never a wrong amount', () => {
    expect(koboToDecimal(null)).toBe('')
    expect(koboToDecimal(1.5)).toBe('')
    expect(koboToDecimal('abc')).toBe('')
  })
})

describe('buildCsv', () => {
  const row = (over = {}) => ({
    reference: 'NF-1', createdAt: '2026-11-20T10:00:00Z', type: 'transfer', description: 'Sent to Bola', title: 'Sent to Bola', direction: 'out',
    amountKobo: 1000000, balanceAfterKobo: 24575000, status: 'successful', ...over,
  })

  it('has a header row and one line per transaction, with unsigned decimal amounts and a direction column', () => {
    const [head, line] = buildCsv([row()]).split('\r\n')
    expect(head).toBe(CSV_HEADERS.map((h) => `"${h}"`).join(','))
    expect(line).toContain('"NF-1"')
    expect(line).toContain('"Debit"')
    expect(line).toContain('"10000.00"')
    expect(line).toContain('"245750.00"') // balance after
    expect(line).toContain('"Successful"')
    expect(line).not.toContain('-10000')
  })

  it('a malicious description or reference cannot become a formula', () => {
    const out = buildCsv([row({ reference: '=cmd|\' /C calc\'!A0', description: '@evil' })])
    expect(out).toContain(`"'=cmd|`)
    expect(out).toContain(`"'@evil"`)
    // No data cell starts with a formula character (header cells never do either).
    for (const line of out.split('\r\n')) for (const cell of line.match(/"(?:[^"]|"")*"/g) || []) expect(cell).not.toMatch(/^"[=+\-@]/)
  })

  it('the Description column is the backend text; a row with none is blank, not the screen label', () => {
    const [, line] = buildCsv([row({ description: '', title: 'Transfer' })]).split('\r\n')
    expect(line).toContain(',"",') // empty description
    expect(line).not.toContain('"Transfer",')
  })

  it('a description with a tab, CR, or leading space before a formula is neutralised too', () => {
    const out = buildCsv([row({ description: '\t=1+1' }), row({ description: ' +SUM(1)' }), row({ description: '\r@x' })])
    expect(out).toContain(`"'\t=1+1"`)
    expect(out).toContain(`"' +SUM(1)"`)
    expect(out).toContain(`"'\r@x"`)
  })

  it('file name uses the Lagos date', () => {
    expect(csvFileName(new Date('2026-11-28T23:30:00Z'))).toBe('nairaflow-transactions-2026-11-29.csv')
  })
})
