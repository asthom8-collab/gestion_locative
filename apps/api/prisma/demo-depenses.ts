/**
 * Données de démonstration de la page Dépenses, dans la base de DATABASE_URL (dev ou test à distance).
 * Ajoute au premier administrateur des dépenses d'exemple (taxe foncière avec TEOM, assurance PNO, charges de
 * copropriété, frais de gestion, assurance emprunteur), avec un justificatif fictif, sur les biens de démo
 * « Démo paiements », « Démo régularisation » et « Démo interventions LMNP » s'ils existent (lancer npm run demo dans
 * l'ordre). Ne change pas le régime du foyer (page Impôts) : le traitement affiché suit celui de l'administrateur.
 * Ne touche à aucune autre donnée ; ne fait rien si les dépenses d'exemple existent déjà.
 *   npm run demo:depenses
 *   npm run demo:depenses -- --supprimer    (retire ces données de démonstration)
 */
import { ExpenseCategory, PrismaClient } from '@prisma/client'
import { pdfBuffer } from '../src/lib/pdfCommon'
import { removeFile } from '../src/lib/storage'
import { documentsService } from '../src/services/documents'

const prisma = new PrismaClient()
const PROPERTIES = ['Démo paiements', 'Démo régularisation', 'Démo interventions LMNP']
// Repère des dépenses d'exemple (pour les retirer sans toucher au reste)
const MARK = 'Exemple (données de démonstration).'

const fakeProof = (title: string, lines: string[]) => pdfBuffer(title, (doc) => {
  doc.fontSize(9).fillColor('#b91c1c').text('EXEMPLE — DOCUMENT FICTIF (données de démonstration)', { align: 'right' })
  doc.moveDown(2).fontSize(20).fillColor('#111827').text(title)
  doc.moveDown().fontSize(11).fillColor('#374151')
  for (const l of lines) doc.text(l).moveDown(0.5)
})

type Demo = { category: ExpenseCategory; label: string; date: string; amount: number; nonDeductibleAmount?: number; proof?: string[] }

const last = new Date().getFullYear() - 1
const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day)).toISOString()

const DEMOS: Record<string, Demo[]> = {
  'Démo paiements': [
    { category: 'PROPERTY_TAX', label: `Taxe foncière ${last}`, date: d(last, 10, 15), amount: 1180, nonDeductibleAmount: 164,
      proof: [`Avis de taxe foncière ${last}`, 'Taxe foncière : 1 016,00 €', 'Taxe d’enlèvement des ordures ménagères : 164,00 €', 'Total à payer : 1 180,00 €'] },
    { category: 'INSURANCE', label: `Assurance PNO ${last}`, date: d(last, 1, 10), amount: 142,
      proof: ['Assurance propriétaire non occupant', `Cotisation annuelle ${last} : 142,00 €`] },
    { category: 'CONDO_FEES', label: `Provisions de copropriété ${last}`, date: d(last, 12, 31), amount: 1640, nonDeductibleAmount: 610 },
    { category: 'BORROWER_INSURANCE', label: `Assurance emprunteur ${last}`, date: d(last, 12, 31), amount: 312,
      proof: [`Attestation annuelle ${last}`, 'Cotisations versées : 312,00 €'] },
  ],
  'Démo régularisation': [
    { category: 'PROPERTY_TAX', label: `Taxe foncière ${last}`, date: d(last, 10, 15), amount: 640, nonDeductibleAmount: 98 },
    { category: 'MANAGEMENT_FEES', label: `Frais de gestion locative ${last}`, date: d(last, 12, 31), amount: 576,
      proof: ['Relevé annuel de gestion', 'Honoraires de gestion (7 % TTC des loyers) : 576,00 €'] },
  ],
  'Démo interventions LMNP': [
    { category: 'PROPERTY_TAX', label: `Taxe foncière ${last}`, date: d(last, 10, 15), amount: 520, nonDeductibleAmount: 71 },
    { category: 'OTHER', label: `Expert-comptable LMNP ${last}`, date: d(last, 5, 2), amount: 360 },
  ],
}

async function create(adminId: string) {
  let n = 0
  const found: string[] = []
  for (const name of PROPERTIES) {
    const p = await prisma.property.findFirst({ where: { name, ownerships: { some: { userId: adminId } } } })
    if (!p) continue
    found.push(name)
    for (const e of DEMOS[name]) {
      const created = await prisma.expense.create({ data: {
        propertyId: p.id, category: e.category, label: e.label, date: new Date(e.date), amount: e.amount,
        nonDeductibleAmount: e.nonDeductibleAmount ?? 0, notes: MARK,
      } })
      if (e.proof) {
        await documentsService.upload({ userId: adminId, expenseId: created.id, category: e.category === 'MANAGEMENT_FEES' ? 'INVOICE' : e.category === 'PROPERTY_TAX' ? 'PROPERTY_TAX' : 'INSURANCE',
          label: e.label, fileName: `${e.label}.pdf`, mimeType: 'application/pdf', content: await fakeProof(e.label, e.proof) })
      }
      n++
    }
  }
  console.log(found.length
    ? `✅ ${n} dépenses d'exemple sur ${found.map((f) => `« ${f} »`).join(', ')}.`
    : 'Aucun bien de démo trouvé : lancer d’abord npm run demo.')
}

async function remove(adminId: string) {
  const expenses = await prisma.expense.findMany({
    where: { notes: { contains: MARK }, property: { name: { in: PROPERTIES }, ownerships: { some: { userId: adminId } } } }, select: { id: true },
  })
  const ids = expenses.map((e) => e.id)
  const docs = await prisma.document.findMany({ where: { expenseId: { in: ids } } })
  await prisma.document.deleteMany({ where: { id: { in: docs.map((x) => x.id) } } })
  await Promise.all(docs.map((x) => removeFile(x.filePath)))
  await prisma.expense.deleteMany({ where: { id: { in: ids } } })
  console.log(`🗑️  ${ids.length} dépenses d'exemple et ${docs.length} justificatifs supprimés.`)
}

async function main() {
  const admin = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' } })
  if (process.argv.includes('--supprimer')) return remove(admin.id)
  const exists = await prisma.expense.count({ where: { notes: { contains: MARK }, property: { name: { in: PROPERTIES }, ownerships: { some: { userId: admin.id } } } } })
  if (exists) {
    console.log('Les dépenses d’exemple existent déjà : rien à faire (--supprimer pour les retirer, puis relancer).')
    return
  }
  await create(admin.id)
}

main().catch((e) => { console.error(e); process.exitCode = 1 }).finally(() => prisma.$disconnect())
