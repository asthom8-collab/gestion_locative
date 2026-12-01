import { ExpenseCategory, InterventionDoneBy, InterventionNature, InterventionPayer, InterventionStatus, LmnpAssetKind } from '@prisma/client'
import { round2 } from './period'
import { taxTreatment } from './interventionTax'

/**
 * Meublé (LMNP) au régime réel : amortissements et résultat d'un bien, pour préparer le dossier du comptable
 * (la liasse 2031 / 2033 se télédéclare en EDI-TDFC) et les cases de la 2042-C-PRO.
 * Sources : CGI art. 39 C (l'amortissement ne peut pas créer ni augmenter un déficit : l'excédent est différé, sans
 * limite de durée) ; CGI art. 156 I 1° ter et FAQ LMNP d'impots.gouv (03/2026) : déficits imputables sur les seuls
 * revenus de location meublée des 10 années suivantes ; formulaire 2042-C-PRO 2026 (5NA / 5OA, 5NY / 5OY, 5GA à 5GJ).
 * Les montants sont ceux du bien entier (comme sur la liasse) ; la part du foyer s'applique dans la déclaration.
 */

/** Grille de répartition proposée (en % du prix, frais compris) et durées d'usage, modifiables composant par composant. */
export const LMNP_GRID: { kind: LmnpAssetKind; label: string; pct: number; years: number }[] = [
  { kind: 'LAND', label: 'Terrain (non amortissable)', pct: 15, years: 0 },
  { kind: 'STRUCTURE', label: 'Gros œuvre', pct: 50, years: 50 },
  { kind: 'ROOF_FACADE', label: 'Façade, toiture, étanchéité', pct: 10, years: 25 },
  { kind: 'INSTALLATIONS', label: 'Installations techniques (électricité, plomberie, chauffage)', pct: 15, years: 20 },
  { kind: 'FITTINGS', label: 'Agencements intérieurs', pct: 10, years: 10 },
]
export const FURNITURE_YEARS = 7
export const WORKS_YEARS = 10
/** Recettes au-delà desquelles le statut de loueur professionnel (LMP) est à examiner (CGI art. 155 IV). */
export const LMP_RECEIPTS = 23_000

export type AssetInput = { id?: string; kind: LmnpAssetKind; label: string; amount: number; startDate: Date; years: number; priorDepreciation: number }
export type Deficit = { year: number; amount: number }
export type SetupInput = { openingYear: number; deferredDepreciation: number; deficits: Deficit[] }

/** Part de la première année, prorata temporis en jours sur une base de 360 (mois de 30 jours). */
export function firstYearFraction(start: Date) {
  const day = Math.min(start.getUTCDate(), 30)
  return ((11 - start.getUTCMonth()) * 30 + (30 - day + 1)) / 360
}

export type AssetYear = { before: number; depreciation: number; after: number; net: number }

/**
 * Amortissement linéaire d'une immobilisation pour une année : cumul au 1er janvier, dotation, cumul au 31 décembre,
 * valeur nette. Mise en service avant l'année d'ouverture : on part du cumul repris de la dernière liasse.
 */
export function assetYear(a: AssetInput, year: number, openingYear?: number): AssetYear {
  const startYear = a.startDate.getUTCFullYear()
  if (a.years <= 0 || year < startYear) return { before: 0, depreciation: 0, after: 0, net: round2(a.amount) }
  const annual = a.amount / a.years
  const resumed = openingYear !== undefined && startYear < openingYear
  let cumul = resumed ? a.priorDepreciation : 0
  for (let y = resumed ? openingYear : startYear; y <= year; y++) {
    const theoretical = annual * (y === startYear ? firstYearFraction(a.startDate) : 1)
    const dep = round2(Math.max(0, Math.min(theoretical, a.amount - cumul)))
    if (y === year) return { before: round2(cumul), depreciation: dep, after: round2(cumul + dep), net: round2(a.amount - cumul - dep) }
    cumul += dep
  }
  // Année antérieure à l'ouverture : seul le cumul repris est connu
  return { before: round2(cumul), depreciation: 0, after: round2(cumul), net: round2(a.amount - cumul) }
}

