import { TaxRegime } from '@prisma/client'
import { AppError } from '../middlewares/errorHandler'
import { DEFAULT_CHOICE } from '../lib/taxRegime'
import { KNOWN_TAX_YEARS, taxParameters } from '../lib/taxParameters'
import { taxProfilesRepository } from '../repositories/taxProfiles'
import { householdOf } from './households'

export const taxProfilesService = {
  /** Choix micro / réel du foyer par année (ceux du déclarant 1 pour un foyer de deux comptes), défauts et avertissements. */
  async get(userId: string) {
    const household = await householdOf(userId)
    const [profiles, natures] = await Promise.all([taxProfilesRepository.findByUser(household.firstId), taxProfilesRepository.natures(household.memberIds)])
    const warnings: string[] = []
    const microLand = profiles.filter((p) => p.landRegime === 'MICRO').map((p) => p.year)
    if (natures.includes('PINEL') && microLand.length) {
      warnings.push(`Micro-foncier choisi (à partir de ${microLand.join(', ')}) alors que vous avez un bien Pinel : le Pinel impose le réel pour tous les revenus fonciers du foyer.`)
    }
    return { profiles, defaults: DEFAULT_CHOICE, warnings }
  },

  async set(userId: string, year: number, data: { landRegime: TaxRegime; furnishedRegime: TaxRegime }) {
    await taxProfilesRepository.upsert((await householdOf(userId)).firstId, year, data)
    return this.get(userId)
  },

  async remove(userId: string, year: number) {
    const { count } = await taxProfilesRepository.delete((await householdOf(userId)).firstId, year)
    if (!count) throw new AppError(404, 'Aucun choix pour cette année')
    return this.get(userId)
  },

  /** Seuils et taux des années relues, et de l'année en cours (à confirmer si pas encore relue). */
  parameters(now = new Date()) {
    const years = [...new Set([...KNOWN_TAX_YEARS, now.getUTCFullYear()])].sort((a, b) => b - a)
    return years.map(taxParameters)
  },
}
