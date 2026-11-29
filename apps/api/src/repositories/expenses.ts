import { ExpenseCategory, Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'

const owned = (userId: string): Prisma.ExpenseWhereInput => ({ property: { ownerships: { some: { userId } } } })

const include = {
  property: { select: { id: true, name: true, type: true, fiscalRegime: true } },
  documents: { select: { id: true, label: true, category: true, mimeType: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.ExpenseInclude

export type ExpenseWithLinks = Prisma.ExpenseGetPayload<{ include: typeof include }>
export type ExpenseFilter = { userId: string; propertyId?: string; year?: number; category?: ExpenseCategory }
export type ExpenseData = Omit<Prisma.ExpenseUncheckedCreateInput, 'id' | 'createdAt' | 'updatedAt'>

export const expensesRepository = {
  findMany({ userId, propertyId, year, category }: ExpenseFilter) {
    const date = year ? { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } : undefined
    return prisma.expense.findMany({
      where: { ...owned(userId), propertyId, category, date },
      include,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    })
  },
  findById(id: string, userId: string) {
    return prisma.expense.findFirst({ where: { id, ...owned(userId) }, include })
  },
  propertyExists(id: string, userId: string) {
    return prisma.property.count({ where: { id, ownerships: { some: { userId } } } }).then((n) => n > 0)
  },
  create(data: ExpenseData) { return prisma.expense.create({ data, include }) },
  update(id: string, data: Partial<ExpenseData>) { return prisma.expense.update({ where: { id }, data, include }) },
  delete(id: string) { return prisma.expense.delete({ where: { id } }) },
  /** Années où les biens de l'utilisateur ont des dépenses (filtre de la page). */
  async years(userId: string) {
    const rows = await prisma.expense.findMany({ where: owned(userId), select: { date: true } })
    return [...new Set(rows.map((r) => r.date.getUTCFullYear()))].sort((a, b) => b - a)
  },
}
