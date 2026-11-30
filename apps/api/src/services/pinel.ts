import { prisma } from '../lib/prisma'
import { AppError } from '../middlewares/errorHandler'
import { ownsAt } from '../lib/ownership'
import { PINEL_END, PINEL_START, pinelBase, pinelRates, pinelStartYear, pinelTotalYears, pinelYear } from '../lib/pinel'
import { propertiesService } from './properties'
import { householdOf } from './households'

export type PinelData = {
  acquisitionDate: Date
  completionDate: Date | null
  costPrice: number
  initialYears: 6 | 9
  extensions: number
  pinelPlus: boolean
}

/** Investissements Pinel des biens du foyer : saisie, et échéancier de la réduction à hauteur de la part du foyer. */
export const pinelService = {
  async list(userId: string) {
    const { memberIds } = await householdOf(userId)
    const rows = await prisma.property.findMany({
      where: { ownerships: { some: { userId: { in: memberIds } } }, OR: [{ fiscalRegime: 'PINEL' }, { pinel: { isNot: null } }] },
      include: { pinel: true, ownerships: true },
      orderBy: { name: 'asc' },
    })
    return rows.map((p) => {
      const inv = p.pinel
      const share = inv ? p.ownerships.filter((o) => memberIds.includes(o.userId) && ownsAt(o, inv.acquisitionDate)).reduce((s, o) => s + o.share, 0) : 0
      const start = inv && pinelStartYear(inv)
      const schedule = inv && start !== null
        ? Array.from({ length: pinelTotalYears(inv) }, (_, i) => start + i).map((year) => {
          const y = pinelYear(inv, p.surface, share, year)!
          return { year, phaseLabel: y.phaseLabel, rate: y.rate, reduction: y.reduction }
        })
        : []
      return {
        property: { id: p.id, name: p.name, surface: p.surface, nature: p.fiscalRegime },
        investment: inv,
        share,
        base: inv ? pinelBase(inv.costPrice, p.surface, share) : null,
        rates: inv ? pinelRates(inv.acquisitionDate.getUTCFullYear(), inv.initialYears, inv.pinelPlus) : null,
        startYear: start ?? null,
        schedule,
        total: schedule.reduce((s, y) => s + y.reduction, 0),
      }
    })
  },

  async set(userId: string, propertyId: string, data: PinelData) {
    await propertiesService.getById(propertyId, userId)
    if (data.acquisitionDate < PINEL_START || data.acquisitionDate > PINEL_END) {
      throw new AppError(400, 'Le Pinel concerne les acquisitions du 1er septembre 2014 au 31 décembre 2024')
    }
    if (data.extensions > (data.initialYears === 6 ? 2 : 1)) {
      throw new AppError(400, data.initialYears === 6 ? 'Deux prorogations au plus après un engagement de 6 ans' : 'Une prorogation au plus après un engagement de 9 ans')
    }
    return prisma.pinelInvestment.upsert({ where: { propertyId }, create: { propertyId, ...data }, update: data })
  },

  async remove(userId: string, propertyId: string) {
    await propertiesService.getById(propertyId, userId)
    await prisma.pinelInvestment.deleteMany({ where: { propertyId } })
  },
}
