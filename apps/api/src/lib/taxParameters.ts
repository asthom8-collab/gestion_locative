/**
 * Seuils et taux fiscaux par année de revenus (déclarés l'année suivante). Une année absente reprend la dernière connue,
 * signalée « à confirmer » : à compléter chaque année d'après la notice officielle et la loi de finances.
 * Relu le 2026-11-28 (sources : FAQ LMNP de la DGFiP, mars 2026 ; loi de finances pour 2026 pour le déficit foncier).
 */
export type MicroThreshold = { ceiling: number; allowance: number }

export type TaxParameters = {
  year: number
  /** Micro-foncier : recettes foncières brutes du foyer au plus, abattement forfaitaire. */
  microFoncier: MicroThreshold
  /** Micro-BIC, location meublée de longue durée (meublé « classique »). */
  microBicLongTerm: MicroThreshold
  /** Micro-BIC, meublé de tourisme classé. */
  microBicTourismRated: MicroThreshold
  /** Micro-BIC, meublé de tourisme non classé. */
  microBicTourismUnrated: MicroThreshold
  /** Déficit foncier imputable sur le revenu global (hors intérêts d'emprunt). */
  landDeficitCap: number
  /** Plafond porté à ce montant pour les travaux de rénovation énergétique (passoire E, F, G vers A à D). */
  landDeficitCapEnergy: number | null
  /** Montant forfaitaire déductible par local au titre des frais de gestion (2044, ligne 222). */
  managementFlatFee: number
  confirmed: boolean
}

const KNOWN: Omit<TaxParameters, 'confirmed'>[] = [
  {
    year: 2024,
    microFoncier: { ceiling: 15_000, allowance: 0.3 },
    microBicLongTerm: { ceiling: 77_700, allowance: 0.5 },
    microBicTourismRated: { ceiling: 188_700, allowance: 0.71 },
    microBicTourismUnrated: { ceiling: 77_700, allowance: 0.5 },
    landDeficitCap: 10_700,
    landDeficitCapEnergy: 21_400,
    managementFlatFee: 20,
  },
  {
    // Loi Le Meur (19 novembre 2024) : meublés de tourisme moins favorisés à partir des revenus 2025
    year: 2025,
    microFoncier: { ceiling: 15_000, allowance: 0.3 },
    microBicLongTerm: { ceiling: 77_700, allowance: 0.5 },
    microBicTourismRated: { ceiling: 77_700, allowance: 0.5 },
    microBicTourismUnrated: { ceiling: 15_000, allowance: 0.3 },
    landDeficitCap: 10_700,
    landDeficitCapEnergy: 21_400,
    managementFlatFee: 20,
  },
]

/** Paramètres d'une année de revenus ; au-delà de la dernière année relue, ses valeurs « à confirmer ». */
export function taxParameters(year: number): TaxParameters {
  const known = KNOWN.find((p) => p.year === year)
  if (known) return { ...known, confirmed: true }
  const base = year < KNOWN[0].year ? KNOWN[0] : KNOWN[KNOWN.length - 1]
  return { ...base, year, confirmed: false }
}

export const KNOWN_TAX_YEARS = KNOWN.map((p) => p.year)
