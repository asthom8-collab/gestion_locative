import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'

const owned = (userId: string): Prisma.LoanWhereInput => ({ property: { ownerships: { some: { userId } } } })

const include = {
  property: {
    select: {
      id: true, name: true, fiscalRegime: true,
      ownerships: { select: { userId: true, share: true, startDate: true, endDate: true } },
    },
  },
  installments: { orderBy: { rank: 'asc' } },
  documents: { select: { id: true, label: true, category: true, mimeType: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.LoanInclude

export type LoanWithLinks = Prisma.LoanGetPayload<{ include: typeof include }>
export type LoanData = Omit<Prisma.LoanUncheckedCreateInput, 'id' | 'createdAt' | 'updatedAt' | 'installments' | 'documents'>
export type InstallmentData = Omit<Prisma.LoanInstallmentCreateManyInput, 'id' | 'loanId'>

export const loansRepository = {
  findMany(userId: string, propertyId?: string) {
    return prisma.loan.findMany({ where: { ...owned(userId), propertyId }, include, orderBy: [{ property: { name: 'asc' } }, { createdAt: 'asc' }] })
  },
  findById(id: string, userId: string) {
    return prisma.loan.findFirst({ where: { id, ...owned(userId) }, include })
  },
  findByReference(propertyId: string, reference: string) {
    return prisma.loan.findFirst({ where: { propertyId, reference }, select: { id: true, label: true } })
  },
  propertyExists(id: string, userId: string) {
    return prisma.property.count({ where: { id, ownerships: { some: { userId } } } }).then((n) => n > 0)
  },
  /** Le prêt et ses échéances, en une transaction. */
  create(data: LoanData, installments: InstallmentData[]) {
    return prisma.$transaction(async (tx) => {
      const loan = await tx.loan.create({ data })
      await tx.loanInstallment.createMany({ data: installments.map((i) => ({ ...i, loanId: loan.id })) })
      return tx.loan.findUniqueOrThrow({ where: { id: loan.id }, include })
    })
  },
  /** Nouveau tableau pour un prêt existant (révision du taux, remboursement anticipé) : les échéances sont remplacées. */
  replace(id: string, data: Partial<LoanData>, installments: InstallmentData[]) {
    return prisma.$transaction(async (tx) => {
      await tx.loan.update({ where: { id }, data })
      await tx.loanInstallment.deleteMany({ where: { loanId: id } })
      await tx.loanInstallment.createMany({ data: installments.map((i) => ({ ...i, loanId: id })) })
      return tx.loan.findUniqueOrThrow({ where: { id }, include })
    })
  },
  update(id: string, data: Partial<LoanData>) { return prisma.loan.update({ where: { id }, data, include }) },
  delete(id: string) { return prisma.loan.delete({ where: { id } }) },
}
