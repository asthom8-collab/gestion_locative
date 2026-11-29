import { round2 } from './period'

// Lecture d'un tableau d'amortissement de prêt au format PDF (« Plan de remboursement » des banques du réseau
// mutualiste : une ligne par échéance, un bloc par année terminé par « Total des intérêts de la période »).
// Le texte est lu avec pdfjs, ligne par ligne (même ordonnée) ; chaque colonne est repérée par la position de son
// titre dans l'en-tête, ce qui permet de recoller les montants que le PDF coupe aux milliers (« 318 » + « 900,00 »).
// Les noms des emprunteurs (ligne « Client ») ne sont jamais lus.

export type ParsedInstallment = {
  rank: number
  date: Date
  amount: number // montant à recouvrer (avec accessoires)
  principal: number // capital amorti
  interest: number // part des intérêts
  insurance: number // assurances et accessoires (frais de dossier, garantie…)
  remaining: number // capital restant dû après l'échéance
  deferredInterest: number // intérêts compensés ou reportés
}
export type ParsedPhase = { label: string; months: number | null; rate: number | null; firstRank: number }
export type LoanCheck = { level: 'error' | 'warning'; message: string }
export type ParsedLoan = {
  label: string | null
  lender: string | null
  reference: string | null
  principal: number | null
  durationMonths: number | null
  phases: ParsedPhase[]
  installments: ParsedInstallment[]
  checks: LoanCheck[]
}

export class LoanPdfError extends Error {}

type Item = { x: number; str: string }
type Line = { page: number; y: number; items: Item[]; text: string }

type Pdfjs = typeof import('pdfjs-dist/legacy/build/pdf.js')
let pdfjsModule: Pdfjs | null = null
/** Chargé à la demande ; pdfjs signale au chargement l'absence de « canvas » (rendu), inutile pour lire le texte. */
function pdfjs(): Pdfjs {
  if (!pdfjsModule) {
    const log = console.log
    console.log = () => {}
    try { pdfjsModule = require('pdfjs-dist/legacy/build/pdf.js') as Pdfjs } finally { console.log = log }
  }
  return pdfjsModule
}

/** Lignes de texte du document, de haut en bas, page par page. */
export async function readPdfLines(content: Buffer): Promise<Line[]> {
  const lib = pdfjs()
  let doc
  try {
    doc = await lib.getDocument({ data: new Uint8Array(content), disableFontFace: true, isEvalSupported: false, verbosity: 0 }).promise
  } catch {
    throw new LoanPdfError('Ce fichier n’est pas un PDF lisible')
  }
  const lines: Line[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const { items } = await page.getTextContent()
    const rows = new Map<number, Item[]>()
    for (const it of items) {
      if (!('str' in it) || !it.str.trim()) continue
      const y = Math.round(it.transform[5])
      // Tolérance d'un point : les morceaux d'une même ligne n'ont pas toujours exactement la même ordonnée
      const key = [y, y - 1, y + 1].find((k) => rows.has(k)) ?? y
      if (!rows.has(key)) rows.set(key, [])
      rows.get(key)!.push({ x: it.transform[4], str: it.str.trim() })
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      const its = rows.get(y)!.sort((a, b) => a.x - b.x)
      lines.push({ page: n, y, items: its, text: its.map((i) => i.str).join(' ').replace(/\s+/g, ' ') })
    }
  }
  await doc.destroy()
  return lines
}

/** « 1 234,56 », « 52 000,00 », « 0,00 » → nombre ; null si ce n'est pas un montant. */
export function parseAmount(s: string): number | null {
  const t = s.replace(/[\s  ]/g, '').replace(/EUR$/i, '')
  if (!/^-?\d+(,\d+)?$/.test(t)) return null
  return Number(t.replace(',', '.'))
}

const parseRate = (s: string) => {
  const m = s.match(/(\d+(?:,\d+)?)\s*%/)
  return m ? Number(m[1].replace(',', '.')) : null
}

const parseDate = (s: string) => {
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  return m ? new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]))) : null
}

type Column = 'amount' | 'principal' | 'interest' | 'remaining' | 'insurance' | 'deferredInterest' | 'reported'
type Bounds = { col: Column; from: number }[]

