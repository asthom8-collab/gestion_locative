import { ExpenseCategory, FiscalRegime, InterventionDoneBy, InterventionNature, InterventionPayer, InterventionStatus, PropertyType, TaxRegime } from '@prisma/client'
import { DatedShare, ownsAt } from './ownership'
import { euros, round2 } from './period'
import { taxTreatment } from './interventionTax'
import { TaxParameters } from './taxParameters'
import { RegimeChoice } from './taxRegime'
import { PINEL_END, PINEL_START, PinelInvestmentInput, pinelYear, PinelYear } from './pinel'
import { Deficit, LmnpLine, LmnpYear, priorDeficitBox } from './lmnp'

export { euros }

/**
 * Déclaration de revenus d'une année pour un foyer (ou pour un copropriétaire, sur les biens partagés) :
 * colonnes de la 2044 par bien, cases de la 2042 (4BA à 4BE) et de la 2042-C-PRO (5NI / 5OI), à hauteur des parts.
 * Chaque montant est compté à sa date (encaissement, paiement, échéance) avec la quote-part du foyer à cette date.
 * Lignes et règles : notice 2044 de 2026 (revenus 2025) ; voir ARCHITECTURE.md § 5 et la page « Règles fiscales ».
 */

export type ReturnInput = {
  year: number
  params: TaxParameters
  /** Choix du foyer ; null pour un copropriétaire d'un autre foyer (régime inconnu : les deux présentations). */
  choice: RegimeChoice | null
  /** Membres dans l'ordre des déclarants (déclarant 1 d'abord). */
  members: { id: string; name: string }[]
  properties: PropertyInput[]
}

export type PropertyInput = {
  id: string
  name: string
  address: string
  zipCode: string
  city: string
  type: PropertyType
  nature: FiscalRegime
  ownerships: DatedShare[]
  /** Un bail couvre au moins un jour de l'année. */
  rented: boolean
  payments: { paymentDate: Date; receivedAmount: number; rentAmount: number; expectedAmount: number; label: string }[]
  /** Dépenses de l'année, et charges de copropriété de l'année précédente (ligne 230). */
  expenses: { category: ExpenseCategory; date: Date; amount: number; nonDeductibleAmount: number; label: string }[]
  interventions: {
    date: Date; cost: number; title: string
    status: InterventionStatus; paidBy: InterventionPayer; doneBy: InterventionDoneBy; fiscalNature: InterventionNature
  }[]
  installments: { date: Date; interest: number; insurance: number; loan: string }[]
  surface: number
  /** Investissement Pinel (réduction d'impôt), s'il est renseigné. */
  pinel: PinelInvestmentInput | null
  /** Début du premier bail (Pinel : location dans les 12 mois suivant l'achèvement). */
  firstLeaseStart: Date | null
  /** Meublé au réel : comptes et résultat du bien entier (services/lmnp.ts). */
  lmnp?: LmnpResult | null
}

export type LmnpResult = {
  opened: boolean
  accounts: { lines: LmnpLine[]; receipts: number; charges: number }
  current: LmnpYear | null
  warnings: string[]
}

export type LineItem = { label: string; date: string | null; amount: number; share: number }
export type TaxLine = { code: string; label: string; amount: number; items: LineItem[]; note?: string }
export type Box = { form: '2042' | '2042-C-PRO' | '2042-RICI'; box: string; label: string; amount: number; declarant?: number }

export type PropertyReturn = {
  property: Omit<PropertyInput, 'ownerships' | 'payments' | 'expenses' | 'interventions' | 'installments' | 'rented' | 'surface' | 'pinel' | 'firstLeaseStart' | 'lmnp'>
  kind: 'LAND' | 'FURNISHED'
  regime: TaxRegime | null
  rented: boolean
  /** Part du foyer au 31/12 (ou au dernier jour détenu dans l'année). */
  share: number
  lines: TaxLine[]
  /** Location nue : ligne 263 ; meublé : recettes. */
  result: number
  /** Meublé : montant de chaque déclarant (2042-C-PRO, une colonne par déclarant) : recettes au micro, résultat au réel. */
  byMember: { userId: string; declarant: number; amount: number }[]
  /** Meublé au réel : déficits antérieurs encore reportables au 1er janvier, à hauteur de la part du foyer. */
  priorDeficits: Deficit[]
  warnings: string[]
}

