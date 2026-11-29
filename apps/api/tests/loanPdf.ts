import PDFDocument from 'pdfkit'
import { generateSchedule } from '../src/lib/loanSchedule'

// Tableau d'amortissement fictif, à la mise en page du « Plan de remboursement » de la banque (positions des
// colonnes, milliers coupés en deux morceaux, un bloc par année terminé par « Total des intérêts de la période »).

const fr = (n: number) => n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, ' ')

export type FakeLoanOptions = { principal?: number; rate?: number; months?: number; first?: string; wrongTotal?: boolean; dropRank?: number }

export function fakeLoanPdf(o: FakeLoanOptions = {}): Promise<Buffer> {
  const principal = o.principal ?? 12_000
  const rate = o.rate ?? 1.2
  const rows = generateSchedule({ principal, ratePct: rate, months: o.months ?? 12, firstDate: new Date(o.first ?? '2025-07-05T00:00:00Z') })
    .filter((r) => r.rank !== o.dropRank)
  const doc = new PDFDocument({ size: 'A4', margin: 0 })
  const chunks: Buffer[] = []
  doc.on('data', (c: Buffer) => chunks.push(c))
  doc.font('Helvetica').fontSize(7)
  let y = 40
  const line = (...items: [number, string][]) => {
    if (y > 800) {
      doc.addPage()
      y = 40
    }
    for (const [x, s] of items) doc.text(s, x, y, { lineBreak: false })
    y += 11
  }
  /** Montant aligné comme dans le PDF de la banque : « 12 000,00 » s'écrit en deux morceaux. */
  const amount = (x: number, n: number): [number, string][] => {
    const [head, ...tail] = fr(n).split(' ')
    return tail.length ? [[x, head], [x + 14, tail.join(' ')]] : [[x + 10, head]]
  }
  line([186, 'PLAN DE REMBOURSEMENT'])
  line([20, 'TABLEAU D\'AMORTISSEMENT AU 28/11/2026. Les montants communiqués à titre indicatif.'])
  line([20, 'BANQUE FICTIVE'])
  line([255, 'PRET TEST'])
  line([20, 'Client : M DUPONT JEAN'], [269, `Montant du prêt : ${fr(principal)}`], [426, 'EUR'])
  line([20, 'N° de crédit'], [90, ':'], [101, '123456'], [144, '/'], [155, '789'], [269, 'Durée du prêt'], [356, `: ${rows.length} Mois`])
  line([20, 'Phase Amortissement,'], [133, 'Durée'], [165, String(rows.length)], [187, 'Mois'])
  line([20, `Taux ${rate.toFixed(4).replace('.', ',')}%`], [90, 'P'])
  const header = () => {
    line([21, 'RANG'], [59, 'DATE'], [86, 'D\''], [117, 'MONTANT'], [160, 'A'], [193, 'CAPITAL'], [269, 'PART'], [335, 'CAPITAL'],
      [405, 'ASSURANCES'], [475, 'INTERETS'], [534, 'MONTANT'])
    line([56, 'ECHEANCE'], [117, 'RECOUVRER'], [196, 'AMORTI'], [258, 'INTERETS'], [327, 'RESTANT DU'], [427, 'ET'], [475, 'COMPENS.'], [534, 'REPORT.'])
  }
  let year = rows[0].date.getUTCFullYear()
  let sum = 0
  const total = () => {
    line([68, 'Total des intérêts de la période :'], [257, fr(o.wrongTotal ? sum + 1 : sum)])
    sum = 0
  }
  header()
  for (const r of rows) {
    if (r.date.getUTCFullYear() !== year) {
      total()
      header()
      year = r.date.getUTCFullYear()
    }
    const d = r.date.toISOString().slice(0, 10).split('-').reverse().join('/')
    line([22, String(r.rank).padStart(4, '0')], [54, d], ...amount(136, r.amount), ...amount(207, r.principal), ...amount(280, r.interest),
      ...amount(346, r.remaining), ...amount(436, r.insurance), [502, '0,00'], [559, '0,00'])
    sum += r.interest
  }
  total()
  return new Promise((resolve) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.end()
  })
}