/** Bornes des colonnes à partir de la 1re ligne de l'en-tête (RANG, DATE, MONTANT, CAPITAL, PART, CAPITAL…). */
function columnBounds(header: Line): Bounds | null {
  const xs = (word: string) => header.items.filter((i) => i.str.toUpperCase() === word).map((i) => i.x)
  const [montant, report] = xs('MONTANT')
  const [capital, restant] = xs('CAPITAL')
  const [part] = xs('PART')
  const [assurances] = xs('ASSURANCES')
  const [interets] = xs('INTERETS')
  const all = [montant, capital, part, restant, assurances, interets, report]
  if (all.some((x) => x === undefined)) return null
  return ([
    ['amount', montant], ['principal', capital], ['interest', part], ['remaining', restant],
    ['insurance', assurances], ['deferredInterest', interets], ['reported', report],
  ] as [Column, number][]).map(([col, from]) => ({ col, from: from - 2 }))
}

function readInstallment(line: Line, bounds: Bounds): ParsedInstallment | null {
  const [rankItem, dateItem, ...rest] = line.items
  const rank = rankItem?.str.replace(/[*>]/g, '').trim()
  const date = dateItem && parseDate(dateItem.str)
  if (!rank || !/^\d{1,4}$/.test(rank) || !date) return null
  const parts = new Map<Column, string>()
  for (const it of rest) {
    const col = [...bounds].reverse().find((b) => it.x >= b.from)?.col
    if (col) parts.set(col, (parts.get(col) ?? '') + it.str)
  }
  const value = (c: Column) => parseAmount(parts.get(c) ?? '0')
  const cols: Column[] = ['amount', 'principal', 'interest', 'remaining', 'insurance', 'deferredInterest']
  const values = cols.map(value)
  if (values.some((v) => v === null)) return null
  const [amount, principal, interest, remaining, insurance, deferredInterest] = values as number[]
  return { rank: Number(rank), date, amount, principal, interest, remaining, insurance, deferredInterest }
}

