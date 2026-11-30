import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { api, resetDb, prisma, createProperty, createUser, cookieFor } from './helpers'
import { pinelBase, pinelRates, pinelYear } from '../src/lib/pinel'

beforeEach(resetDb)
afterAll(() => prisma.$disconnect())

const d = (s: string) => new Date(`${s}T00:00:00.000Z`)
const inv = (over: Partial<Parameters<typeof pinelYear>[0]> = {}) => ({
  acquisitionDate: d('2024-03-15'), completionDate: d('2025-06-30'), costPrice: 250_000,
  initialYears: 9, extensions: 0, pinelPlus: false, ...over,
})

describe('Pinel : calcul de la réduction', () => {
  it('taux selon l’année d’acquisition, réduits en 2023 et 2024 hors Pinel +', () => {
    expect(pinelRates(2022, 6, false)).toEqual([12, 6, 3])
    expect(pinelRates(2022, 9, false)).toEqual([18, 3])
    expect(pinelRates(2023, 6, false)).toEqual([10.5, 4.5, 2.5])
    expect(pinelRates(2024, 9, false)).toEqual([12, 2])
    expect(pinelRates(2024, 9, true)).toEqual([18, 3])
  })

  it('base : 5 500 €/m², part du foyer, puis 300 000 € par an', () => {
    expect(pinelBase(250_000, 45, 1)).toBe(247_500)
    expect(pinelBase(200_000, 45, 0.5)).toBe(100_000)
    expect(pinelBase(800_000, 200, 0.5)).toBe(300_000)
  })

  it('VEFA acquise en 2024, achevée en 2025 : investissement en 7SE la 1re année, puis 1/9 par an', () => {
    const first = pinelYear(inv(), 45, 1, 2025)!
    expect(first).toMatchObject({ rank: 1, rate: 12, base: 247_500, reduction: 3300, box: '7SE', boxAmount: 247_500, startYear: 2025, endYear: 2033 })
    expect(first.notes.some((n) => n.includes('5 500 €/m²'))).toBe(true)
    expect(pinelYear(inv(), 45, 1, 2024)).toBeNull()
    expect(pinelYear(inv(), 45, 1, 2026)).toMatchObject({ rank: 2, reduction: 3300, boxAmount: 3300, box: null })
    expect(pinelYear(inv(), 45, 1, 2034)).toBeNull()
    // Prorogation de 3 ans : 2 %, 1/3 par an
    expect(pinelYear(inv({ extensions: 1 }), 45, 1, 2034)).toMatchObject({ phase: 1, rank: 1, rate: 2, reduction: 1650 })
  })

  it('Pinel + et reports des années antérieures (cases 2025)', () => {
    expect(pinelYear(inv({ pinelPlus: true, initialYears: 6 }), 45, 1, 2025)!.box).toBe('7VW')
    // Acquis en 2021, achevé en 2022, 6 ans : 4e année en 2025, report en 7JI
    const r = pinelYear(inv({ acquisitionDate: d('2021-05-01'), completionDate: d('2022-09-01'), costPrice: 200_000, initialYears: 6 }), 45, 1, 2025)!
    expect(r).toMatchObject({ rank: 4, box: '7JI', reduction: 4000, boxAmount: 4000 })
  })
})

describe('Pinel : saisie et déclaration', () => {
  it('enregistre l’investissement, donne l’échéancier et la case de la 2042-RICI', async () => {
    const p = await createProperty({ name: 'Pinel Test', fiscalRegime: 'PINEL' })
    // Sans investissement : avertissement
    let r = (await api().get('/api/tax/return/2025').expect(200)).body
    expect(r.warnings.some((w: string) => w.includes('investissement Pinel non renseigné'))).toBe(true)
    expect((await api().get('/api/tax/pinel').expect(200)).body[0].investment).toBeNull()

    await api().put(`/api/tax/pinel/${p.id}`).send({
      acquisitionDate: '2024-03-15', completionDate: null, costPrice: 250000, initialYears: 9, extensions: 0, pinelPlus: false,
    }).expect(200)
    r = (await api().get('/api/tax/return/2025').expect(200)).body
    expect(r.warnings.some((w: string) => w.includes('en construction'))).toBe(true)
    expect(r.pinel.items).toHaveLength(0)

    await api().put(`/api/tax/pinel/${p.id}`).send({
      acquisitionDate: '2024-03-15', completionDate: '2025-06-30', costPrice: 250000, initialYears: 9, extensions: 0, pinelPlus: false,
    }).expect(200)
    const list = (await api().get('/api/tax/pinel').expect(200)).body
    expect(list[0]).toMatchObject({ share: 1, base: 247500, startYear: 2025, total: 29700 })
    expect(list[0].schedule).toHaveLength(9)

    r = (await api().get('/api/tax/return/2025').expect(200)).body
    expect(r.boxes).toContainEqual(expect.objectContaining({ form: '2042-RICI', box: '7SE', amount: 247500 }))
    expect(r.pinel.items[0].year).toMatchObject({ reduction: 3300, rank: 1 })
    expect(r.pinel.total).toBe(3300)
    expect(r.warnings.some((w: string) => w.includes('10 000 €'))).toBe(true)

    // L'année suivante, sans bail dans les 12 mois de l'achèvement : avertissement
    r = (await api().get('/api/tax/return/2026').expect(200)).body
    expect(r.warnings.some((w: string) => w.includes('12 mois'))).toBe(true)

    const pdf = await api().get('/api/tax/return/2025/pdf').expect(200)
    expect(pdf.headers['content-type']).toMatch(/pdf/)

    await api().delete(`/api/tax/pinel/${p.id}`).expect(204)
    expect((await api().get('/api/tax/pinel').expect(200)).body[0].investment).toBeNull()
  })

  it('refuse une acquisition hors période, trop de prorogations, le bien d’un autre', async () => {
    const p = await createProperty({ fiscalRegime: 'PINEL' })
    const body = { acquisitionDate: '2024-03-15', completionDate: null, costPrice: 250000, initialYears: 9, extensions: 0, pinelPlus: false }
    await api().put(`/api/tax/pinel/${p.id}`).send({ ...body, acquisitionDate: '2025-01-10' }).expect(400)
    await api().put(`/api/tax/pinel/${p.id}`).send({ ...body, extensions: 2 }).expect(400)
    await api().put(`/api/tax/pinel/${p.id}`).send({ ...body, initialYears: 12 }).expect(400)
    const other = await createUser()
    await api(cookieFor(other.id)).put(`/api/tax/pinel/${p.id}`).send(body).expect(404)
  })
})
