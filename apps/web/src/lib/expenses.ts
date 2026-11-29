import type { DocumentCategory, ExpenseCategory } from '../types'

/** Catégories de dépenses : libellé, aide, et ce qu'on met dans la part non déductible. */
export const EXPENSE_CATEGORIES: Record<ExpenseCategory, { label: string; hint: string; nonDeductible?: string; doc: DocumentCategory }> = {
  PROPERTY_TAX: {
    label: 'Taxe foncière', doc: 'PROPERTY_TAX',
    hint: 'Montant de l’avis payé dans l’année.',
    nonDeductible: 'Taxe d’enlèvement des ordures ménagères (TEOM) : elle figure sur l’avis et n’est pas déductible.',
  },
  INSURANCE: { label: 'Assurance du bien', doc: 'INSURANCE', hint: 'Propriétaire non occupant (PNO), loyers impayés.' },
  MANAGEMENT_FEES: { label: 'Frais de gestion', doc: 'INVOICE', hint: 'Agence, gestion locative, comptable, frais de procédure.' },
  CONDO_FEES: {
    label: 'Charges de copropriété', doc: 'INVOICE',
    hint: 'Provisions et appels payés au syndic dans l’année.',
    nonDeductible: 'Part non déductible ou récupérable sur le locataire, d’après l’arrêté des comptes du syndic : la provision se déduit en entier, cette part est réintégrée l’année suivante (2044, ligne 230).',
  },
  BORROWER_INSURANCE: { label: 'Assurance emprunteur', doc: 'INSURANCE', hint: 'Contrat à part du prêt : montant de l’attestation annuelle de l’assureur.' },
  OTHER: { label: 'Autre', doc: 'OTHER', hint: 'Autre dépense déductible du bien.', nonDeductible: 'Part non déductible, s’il y en a une.' },
}