const eur = (n: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'
const close = (a: number, b: number) => Math.abs(a - b) < 0.015

/** Contrôles de cohérence : rangs qui se suivent, capital restant dû, totaux de période, capital remboursé. */
function check(loan: Omit<ParsedLoan, 'checks'>, periodTotals: { total: number; sum: number; date: Date | null }[]): LoanCheck[] {
  const checks: LoanCheck[] = []
  const rows = loan.installments
  if (!rows.length) return [{ level: 'error', message: 'Aucune échéance trouvée dans ce fichier' }]

  const gaps = rows.filter((r, i) => i > 0 && r.rank !== rows[i - 1].rank + 1)
  if (rows[0].rank !== 1 || gaps.length) {
    checks.push({ level: 'error', message: `Échéances manquantes ou en double (rangs ${gaps.slice(0, 3).map((g) => g.rank).join(', ') || rows[0].rank})` })
  }
  const start = loan.principal ?? rows[0].remaining + rows[0].principal
  const broken = rows.filter((r, i) => !close((i ? rows[i - 1].remaining : start) - r.principal, r.remaining))
  if (broken.length) {
    checks.push({ level: 'error', message: `Capital restant dû incohérent à l’échéance ${broken[0].rank}${broken.length > 1 ? ` (et ${broken.length - 1} autre${broken.length > 2 ? 's' : ''})` : ''}` })
  }
  const amounts = rows.filter((r) => !close(r.principal + r.interest + r.insurance, r.amount) && !close(r.principal + r.interest + r.insurance + r.deferredInterest, r.amount))
  if (amounts.length) {
    checks.push({ level: 'warning', message: `Montant d’échéance différent de capital + intérêts + accessoires à l’échéance ${amounts[0].rank}${amounts.length > 1 ? ` (et ${amounts.length - 1} autre${amounts.length > 2 ? 's' : ''})` : ''}` })
  }
  const badTotals = periodTotals.filter((p) => !close(p.total, p.sum))
  if (badTotals.length) {
    const p = badTotals[0]
    checks.push({ level: 'error', message: `Total des intérêts de la période ${p.date ? p.date.getUTCFullYear() : ''} : ${eur(p.total)} dans le PDF, ${eur(p.sum)} lus`.replace('période  :', 'période :') })
  }
  if (!periodTotals.length) checks.push({ level: 'warning', message: 'Aucun total de période trouvé : les intérêts lus n’ont pas pu être contrôlés' })
  const repaid = round2(rows.reduce((s, r) => s + r.principal, 0))
  if (loan.principal !== null && !close(repaid, loan.principal)) {
    checks.push({ level: 'warning', message: `Capital remboursé (${eur(repaid)}) différent du montant du prêt (${eur(loan.principal)}) : tableau partiel ou remboursement anticipé ?` })
  }
  const last = rows[rows.length - 1]
  if (!close(last.remaining, 0)) checks.push({ level: 'warning', message: `Il reste ${eur(last.remaining)} dû après la dernière échéance lue` })
  return checks
}

/** Analyse les lignes d'un « Plan de remboursement ». */
export function parseLoanLines(lines: Line[]): ParsedLoan {
  const loan: Omit<ParsedLoan, 'checks'> = { label: null, lender: null, reference: null, principal: null, durationMonths: null, phases: [], installments: [] }
  const periodTotals: { total: number; sum: number; date: Date | null }[] = []
  let bounds: Bounds | null = null
  let periodSum = 0
  let periodDate: Date | null = null
  let pendingPhase: ParsedPhase | null = null

  lines.forEach((line, i) => {
    const t = line.text
    if (/^client\s*:/i.test(t)) {
      // Ligne des emprunteurs : seul le montant du prêt est retenu. Le produit est sur la ligne au-dessus.
      const m = t.match(/Montant du prêt\s*:\s*([\d\s  ]+,\d{2})/i)
      if (m) loan.principal = parseAmount(m[1])
      const above = lines[i - 1]
      if (above && above.page === line.page && !/indicatif/i.test(above.text)) loan.label = above.text
      // La banque : lignes entre l'avertissement (« … à titre indicatif. ») et le produit
      const disclaimer = lines.findIndex((l, j) => j < i && /indicatif\.?$/i.test(l.text))
      if (disclaimer >= 0 && i - 1 > disclaimer + 1) loan.lender = lines.slice(disclaimer + 1, i - 1).map((l) => l.text).join(', ')
      return
    }
    if (/^N° de crédit/i.test(t)) {
      const ref = t.match(/N° de crédit\s*:\s*(.+?)\s*(Durée du prêt|$)/i)
      if (ref) loan.reference = ref[1].replace(/\s*\/\s*/g, '/').trim()
      const d = t.match(/Durée du prêt\s*:\s*(\d+)\s*Mois/i)
      if (d) loan.durationMonths = Number(d[1])
      return
    }
    const phase = t.match(/^Phase\s+(.+?),?\s+Durée\s+(\d+)\s*Mois/i)
    if (phase) {
      pendingPhase = { label: phase[1].replace(/,$/, '').trim(), months: Number(phase[2]), rate: null, firstRank: 0 }
      loan.phases.push(pendingPhase)
      return
    }
    if (/^Taux\s/i.test(t) && pendingPhase && pendingPhase.rate === null) {
      pendingPhase.rate = parseRate(t)
      return
    }
    if (/^RANG\b/i.test(t)) {
      bounds = columnBounds(line) ?? bounds
      return
    }
    const total = t.match(/Total des intérêts de la période\s*:\s*(-?[\d\s  ]+,\d{2})/i)
    if (total) {
      periodTotals.push({ total: parseAmount(total[1]) ?? 0, sum: round2(periodSum), date: periodDate })
      periodSum = 0
      periodDate = null
      return
    }
    if (!bounds) return
    const row = readInstallment(line, bounds)
    if (!row) return
    loan.installments.push(row)
    periodSum += row.interest
    periodDate ??= row.date
    if (pendingPhase && !pendingPhase.firstRank) pendingPhase.firstRank = row.rank
  })
  return { ...loan, checks: check(loan, periodTotals) }
}

export async function parseLoanPdf(content: Buffer): Promise<ParsedLoan> {
  const lines = await readPdfLines(content)
  if (!lines.some((l) => /^RANG\b/i.test(l.text))) {
    throw new LoanPdfError('Tableau d’amortissement non reconnu : aucun en-tête « RANG, DATE, MONTANT… » trouvé')
  }
  return parseLoanLines(lines)
}