const iso = (d: Date) => d.toISOString().slice(0, 10)
const yearOf = (d: Date) => d.getUTCFullYear()

/** Quote-part cumulée des membres à une date. */
const shareOf = (ownerships: DatedShare[], memberIds: string[], day: Date) =>
  ownerships.filter((o) => memberIds.includes(o.userId) && ownsAt(o, day)).reduce((s, o) => s + o.share, 0)

/** Part au 31/12, sinon au dernier jour de l'année où les membres détenaient le bien. */
function yearEndShare(ownerships: DatedShare[], memberIds: string[], year: number) {
  const end = new Date(Date.UTC(year, 11, 31))
  const own = ownerships.filter((o) => memberIds.includes(o.userId))
  const days = [end, ...own.map((o) => o.endDate).filter((d): d is Date => !!d && yearOf(d) === year)].sort((a, b) => b.getTime() - a.getTime())
  for (const d of days) {
    const s = shareOf(ownerships, memberIds, d)
    if (s > 0) return s
  }
  return 0
}

function line(code: string, label: string, items: LineItem[], note?: string): TaxLine {
  return { code, label, amount: round2(items.reduce((s, i) => s + i.share, 0)), items, ...(note ? { note } : {}) }
}

/** Colonne d'un bien : lignes de la 2044 (location nue, Pinel) ou recettes (meublé). */
export function propertyReturn(p: PropertyInput, input: Pick<ReturnInput, 'year' | 'params' | 'choice' | 'members'>): PropertyReturn | null {
  const { year, params, choice } = input
  const ids = input.members.map((m) => m.id)
  const share = yearEndShare(p.ownerships, ids, year)
  const at = (d: Date) => shareOf(p.ownerships, ids, d)
  const item = (label: string, date: Date | null, amount: number, s: number): LineItem => ({ label, date: date && iso(date), amount: round2(amount), share: round2(amount * s) })
  const kind = p.nature === 'LMNP' ? 'FURNISHED' : 'LAND'
  const regime: TaxRegime | null = !choice ? null : p.nature === 'PINEL' ? 'REAL' : kind === 'LAND' ? choice.landRegime : choice.furnishedRegime
  const inYear = <T extends { date: Date }>(xs: T[]) => xs.filter((x) => yearOf(x.date) === year)
  const warnings: string[] = []
  const { property } = { property: { id: p.id, name: p.name, address: p.address, zipCode: p.zipCode, city: p.city, type: p.type, nature: p.nature } }

  const payments = p.payments.filter((x) => yearOf(x.paymentDate) === year && at(x.paymentDate) > 0)
  const expenses = inYear(p.expenses).filter((e) => at(e.date) > 0)
  const installments = inYear(p.installments).filter((x) => at(x.date) > 0)
  // Ni mouvement ni location dans l'année (ou bien plus détenu) : pas de colonne
  const works = p.interventions.some((i) => yearOf(i.date) === year && at(i.date) > 0)
  if (share === 0 && !payments.length && !expenses.length && !installments.length) return null
  if (!p.rented && !payments.length && !expenses.length && !installments.length && !works) return null

  if (kind === 'FURNISHED') {
    const lm = p.lmnp?.current
    if (regime === 'REAL' && p.lmnp && lm) {
      // Réel : comptes du bien entier (services/lmnp.ts) ramenés à la part du foyer au 31/12
      const scaled = (code: string, label: string, amount: number, items: LmnpLine['items'] = []): TaxLine => ({
        code, label, amount: round2(amount * share), items: items.map((i) => ({ ...i, share: round2(i.amount * share) })),
      })
      const lines = [
        ...p.lmnp.accounts.lines.map((l) => scaled(l.code, l.label, l.amount, l.items)),
        scaled('CHG', 'Total des charges (hors amortissements)', lm.charges),
        scaled('BEF', 'Résultat avant amortissements', lm.beforeDepreciation),
        scaled('DEP', `Amortissements déduits (dotation ${euros(lm.depreciation)}, différés repris ${euros(Math.max(0, lm.depreciationUsed - lm.depreciation))}, dans la limite du résultat)`, lm.depreciationUsed),
        scaled('RES', lm.result >= 0 ? 'Bénéfice (estimation, à aligner sur la liasse)' : 'Déficit (estimation, à aligner sur la liasse)', lm.result),
      ]
      const byMember = input.members.map((m, i) => ({ userId: m.id, declarant: i + 1, amount: round2(lm.result * yearEndShare(p.ownerships, [m.id], year)) }))
      const priorDeficits = lm.deficitsBefore.map((d) => ({ year: d.year, amount: round2(d.amount * share) }))
      return { property, kind, regime, rented: p.rented, share, lines, result: round2(lm.result * share), byMember, priorDeficits, warnings: [...p.lmnp.warnings] }
    }
    // Micro-BIC : recettes brutes, charges refacturées comprises
    const receipts = line('REC', 'Recettes encaissées (loyers et charges)', payments.map((x) => item(x.label, x.paymentDate, x.receivedAmount, at(x.paymentDate))))
    const byMember = input.members.map((m, i) => ({
      userId: m.id, declarant: i + 1,
      amount: round2(payments.reduce((s, x) => s + x.receivedAmount * shareOf(p.ownerships, [m.id], x.paymentDate), 0)),
    }))
    if (regime === 'REAL') warnings.push(...(p.lmnp?.warnings.length ? p.lmnp.warnings : ['Meublé au réel : résultat non calculé (onglet LMNP). Seules les recettes sont reprises ici.']))
    return { property, kind, regime, rented: p.rented, share, lines: [receipts], result: receipts.amount, byMember, priorDeficits: [], warnings }
  }

  // Ligne 211 : loyers hors charges (les provisions remboursées par le locataire ne sont pas des recettes)
  const rents = payments.map((x) => {
    const rent = x.expectedAmount > 0 ? Math.min(x.receivedAmount, x.receivedAmount * x.rentAmount / x.expectedAmount) : x.receivedAmount
    return item(x.label, x.paymentDate, rent, at(x.paymentDate))
  })
  const l211 = line('211', 'Loyers bruts encaissés (hors charges)', rents)
  const byCat = (c: ExpenseCategory, net = false) =>
    expenses.filter((e) => e.category === c).map((e) => item(e.label, e.date, net ? Math.max(0, e.amount - e.nonDeductibleAmount) : e.amount, at(e.date)))
  const deductibleWorks = inYear(p.interventions)
    .map((i) => ({ i, t: taxTreatment(i, p.nature, 'REAL', p.type) }))
    .filter(({ i, t }) => t.code === 'DEDUCTIBLE' && at(i.date) > 0)
    .map(({ i, t }) => item(i.title, i.date, t.amount, at(i.date)))
  const condoLastYear = p.expenses
    .filter((e) => e.category === 'CONDO_FEES' && yearOf(e.date) === year - 1 && e.nonDeductibleAmount > 0 && at(e.date) > 0)
    .map((e) => item(`${e.label} (${year - 1})`, e.date, e.nonDeductibleAmount, at(e.date)))

  const l221 = line('221', 'Frais d’administration et de gestion', [...byCat('MANAGEMENT_FEES'), ...byCat('OTHER', true)],
    byCat('OTHER').length ? 'Comprend les dépenses « Autre » : à vérifier, selon leur nature elles peuvent relever d’une autre ligne.' : undefined)
  const l222 = line('222', 'Autres frais de gestion (forfait par local)', p.rented ? [item(`Forfait de ${euros(params.managementFlatFee)} par local loué`, null, params.managementFlatFee, share)] : [])
  const l223 = line('223', 'Primes d’assurance', byCat('INSURANCE'))
  const l224 = line('224', 'Dépenses de réparation, d’entretien et d’amélioration', deductibleWorks,
    deductibleWorks.length ? 'Travaux de rénovation énergétique (passoire E, F, G vers A à D) : à porter plutôt en 224 bis pour le plafond de 21 400 €.' : undefined)
  const l227 = line('227', 'Taxe foncière (hors taxe d’ordures ménagères)', byCat('PROPERTY_TAX', true))
  const l229 = line('229', 'Provisions pour charges de copropriété payées', byCat('CONDO_FEES'))
  const l230 = line('230', `Régularisation des provisions de ${year - 1}`, condoLastYear,
    condoLastYear.length ? `Part non déductible et récupérable des charges de ${year - 1} : à vérifier avec l’arrêté des comptes du syndic.` : undefined)
  const charges = [l221, l222, l223, l224, l227, l229]
  const l240: TaxLine = { code: '240', label: 'Total des frais et charges', amount: round2(charges.reduce((s, l) => s + l.amount, 0) - l230.amount), items: [] }
  const l250 = line('250', 'Intérêts et frais d’emprunt', [
    ...summarizeInstallments(installments, at),
    ...byCat('BORROWER_INSURANCE'),
  ])
  const l215: TaxLine = { code: '215', label: 'Total des recettes', amount: l211.amount, items: [] }
  const l263: TaxLine = { code: '263', label: 'Revenu ou déficit du bien', amount: round2(l215.amount - l240.amount - l250.amount), items: [] }

  if (l250.amount > 0 && !p.rented) {
    warnings.push(`Aucune location en ${year} : les intérêts sont déductibles si le bien est destiné à la location (ainsi pendant la construction, s’il est loué dès son achèvement ; BOI-RFPI-BASE-20-80 § 280). Le déficit qui en résulte ne s’impute que sur les revenus fonciers des dix années suivantes.`)
  }
  return {
    property, kind, regime, rented: p.rented, share,
    lines: [l211, l215, l221, l222, l223, l224, l227, l229, l230, l240, l250, l263],
    result: l263.amount, byMember: [], priorDeficits: [], warnings,
  }
}

