import { AppError } from '../middlewares/errorHandler'
import { householdsRepository } from '../repositories/households'

type Link = NonNullable<Awaited<ReturnType<typeof householdsRepository.findFor>>>
type Person = Link['first']

export type Household = {
  /** Déclarant 1 : son choix micro / réel vaut pour le foyer. */
  firstId: string
  /** Membres du foyer, déclarant 1 d'abord (un seul sans lien accepté). */
  memberIds: string[]
}

const name = (p: Person) => `${p.firstName} ${p.lastName}`.trim()

/** Foyer fiscal d'un compte : seul, ou avec l'autre déclarant une fois l'invitation acceptée. */
export async function householdOf(userId: string): Promise<Household> {
  const link = await householdsRepository.findFor(userId)
  if (!link?.acceptedAt) return { firstId: userId, memberIds: [userId] }
  return { firstId: link.firstId, memberIds: [link.firstId, link.secondId] }
}

function present(link: Link | null, userId: string) {
  if (!link) return { status: 'NONE' as const }
  const me = link.firstId === userId ? 1 : 2
  const other = me === 1 ? link.second : link.first
  const status = link.acceptedAt ? 'LINKED' : me === 1 ? 'INVITED' : 'TO_ACCEPT'
  return { status, id: link.id, declarant: me, partner: { id: other.id, name: name(other), email: other.email }, acceptedAt: link.acceptedAt }
}

export const householdsService = {
  async get(userId: string) {
    return present(await householdsRepository.findFor(userId), userId)
  },

  /** Invite le compte de l'autre déclarant (par son e-mail de connexion) ; celui qui invite est déclarant 1. */
  async invite(userId: string, email: string) {
    if (await householdsRepository.findFor(userId)) throw new AppError(409, 'Votre compte est déjà relié à un foyer (ou une invitation est en cours)')
    const other = await householdsRepository.findUserByEmail(email.trim().toLowerCase())
    // Même réponse pour un e-mail inconnu : on ne révèle pas quels comptes existent
    if (!other || other.id === userId) throw new AppError(404, 'Aucun autre compte avec cet e-mail')
    if (await householdsRepository.findFor(other.id)) throw new AppError(409, 'Ce compte est déjà relié à un foyer')
    return present(await householdsRepository.create(userId, other.id), userId)
  },

  async accept(userId: string) {
    const link = await householdsRepository.findFor(userId)
    if (!link || link.secondId !== userId || link.acceptedAt) throw new AppError(404, 'Aucune invitation à accepter')
    return present(await householdsRepository.accept(link.id), userId)
  },

  /** Refuser, annuler l'invitation ou quitter le foyer : chacun retrouve ses propres choix de régime. */
  async leave(userId: string) {
    const link = await householdsRepository.findFor(userId)
    if (!link) throw new AppError(404, 'Aucun foyer relié')
    await householdsRepository.delete(link.id)
    return present(null, userId)
  },
}
