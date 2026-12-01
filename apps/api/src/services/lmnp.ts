import { LmnpAssetKind } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../middlewares/errorHandler'
import { ownsAt } from '../lib/ownership'
import { round2 } from '../lib/period'
import {
  assetYear, Deficit, FURNITURE_YEARS, LMNP_GRID, LMP_RECEIPTS, lmnpAccounts, LmnpData, lmnpYears, WORKS_YEARS,
} from '../lib/lmnp'
import { lmnpPdf } from '../lib/lmnpPdf'
import { propertiesService } from './properties'
import { householdOf } from './households'

const mm = (m: number, y: number) => `${String(m).padStart(2, '0')}/${y}`

export type SetupData = { openingYear: number; deferredDepreciation: number; deficits: Deficit[] }
export type AssetData = { kind: LmnpAssetKind; label: string; amount: number; startDate: Date; years: number; priorDepreciation: number }
export type GridData = { price: number; startDate: Date; furniture: number }

const parseDeficits = (raw: unknown): Deficit[] =>
  Array.isArray(raw) ? raw.filter((d) => d && typeof d.year === 'number' && typeof d.amount === 'number').map((d) => ({ year: d.year, amount: d.amount })) : []

/** Part cumulée des membres du foyer au 31/12 (ou au dernier jour détenu dans l'année). */
function yearEndShare(ownerships: { userId: string; share: number; startDate: Date | null; endDate: Date | null }[], ids: string[], year: number) {
  const end = new Date(Date.UTC(year, 11, 31))
  const days = [end, ...ownerships.filter((o) => ids.includes(o.userId) && o.endDate && o.endDate.getUTCFullYear() === year).map((o) => o.endDate!)]
  for (const d of days.sort((a, b) => b.getTime() - a.getTime())) {
    const s = ownerships.filter((o) => ids.includes(o.userId) && ownsAt(o, d)).reduce((t, o) => t + o.share, 0)
    if (s > 0) return s
  }
  return 0
}

/**
 * Calcul d'une année pour un bien meublé au réel (bien entier) : comptes de l'année, amortissements de chaque
 * immobilisation, enchaînement depuis l'ouverture (amortissements différés, déficits reportables), avertissements.
 */
export async function computeLmnp(propertyId: string, year: number) {
  const setupRow = await prisma.lmnpSetup.findUnique({ where: { propertyId } })
  const setup = setupRow
    ? { openingYear: setupRow.openingYear, deferredDepreciation: setupRow.deferredDepreciation, deficits: parseDeficits(setupRow.deficits) }
    : { openingYear: year, deferredDepreciation: 0, deficits: [] }
  const from = new Date(Date.UTC(Math.min(setup.openingYear, year), 0, 1))
  const end = new Date(Date.UTC(year + 1, 0, 1))
  const p = await prisma.property.findUniqueOrThrow({
    where: { id: propertyId },
    include: {
      lmnpAssets: { orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }] },
      leases: { select: { rentPayments: { where: { paymentDate: { gte: from, lt: end }, receivedAmount: { not: null } }, orderBy: { paymentDate: 'asc' } } } },
      expenses: { where: { date: { gte: from, lt: end } }, orderBy: { date: 'asc' } },
      interventions: { where: { date: { gte: from, lt: end } }, orderBy: { date: 'asc' }, include: { lmnpAsset: { select: { id: true } } } },
      loans: { select: { label: true, installments: { where: { date: { gte: from, lt: end } }, orderBy: { rank: 'asc' } } } },
    },
  })
  const data: LmnpData = {
    payments: p.leases.flatMap((l) => l.rentPayments).map((x) => ({ paymentDate: x.paymentDate!, receivedAmount: x.receivedAmount!, label: `Loyer de ${mm(x.periodMonth, x.periodYear)}` })),
    expenses: p.expenses,
    interventions: p.interventions.map((i) => ({ ...i, assetId: i.lmnpAsset?.id ?? null })),
    installments: p.loans.flatMap((l) => l.installments.map((i) => ({ date: i.date, interest: i.interest, insurance: i.insurance, loan: l.label }))),
  }
  const accounts = lmnpAccounts(data, year)
  const chain = year >= setup.openingYear ? lmnpYears(setup, p.lmnpAssets, (y) => lmnpAccounts(data, y), year) : []
  const assets = p.lmnpAssets.map((a) => ({ ...a, year: assetYear(a, year, setup.openingYear) }))
  const warnings: string[] = []
  if (!setupRow) warnings.push('Suivi au réel non ouvert (onglet LMNP) : sans amortissements ni reports repris de la dernière liasse, le résultat est provisoire.')
  else if (year < setup.openingYear) warnings.push(`Année antérieure à l’ouverture du suivi (${setup.openingYear}) : se reporter à la liasse déposée.`)
  if (setupRow && !p.lmnpAssets.length) warnings.push('Aucune immobilisation : renseignez le bien (grille de composants) et le mobilier pour calculer les amortissements.')
  for (const w of accounts.toCapitalize) warnings.push(`Travaux « ${w.title} » (${w.amount.toLocaleString('fr-FR')} €) : amélioration à immobiliser (onglet LMNP).`)
  if (accounts.receipts > LMP_RECEIPTS) warnings.push(`Recettes de plus de ${LMP_RECEIPTS.toLocaleString('fr-FR')} € : si elles dépassent aussi les autres revenus d’activité du foyer, le statut de loueur professionnel (LMP) s’applique (à vérifier avec le comptable).`)
  return { opened: !!setupRow, setup, accounts, assets, current: chain.at(-1) ?? null, history: chain, warnings }
}
export type LmnpComputed = Awaited<ReturnType<typeof computeLmnp>>

