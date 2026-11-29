import { FiscalRegime, TaxRegime } from '@prisma/client'

/** Choix du foyer pour une année : micro ou réel, en revenus fonciers et en meublé. */
export type RegimeChoice = { landRegime: TaxRegime; furnishedRegime: TaxRegime; fromYear: number | null }

/** Sans choix saisi : réel en revenus fonciers (comme avant ce choix), micro-BIC en meublé (régime de droit commun). */
export const DEFAULT_CHOICE: RegimeChoice = { landRegime: 'REAL', furnishedRegime: 'MICRO', fromYear: null }

type Profile = { year: number; landRegime: TaxRegime; furnishedRegime: TaxRegime }

/** Le choix d'une année vaut pour les suivantes, jusqu'au choix suivant. */
export function choiceFor(profiles: Profile[], year: number): RegimeChoice {
  const p = profiles.filter((x) => x.year <= year).sort((a, b) => b.year - a.year)[0]
  return p ? { landRegime: p.landRegime, furnishedRegime: p.furnishedRegime, fromYear: p.year } : DEFAULT_CHOICE
}

/** Régime applicable à un bien : le Pinel impose le réel, quel que soit le choix du foyer. */
export function regimeFor(nature: FiscalRegime, choice: RegimeChoice): TaxRegime {
  if (nature === 'PINEL') return 'REAL'
  return nature === 'LMNP' ? choice.furnishedRegime : choice.landRegime
}