/** Échéances d'emprunt regroupées par prêt (une ligne par prêt, parts à la date de chaque échéance). */
function summarizeInstallments(rows: PropertyInput['installments'], at: (d: Date) => number): LineItem[] {
  const byLoan = new Map<string, { amount: number; share: number; count: number }>()
  for (const r of rows) {
    const amount = r.interest + r.insurance
    const cur = byLoan.get(r.loan) ?? { amount: 0, share: 0, count: 0 }
    byLoan.set(r.loan, { amount: cur.amount + amount, share: cur.share + amount * at(r.date), count: cur.count + 1 })
  }
  return [...byLoan].map(([loan, v]) => ({ label: `${loan} : intérêts, assurance et frais (${v.count} échéances)`, date: null, amount: round2(v.amount), share: round2(v.share) }))
}

/**
 * Déficit foncier (notice 2044, lignes 420 à 442) : la part due aux intérêts d'emprunt ne s'impute que sur les
 * revenus fonciers (4BB) ; le reste, sur le revenu global dans la limite du plafond (4BC), l'excédent en 4BB.
 */
export function landDeficit(receipts: number, charges: number, interest: number, cap: number) {
  const result = round2(receipts - charges - interest)
  if (result >= 0) return { result, global: 0, land: 0 }
  if (interest > receipts) {
    const global = Math.min(charges, cap)
    return { result, global: round2(global), land: round2(interest - receipts + charges - global) }
  }
  const deficit = -result
  const global = Math.min(deficit, cap)
  return { result, global: round2(global), land: round2(deficit - global) }
}

