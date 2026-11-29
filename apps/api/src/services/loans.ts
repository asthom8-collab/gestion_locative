import { Prisma, TaxRegime } from '@prisma/client'
import { AppError } from '../middlewares/errorHandler'
import { round2 } from '../lib/period'
import { Installment, LoanYear, generateSchedule, yearlySummary } from '../lib/loanSchedule'
import { LoanPdfError, ParsedLoan, parseLoanPdf } from '../lib/loanSchedulePdf'
import { choiceFor, regimeFor } from '../lib/taxRegime'
import { InstallmentData, LoanWithLinks, loansRepository } from '../repositories/loans'
import { taxProfilesRepository } from '../repositories/taxProfiles'
import { documentsService } from './documents'

export const MAX_LOAN_PDF_BYTES = 15 * 1024 * 1024

type Profiles = Awaited<ReturnType<typeof taxProfilesRepository.findByUser>>

export type ManualLoanInput = {
  propertyId: string
  label: string
  lender?: string | null
  reference?: string | null
  principal: number
  rate: number
  durationMonths: number
  firstDate: string
  monthlyInsurance?: number
  notes?: string | null
}
export type LoanUpdate = { label?: string; lender?: string | null; reference?: string | null; notes?: string | null }
export type ImportInput = { userId: string; propertyId: string; fileName: string; label?: string; replace?: string; content: Buffer }

const nullable = (s: string | null | undefined) => (s === undefined ? undefined : s?.trim() || null)

/** Traitement fiscal d'une année : intérêts, frais et assurance se déduisent au réel, rien au micro (abattement). */
function taxFor(loan: LoanWithLinks, year: number, profiles: Profiles) {
  const regime: TaxRegime = regimeFor(loan.property.fiscalRegime, choiceFor(profiles, year))
  if (regime === 'MICRO') return { regime, deductible: false, label: 'Compris dans l’abattement du régime micro' }
  return {
    regime, deductible: true,
    label: loan.property.fiscalRegime === 'LMNP' ? 'Charge financière déductible (meublé au réel)' : 'Déductible des revenus fonciers (ligne 250 de la 2044)',
  }
}

/** Taux de la phase d'amortissement du tableau importé (la dernière, en général la principale). */
function mainRate(parsed: ParsedLoan) {
  const rated = parsed.phases.filter((p) => p.rate !== null)
  const amort = rated.filter((p) => /amortissement/i.test(p.label))
  return (amort[0] ?? rated[rated.length - 1])?.rate ?? null
}

const toRows = (rows: Installment[]): InstallmentData[] => rows.map((r) => ({ ...r }))

function present(loan: LoanWithLinks, userId: string, profiles: Profiles, opts: { year?: number; installments?: boolean }) {
  const { installments, property, ...rest } = loan
  const years = yearlySummary(installments, property.ownerships, userId).map((y) => ({ ...y, tax: taxFor(loan, y.year, profiles) }))
  const first = installments[0]
  const last = installments[installments.length - 1]
  const current = opts.year !== undefined ? years.find((y) => y.year === opts.year) ?? null : undefined
  return {
    ...rest,
    property: { id: property.id, name: property.name, fiscalRegime: property.fiscalRegime },
    firstDate: first?.date ?? null,
    lastDate: last?.date ?? null,
    count: installments.length,
    totalInterest: round2(installments.reduce((s, i) => s + i.interest, 0)),
    years,
    ...(current !== undefined ? { year: current } : {}),
    ...(opts.installments ? { installments } : {}),
  }
}

async function getOrThrow(id: string, userId: string) {
  const loan = await loansRepository.findById(id, userId)
  if (!loan) throw new AppError(404, 'Prêt introuvable')
  return loan
}

async function parse(content: Buffer) {
  if (!content.length) throw new AppError(400, 'Fichier vide')
  if (content.length > MAX_LOAN_PDF_BYTES) throw new AppError(413, 'Fichier trop lourd (15 Mo au plus)')
  if (content.subarray(0, 4).toString('latin1') !== '%PDF') throw new AppError(415, 'Le tableau d’amortissement doit être un PDF')
  try {
    return await parseLoanPdf(content)
  } catch (err) {
    if (err instanceof LoanPdfError) throw new AppError(422, err.message)
    throw err
  }
}