export type YearFigures = { receipts: number; charges: number }

export type LmnpYear = {
  year: number
  receipts: number
  charges: number
  /** Recettes moins charges, avant amortissements. */
  beforeDepreciation: number
  /** Dotations de l'année. */
  depreciation: number
  /** Amortissements différés au 1er janvier, déduits dans l'année, au 31 décembre. */
  deferredBefore: number
  depreciationUsed: number
  deferredAfter: number
  /** Résultat fiscal du bien (bénéfice, ou déficit si négatif). */
  result: number
  /** Déficits encore reportables au 1er janvier (10 ans), imputés dans l'année (estimation), au 31 décembre. */
  deficitsBefore: Deficit[]
  deficitsUsed: number
  deficitsAfter: Deficit[]
}

/**
 * Enchaînement des années depuis l'ouverture jusqu'à `upTo` : amortissements limités au résultat avant amortissement
 * (le surplus est différé, CGI art. 39 C), déficits reportés 10 ans et imputés sur les bénéfices suivants (les plus
 * anciens d'abord).
 */
export function lmnpYears(setup: SetupInput, assets: AssetInput[], figures: (year: number) => YearFigures, upTo: number): LmnpYear[] {
  const out: LmnpYear[] = []
  let deferred = setup.deferredDepreciation
  let deficits = setup.deficits.filter((d) => d.amount > 0).map((d) => ({ ...d }))
  for (let year = setup.openingYear; year <= upTo; year++) {
    const { receipts, charges } = figures(year)
    const before = round2(receipts - charges)
    const depreciation = round2(assets.reduce((s, a) => s + assetYear(a, year, setup.openingYear).depreciation, 0))
    const deficitsBefore = deficits.filter((d) => d.year >= year - 10).sort((a, b) => a.year - b.year)
    let used = 0
    let result = before
    if (before > 0) {
      // Dotation de l'année d'abord, puis amortissements différés des années antérieures
      used = round2(Math.min(before, depreciation + deferred))
      result = round2(before - used)
    }
    const deferredAfter = round2(depreciation + deferred - used)
    let left = result > 0 ? result : 0
    const deficitsAfter: Deficit[] = []
    for (const d of deficitsBefore) {
      const take = Math.min(left, d.amount)
      left = round2(left - take)
      if (d.amount - take > 0.005) deficitsAfter.push({ year: d.year, amount: round2(d.amount - take) })
    }
    if (result < 0) deficitsAfter.push({ year, amount: round2(-result) })
    const deficitsUsed = round2(deficitsBefore.reduce((s, d) => s + d.amount, 0) - deficitsAfter.filter((d) => d.year !== year).reduce((s, d) => s + d.amount, 0))
    out.push({ year, receipts: round2(receipts), charges: round2(charges), beforeDepreciation: before, depreciation, deferredBefore: round2(deferred),
      depreciationUsed: used, deferredAfter, result, deficitsBefore, deficitsUsed, deficitsAfter })
    deferred = deferredAfter
    deficits = deficitsAfter
  }
  return out
}

/**
 * Case de la 2042-C-PRO pour un déficit antérieur non encore déduit : 5GA pour l'année N-10 … 5GJ pour N-1
 * (relu sur le formulaire 2026 : 5GA = 2015 … 5GJ = 2024 pour les revenus 2025).
 */
export function priorDeficitBox(originYear: number, incomeYear: number) {
  const i = originYear - (incomeYear - 10)
  return i >= 0 && i < 10 ? `5G${'ABCDEFGHIJ'[i]}` : null
}

// ─── Comptes de l'année (bien entier) ───

export type LmnpData = {
  payments: { paymentDate: Date; receivedAmount: number; label: string }[]
  expenses: { category: ExpenseCategory; date: Date; amount: number; label: string }[]
  interventions: {
    id: string; date: Date; cost: number; title: string; assetId: string | null
    status: InterventionStatus; paidBy: InterventionPayer; doneBy: InterventionDoneBy; fiscalNature: InterventionNature
  }[]
  installments: { date: Date; interest: number; insurance: number; loan: string }[]
}
export type LmnpItem = { label: string; date: string | null; amount: number }
export type LmnpLine = { code: string; label: string; amount: number; items: LmnpItem[] }

