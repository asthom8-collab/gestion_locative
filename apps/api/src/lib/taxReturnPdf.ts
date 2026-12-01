import { day, eur, pdfBuffer } from './pdfCommon'
import type { TaxReturnView } from '../services/taxReturn'
import type { PropertyReturn } from './taxReturn'

const NATURE: Record<string, string> = { NU: 'Location nue', PINEL: 'Location nue (Pinel)', LMNP: 'Location meublée (LMNP)' }
const REGIME: Record<string, string> = { MICRO: 'micro', REAL: 'réel' }
const pct = (n: number) => `${Math.round(n * 10000) / 100} %`
/** Lignes toujours affichées, même à zéro. */
const KEY_LINES = ['REC', '211', '215', '240', '250', '263', 'RES']
const dmy = (s: string) => s.split('-').reverse().join('/')

/** Récapitulatif PDF case par case : cases à reporter, avertissements, puis le détail de chaque bien. */
export function taxReturnPdf(r: TaxReturnView): Promise<Buffer> {
  return pdfBuffer(`Récapitulatif fiscal ${r.year}`, (doc) => {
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

    doc.font('Helvetica-Bold').fontSize(16).text(`Récapitulatif pour la déclaration des revenus ${r.year}`, x, doc.y, { width })
    doc.font('Helvetica').fontSize(10).moveDown(0.3)
    if (r.scope === 'HOUSEHOLD') {
      doc.text(`Foyer fiscal : ${r.members.map((m) => `${m.name} (déclarant ${m.declarant})`).join(', ')}`)
      doc.text(`Régime : revenus fonciers ${r.regimes.land ? REGIME[r.regimes.land] : '—'}, location meublée ${r.regimes.furnished ? REGIME[r.regimes.furnished] : '—'}`)
    } else {
      doc.text(`Pour ${r.members[0].name}, sur les biens détenus en commun (sa quote-part)`)
    }
    doc.text(`Établi le ${day(new Date())}, à déclarer en ${r.year + 1}`)
    doc.moveDown(0.3)
    para('Aide à la déclaration, établie d’après les données saisies dans l’application : à vérifier avant de reporter les montants. '
      + 'Les montants sont à hauteur des quotes-parts, comptés à la date de chaque encaissement, paiement ou échéance.')

    heading('Cases à remplir')
    if (r.scope === 'CO_OWNER') {
      para('Selon le régime de son foyer : au micro-foncier, la ligne 211 de chaque bien en location nue va en case 4BE de la 2042 ; '
        + 'au réel, chaque colonne ci-dessous se reporte sur sa 2044. En meublé au micro-BIC, les recettes vont en case 5NI (déclarant 1) ou 5OI (déclarant 2) de la 2042-C-PRO.', 10, 'black')
    } else if (!r.boxes.length) {
      para('Aucune case : pas de revenus locatifs ni de charges cette année.', 10, 'black')
    }
    for (const b of r.boxes) row(`${b.form} — ${b.box === '?' ? 'case à repérer' : `case ${b.box}`} : ${b.label}`, eur(b.amount), { bold: true })

    if (r.warnings.length) {
      heading('À vérifier')
      for (const w of r.warnings) para(`• ${w}`)
    }

    const property = (p: PropertyReturn) => {
      ensure(60)
      doc.moveDown(0.4).font('Helvetica-Bold').fontSize(11).fillColor('black').text(p.property.name, x, doc.y, { width })
      para(`${p.property.address}, ${p.property.zipCode} ${p.property.city} — ${NATURE[p.property.nature]}${p.regime ? `, régime ${REGIME[p.regime]}` : ''} — quote-part ${pct(p.share)}${p.rented ? '' : ' — pas de location dans l’année'}`)
      // Lignes vides masquées, sauf les totaux et les lignes clés
      for (const l of p.lines.filter((l) => l.amount !== 0 || KEY_LINES.includes(l.code))) {
        const total = ['215', '240', '263', 'CHG', 'BEF', 'RES'].includes(l.code)
        row(`${/^\d/.test(l.code) ? `Ligne ${l.code} — ` : ''}${l.label}`, eur(l.amount), { bold: total })
        for (const i of l.items) {
          const part = i.share !== i.amount ? ` (sur ${eur(i.amount)})` : ''
          row(`${i.date ? `${dmy(i.date)} · ` : ''}${i.label}${part}`, eur(i.share), { indent: 14, size: 8, color: '#555' })
        }
        if (l.note) row(l.note, '', { indent: 14, size: 8, color: '#8a5a00' })
      }
      for (const m of p.byMember.filter((m) => r.members.length > 1)) {
        row(`Part du déclarant ${m.declarant}`, eur(m.amount), { indent: 14, size: 9 })
      }
    }

    if (r.land.properties.length) {
      heading('Revenus fonciers : une colonne de la 2044 par bien')
      r.land.properties.forEach(property)
      if (r.scope === 'HOUSEHOLD' && r.regimes.land === 'REAL') {
        ensure(60)
        doc.moveDown(0.4)
        row('Total des recettes (case E)', eur(r.land.totals.receipts), { bold: true })
        row('Total des frais et charges (case F)', eur(r.land.totals.charges), { bold: true })
        row('Intérêts d’emprunt (case G)', eur(r.land.totals.interest), { bold: true })
        row('Résultat foncier (ligne 420)', eur(r.land.deficit?.result ?? r.land.totals.result), { bold: true })
      }
    }
    if (r.furnished.properties.length) {
      heading('Location meublée')
      r.furnished.properties.forEach(property)
    }
    if (r.pinel.items.length) {
      heading('Réduction d’impôt Pinel (2042-RICI)')
      for (const i of r.pinel.items) {
        const y = i.year
        ensure(60)
        doc.moveDown(0.4).font('Helvetica-Bold').fontSize(11).fillColor('black').text(i.property.name, x, doc.y, { width })
        para(`${y.phaseLabel[0].toUpperCase()}${y.phaseLabel.slice(1)}, de ${y.startYear} à ${y.endYear} — année ${y.rank} sur ${y.years} — quote-part ${pct(i.share)}`)
        row('Base (prix de revient plafonné, à hauteur de la part)', eur(y.base))
        row(`Taux de la période : ${String(y.rate).replace('.', ',')} %, soit 1/${y.years} par an`, '')
        row(`Réduction de l’année`, eur(y.reduction), { bold: true })
        row(y.rank === 1 ? 'À déclarer cette année : le montant de l’investissement' : 'À déclarer cette année : la fraction de réduction', eur(y.boxAmount))
        for (const n of y.notes) row(n, '', { indent: 14, size: 8, color: '#8a5a00' })
      }
    }
  })
}
