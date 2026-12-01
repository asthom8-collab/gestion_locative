import { day, eur, pdfBuffer } from './pdfCommon'
import type { LmnpComputed } from '../services/lmnp'

type LmnpView = LmnpComputed & { property: { name: string; address: string; zipCode: string; city: string }; share: number }

const KIND: Record<string, string> = {
  LAND: 'Terrain', STRUCTURE: 'Gros œuvre', ROOF_FACADE: 'Façade, toiture', INSTALLATIONS: 'Installations techniques',
  FITTINGS: 'Agencements', FURNITURE: 'Mobilier', WORKS: 'Travaux', OTHER: 'Autre',
}
const pct = (n: number) => `${Math.round(n * 10000) / 100} %`
const dmy = (s: string) => s.split('-').reverse().join('/')

/** Dossier du comptable pour un meublé au réel : synthèse, compte de résultat, immobilisations, reports. */
export function lmnpPdf(v: LmnpView, year: number): Promise<Buffer> {
  return pdfBuffer(`Dossier LMNP ${year} — ${v.property.name}`, (doc) => {
    const x = doc.page.margins.left
    const width = doc.page.width - x - doc.page.margins.right
    const ensure = (h: number) => {
      if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage()
    }
    const row = (label: string, value: string, o: { bold?: boolean; indent?: number; size?: number; color?: string } = {}) => {
      const size = o.size ?? 10
      doc.font(o.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(o.color ?? 'black')
      const h = doc.heightOfString(label, { width: width - 110 - (o.indent ?? 0) })
      ensure(h + 4)
      const y = doc.y
      doc.text(label, x + (o.indent ?? 0), y, { width: width - 110 - (o.indent ?? 0) })
      doc.text(value, x + width - 100, y, { width: 100, align: 'right' })
      doc.y = y + h + 3
      doc.x = x
    }
    const heading = (t: string) => {
      ensure(40)
      doc.moveDown(0.6).font('Helvetica-Bold').fontSize(13).fillColor('black').text(t, x, doc.y, { width })
      doc.moveDown(0.3)
    }
    const para = (t: string, size = 9, color = '#444') => {
      doc.font('Helvetica').fontSize(size).fillColor(color)
      ensure(doc.heightOfString(t, { width }) + 4)
      doc.text(t, x, doc.y, { width })
      doc.moveDown(0.3).fillColor('black')
    }

    doc.font('Helvetica-Bold').fontSize(16).text(`Location meublée au réel — exercice ${year}`, x, doc.y, { width })
    doc.font('Helvetica').fontSize(10).moveDown(0.3)
    doc.text(`${v.property.name} — ${v.property.address}, ${v.property.zipCode} ${v.property.city}`)
    doc.text(`Exercice du 01/01/${year} au 31/12/${year} · part du foyer : ${pct(v.share)}`)
    doc.text(`Établi le ${day(new Date())}`)
    doc.moveDown(0.3)
    para('Dossier préparé pour le comptable qui établit la liasse 2031 / 2033 (télédéclaration EDI-TDFC), d’après les données '
      + 'saisies dans l’application : à vérifier. Montants du bien entier, encaissés ou payés dans l’année.')

    const c = v.current
    heading('Synthèse')
    if (!c) para(v.warnings[0] ?? 'Pas de calcul pour cette année.', 10, 'black')
    else {
      row('Recettes', eur(c.receipts))
      row('Charges (hors amortissements)', eur(c.charges))
      row('Résultat avant amortissements', eur(c.beforeDepreciation), { bold: true })
      row('Dotations aux amortissements de l’exercice', eur(c.depreciation))
      row('Amortissements différés au 1er janvier', eur(c.deferredBefore))
      row('Amortissements déduits (dans la limite du résultat, CGI art. 39 C)', eur(c.depreciationUsed))
      row('Amortissements différés au 31 décembre (reportables sans limite de durée)', eur(c.deferredAfter))
      row(c.result >= 0 ? 'Bénéfice' : 'Déficit', eur(Math.abs(c.result)), { bold: true })
      row(`Part du foyer (${pct(v.share)}) : ${c.result >= 0 ? 'case 5NA / 5OA' : 'case 5NY / 5OY'} de la 2042-C-PRO`, eur(Math.round(Math.abs(c.result) * v.share)), { color: '#444' })
    }

    heading('Compte de résultat')
    for (const l of v.accounts.lines) {
      row(l.label, eur(l.amount), { bold: true })
      for (const i of l.items) row(`${i.date ? `${dmy(i.date)} · ` : ''}${i.label}`, eur(i.amount), { indent: 12, size: 8.5, color: '#444' })
    }
    row('Total des charges (hors amortissements)', eur(v.accounts.charges), { bold: true })

    heading('Immobilisations et amortissements')
    if (!v.assets.length) para('Aucune immobilisation renseignée.', 10, 'black')
    else {
      const cols = [
        { t: 'Composant', w: 0.25 }, { t: 'Mise en service', w: 0.11 }, { t: 'Valeur', w: 0.11 }, { t: 'Durée', w: 0.07 },
        { t: 'Cumul 01/01', w: 0.115 }, { t: 'Dotation', w: 0.115 }, { t: 'Cumul 31/12', w: 0.115 }, { t: 'Valeur nette', w: 0.115 },
      ]
      const line = (cells: string[], bold = false) => {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8)
        const h = Math.max(...cells.map((t, i) => doc.heightOfString(t, { width: cols[i].w * width - 4 })))
        ensure(h + 4)
        const y = doc.y
        let cx = x
        cells.forEach((t, i) => {
          doc.text(t, cx, y, { width: cols[i].w * width - 4, align: i >= 2 ? 'right' : 'left' })
          cx += cols[i].w * width
        })
        doc.y = y + h + 3
        doc.x = x
      }
      line(cols.map((c) => c.t), true)
      for (const a of v.assets) {
        line([`${KIND[a.kind]} — ${a.label}`, day(a.startDate), eur(a.amount), a.years ? `${a.years} ans` : '—',
          eur(a.year.before), eur(a.year.depreciation), eur(a.year.after), eur(a.year.net)])
      }
      const sum = (k: 'before' | 'depreciation' | 'after' | 'net') => eur(v.assets.reduce((s, a) => s + a.year[k], 0))
      line(['Total', '', eur(v.assets.reduce((s, a) => s + a.amount, 0)), '', sum('before'), sum('depreciation'), sum('after'), sum('net')], true)
      para('Linéaire, prorata temporis la première année (jours, base 360). Terrain non amortissable. Frais d’acquisition '
        + 'répartis avec le prix (le comptable peut opter pour leur déduction immédiate).')
    }

    if (c) {
      heading('Déficits reportables (10 ans, sur les seules locations meublées)')
      if (!c.deficitsBefore.length && c.result >= 0) para('Aucun déficit à reporter.', 10, 'black')
      for (const d of c.deficitsBefore) row(`Déficit de ${d.year} restant au 1er janvier`, eur(d.amount))
      if (c.deficitsUsed) row('Imputé sur le bénéfice de l’exercice (estimation)', eur(c.deficitsUsed))
      for (const d of c.deficitsAfter) row(`Déficit de ${d.year} restant au 31 décembre`, eur(d.amount), { bold: true })
    }

    heading('Reprise du suivi')
    if (v.opened) {
      row(`Première année calculée par l’application`, String(v.setup.openingYear))
      row('Amortissements différés repris de la dernière liasse', eur(v.setup.deferredDepreciation))
      for (const d of v.setup.deficits) row(`Déficit de ${d.year} repris`, eur(d.amount))
    } else para('Suivi non ouvert : aucune reprise.', 10, 'black')

    if (v.warnings.length) {
      heading('Points à vérifier')
      for (const w of v.warnings) para(`• ${w}`, 9, 'black')
    }
    heading('Rappels')
    para('• Cession depuis le 15 février 2025 : les amortissements déduits viennent en diminution du prix d’acquisition pour le calcul de la plus-value (sauf certaines résidences gérées).')
    para('• Cotisation foncière des entreprises (CFE) : due chaque année par le loueur en meublé, déductible (à saisir dans les dépenses, catégorie « Autre »).')
  })
}
