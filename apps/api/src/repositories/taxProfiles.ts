import { TaxRegime } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { householdOf } from '../services/households'

const select = { year: true, landRegime: true, furnishedRegime: true } as const

export const taxProfilesRepository = {
  findByUser(userId: string) {
    return prisma.taxProfile.findMany({ where: { userId }, select, orderBy: { year: 'asc' } })
  },
  upsert(userId: string, year: number, data: { landRegime: TaxRegime; furnishedRegime: TaxRegime }) {
    return prisma.taxProfile.upsert({ where: { userId_year: { userId, year } }, create: { userId, year, ...data }, update: data, select })
  },
  delete(userId: string, year: number) {
    return prisma.taxProfile.deleteMany({ where: { userId, year } })
  },
  /** Choix du foyer de l'utilisateur : ceux du déclarant 1 quand deux comptes forment un foyer. */
  async forHousehold(userId: string) {
    return this.findByUser((await householdOf(userId)).firstId)
  },
  /** Natures fiscales des biens que les membres du foyer détiennent (pour les avertissements). */
  async natures(userIds: string[]) {
    const rows = await prisma.property.findMany({ where: { ownerships: { some: { userId: { in: userIds } } } }, select: { fiscalRegime: true }, distinct: ['fiscalRegime'] })
    return rows.map((r) => r.fiscalRegime)
  },
}
