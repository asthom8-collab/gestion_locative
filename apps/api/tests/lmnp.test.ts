import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { api, resetDb, prisma, createProperty, createTenant, createLease, createUser, cookieFor } from './helpers'
import { assetYear, firstYearFraction, lmnpYears, priorDeficitBox } from '../src/lib/lmnp'

beforeEach(resetDb)
afterAll(() => prisma.$disconnect())

const d = (s: string) => new Date(`${s}T00:00:00.000Z`)
const asset = (over: Record<string, unknown> = {}) => ({ kind: 'STRUCTURE' as const, label: 'Gros œuvre', amount: 100_000, startDate: d('2025-07-01'), years: 50, priorDepreciation: 0, ...over })

describe('LMNP au réel : amortissements et reports', () => {
  it('prorata de la 1re année en jours, base 360', () => {
    expect(firstYearFraction(d('2025-01-01'))).toBe(1)
    expect(firstYearFraction(d('2025-07-01'))).toBe(0.5)
    expect(firstYearFraction(d('2025-03-15'))).toBeCloseTo(286 / 360)
  })

  it('amortissement linéaire, reprise du cumul de la dernière liasse, fin du plan', () => {
    expect(assetYear(asset(), 2025)).toEqual({ before: 0, depreciation: 1000, after: 1000, net: 99_000 })
    expect(assetYear(asset(), 2026)).toMatchObject({ before: 1000, depreciation: 2000 })
    expect(assetYear(asset(), 2024)).toMatchObject({ depreciation: 0, net: 100_000 })
    // Mis en service en 2018, suivi ouvert en 2025 avec 14 000 € déjà amortis
    expect(assetYear(asset({ startDate: d('2018-01-01'), priorDepreciation: 14_000 }), 2025, 2025)).toMatchObject({ before: 14_000, depreciation: 2000, after: 16_000 })
    // Presque amorti : la dotation s'arrête à la valeur
    const furniture = asset({ amount: 10_000, years: 10, startDate: d('2015-01-01'), priorDepreciation: 9500 })
    expect(assetYear(furniture, 2025, 2025).depreciation).toBe(500)
    expect(assetYear(furniture, 2026, 2025)).toMatchObject({ depreciation: 0, net: 0 })
    expect(assetYear(asset({ kind: 'LAND', years: 0 }), 2025).depreciation).toBe(0)
  })

  it('l’amortissement ne crée pas de déficit : différé ; déficits reportés 10 ans', () => {
    const figures: Record<number, { receipts: number; charges: number }> = {
      2025: { receipts: 10_000, charges: 4000 }, 2026: { receipts: 10_000, charges: 2000 }, 2027: { receipts: 1000, charges: 3000 },
    }
    const ys = lmnpYears(
      { openingYear: 2025, deferredDepreciation: 3000, deficits: [{ year: 2020, amount: 1000 }, { year: 2014, amount: 500 }] },
      [asset({ amount: 50_000, years: 10, startDate: d('2020-01-01'), priorDepreciation: 25_000 })], (y) => figures[y], 2027,
    )
    // 2025 : 6 000 avant amortissement, 5 000 de dotation + 3 000 différés → 6 000 déduits, 2 000 différés
    expect(ys[0]).toMatchObject({ beforeDepreciation: 6000, depreciation: 5000, depreciationUsed: 6000, deferredAfter: 2000, result: 0 })
    // Le déficit de 2014 n'est plus reportable en 2025
    expect(ys[0].deficitsBefore).toEqual([{ year: 2020, amount: 1000 }])
    // 2026 : 8 000, 7 000 déduits, bénéfice 1 000 qui absorbe le déficit de 2020
    expect(ys[1]).toMatchObject({ depreciationUsed: 7000, deferredAfter: 0, result: 1000, deficitsUsed: 1000, deficitsAfter: [] })
    // 2027 : déficit de 2 000 hors amortissements ; la dotation est différée
    expect(ys[2]).toMatchObject({ result: -2000, depreciationUsed: 0, deferredAfter: 5000, deficitsAfter: [{ year: 2027, amount: 2000 }] })
  })

  it('cases des déficits antérieurs : 5GA (N-10) à 5GJ (N-1)', () => {
    expect(priorDeficitBox(2015, 2025)).toBe('5GA')
    expect(priorDeficitBox(2023, 2025)).toBe('5GI')
    expect(priorDeficitBox(2024, 2025)).toBe('5GJ')
    expect(priorDeficitBox(2014, 2025)).toBeNull()
  })
})

