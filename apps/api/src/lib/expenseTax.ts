import { ExpenseCategory, FiscalRegime, TaxRegime } from '@prisma/client'
import { MICRO_LABEL, TaxTreatment, noTax } from './interventionTax'
import { round2 } from './period'

/**
 * Traitement fiscal d'une dépense du propriétaire (hors travaux), l'année de son paiement.
 * - Micro-foncier, micro-BIC : rien à déduire (abattement forfaitaire).
 * - Réel (revenus fonciers ou meublé) : déductible, sauf la part non déductible saisie (TEOM de la taxe foncière,
 *   charges récupérables comprises dans les provisions de copropriété, régularisées l'année suivante).
 * Toutes les catégories sont déductibles au réel : taxe foncière, assurances (PNO, loyers impayés, emprunteur), frais de
 * gestion et de procédure, charges de copropriété. « Autre » : à n'utiliser que pour une dépense déductible.
 */
export function expenseTax(
  e: { amount: number; nonDeductibleAmount: number; category: ExpenseCategory },
  nature: FiscalRegime,
  regime: TaxRegime,
): TaxTreatment {
  if (regime === 'MICRO') return noTax(MICRO_LABEL[nature === 'LMNP' ? 'LMNP' : 'LAND'])
  const amount = round2(Math.max(0, e.amount - e.nonDeductibleAmount))
  if (amount === 0) return { code: 'NOT_DEDUCTIBLE', label: 'Non déductible', amount: 0 }
  const where = nature === 'LMNP' ? 'Charge déductible' : 'Déductible des revenus fonciers'
  return { code: 'DEDUCTIBLE', label: e.nonDeductibleAmount > 0 ? `${where} (hors part non déductible)` : where, amount }
}
