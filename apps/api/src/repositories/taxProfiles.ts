import { TaxRegime } from '@prisma/client'
import { prisma } from '../lib/prisma'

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
  /** Natures fiscales des biens que l'utilisateur détient (pour les avertissements). */
  async natures(userId: string) {
    const rows = await prisma.property.findMany({ where: { ownerships: { some: { userId } } }, select: { fiscalRegime: true }, distinct: ['fiscalRegime'] })
    return rows.map((r) => r.fiscalRegime)
  },
}
