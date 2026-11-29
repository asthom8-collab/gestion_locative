import { AppError } from '../middlewares/errorHandler'
import { expenseTax } from '../lib/expenseTax'
import { round2 } from '../lib/period'
import { choiceFor, regimeFor } from '../lib/taxRegime'
import { ExpenseData, ExpenseFilter, ExpenseWithLinks, expensesRepository } from '../repositories/expenses'
import { taxProfilesRepository } from '../repositories/taxProfiles'

export type ExpenseInput = Omit<ExpenseData, 'date'> & { date: string }
type Profiles = Awaited<ReturnType<typeof taxProfilesRepository.findByUser>>

/** Ajoute le traitement fiscal selon la nature du bien et le régime du foyer de l'utilisateur l'année du paiement. */
const present = (profiles: Profiles) => (e: ExpenseWithLinks) => {
  const regime = regimeFor(e.property.fiscalRegime, choiceFor(profiles, e.date.getUTCFullYear()))
  return { ...e, tax: expenseTax(e, e.property.fiscalRegime, regime) }
}

async function getOrThrow(id: string, userId: string) {
  const expense = await expensesRepository.findById(id, userId)
  if (!expense) throw new AppError(404, 'Dépense introuvable')
  return expense
}

function checkAmounts(amount: number, nonDeductible: number) {
  if (nonDeductible > amount) throw new AppError(400, 'La part non déductible dépasse le montant')
}

const clean = <T extends { notes?: string | null; label?: string }>(d: T) => ({
  ...d,
  ...('notes' in d ? { notes: d.notes?.trim() || null } : {}),
  ...(d.label !== undefined ? { label: d.label.trim() } : {}),
})

export const expensesService = {
  /** Liste filtrée, avec les totaux : payé, déductible (selon les régimes), part non déductible. */
  async list(filter: ExpenseFilter) {
    const [rows, profiles, years] = await Promise.all([
      expensesRepository.findMany(filter), taxProfilesRepository.forHousehold(filter.userId), expensesRepository.years(filter.userId),
    ])
    const items = rows.map(present(profiles))
    return {
      items,
      totals: {
        paid: round2(items.reduce((s, e) => s + e.amount, 0)),
        deductible: round2(items.filter((e) => e.tax.code === 'DEDUCTIBLE').reduce((s, e) => s + e.tax.amount, 0)),
        nonDeductible: round2(items.reduce((s, e) => s + e.nonDeductibleAmount, 0)),
      },
      years,
    }
  },

  async get(id: string, userId: string) {
    const [e, profiles] = await Promise.all([getOrThrow(id, userId), taxProfilesRepository.forHousehold(userId)])
    return present(profiles)(e)
  },

  async create(userId: string, data: ExpenseInput) {
    if (!(await expensesRepository.propertyExists(data.propertyId, userId))) throw new AppError(404, 'Bien introuvable')
    checkAmounts(data.amount, data.nonDeductibleAmount ?? 0)
    const created = await expensesRepository.create(clean({ ...data, date: new Date(data.date) }))
    return present(await taxProfilesRepository.forHousehold(userId))(created)
  },

  async update(id: string, userId: string, data: Partial<Omit<ExpenseInput, 'propertyId'>>) {
    const before = await getOrThrow(id, userId)
    checkAmounts(data.amount ?? before.amount, data.nonDeductibleAmount ?? before.nonDeductibleAmount)
    const { date, ...rest } = data
    const updated = await expensesRepository.update(id, clean({ ...rest, ...(date ? { date: new Date(date) } : {}) }))
    return present(await taxProfilesRepository.forHousehold(userId))(updated)
  },

  /** Les justificatifs restent dans les documents du bien. */
  async remove(id: string, userId: string) {
    await getOrThrow(id, userId)
    await expensesRepository.delete(id)
  },
}
