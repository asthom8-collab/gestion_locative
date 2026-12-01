import { prisma } from '../lib/prisma'
import { AppError } from '../middlewares/errorHandler'
import { taxParameters } from '../lib/taxParameters'
import { choiceFor } from '../lib/taxRegime'
import { PropertyInput, taxReturn } from '../lib/taxReturn'
import { taxReturnPdf } from '../lib/taxReturnPdf'
import { taxProfilesRepository } from '../repositories/taxProfiles'
import { householdOf } from './households'
import { computeLmnp } from './lmnp'

const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim()
const mm = (m: number, y: number) => `${String(m).padStart(2, '0')}/${y}`

/** Biens détenus par tous les comptes de chaque groupe (un membre au moins de chaque), avec ce qui compte pour l'année. */
async function loadProperties(groups: string[][], year: number): Promise<PropertyInput[]> {
  const from = new Date(Date.UTC(year - 1, 0, 1))
  const start = new Date(Date.UTC(year, 0, 1))
  const end = new Date(Date.UTC(year + 1, 0, 1))
  const rows = await prisma.property.findMany({
    where: { AND: groups.map((ids) => ({ ownerships: { some: { userId: { in: ids } } } })) },
    orderBy: { name: 'asc' },
    include: {
      ownerships: { select: { userId: true, share: true, startDate: true, endDate: true } },
      leases: {
        select: {
          startDate: true, endDate: true,
          rentPayments: { where: { paymentDate: { gte: start, lt: end }, receivedAmount: { not: null } }, orderBy: { paymentDate: 'asc' } },
        },
      },
      // Charges de copropriété de l'année précédente : ligne 230
      expenses: { where: { date: { gte: from, lt: end } }, orderBy: { date: 'asc' } },
      interventions: { where: { date: { gte: start, lt: end } }, orderBy: { date: 'asc' } },
      pinel: true,
      loans: { select: { label: true, installments: { where: { date: { gte: start, lt: end } }, orderBy: { rank: 'asc' } } } },
    },
  })
  // Meublés : comptes au réel (amortissements, reports) calculés sur le bien entier
  const lmnp = new Map(await Promise.all(rows.filter((p) => p.fiscalRegime === 'LMNP').map(async (p) => [p.id, await computeLmnp(p.id, year)] as const)))
  return rows.map((p) => ({
    lmnp: lmnp.get(p.id) ?? null,
    id: p.id, name: p.name, address: p.address, zipCode: p.zipCode, city: p.city, type: p.type, nature: p.fiscalRegime,
    ownerships: p.ownerships,
    rented: p.leases.some((l) => l.startDate < end && (!l.endDate || l.endDate >= start)),
    payments: p.leases.flatMap((l) => l.rentPayments).map((x) => ({
      paymentDate: x.paymentDate!, receivedAmount: x.receivedAmount!, rentAmount: x.rentAmount, expectedAmount: x.expectedAmount,
      label: `Loyer de ${mm(x.periodMonth, x.periodYear)}`,
    })),
    expenses: p.expenses.map((e) => ({ category: e.category, date: e.date, amount: e.amount, nonDeductibleAmount: e.nonDeductibleAmount, label: e.label })),
    interventions: p.interventions,
    surface: p.surface,
    pinel: p.pinel,
    firstLeaseStart: p.leases.reduce<Date | null>((min, l) => (!min || l.startDate < min ? l.startDate : min), null),
    installments: p.loans.flatMap((l) => l.installments.map((i) => ({ date: i.date, interest: i.interest, insurance: i.insurance, loan: l.label }))),
  }))
}

/** Copropriétaires des biens du foyer qui n'en font pas partie : on peut leur préparer leurs chiffres sur ces biens. */
async function coOwners(memberIds: string[]) {
  const users = await prisma.user.findMany({
    where: { id: { notIn: memberIds }, ownerships: { some: { property: { ownerships: { some: { userId: { in: memberIds } } } } } } },
    select: { id: true, firstName: true, lastName: true },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
  })
  return users.map((u) => ({ id: u.id, name: fullName(u) }))
}

export const taxReturnService = {
  /** Le foyer (déclarants) et les copropriétaires pour qui préparer un récapitulatif. */
  async people(userId: string) {
    const household = await householdOf(userId)
    const users = await prisma.user.findMany({ where: { id: { in: household.memberIds } }, select: { id: true, firstName: true, lastName: true } })
    const members = household.memberIds.map((id, i) => ({ id, name: fullName(users.find((u) => u.id === id)!), declarant: i + 1 }))
    return { household: members, coOwners: await coOwners(household.memberIds) }
  },

  /**
   * Déclaration d'une année : pour le foyer de l'utilisateur, ou (forUserId) pour un copropriétaire d'un autre foyer,
   * limitée aux biens partagés et sans régime (son choix micro / réel n'est pas connu ici).
   */
  async get(userId: string, year: number, forUserId?: string) {
    const household = await householdOf(userId)
    const params = taxParameters(year)
    if (forUserId && !household.memberIds.includes(forUserId)) {
      const other = (await coOwners(household.memberIds)).find((u) => u.id === forUserId)
      if (!other) throw new AppError(404, 'Copropriétaire introuvable')
      const properties = await loadProperties([household.memberIds, [forUserId]], year)
      return { scope: 'CO_OWNER' as const, members: [{ ...other, declarant: 1 }], parameters: params,
        ...taxReturn({ year, params, choice: null, members: [other], properties }) }
    }
    const [{ household: members }, profiles, properties] = await Promise.all([
      this.people(userId), taxProfilesRepository.findByUser(household.firstId), loadProperties([household.memberIds], year),
    ])
    const choice = choiceFor(profiles, year)
    return { scope: 'HOUSEHOLD' as const, members, parameters: params, choice, ...taxReturn({ year, params, choice, members, properties }) }
  },

  async pdf(userId: string, year: number, forUserId?: string) {
    return taxReturnPdf(await this.get(userId, year, forUserId))
  },
}

export type TaxReturnView = Awaited<ReturnType<typeof taxReturnService.get>>