export type PinelReturn = { property: { id: string; name: string }; share: number; year: PinelYear }

/** Réduction Pinel de l'année pour chaque bien concerné, à hauteur de la part du foyer à l'acquisition. */
export function pinelReturn(input: Pick<ReturnInput, 'year' | 'members' | 'properties'>) {
  const { year } = input
  const ids = input.members.map((m) => m.id)
  const items: PinelReturn[] = []
  const warnings: string[] = []
  for (const p of input.properties) {
    if (!p.pinel) {
      if (p.nature === 'PINEL') warnings.push(`${p.name} : investissement Pinel non renseigné (page Impôts, bloc « Réduction Pinel »), la réduction n’est pas calculée.`)
      continue
    }
    const inv = p.pinel
    if (inv.acquisitionDate < PINEL_START || inv.acquisitionDate > PINEL_END) {
      warnings.push(`${p.name} : acquisition hors de la période du Pinel (1er septembre 2014 au 31 décembre 2024), pas de réduction.`)
      continue
    }
    const atAcquisition = shareOf(p.ownerships, ids, inv.acquisitionDate)
    const share = atAcquisition || yearEndShare(p.ownerships, ids, year)
    if (!share) continue
    if (!inv.completionDate) {
      if (inv.acquisitionDate.getUTCFullYear() <= year) warnings.push(`${p.name} : logement en construction, la réduction Pinel commencera l’année de l’achèvement.`)
      continue
    }
    const y = pinelYear(inv, p.surface, share, year)
    if (!y) continue
    const deadline = new Date(inv.completionDate); deadline.setUTCFullYear(deadline.getUTCFullYear() + 1)
    if (deadline.getUTCFullYear() <= year && (!p.firstLeaseStart || p.firstLeaseStart > deadline)) {
      warnings.push(`${p.name} : la location doit commencer dans les 12 mois suivant l’achèvement (au plus tard le ${iso(deadline).split('-').reverse().join('/')}), sinon la réduction est remise en cause.`)
    }
    const share2 = yearEndShare(p.ownerships, ids, year)
    if (Math.abs(share2 - share) > 0.0001) y.notes.push('La part du foyer a changé depuis l’acquisition : la base retient la part à l’acquisition (à vérifier).')
    if (y.rank === 1 && y.phase === 0) y.notes.push('Première année : joindre à la déclaration l’engagement de location (pièces à vérifier sur impots.gouv.fr).')
    if (y.rank === y.years && y.phase < (inv.initialYears === 6 ? 2 : 1)) y.notes.push(`Dernière année de la période : une prorogation de 3 ans est possible (elle se déclare l’année suivante).`)
    if (!y.box) y.notes.push(year === 2025
      ? 'Case non identifiée sur la 2042-RICI 2026 : à repérer sur le formulaire.'
      : `Cases de la 2042-RICI ${year + 1} pas encore relues : repérer la ligne correspondante sur le formulaire.`)
    items.push({ property: { id: p.id, name: p.name }, share, year: y })
  }
  if (items.length) warnings.push(`Réduction Pinel : plafonnement global des avantages fiscaux (10 000 € par foyer et par an, toutes réductions confondues) à vérifier.`)
  return { items, total: items.reduce((s, i) => s + i.year.reduction, 0), warnings }
}

