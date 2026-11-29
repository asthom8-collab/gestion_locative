/**
 * Données de démonstration de la page Emprunts, dans la base de DATABASE_URL (dev ou test à distance).
 * Ajoute au premier administrateur :
 * - sur « Démo paiements » (location nue) : un prêt importé d'un tableau d'amortissement PDF fictif (même mise en page que
 *   celui de la banque, passé par la lecture et les contrôles de l'import), rangé dans les documents du bien ;
 * - sur « Démo interventions LMNP » : un prêt saisi à la main (échéances calculées).
 * Biens créés par npm run demo (lancer dans l'ordre). Ne touche à aucune autre donnée ; ne fait rien si les prêts
 * d'exemple existent déjà.
 *   npm run demo:emprunts
 *   npm run demo:emprunts -- --supprimer    (retire ces données de démonstration)
 */
import { PrismaClient } from '@prisma/client'
import { removeFile } from '../src/lib/storage'
import { loansService } from '../src/services/loans'
import { fakeLoanPdf } from '../tests/loanPdf'

const prisma = new PrismaClient()
const PROPERTIES = ['Démo paiements', 'Démo interventions LMNP']
// Repère des prêts d'exemple (pour les retirer sans toucher au reste)
const MARK = 'Exemple (données de démonstration).'

const year = new Date().getFullYear()

async function property(name: string, adminId: string) {
  return prisma.property.findFirst({ where: { name, ownerships: { some: { userId: adminId } } } })
}

async function create(adminId: string) {
  const done: string[] = []
  const nu = await property('Démo paiements', adminId)
  if (nu) {
    const pdf = await fakeLoanPdf({ principal: 150_000, rate: 1.5, months: 240, first: `${year - 3}-02-05T00:00:00Z` })
    const loan = await loansService.importPdf({ userId: adminId, propertyId: nu.id, fileName: 'Tableau d’amortissement (exemple).pdf', label: 'Démo — prêt immobilier', content: pdf })
    await loansService.update(loan.id, adminId, { notes: MARK })
    done.push(`« ${nu.name} » (tableau PDF importé, ${loan.count} échéances)`)
  }
  const lmnp = await property('Démo interventions LMNP', adminId)
  if (lmnp) {
    const loan = await loansService.createManual(adminId, {
      propertyId: lmnp.id, label: 'Démo — prêt studio', lender: 'Banque fictive', principal: 90_000, rate: 3.1, durationMonths: 180,
      firstDate: new Date(Date.UTC(year - 2, 5, 10)).toISOString(), monthlyInsurance: 18, notes: MARK,
    })
    done.push(`« ${lmnp.name} » (saisie manuelle, ${loan.count} échéances)`)
  }
  console.log(done.length ? `✅ Prêts d'exemple sur ${done.join(', ')}.` : 'Aucun bien de démo trouvé : lancer d’abord npm run demo.')
}

async function remove(adminId: string) {
  const loans = await prisma.loan.findMany({
    where: { notes: { contains: MARK }, property: { name: { in: PROPERTIES }, ownerships: { some: { userId: adminId } } } }, select: { id: true },
  })
  const ids = loans.map((l) => l.id)
  const docs = await prisma.document.findMany({ where: { loanId: { in: ids } } })
  await prisma.document.deleteMany({ where: { id: { in: docs.map((x) => x.id) } } })
  await Promise.all(docs.map((x) => removeFile(x.filePath)))
  await prisma.loan.deleteMany({ where: { id: { in: ids } } })
  console.log(`🗑️  ${ids.length} prêts d'exemple et ${docs.length} tableaux supprimés.`)
}

async function main() {
  const admin = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' } })
  if (process.argv.includes('--supprimer')) return remove(admin.id)
  const exists = await prisma.loan.count({ where: { notes: { contains: MARK }, property: { name: { in: PROPERTIES }, ownerships: { some: { userId: admin.id } } } } })
  if (exists) {
    console.log('Les prêts d’exemple existent déjà : rien à faire (--supprimer pour les retirer, puis relancer).')
    return
  }
  await create(admin.id)
}

main().catch((e) => { console.error(e); process.exitCode = 1 }).finally(() => prisma.$disconnect())
