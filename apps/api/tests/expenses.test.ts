import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { api, resetDb, prisma, createProperty, createUser } from './helpers'
import { expenseTax } from '../src/lib/expenseTax'
import { choiceFor, regimeFor } from '../src/lib/taxRegime'
import { taxParameters } from '../src/lib/taxParameters'

beforeEach(resetDb)
afterAll(() => prisma.$disconnect())

const input = (propertyId: string, over: Record<string, unknown> = {}) => ({
  propertyId, category: 'PROPERTY_TAX', label: 'Taxe foncière 2026', date: '2026-10-15T00:00:00.000Z', amount: 900, ...over,
})
const add = (propertyId: string, over: Record<string, unknown> = {}, cookie?: string) =>
  (cookie ? api(cookie) : api()).post('/api/expenses').send(input(propertyId, over))

describe('/api/expenses', () => {
  it('saisit, modifie, filtre et supprime les dépenses, avec les totaux', async () => {
    const p = await createProperty()
    const p2 = await createProperty({ name: 'Studio', fiscalRegime: 'LMNP' })
    const e = (await add(p.id, { nonDeductibleAmount: 150, notes: ' ' }).expect(201)).body
    expect(e).toMatchObject({ category: 'PROPERTY_TAX', notes: null, property: { id: p.id }, documents: [],
      tax: { code: 'DEDUCTIBLE', amount: 750 } })
    await add(p.id, { category: 'INSURANCE', label: 'Assurance PNO', amount: 120, date: '2025-02-01T00:00:00.000Z' }).expect(201)
    // Meublé sans choix du foyer : micro-BIC, rien à déduire
    await add(p2.id, { category: 'CONDO_FEES', label: 'Provisions T1', amount: 300 }).expect(201)

    const all = (await api().get('/api/expenses').expect(200)).body
    expect(all.items).toHaveLength(3)
    expect(all.years).toEqual([2026, 2025])
    expect(all.totals).toEqual({ paid: 1320, deductible: 870, nonDeductible: 150 })
    expect((await api().get(`/api/expenses?year=2026&propertyId=${p.id}`).expect(200)).body.items).toHaveLength(1)
    expect((await api().get('/api/expenses?category=INSURANCE').expect(200)).body.items).toHaveLength(1)

    const upd = (await api().patch(`/api/expenses/${e.id}`).send({ nonDeductibleAmount: 900 }).expect(200)).body
    expect(upd.tax).toMatchObject({ code: 'NOT_DEDUCTIBLE', amount: 0 })
    await api().patch(`/api/expenses/${e.id}`).send({ amount: 100 }).expect(400)
    await api().delete(`/api/expenses/${e.id}`).expect(204)
    await api().get(`/api/expenses/${e.id}`).expect(404)
  })

  it('refuse les données invalides', async () => {
    const p = await createProperty()
    await add(p.id, { label: '' }).expect(400)
    await add(p.id, { amount: -1 }).expect(400)
    await add(p.id, { category: 'FOOD' }).expect(400)
    await add(p.id, { amount: 100, nonDeductibleAmount: 200 }).expect(400)
    await add('inconnu').expect(404)
  })

  it('isole les dépenses des biens d’un autre propriétaire', async () => {
    const p = await createProperty()
    const e = (await add(p.id).expect(201)).body
    const other = await createUser()
    expect((await api(other.cookie).get('/api/expenses').expect(200)).body.items).toEqual([])
    await add(p.id, {}, other.cookie).expect(404)
    await api(other.cookie).patch(`/api/expenses/${e.id}`).send({ amount: 1 }).expect(404)
    await api(other.cookie).delete(`/api/expenses/${e.id}`).expect(404)
    await api(other.cookie).post(`/api/documents?expenseId=${e.id}&category=PROPERTY_TAX&fileName=x.pdf`)
      .set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4')).expect(404)
  })

  it('rattache les justificatifs au bien, gardés si la dépense est supprimée ; part avec le bien', async () => {
    const p = await createProperty()
    const e = (await add(p.id).expect(201)).body
    const doc = (await api().post(`/api/documents?expenseId=${e.id}&category=PROPERTY_TAX&fileName=avis.pdf`)
      .set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4 avis')).expect(201)).body
    expect(doc).toMatchObject({ propertyId: p.id, expenseId: e.id, expense: { id: e.id, label: 'Taxe foncière 2026' } })
    await api().post(`/api/documents?expenseId=${e.id}&propertyId=${p.id}&category=OTHER&fileName=x.pdf`)
      .set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4')).expect(400)
    expect((await api().get(`/api/expenses/${e.id}`).expect(200)).body.documents).toHaveLength(1)
    await api().delete(`/api/expenses/${e.id}`).expect(204)
    expect((await api().get(`/api/documents?propertyId=${p.id}`).expect(200)).body[0]).toMatchObject({ id: doc.id, expenseId: null })

    await add(p.id).expect(201)
    await api().delete(`/api/properties/${p.id}`).expect(204)
    expect(await prisma.expense.count()).toBe(0)
  })
})

describe('/api/tax : régime du foyer et paramètres', () => {
  it('enregistre le choix par année, le reprend les années suivantes et avertit pour le Pinel', async () => {
    const empty = (await api().get('/api/tax/profile').expect(200)).body
    expect(empty).toEqual({ profiles: [], defaults: { landRegime: 'REAL', furnishedRegime: 'MICRO', fromYear: null }, warnings: [] })

    const p = await createProperty({ fiscalRegime: 'PINEL' })
    await api().put('/api/tax/profile/2024').send({ landRegime: 'MICRO', furnishedRegime: 'MICRO' }).expect(200)
    const r = (await api().put('/api/tax/profile/2026').send({ landRegime: 'REAL', furnishedRegime: 'REAL' }).expect(200)).body
    expect(r.profiles).toEqual([
      { year: 2024, landRegime: 'MICRO', furnishedRegime: 'MICRO' },
      { year: 2026, landRegime: 'REAL', furnishedRegime: 'REAL' },
    ])
    expect(r.warnings[0]).toMatch(/Pinel impose le réel/)
    // Pinel : réel même si le foyer a choisi le micro-foncier
    const e = (await add(p.id, { date: '2025-03-01T00:00:00.000Z' }).expect(201)).body
    expect(e.tax.code).toBe('DEDUCTIBLE')

    await api().put('/api/tax/profile/2024').send({ landRegime: 'REAL', furnishedRegime: 'MICRO' }).expect(200)
    expect((await api().delete('/api/tax/profile/2024').expect(200)).body.profiles).toHaveLength(1)
    await api().delete('/api/tax/profile/2024').expect(404)
    await api().put('/api/tax/profile/1999').send({ landRegime: 'REAL', furnishedRegime: 'MICRO' }).expect(400)
    await api().put('/api/tax/profile/2026').send({ landRegime: 'AUTRE', furnishedRegime: 'MICRO' }).expect(400)

    const other = await createUser()
    expect((await api(other.cookie).get('/api/tax/profile').expect(200)).body.profiles).toEqual([])
  })

  it('donne les seuils par année, la dernière année relue reprise « à confirmer »', async () => {
    const list = (await api().get('/api/tax/parameters').expect(200)).body
    expect(list.map((p: { year: number }) => p.year)).toEqual(expect.arrayContaining([2025, 2024]))
    expect(taxParameters(2025)).toMatchObject({ confirmed: true, microFoncier: { ceiling: 15000, allowance: 0.3 }, microBicTourismUnrated: { ceiling: 15000 } })
    expect(taxParameters(2024).microBicTourismRated).toEqual({ ceiling: 188700, allowance: 0.71 })
    expect(taxParameters(2030)).toMatchObject({ year: 2030, confirmed: false, microBicLongTerm: { ceiling: 77700, allowance: 0.5 } })
  })
})

describe('règles : régime et dépenses', () => {
  it('choix applicable et régime du bien', () => {
    const profiles = [{ year: 2023, landRegime: 'MICRO', furnishedRegime: 'REAL' }, { year: 2025, landRegime: 'REAL', furnishedRegime: 'MICRO' }] as const
    expect(choiceFor([...profiles], 2022)).toEqual({ landRegime: 'REAL', furnishedRegime: 'MICRO', fromYear: null })
    expect(choiceFor([...profiles], 2024)).toMatchObject({ landRegime: 'MICRO', fromYear: 2023 })
    expect(choiceFor([...profiles], 2030)).toMatchObject({ furnishedRegime: 'MICRO', fromYear: 2025 })
    const micro = { landRegime: 'MICRO', furnishedRegime: 'MICRO', fromYear: 2020 } as const
    expect(regimeFor('PINEL', micro)).toBe('REAL')
    expect(regimeFor('NU', micro)).toBe('MICRO')
    expect(regimeFor('LMNP', { ...micro, furnishedRegime: 'REAL' })).toBe('REAL')
  })

  it('dépense : déductible au réel hors part non déductible, rien au micro', () => {
    const e = { amount: 1000, nonDeductibleAmount: 200, category: 'PROPERTY_TAX' } as const
    expect(expenseTax(e, 'NU', 'REAL')).toMatchObject({ code: 'DEDUCTIBLE', amount: 800, label: expect.stringMatching(/hors part/) })
    expect(expenseTax({ ...e, nonDeductibleAmount: 0 }, 'LMNP', 'REAL')).toMatchObject({ code: 'DEDUCTIBLE', amount: 1000, label: 'Charge déductible' })
    expect(expenseTax(e, 'LMNP', 'MICRO')).toMatchObject({ code: 'NONE', amount: 0 })
  })
})