const iso = (d: Date) => d.toISOString().slice(0, 10)
const mkLine = (code: string, label: string, items: LmnpItem[]): LmnpLine => ({ code, label, amount: round2(items.reduce((s, i) => s + i.amount, 0)), items })

/** Lignes de charges du compte de résultat, dans l'ordre du dossier (le comptable les reporte sur la 2033-B). */
export const LMNP_LINES: Record<string, string> = {
  REC: 'Recettes encaissées (loyers et charges refacturées)',
  TAX: 'Impôts et taxes (taxe foncière)',
  INS: 'Primes d’assurance (propriétaire non occupant, loyers impayés)',
  MGT: 'Honoraires et frais de gestion (agence, comptable, procédure)',
  CONDO: 'Charges de copropriété',
  WORKS: 'Entretien et réparations',
  OTHER: 'Autres charges (CFE, frais divers)',
  FIN: 'Intérêts et frais d’emprunt (assurance emprunteur comprise)',
}
const CATEGORY_LINE: Record<ExpenseCategory, string> = {
  PROPERTY_TAX: 'TAX', INSURANCE: 'INS', MANAGEMENT_FEES: 'MGT', CONDO_FEES: 'CONDO', BORROWER_INSURANCE: 'FIN', OTHER: 'OTHER',
}

/**
 * Recettes et charges d'une année, encaissées ou payées dans l'année. Les charges refacturées au locataire étant
 * comprises dans les recettes, les dépenses se déduisent en entier (taxe d'ordures ménagères et charges récupérables
 * comprises). Les travaux d'amélioration ne sont pas des charges : ils s'immobilisent (`toCapitalize`).
 */
export function lmnpAccounts(d: LmnpData, year: number) {
  const inYear = (date: Date) => date.getUTCFullYear() === year
  const byLine = new Map<string, LmnpItem[]>(Object.keys(LMNP_LINES).map((k) => [k, []]))
  for (const x of d.payments.filter((x) => inYear(x.paymentDate))) byLine.get('REC')!.push({ label: x.label, date: iso(x.paymentDate), amount: round2(x.receivedAmount) })
  for (const e of d.expenses.filter((e) => inYear(e.date))) byLine.get(CATEGORY_LINE[e.category])!.push({ label: e.label, date: iso(e.date), amount: round2(e.amount) })
  const toCapitalize: { id: string; title: string; date: string; amount: number }[] = []
  for (const i of d.interventions.filter((i) => inYear(i.date))) {
    const t = taxTreatment(i, 'LMNP', 'REAL')
    if (t.code === 'DEDUCTIBLE') byLine.get('WORKS')!.push({ label: i.title, date: iso(i.date), amount: round2(t.amount) })
    if (t.code === 'DEPRECIABLE' && !i.assetId) toCapitalize.push({ id: i.id, title: i.title, date: iso(i.date), amount: round2(t.amount) })
  }
  const byLoan = new Map<string, { amount: number; count: number }>()
  for (const x of d.installments.filter((x) => inYear(x.date))) {
    const cur = byLoan.get(x.loan) ?? { amount: 0, count: 0 }
    byLoan.set(x.loan, { amount: cur.amount + x.interest + x.insurance, count: cur.count + 1 })
  }
  byLine.get('FIN')!.unshift(...[...byLoan].map(([loan, v]) => ({ label: `${loan} : intérêts, assurance et frais (${v.count} échéances)`, date: null, amount: round2(v.amount) })))
  const lines = [...byLine].map(([code, items]) => mkLine(code, LMNP_LINES[code], items))
  const receipts = lines[0].amount
  const charges = round2(lines.slice(1).reduce((s, l) => s + l.amount, 0))
  return { lines, receipts, charges, toCapitalize }
}