export const loansService = {
  /** Prêts des biens de l'utilisateur, avec les chiffres de l'année demandée (par défaut l'année en cours). */
  async list(userId: string, filter: { propertyId?: string; year?: number }) {
    const year = filter.year ?? new Date().getUTCFullYear()
    const [loans, profiles] = await Promise.all([loansRepository.findMany(userId, filter.propertyId), taxProfilesRepository.forHousehold(userId)])
    const items = loans.map((l) => present(l, userId, profiles, { year }))
    const sum = (f: (y: LoanYear) => number, onlyDeductible = false) =>
      round2(items.reduce((s, l) => s + (l.year && (!onlyDeductible || l.year.tax.deductible) ? f(l.year) : 0), 0))
    const years = [...new Set(items.flatMap((l) => l.years.map((y) => y.year)))].sort((a, b) => a - b)
    return {
      year,
      items: items.map(({ years: _years, ...l }) => l),
      totals: {
        paid: sum((y) => y.paid),
        interest: sum((y) => y.interest),
        insurance: sum((y) => y.insurance),
        // Part de l'utilisateur, seulement là où elle se déduit (réel)
        deductibleShare: sum((y) => y.share.interest + y.share.insurance, true),
      },
      years,
    }
  },

  async get(id: string, userId: string) {
    const [loan, profiles] = await Promise.all([getOrThrow(id, userId), taxProfilesRepository.forHousehold(userId)])
    return present(loan, userId, profiles, { installments: true })
  },

  /** Lecture du PDF sans rien enregistrer : ce que l'application a compris, et ses contrôles. */
  async preview(content: Buffer) {
    const parsed = await parse(content)
    return { ...parsed, rate: mainRate(parsed), years: yearlySummary(parsed.installments, [], '').map(({ share: _s, ...y }) => y) }
  },

  /** Import du tableau : prêt, échéances et PDF (rangé dans les documents du bien). `replace` : nouveau tableau d'un prêt existant. */
  async importPdf({ userId, propertyId, fileName, label, replace, content }: ImportInput) {
    if (!(await loansRepository.propertyExists(propertyId, userId))) throw new AppError(404, 'Bien introuvable')
    const parsed = await parse(content)
    const errors = parsed.checks.filter((c) => c.level === 'error')
    if (errors.length) throw new AppError(422, `Tableau incohérent, rien n’a été enregistré : ${errors.map((e) => e.message).join(' ; ')}`)
    if (parsed.principal === null) throw new AppError(422, 'Montant du prêt introuvable dans le PDF')

    const data = {
      propertyId,
      label: label?.trim() || parsed.label || 'Prêt',
      lender: parsed.lender,
      reference: parsed.reference,
      principal: parsed.principal,
      durationMonths: parsed.durationMonths,
      rate: mainRate(parsed),
      source: 'PDF' as const,
      phases: parsed.phases as unknown as Prisma.InputJsonValue,
    }
    let loan: LoanWithLinks
    if (replace) {
      const existing = await getOrThrow(replace, userId)
      if (existing.propertyId !== propertyId) throw new AppError(400, 'Le prêt à remplacer est rattaché à un autre bien')
      loan = await loansRepository.replace(replace, { ...data, label: label?.trim() || existing.label }, toRows(parsed.installments))
    } else {
      const twin = parsed.reference ? await loansRepository.findByReference(propertyId, parsed.reference) : null
      if (twin) throw new AppError(409, `Ce prêt est déjà enregistré (« ${twin.label} ») : importez-le comme nouveau tableau de ce prêt`)
      loan = await loansRepository.create(data, toRows(parsed.installments))
    }
    await documentsService.upload({
      userId, loanId: loan.id, category: 'LOAN_SCHEDULE', label: `Tableau d’amortissement — ${loan.label}`,
      fileName, mimeType: 'application/pdf', content,
    })
    return this.get(loan.id, userId)
  },

  /** Saisie manuelle : échéancier calculé (taux fixe, échéances constantes). */
  async createManual(userId: string, input: ManualLoanInput) {
    if (!(await loansRepository.propertyExists(input.propertyId, userId))) throw new AppError(404, 'Bien introuvable')
    const rows = generateSchedule({
      principal: input.principal, ratePct: input.rate, months: input.durationMonths,
      firstDate: new Date(input.firstDate), monthlyInsurance: input.monthlyInsurance,
    })
    const loan = await loansRepository.create({
      propertyId: input.propertyId, label: input.label.trim(), lender: nullable(input.lender) ?? null,
      reference: nullable(input.reference) ?? null, principal: input.principal, durationMonths: input.durationMonths,
      rate: input.rate, source: 'MANUAL', notes: nullable(input.notes) ?? null,
    }, toRows(rows))
    return this.get(loan.id, userId)
  },

  async update(id: string, userId: string, data: LoanUpdate) {
    await getOrThrow(id, userId)
    await loansRepository.update(id, {
      ...(data.label !== undefined ? { label: data.label.trim() } : {}),
      lender: nullable(data.lender), reference: nullable(data.reference), notes: nullable(data.notes),
    })
    return this.get(id, userId)
  },

  /** Le tableau PDF reste dans les documents du bien. */
  async remove(id: string, userId: string) {
    await getOrThrow(id, userId)
    await loansRepository.delete(id)
  },
}
