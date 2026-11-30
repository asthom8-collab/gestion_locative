import { euros } from './period'

/**
 * Réduction d'impôt Pinel (CGI art. 199 novovicies), en métropole.
 * Sources : service-public.gouv.fr F31151 (vérifié le 11/03/2026) pour les taux et plafonds ;
 * formulaire 2042-RICI de 2026 (revenus 2025) pour les cases. Voir la page « Règles fiscales ».
 *
 * - Base : prix de revient, dans la limite de 5 500 €/m² de surface habitable et de 300 000 € par contribuable et
 *   par an, ici à hauteur de la quote-part du foyer.
 * - Taux : selon l'année d'acquisition et la durée de l'engagement ; réduits en 2023 et 2024 hors Pinel +.
 * - Étalement : 1/6 ou 1/9 de la réduction par an pendant l'engagement initial, 1/3 par an pendant une prorogation
 *   triennale ; à partir de l'année d'achèvement (VEFA) ou d'acquisition si elle est postérieure.
 * - Déclaration : la 1re année d'une période, le montant de l'investissement (l'administration calcule la réduction) ;
 *   les années suivantes, la fraction de réduction à reporter.
 */

export const PINEL_SQM_CAP = 5500
export const PINEL_YEARLY_CAP = 300_000
export const PINEL_START = new Date(Date.UTC(2014, 8, 1))
export const PINEL_END = new Date(Date.UTC(2024, 11, 31))

/** Taux (en %) de l'engagement initial puis de chaque prorogation triennale. */
export function pinelRates(acquisitionYear: number, initialYears: number, pinelPlus: boolean): number[] {
  const six = acquisitionYear <= 2022 || pinelPlus ? [12, 6, 3] : acquisitionYear === 2023 ? [10.5, 4.5, 2.5] : [9, 3, 2]
  const nine = acquisitionYear <= 2022 || pinelPlus ? [18, 3] : acquisitionYear === 2023 ? [15, 2.5] : [12, 2]
  return initialYears === 6 ? six : nine
}

export type PinelInvestmentInput = {
  acquisitionDate: Date
  completionDate: Date | null
  costPrice: number
  initialYears: number
  extensions: number
  pinelPlus: boolean
}

export type PinelYear = {
  /** 0 : engagement initial ; 1, 2 : prorogations. */
  phase: number
  phaseLabel: string
  /** Rang de l'année dans la période (1 = 1re année : on déclare le montant de l'investissement). */
  rank: number
  years: number
  rate: number
  base: number
  /** Réduction de l'année (fraction). */
  reduction: number
  /** Montant à porter dans la case : investissement la 1re année, fraction ensuite. */
  boxAmount: number
  box: string | null
  boxLabel: string
  startYear: number
  endYear: number
  notes: string[]
}

/** Année où la réduction commence : achèvement, ou acquisition si postérieure. null tant que non achevé. */
export function pinelStartYear(inv: Pick<PinelInvestmentInput, 'acquisitionDate' | 'completionDate'>) {
  if (!inv.completionDate) return null
  return Math.max(inv.acquisitionDate.getUTCFullYear(), inv.completionDate.getUTCFullYear())
}

/** Durée totale couverte (engagement initial et prorogations retenues). */
export const pinelTotalYears = (inv: Pick<PinelInvestmentInput, 'initialYears' | 'extensions'>) => inv.initialYears + 3 * inv.extensions

/** Base de la réduction pour le foyer : prix de revient plafonné, à hauteur de la part, puis plafond annuel. */
export function pinelBase(costPrice: number, surface: number, share: number) {
  const capped = Math.min(costPrice, PINEL_SQM_CAP * surface)
  return Math.round(Math.min(capped * share, PINEL_YEARLY_CAP))
}

/**
 * Cases de la 2042-RICI, connues pour les revenus 2025 seulement (déclaration de 2026) : elles changent chaque année.
 * Engagement initial : 1re année selon l'année d'acquisition, reports selon l'année de début de la réduction.
 */
function box2025(phase: number, rank: number, initialYears: number, acquisitionYear: number, startYear: number, pinelPlus: boolean): string | null {
  if (phase > 0) return null
  const i = initialYears === 6 ? 0 : 1
  if (rank === 1) {
    if (startYear !== 2025) return null
    if (pinelPlus && acquisitionYear === 2024) return ['7VW', '7VX'][i]
    if (pinelPlus && acquisitionYear === 2023) return ['7VD', '7VE'][i]
    return ({ 2022: ['7QM', '7QN'], 2023: ['7QR', '7QS'], 2024: ['7SD', '7SE'] } as Record<number, string[]>)[acquisitionYear]?.[i] ?? null
  }
  const reports: Record<number, Record<number, string>> = {
    6: { 2020: '7JN', 2021: '7JV', 2022: '7JI', 2023: '7IA', 2024: '7KN' },
    9: { 2017: '7RB', 2018: '7RF', 2019: '7KM', 2020: '7JO', 2021: '7JW', 2022: '7JJ', 2023: '7IB', 2024: '7KO' },
  }
  return reports[initialYears]?.[startYear] ?? null
}

/** Réduction Pinel d'une année de revenus ; null hors de la période couverte. */
export function pinelYear(inv: PinelInvestmentInput, surface: number, share: number, year: number): PinelYear | null {
  const start = pinelStartYear(inv)
  if (start === null || year < start) return null
  const acquisitionYear = inv.acquisitionDate.getUTCFullYear()
  const rates = pinelRates(acquisitionYear, inv.initialYears, inv.pinelPlus)
  // Périodes successives : engagement initial, puis prorogations de 3 ans
  const periods = [{ years: inv.initialYears, rate: rates[0] }, ...rates.slice(1, 1 + inv.extensions).map((rate) => ({ years: 3, rate }))]
  let from = start
  for (const [phase, p] of periods.entries()) {
    const to = from + p.years - 1
    if (year <= to) {
      const rank = year - from + 1
      const base = pinelBase(inv.costPrice, surface, share)
      const reduction = Math.round((base * p.rate) / 100 / p.years)
      const box = year === 2025 ? box2025(phase, rank, inv.initialYears, acquisitionYear, from, inv.pinelPlus) : null
      const phaseLabel = phase === 0 ? `engagement initial de ${inv.initialYears} ans` : `${phase === 1 ? '1re' : '2e'} prorogation triennale`
      const notes: string[] = []
      if (inv.costPrice > PINEL_SQM_CAP * surface) notes.push(`Prix de revient plafonné à ${euros(PINEL_SQM_CAP)}/m² (${euros(Math.round(PINEL_SQM_CAP * surface))} pour ${surface} m²).`)
      if (Math.min(inv.costPrice, PINEL_SQM_CAP * surface) * share > PINEL_YEARLY_CAP) notes.push(`Base plafonnée à ${euros(PINEL_YEARLY_CAP)} par contribuable et par an.`)
      return {
        phase, phaseLabel, rank, years: p.years, rate: p.rate, base, reduction,
        boxAmount: rank === 1 ? base : reduction,
        box,
        boxLabel: rank === 1
          ? `Pinel${inv.pinelPlus ? ' +' : ''}, ${phaseLabel}, 1re année : montant de l’investissement (acquis en ${acquisitionYear}${phase === 0 ? `, achevé en ${start}` : ''})`
          : `Pinel${inv.pinelPlus ? ' +' : ''}, ${phaseLabel} : report de 1/${p.years} de la réduction (début en ${from})`,
        startYear: from, endYear: to, notes,
      }
    }
    from = to + 1
  }
  return null
}