export function taxReturn(input: ReturnInput) {
  const { year, params, choice } = input
  const properties = input.properties.map((p) => propertyReturn(p, input)).filter((p): p is PropertyReturn => !!p)
  const land = properties.filter((p) => p.kind === 'LAND')
  const furnished = properties.filter((p) => p.kind === 'FURNISHED')
  const warnings: string[] = []
  const boxes: Box[] = []
  if (!params.confirmed) warnings.push(`Seuils et taux de ${year} pas encore relus : ceux de la dernière année connue sont appliqués (à confirmer).`)

  const sum = (ps: PropertyReturn[], code: string) => round2(ps.reduce((s, p) => s + (p.lines.find((l) => l.code === code)?.amount ?? 0), 0))
  const receipts = sum(land, '215')
  const grossRents = sum(land, '211')
  const hasPinel = land.some((p) => p.property.nature === 'PINEL')
  // Le Pinel impose le réel à tous les revenus fonciers du foyer
  const landRegime: TaxRegime | null = !choice ? null : hasPinel ? 'REAL' : choice.landRegime
  let deficit = null as ReturnType<typeof landDeficit> | null

  if (land.length && landRegime === 'MICRO') {
    boxes.push({ form: '2042', box: '4BE', label: 'Micro-foncier : recettes brutes (abattement de 30 % appliqué par l’administration)', amount: grossRents })
    if (grossRents > params.microFoncier.ceiling) {
      warnings.push(`Recettes foncières de ${euros(grossRents)} : au-delà de ${euros(params.microFoncier.ceiling)}, le micro-foncier ne s’applique pas, la 2044 (réel) est obligatoire.`)
    }
  } else if (land.length && landRegime === 'REAL') {
    deficit = landDeficit(receipts, sum(land, '240'), sum(land, '250'), params.landDeficitCap)
    if (deficit.result >= 0) boxes.push({ form: '2042', box: '4BA', label: 'Revenus fonciers imposables (ligne 420 de la 2044)', amount: deficit.result })
    else {
      if (deficit.land) boxes.push({ form: '2042', box: '4BB', label: 'Déficit imputable sur les revenus fonciers (10 années suivantes)', amount: deficit.land })
      if (deficit.global) boxes.push({ form: '2042', box: '4BC', label: `Déficit imputable sur le revenu global (plafond de ${euros(params.landDeficitCap)})`, amount: deficit.global })
    }
    warnings.push('Case 4BD (déficits fonciers des années antérieures non encore imputés) : à reprendre de votre dernier avis d’impôt, non suivie par l’application.')
  }
  if (hasPinel && choice?.landRegime === 'MICRO') warnings.push('Bien Pinel : le réel s’applique à tous vos revenus fonciers, malgré le choix du micro-foncier.')

  const furnishedRegime = choice?.furnishedRegime ?? null
  if (furnished.length && furnishedRegime === 'MICRO') {
    input.members.forEach((m, i) => {
      const amount = round2(furnished.reduce((s, p) => s + (p.byMember.find((r) => r.userId === m.id)?.amount ?? 0), 0))
      if (amount > 0 || i === 0) {
        boxes.push({ form: '2042-C-PRO', box: i === 0 ? '5NI' : '5OI', declarant: i + 1, amount,
          label: `Micro-BIC, autres locations meublées (longue durée) : recettes brutes, déclarant ${i + 1} (abattement de 50 %)` })
      }
    })
    const total = round2(furnished.reduce((s, p) => s + p.result, 0))
    if (total > params.microBicLongTerm.ceiling) warnings.push(`Recettes meublées de ${euros(total)} : au-delà de ${euros(params.microBicLongTerm.ceiling)}, le micro-BIC ne s’applique pas.`)
    warnings.push('Meublés de tourisme et chambres d’hôtes (cases 5NG, 5NH) : non gérés, les meublés sont comptés en location de longue durée.')
  }
  if (furnished.length && furnishedRegime === 'REAL') {
    // Bénéfice (5NA / 5OA) ou déficit (5NY / 5OY) de chaque déclarant, puis déficits antérieurs (5GA à 5GJ)
    input.members.forEach((m, i) => {
      const amount = round2(furnished.reduce((s, p) => s + (p.byMember.find((r) => r.userId === m.id)?.amount ?? 0), 0))
      if (amount > 0) boxes.push({ form: '2042-C-PRO', box: i === 0 ? '5NA' : '5OA', declarant: i + 1, amount, label: `Location meublée non professionnelle au réel : bénéfice, déclarant ${i + 1}` })
      if (amount < 0) boxes.push({ form: '2042-C-PRO', box: i === 0 ? '5NY' : '5OY', declarant: i + 1, amount: -amount, label: `Location meublée non professionnelle au réel : déficit, déclarant ${i + 1} (imputable sur les seules locations meublées des 10 années suivantes)` })
    })
    const prior = new Map<number, number>()
    for (const d of furnished.flatMap((p) => p.priorDeficits)) prior.set(d.year, round2((prior.get(d.year) ?? 0) + d.amount))
    for (const [origin, amount] of [...prior].sort((a, b) => a[0] - b[0])) {
      const box = priorDeficitBox(origin, year)
      if (box) boxes.push({ form: '2042-C-PRO', box, amount, label: `Déficit de location meublée de ${origin} non encore déduit` })
    }
    warnings.push('Meublé au réel : la liasse 2031 / 2033 est établie par votre comptable (dossier PDF dans l’onglet LMNP) ; les montants ci-dessus sont une estimation, à reprendre de la liasse.')
  }

  const pinel = pinelReturn(input)
  for (const i of pinel.items) {
    boxes.push({ form: '2042-RICI', box: i.year.box ?? '?', label: `${i.property.name} — ${i.year.boxLabel}`, amount: i.year.boxAmount })
  }

  return {
    year,
    pinel: { items: pinel.items, total: pinel.total },
    regimes: { land: landRegime, furnished: furnishedRegime },
    land: { properties: land, totals: { receipts, charges: sum(land, '240'), interest: sum(land, '250'), result: round2(land.reduce((s, p) => s + p.result, 0)) }, deficit },
    furnished: { properties: furnished, totals: { receipts: sum(furnished, 'REC'), result: round2(furnished.reduce((s, p) => s + p.result, 0)) } },
    boxes,
    warnings: [...warnings, ...pinel.warnings, ...properties.flatMap((p) => p.warnings.map((w) => `${p.property.name} : ${w}`))],
  }
}

export type TaxReturn = ReturnType<typeof taxReturn>
