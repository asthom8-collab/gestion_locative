import { ExpenseCategory, FiscalRegime, TaxRegime } from '@prisma/client'
import { MICRO_LABEL, TaxTreatment, noTax } from './interventionTax'
import { round2 } from './period'

/**
 * Traitement fiscal d'une dépense du propriétaire (hors travaux), l'année de son paiement.
 * - Micro-foncier, micro-BIC : rien à déduire (abattement forfaitaire).
 * - Réel (revenus fonciers ou meublé) : déductible, sauf la part non déductible saisie (TEOM de la taxe foncière,
 *   charges récupérables comprises dans les provisions de copropriété).
 * - Provisions de copropriété en revenus fonciers : déduites en entier l'année du paiement (2044, ligne 229), la part
 *   non déductible étant réintégrée l'année suivante (ligne 230, voir lib/taxReturn.ts).
 * - Meublé au réel (BIC) : déductible en entier, part « non déductible » comprise, car les charges refacturées au
 *   locataire sont comptées dans les recettes (voir lib/lmnp.ts).
 * Toutes les catégories sont déductibles au réel : taxe foncière, assurances (PNO, loyers impayés, emprunteur), frais de
 * gestion et de procédure, charges de copropriété. « Autre » : à n'utiliser que pour une dépense déductible.
 */
export function expenseTax(
  e: { amount: number; nonDeductibleAmount: number; category: ExpenseCategory },
  nature: FiscalRegime,
  regime: TaxRegime,
): TaxTreatment {
  if (regime === 'MICRO') return noTax(MICRO_LABEL[nature === 'LMNP' ? 'LMNP' : 'LAND'])
  // Revenus fonciers : les provisions de copropriété se déduisent en entier l'année du paiement (2044, ligne 229) ;
  // la part non déductible est réintégrée l'année suivante (ligne 230), après l'arrêté des comptes
  if (e.category === 'CONDO_FEES' && nature !== 'LMNP') {
    return { code: 'DEDUCTIBLE', amount: round2(e.amount),
      label: e.nonDeductibleAmount > 0 ? 'Déductible en entier (ligne 229) ; part non déductible réintégrée l’an prochain (ligne 230)' : 'Déductible des revenus fonciers (ligne 229)' }
  }
  if (nature === 'LMNP') {
    return { code: 'DEDUCTIBLE', amount: round2(e.amount),
      label: e.nonDeductibleAmount > 0 ? 'Charge déductible en entier (la part refacturée au locataire est dans les recettes)' : 'Charge déductible' }
  }
  const amount = round2(Math.max(0, e.amount - e.nonDeductibleAmount))
  if (amount === 0) return { code: 'NOT_DEDUCTIBLE', label: 'Non déductible', amount: 0 }
  return { code: 'DEDUCTIBLE', label: e.nonDeductibleAmount > 0 ? 'Déductible des revenus fonciers (hors part non déductible)' : 'Déductible des revenus fonciers', amount }
}