async function assertOwned(userId: string, propertyId: string) {
  return propertiesService.getById(propertyId, userId)
}

async function checkAsset(userId: string, id: string) {
  const a = await prisma.lmnpAsset.findUnique({ where: { id } })
  if (!a) throw new AppError(404, 'Immobilisation introuvable')
  await assertOwned(userId, a.propertyId)
  return a
}

/** Meublés au réel du foyer : ouverture du suivi, immobilisations et amortissements, dossier pour le comptable. */
export const lmnpService = {
  async list(userId: string, year: number) {
    const { memberIds } = await householdOf(userId)
    const rows = await prisma.property.findMany({
      where: { ownerships: { some: { userId: { in: memberIds } } }, OR: [{ fiscalRegime: 'LMNP' }, { lmnpSetup: { isNot: null } }] },
      include: { ownerships: true },
      orderBy: { name: 'asc' },
    })
    return Promise.all(rows.map(async (p) => ({
      property: { id: p.id, name: p.name, address: p.address, zipCode: p.zipCode, city: p.city, nature: p.fiscalRegime },
      share: yearEndShare(p.ownerships, memberIds, year),
      ...(await computeLmnp(p.id, year)),
    })))
  },

  async get(userId: string, propertyId: string, year: number) {
    const p = await assertOwned(userId, propertyId)
    const { memberIds } = await householdOf(userId)
    const ownerships = await prisma.ownership.findMany({ where: { propertyId } })
    return {
      property: { id: p.id, name: p.name, address: p.address, zipCode: p.zipCode, city: p.city, nature: p.fiscalRegime },
      share: yearEndShare(ownerships, memberIds, year),
      ...(await computeLmnp(propertyId, year)),
    }
  },

  async pdf(userId: string, propertyId: string, year: number) {
    return lmnpPdf(await this.get(userId, propertyId, year), year)
  },

  async setSetup(userId: string, propertyId: string, data: SetupData) {
    await assertOwned(userId, propertyId)
    const deficits = data.deficits.filter((d) => d.amount > 0)
    if (deficits.some((d) => d.year >= data.openingYear || d.year < data.openingYear - 10)) {
      throw new AppError(400, `Les déficits reportables sont ceux des 10 années précédant ${data.openingYear}`)
    }
    const row = { openingYear: data.openingYear, deferredDepreciation: round2(data.deferredDepreciation), deficits }
    return prisma.lmnpSetup.upsert({ where: { propertyId }, create: { propertyId, ...row }, update: row })
  },

  async removeSetup(userId: string, propertyId: string) {
    await assertOwned(userId, propertyId)
    await prisma.lmnpSetup.deleteMany({ where: { propertyId } })
  },

  /** Répartit le prix (frais compris) selon la grille proposée, plus le mobilier : composants à ajuster ensuite. */
  async applyGrid(userId: string, propertyId: string, data: GridData) {
    await assertOwned(userId, propertyId)
    const existing = await prisma.lmnpAsset.count({ where: { propertyId, kind: { in: LMNP_GRID.map((g) => g.kind) } } })
    if (existing) throw new AppError(409, 'Le bien a déjà ses composants : modifiez-les, ou supprimez-les avant de reprendre la grille')
    const rows = LMNP_GRID.map((g) => ({ propertyId, kind: g.kind, label: g.label, amount: round2((data.price * g.pct) / 100), startDate: data.startDate, years: g.years }))
    // Le dernier composant absorbe l'arrondi
    rows[rows.length - 1].amount = round2(data.price - rows.slice(0, -1).reduce((s, r) => s + r.amount, 0))
    if (data.furniture > 0) rows.push({ propertyId, kind: 'FURNITURE', label: 'Mobilier et équipements', amount: round2(data.furniture), startDate: data.startDate, years: FURNITURE_YEARS })
    await prisma.lmnpAsset.createMany({ data: rows })
    return prisma.lmnpAsset.findMany({ where: { propertyId }, orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }] })
  },

  async createAsset(userId: string, propertyId: string, data: AssetData) {
    await assertOwned(userId, propertyId)
    return prisma.lmnpAsset.create({ data: { propertyId, ...data } })
  },

  /** Immobilise des travaux d'amélioration : une immobilisation à leur coût, mise en service à leur date. */
  async capitalize(userId: string, interventionId: string) {
    const i = await prisma.intervention.findUnique({ where: { id: interventionId }, include: { lmnpAsset: true } })
    if (!i) throw new AppError(404, 'Intervention introuvable')
    await assertOwned(userId, i.propertyId)
    if (i.lmnpAsset) throw new AppError(409, 'Ces travaux sont déjà immobilisés')
    return prisma.lmnpAsset.create({
      data: { propertyId: i.propertyId, kind: 'WORKS', label: i.title, amount: i.cost, startDate: i.date, years: WORKS_YEARS, interventionId: i.id },
    })
  },

  async updateAsset(userId: string, id: string, data: Partial<AssetData>) {
    await checkAsset(userId, id)
    return prisma.lmnpAsset.update({ where: { id }, data })
  },

  async removeAsset(userId: string, id: string) {
    await checkAsset(userId, id)
    await prisma.lmnpAsset.delete({ where: { id } })
  },
}
