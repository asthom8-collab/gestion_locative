import { prisma } from '../lib/prisma'

const person = { select: { id: true, firstName: true, lastName: true, email: true } } as const
const include = { first: person, second: person } as const

export const householdsRepository = {
  /** Lien du compte, accepté ou en attente, qu'il soit déclarant 1 ou 2. */
  findFor(userId: string) {
    return prisma.householdLink.findFirst({ where: { OR: [{ firstId: userId }, { secondId: userId }] }, include })
  },
  findUserByEmail(email: string) {
    return prisma.user.findUnique({ where: { email }, select: { id: true } })
  },
  create(firstId: string, secondId: string) {
    return prisma.householdLink.create({ data: { firstId, secondId }, include })
  },
  accept(id: string) {
    return prisma.householdLink.update({ where: { id }, data: { acceptedAt: new Date() }, include })
  },
  delete(id: string) {
    return prisma.householdLink.delete({ where: { id } })
  },
}
