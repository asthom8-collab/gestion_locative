import { FiscalRegime, PropertyType, InterventionDoneBy, InterventionNature, InterventionPayer, InterventionStatus, TaxRegime } from '@prisma/client'

/**
 * Traitement fiscal d'une intervention, selon la nature du bien, le régime du foyer (micro / réel) et la nature des travaux.
 * - Location nue et Pinel au réel (revenus fonciers) : entretien, réparation et amélioration déductibles ;
 *   construction, reconstruction et agrandissement non déductibles (CGI art. 31, BOI-RFPI-BASE-20-30).
 *   Local commercial ou professionnel : l'amélioration n'est pas déductible (CGI art. 31 I-1° b bis), sauf travaux
 *   contre l'amiante ou pour l'accueil des personnes handicapées (exception non gérée : à corriger à la main).
 * - Meublé (LMNP) au réel : entretien et réparation en charges ; amélioration et construction immobilisées puis amorties.
 * - Micro-foncier et micro-BIC : abattement forfaitaire, aucune dépense déduite. Le Pinel impose le réel (lib/taxRegime.ts).
 * - Travaux faits soi-même : seuls les matériaux comptent, sur facture ; la main-d'œuvre du propriétaire jamais
 *   (BOI-RFPI-BASE-20-30-30). Le coût saisi est alors celui des matériaux.
 * - Prévue, ou payée par le locataire ou l'assurance : rien à déclarer pour le propriétaire.
 * La page « Règles fiscales des travaux » du front (pages/TaxRules.tsx) reprend ces règles : la tenir à jour.
 */
export type TaxCode = 'DEDUCTIBLE' | 'NOT_DEDUCTIBLE' | 'DEPRECIABLE' | 'NONE'
export type TaxTreatment = { code: TaxCode; label: string; amount: number }

type Input = {
  status: InterventionStatus
  paidBy: InterventionPayer
  doneBy: InterventionDoneBy
  fiscalNature: InterventionNature
  cost: number
}

export const noTax = (label: string): TaxTreatment => ({ code: 'NONE', label, amount: 0 })
export const MICRO_LABEL: Record<'LMNP' | 'LAND', string> = {
  LMNP: 'Micro-BIC : abattement forfaitaire, pas de déduction',
  LAND: 'Micro-foncier : abattement forfaitaire, pas de déduction',
}

export function taxTreatment(i: Input, nature: FiscalRegime, regime: TaxRegime, propertyType?: PropertyType): TaxTreatment {
  if (i.status === 'PLANNED') return noTax('Prévue : comptera une fois faite')
  if (i.paidBy === 'TENANT') return noTax('Payée par le locataire : rien à déclarer')
  if (i.paidBy === 'INSURANCE') return noTax('Prise en charge par l’assurance : rien à déclarer')
  const materials = i.doneBy === 'OWNER' ? ' (matériaux sur facture, sans votre main-d’œuvre)' : ''
  if (regime === 'MICRO') return noTax(MICRO_LABEL[nature === 'LMNP' ? 'LMNP' : 'LAND'])
  if (nature === 'LMNP') {
    if (i.fiscalNature === 'MAINTENANCE') return { code: 'DEDUCTIBLE', label: `Charge déductible${materials}`, amount: i.cost }
    return { code: 'DEPRECIABLE', label: `À immobiliser et amortir${materials}`, amount: i.cost }
  }
  if (i.fiscalNature === 'CONSTRUCTION') return { code: 'NOT_DEDUCTIBLE', label: 'Non déductible (construction, agrandissement)', amount: 0 }
  if (i.fiscalNature === 'IMPROVEMENT' && propertyType === 'COMMERCIAL') {
    return { code: 'NOT_DEDUCTIBLE', label: 'Non déductible (amélioration d’un local commercial)', amount: 0 }
  }
  return { code: 'DEDUCTIBLE', label: `Déductible des revenus fonciers${materials}`, amount: i.cost }
}
