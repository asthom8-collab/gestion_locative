/**
 * Données de démonstration de la réduction Pinel (page Impôts), dans la base de DATABASE_URL (dev ou test à distance).
 * Crée pour le premier administrateur un bien « Démo Pinel » (logement neuf acquis en VEFA en 2023, achevé l'année
 * précédant la déclaration, engagement de 9 ans), loué depuis l'achèvement, avec son investissement Pinel.
 * Ne touche à aucune autre donnée ; ne fait rien si le bien existe déjà.
 *   npm run demo:pinel
 *   npm run demo:pinel -- --supprimer    (retire ce bien et ce qui s'y rattache)
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()
const NAME = 'Démo Pinel'
const last = new Date().getFullYear() - 1
const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day))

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
    await prisma.property.delete({ where: { id: existing.id } })
    return console.log(`Bien « ${NAME} » supprimé.`)
  }
  if (existing) return console.log(`Le bien « ${NAME} » existe déjà : rien à faire (--supprimer pour le retirer, puis relancer).`)

  const completion = d(last, 3, 20)
  const property = await prisma.property.create({
    data: {
      name: NAME, address: '8 allée des Tilleuls', zipCode: '44000', city: 'Nantes', type: 'APARTMENT', surface: 42,
      fiscalRegime: 'PINEL', irlQuarter: 2,
      ownerships: { create: { userId: admin.id, share: 1 } },
      pinel: { create: { acquisitionDate: d(2023, 5, 12), completionDate: completion, costPrice: 218_000, initialYears: 9, extensions: 0, pinelPlus: false } },
    },
  })
  const tenant = await prisma.tenant.create({ data: { firstName: 'Léa', lastName: 'Exemple', email: 'lea.exemple@example.com', createdById: admin.id } })
  const lease = await prisma.lease.create({
    data: { propertyId: property.id, tenantId: tenant.id, type: 'UNFURNISHED', startDate: d(last, 5, 1), rentAmount: 690, chargesAmount: 40, active: true },
  })
  for (let m = 5; m <= 12; m++) {
    await prisma.rentPayment.create({
      data: {
        leaseId: lease.id, periodMonth: m, periodYear: last, periodStart: d(last, m, 1), periodEnd: d(last, m + 1, 0),
        rentAmount: 690, chargesAmount: 40, expectedAmount: 730, receivedAmount: 730, paymentDate: d(last, m, 5), status: 'RECEIVED',
      },
    })
  }
  console.log(`Bien « ${NAME} » créé : VEFA de 2023 achevée en ${last}, 9 ans, loué depuis mai ${last} (8 loyers encaissés).`)
}

main().finally(() => prisma.$disconnect())
