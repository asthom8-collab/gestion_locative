/**
 * Données de démonstration du LMNP au réel (onglet LMNP), dans la base de DATABASE_URL (dev ou test à distance).
 * Crée pour le premier administrateur un bien « Démo LMNP réel » (studio meublé loué depuis 2019) suivi au réel à
 * partir de l'année précédant la déclaration : reprise de la dernière liasse (amortissements différés, déficit),
 * composants et mobilier, loyers, dépenses, un prêt, et des travaux d'amélioration à immobiliser.
 * Ne change pas le régime du foyer (page Impôts) ; ne touche à aucune autre donnée ; ne fait rien si le bien existe.
 *   npm run demo:lmnp
 *   npm run demo:lmnp -- --supprimer    (retire ce bien et ce qui s'y rattache)
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()
const NAME = 'Démo LMNP réel'
const last = new Date().getFullYear() - 1
const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day))
const start = d(2019, 9, 1)

async function main() {
  const admin = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' } })
  const existing = await prisma.property.findFirst({ where: { name: NAME, ownerships: { some: { userId: admin.id } } } })
  if (process.argv.includes('--supprimer')) {
    if (!existing) return console.log('Rien à supprimer.')
    const leases = await prisma.lease.findMany({ where: { propertyId: existing.id }, select: { id: true, tenantId: true } })
    await prisma.rentPayment.deleteMany({ where: { leaseId: { in: leases.map((l) => l.id) } } })
    await prisma.lease.deleteMany({ where: { propertyId: existing.id } })
    await prisma.tenant.deleteMany({ where: { id: { in: leases.map((l) => l.tenantId) }, leases: { none: {} } } })
    await prisma.ownership.deleteMany({ where: { propertyId: existing.id } })
    await prisma.property.delete({ where: { id: existing.id } }) // le reste suit (cascade)
    return console.log(`Bien « ${NAME} » supprimé.`)
  }
  if (existing) return console.log(`Le bien « ${NAME} » existe déjà : rien à faire (--supprimer pour le retirer, puis relancer).`)

  const property = await prisma.property.create({
    data: {
      name: NAME, address: '3 rue des Artisans', zipCode: '35000', city: 'Rennes', type: 'APARTMENT', surface: 24,
      fiscalRegime: 'LMNP', irlQuarter: 3,
      ownerships: { create: { userId: admin.id, share: 1 } },
      // Reprise de la liasse de l'année d'avant : 1 800 € d'amortissements différés, un déficit ancien
      lmnpSetup: { create: { openingYear: last, deferredDepreciation: 1800, deficits: [{ year: last - 4, amount: 650 }] } },
    },
  })
  // Prix 120 000 € frais compris, réparti selon la grille ; cumuls repris de la liasse au 31/12 de l'année d'avant
  const resumedYears = last - 1 - 2019 + 4 / 12 // de septembre 2019 (4 mois) au 31/12 de l'année précédente
  const grid = [
    { kind: 'LAND', label: 'Terrain (non amortissable)', amount: 18_000, years: 0 },
    { kind: 'STRUCTURE', label: 'Gros œuvre', amount: 60_000, years: 50 },
    { kind: 'ROOF_FACADE', label: 'Façade, toiture, étanchéité', amount: 12_000, years: 25 },
    { kind: 'INSTALLATIONS', label: 'Installations techniques (électricité, plomberie, chauffage)', amount: 18_000, years: 20 },
    { kind: 'FITTINGS', label: 'Agencements intérieurs', amount: 12_000, years: 10 },
    { kind: 'FURNITURE', label: 'Mobilier et équipements', amount: 6000, years: 7 },
  ] as const
  await prisma.lmnpAsset.createMany({
    data: grid.map((g) => ({
      propertyId: property.id, kind: g.kind, label: g.label, amount: g.amount, startDate: start, years: g.years,
      priorDepreciation: g.years ? Math.min(g.amount, Math.round((g.amount / g.years) * resumedYears * 100) / 100) : 0,
    })),
  })
  const tenant = await prisma.tenant.create({ data: { firstName: 'Hugo', lastName: 'Exemple', email: 'hugo.exemple@example.com', createdById: admin.id } })
  const lease = await prisma.lease.create({
    data: { propertyId: property.id, tenantId: tenant.id, type: 'FURNISHED', startDate: start, rentAmount: 560, chargesAmount: 40, active: true },
  })
  for (let m = 1; m <= 12; m++) {
    await prisma.rentPayment.create({
      data: {
        leaseId: lease.id, periodMonth: m, periodYear: last, periodStart: d(last, m, 1), periodEnd: d(last, m + 1, 0),
        rentAmount: 560, chargesAmount: 40, expectedAmount: 600, receivedAmount: 600, paymentDate: d(last, m, 4), status: 'RECEIVED',
      },
    })
  }
  await prisma.expense.createMany({ data: [
    { propertyId: property.id, category: 'PROPERTY_TAX', label: `Taxe foncière ${last}`, date: d(last, 10, 15), amount: 610, nonDeductibleAmount: 90 },
    { propertyId: property.id, category: 'INSURANCE', label: 'Assurance PNO', date: d(last, 1, 20), amount: 140 },
    { propertyId: property.id, category: 'CONDO_FEES', label: 'Charges de copropriété', date: d(last, 4, 1), amount: 780, nonDeductibleAmount: 300 },
    { propertyId: property.id, category: 'MANAGEMENT_FEES', label: 'Honoraires du comptable', date: d(last, 5, 2), amount: 360 },
    { propertyId: property.id, category: 'OTHER', label: 'CFE', date: d(last, 12, 10), amount: 210 },
  ] })
  await prisma.loan.create({
    data: {
      propertyId: property.id, label: 'Démo prêt studio', principal: 90_000, source: 'MANUAL', rate: 1.2,
      installments: { create: Array.from({ length: 12 }, (_, i) => ({ rank: i + 1, date: d(last, i + 1, 5), amount: 520, principal: 455, interest: 55, insurance: 10, remaining: 60_000 - 455 * (i + 1) })) },
    },
  })
  await prisma.intervention.create({ data: {
    propertyId: property.id, title: 'Démo nouvelle kitchenette', kind: 'CARPENTRY', date: d(last, 6, 15), cost: 2400, fiscalNature: 'IMPROVEMENT', providerName: 'Menuiserie Exemple',
  } })
  await prisma.intervention.create({ data: {
    propertyId: property.id, title: 'Démo remplacement du chauffe-eau', kind: 'PLUMBING', date: d(last, 2, 8), cost: 680, fiscalNature: 'MAINTENANCE',
  } })
  console.log(`Bien « ${NAME} » créé : meublé depuis 2019, suivi au réel ouvert en ${last} (reprise : 1 800 € différés, déficit de ${last - 4}), `
    + 'composants et mobilier, 12 loyers, dépenses, prêt, une kitchenette à immobiliser. Le régime du foyer (page Impôts) reste celui choisi.')
}

main().finally(() => prisma.$disconnect())