describe('LMNP au réel : saisie, déclaration et dossier', () => {
  async function studio() {
    const p = await createProperty({ name: 'Studio meublé', fiscalRegime: 'LMNP' })
    const t = await createTenant()
    const lease = await createLease(p.id, t.id, { type: 'FURNISHED' })
    for (let m = 1; m <= 12; m++) {
      const mo = String(m).padStart(2, '0')
      await prisma.rentPayment.create({ data: {
        leaseId: lease.id, periodMonth: m, periodYear: 2025, periodStart: d(`2025-${mo}-01`), periodEnd: d(`2025-${mo}-28`),
        rentAmount: 800, chargesAmount: 50, expectedAmount: 850, receivedAmount: 850, paymentDate: d(`2025-${mo}-05`), status: 'RECEIVED',
      } })
    }
    // Taxe foncière avec 100 € d'ordures ménagères refacturées : déduite en entier au réel BIC
    await prisma.expense.create({ data: { propertyId: p.id, category: 'PROPERTY_TAX', label: 'Taxe foncière', date: d('2025-10-15'), amount: 900, nonDeductibleAmount: 100 } })
    await prisma.expense.create({ data: { propertyId: p.id, category: 'INSURANCE', label: 'PNO', date: d('2025-02-01'), amount: 200 } })
    await prisma.loan.create({ data: {
      propertyId: p.id, label: 'Prêt test', principal: 100_000, source: 'MANUAL',
      installments: { create: Array.from({ length: 12 }, (_, i) => ({ rank: i + 1, date: d(`2025-${String(i + 1).padStart(2, '0')}-10`), amount: 500, principal: 390, interest: 100, insurance: 10, remaining: 90_000 })) },
    } })
    const works = await prisma.intervention.create({ data: {
      propertyId: p.id, title: 'Cuisine équipée', kind: 'CARPENTRY', date: d('2025-06-01'), cost: 3000, fiscalNature: 'IMPROVEMENT',
    } })
    return { p, works }
  }

  it('ouverture, grille de composants, travaux immobilisés : résultat, cases 5NA et 5GI, PDF', async () => {
    const { p, works } = await studio()
    await api().put('/api/tax/profile/2025').send({ landRegime: 'REAL', furnishedRegime: 'REAL' }).expect(200)

    // Sans ouverture : résultat provisoire et avertissements
    let list = (await api().get('/api/lmnp?year=2025').expect(200)).body
    expect(list[0]).toMatchObject({ opened: false, share: 1 })
    expect(list[0].accounts).toMatchObject({ receipts: 10_200, charges: 2420 })
    expect(list[0].warnings.some((w: string) => w.includes('non ouvert'))).toBe(true)
    expect(list[0].warnings.some((w: string) => w.includes('Cuisine équipée'))).toBe(true)

    await api().put(`/api/lmnp/${p.id}/setup`).send({ openingYear: 2025, deferredDepreciation: 1000, deficits: [{ year: 2023, amount: 500 }] }).expect(200)
    const grid = (await api().post(`/api/lmnp/${p.id}/grid`).send({ price: 200_000, startDate: '2018-01-01', furniture: 5000 }).expect(201)).body
    expect(grid.map((a: { kind: string; amount: number }) => [a.kind, a.amount])).toEqual([
      ['LAND', 30_000], ['STRUCTURE', 100_000], ['ROOF_FACADE', 20_000], ['INSTALLATIONS', 30_000], ['FITTINGS', 20_000], ['FURNITURE', 5000],
    ])
    await api().post(`/api/lmnp/${p.id}/grid`).send({ price: 200_000, startDate: '2018-01-01', furniture: 0 }).expect(409)
    // Reprise : le mobilier est entièrement amorti à fin 2024
    const furniture = grid.find((a: { kind: string }) => a.kind === 'FURNITURE')
    await api().put(`/api/lmnp/assets/${furniture.id}`).send({ ...furniture, priorDepreciation: 5000 }).expect(200)
    await api().put(`/api/lmnp/assets/${furniture.id}`).send({ ...furniture, priorDepreciation: 6000 }).expect(400)
    await api().post(`/api/lmnp/capitalize/${works.id}`).expect(201)
    await api().post(`/api/lmnp/capitalize/${works.id}`).expect(409)

    list = (await api().get('/api/lmnp?year=2025').expect(200)).body
    const c = list[0].current
    // Dotations : 2 000 + 800 + 1 500 + 2 000 + 0 + travaux 3 000 / 10 × 210 / 360 = 175
    expect(c).toMatchObject({ receipts: 10_200, charges: 2420, beforeDepreciation: 7780, depreciation: 6475, depreciationUsed: 7475, deferredAfter: 0, result: 305 })
    expect(c.deficitsAfter).toEqual([{ year: 2023, amount: 195 }])
    expect(list[0].warnings).toEqual([])

    const r = (await api().get('/api/tax/return/2025').expect(200)).body
    expect(r.boxes).toContainEqual(expect.objectContaining({ form: '2042-C-PRO', box: '5NA', amount: 305 }))
    expect(r.boxes).toContainEqual(expect.objectContaining({ form: '2042-C-PRO', box: '5GI', amount: 500 }))
    expect(r.furnished.properties[0].lines.find((l: { code: string }) => l.code === 'RES').amount).toBe(305)

    const pdf = await api().get(`/api/lmnp/${p.id}/pdf?year=2025`).expect(200)
    expect(pdf.headers['content-type']).toMatch(/pdf/)

    await api().delete(`/api/lmnp/assets/${furniture.id}`).expect(204)
    await api().delete(`/api/lmnp/${p.id}/setup`).expect(204)
    expect((await api().get('/api/lmnp?year=2025').expect(200)).body[0].opened).toBe(false)
  })

  it('refuse des déficits hors des 10 ans, une saisie invalide, le bien d’un autre', async () => {
    const { p } = await studio()
    await api().put(`/api/lmnp/${p.id}/setup`).send({ openingYear: 2025, deferredDepreciation: 0, deficits: [{ year: 2025, amount: 100 }] }).expect(400)
    await api().put(`/api/lmnp/${p.id}/setup`).send({ openingYear: 2025, deferredDepreciation: 0, deficits: [{ year: 2014, amount: 100 }] }).expect(400)
    await api().post(`/api/lmnp/${p.id}/assets`).send({ kind: 'FURNITURE', label: 'Lit', amount: -5, startDate: '2025-01-01', years: 7 }).expect(400)
    const other = await createUser()
    await api(cookieFor(other.id)).put(`/api/lmnp/${p.id}/setup`).send({ openingYear: 2025, deferredDepreciation: 0, deficits: [] }).expect(404)
    await api(cookieFor(other.id)).get(`/api/lmnp/${p.id}/pdf?year=2025`).expect(404)
    expect((await api(cookieFor(other.id)).get('/api/lmnp?year=2025').expect(200)).body).toEqual([])
  })
})
