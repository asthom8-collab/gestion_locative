import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { api, resetDb, prisma, createProperty, createTenant, createLease, createUser } from './helpers'
import { DEV_USER_ID } from '../src/lib/devUser'
import { landDeficit } from '../src/lib/taxReturn'

beforeEach(resetDb)
afterAll(() => prisma.$disconnect())

const d = (s: string) => new Date(`${s}T00:00:00.000Z`)

/** Échéance encaissée : 800 € de loyer + 50 € de provision sur charges. */
async function paid(leaseId: string, month: number, year = 2025, received = 850) {
  await prisma.rentPayment.create({
    data: {
      leaseId, periodMonth: month, periodYear: year, periodStart: d(`${year}-${String(month).padStart(2, '0')}-01`),
      periodEnd: d(`${year}-${String(month).padStart(2, '0')}-28`), rentAmount: 800, chargesAmount: 50, expectedAmount: 850,
      receivedAmount: received, paymentDate: d(`${year}-${String(month).padStart(2, '0')}-05`), status: received === 850 ? 'RECEIVED' : 'PARTIAL',
    },
  })
}
const expense = (propertyId: string, category: string, date: string, amount: number, nonDeductibleAmount = 0) =>
  prisma.expense.create({ data: { propertyId, category: category as never, label: category, date: d(date), amount, nonDeductibleAmount } })

async function loan(propertyId: string, interest: number, dates: string[]) {
  await prisma.loan.create({
    data: {
      propertyId, label: 'Prêt test', principal: 100_000, source: 'MANUAL',
      installments: { create: dates.map((date, i) => ({ rank: i + 1, date: d(date), amount: 500, principal: 500 - interest - 10, interest, insurance: 10, remaining: 90_000 })) },
    },
  })
}

/** Bien loué en 2025 avec dépenses de chaque ligne de la 2044. */
async function rentedFlat(over: Record<string, unknown> = {}) {
  const p = await createProperty(over)
  const t = await createTenant()
  const lease = await createLease(p.id, t.id)
  await paid(lease.id, 1)
  await paid(lease.id, 2, 2025, 425) // partiel : la moitié du loyer
  await paid(lease.id, 12, 2024) // encaissé en 2024 : hors année
  await expense(p.id, 'PROPERTY_TAX', '2025-10-15', 1000, 150)
  await expense(p.id, 'INSURANCE', '2025-03-01', 200)
  await expense(p.id, 'MANAGEMENT_FEES', '2025-06-01', 100)
  await expense(p.id, 'CONDO_FEES', '2025-04-01', 1200, 300)
  await expense(p.id, 'CONDO_FEES', '2024-04-01', 1000, 250)
  await expense(p.id, 'BORROWER_INSURANCE', '2025-01-10', 60)
  await prisma.intervention.create({ data: { propertyId: p.id, title: 'Chaudière', kind: 'HEATING' as never, date: d('2025-05-01'), cost: 500, fiscalNature: 'MAINTENANCE' } })
  await prisma.intervention.create({ data: { propertyId: p.id, title: 'Véranda', kind: 'OTHER' as never, date: d('2025-05-01'), cost: 9000, fiscalNature: 'CONSTRUCTION' } })
  await loan(p.id, 100, ['2025-01-05', '2025-02-05', '2026-01-05'])
  return p
}
const lineOf = (prop: { lines: { code: string; amount: number }[] }, code: string) => prop.lines.find((l) => l.code === code)?.amount

describe('déclaration : calculs', () => {
  it('déficit foncier : part des intérêts sur les revenus fonciers, le reste sur le revenu global dans le plafond', () => {
    expect(landDeficit(10_000, 3_000, 2_000, 10_700)).toEqual({ result: 5000, global: 0, land: 0 })
    // Intérêts inférieurs aux recettes : tout le déficit va au revenu global, dans le plafond
    expect(landDeficit(10_000, 14_000, 2_000, 10_700)).toEqual({ result: -6000, global: 6000, land: 0 })
    expect(landDeficit(10_000, 20_000, 3_000, 10_700)).toEqual({ result: -13000, global: 10700, land: 2300 })
    // Intérêts supérieurs aux recettes : leur excédent ne s'impute que sur les revenus fonciers
    expect(landDeficit(1_000, 4_000, 3_000, 10_700)).toEqual({ result: -6000, global: 4000, land: 2000 })
    expect(landDeficit(0, 12_000, 3_000, 10_700)).toEqual({ result: -15000, global: 10700, land: 4300 })
  })
})

describe('/api/tax/return', () => {
  it('location nue au réel : colonne de la 2044 ligne par ligne, déficit en 4BC, PDF', async () => {
    const p = await rentedFlat()
    const r = (await api().get('/api/tax/return/2025').expect(200)).body
    expect(r).toMatchObject({ scope: 'HOUSEHOLD', year: 2025, regimes: { land: 'REAL' }, members: [{ id: DEV_USER_ID, declarant: 1 }] })
    const col = r.land.properties[0]
    expect(col).toMatchObject({ property: { id: p.id }, regime: 'REAL', rented: true, share: 1 })
    expect(lineOf(col, '211')).toBe(1200) // 800 + 400 (partiel au prorata), hors provisions
    expect(lineOf(col, '221')).toBe(100)
    expect(lineOf(col, '222')).toBe(20)
    expect(lineOf(col, '223')).toBe(200)
    expect(lineOf(col, '224')).toBe(500) // la construction n'est pas déductible
    expect(lineOf(col, '227')).toBe(850)
    expect(lineOf(col, '229')).toBe(1200)
    expect(lineOf(col, '230')).toBe(250)
    expect(lineOf(col, '240')).toBe(2620)
    expect(lineOf(col, '250')).toBe(280) // 2 × (100 + 10) + assurance emprunteur à part 60
    expect(lineOf(col, '263')).toBe(1200 - 2620 - 280)
    // Déficit de 1 700 € (intérêts < recettes) : imputé sur le revenu global
    expect(r.boxes).toEqual([expect.objectContaining({ form: '2042', box: '4BC', amount: 1700 })])
    expect(r.warnings.some((w: string) => w.includes('4BD'))).toBe(true)

    const pdf = await api().get('/api/tax/return/2025/pdf').expect(200)
    expect(pdf.headers['content-type']).toBe('application/pdf')
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF')
  })

  it('micro-foncier : recettes brutes en 4BE ; Pinel : réel imposé', async () => {
    await rentedFlat()
    await api().put('/api/tax/profile/2024').send({ landRegime: 'MICRO', furnishedRegime: 'MICRO' }).expect(200)
    const r = (await api().get('/api/tax/return/2025').expect(200)).body
    expect(r.regimes.land).toBe('MICRO')
    expect(r.boxes).toEqual([expect.objectContaining({ box: '4BE', amount: 1200 })])

    await createProperty({ name: 'Pinel', fiscalRegime: 'PINEL' }).then((p) => expense(p.id, 'PROPERTY_TAX', '2025-10-01', 300))
    const pinel = (await api().get('/api/tax/return/2025').expect(200)).body
    expect(pinel.regimes.land).toBe('REAL')
    expect(pinel.boxes.map((b: { box: string }) => b.box)).toEqual(['4BC'])
    expect(pinel.warnings.some((w: string) => w.includes('Pinel'))).toBe(true)
  })

  it('intérêts payés avant la location : déduits, avec l’avertissement', async () => {
    const p = await createProperty({ name: 'VEFA' })
    await loan(p.id, 200, ['2025-03-05', '2025-04-05'])
    const r = (await api().get('/api/tax/return/2025').expect(200)).body
    const col = r.land.properties[0]
    expect(col).toMatchObject({ rented: false })
    expect(lineOf(col, '222')).toBe(0)
    expect(lineOf(col, '250')).toBe(420)
    // Déficit dû aux seuls intérêts : imputable sur les revenus fonciers seulement
    expect(r.boxes).toEqual([expect.objectContaining({ box: '4BB', amount: 420 })])
    expect(r.warnings.some((w: string) => w.includes('VEFA') && w.includes('destiné à la location'))).toBe(true)
    // Aucune donnée en 2023 : aucune colonne
    expect((await api().get('/api/tax/return/2023').expect(200)).body.land.properties).toEqual([])
  })

  it('foyer de deux comptes : invitation, régime du déclarant 1, meublé ventilé par déclarant', async () => {
    const claire = await createUser()
    await api().post('/api/tax/household/invite').send({ email: 'inconnu@local.dev' }).expect(404)
    const inv = (await api().post('/api/tax/household/invite').send({ email: 'CLAIRE@local.dev' }).expect(201)).body
    expect(inv).toMatchObject({ status: 'INVITED', declarant: 1, partner: { id: claire.id, name: 'Claire Copro' } })
    await api().post('/api/tax/household/invite').send({ email: 'claire@local.dev' }).expect(409)
    expect((await api(claire.cookie).get('/api/tax/household').expect(200)).body).toMatchObject({ status: 'TO_ACCEPT', declarant: 2 })
    await api().post('/api/tax/household/accept').expect(404) // seul le déclarant 2 accepte

    // Avant l'acceptation, chacun reste seul
    await api().put('/api/tax/profile/2025').send({ landRegime: 'REAL', furnishedRegime: 'MICRO' }).expect(200)
    expect((await api(claire.cookie).get('/api/tax/profile').expect(200)).body.profiles).toEqual([])
    expect((await api(claire.cookie).post('/api/tax/household/accept').expect(200)).body.status).toBe('LINKED')
    expect((await api(claire.cookie).get('/api/tax/profile').expect(200)).body.profiles).toEqual([{ year: 2025, landRegime: 'REAL', furnishedRegime: 'MICRO' }])

    // Meublé détenu à 60 / 40 par les deux déclarants
    const studio = await createProperty({ name: 'Studio', fiscalRegime: 'LMNP' })
    await api().put(`/api/properties/${studio.id}/owners`).send({ owners: [{ userId: DEV_USER_ID, share: 0.6 }, { userId: claire.id, share: 0.4 }] }).expect(200)
    const t = await createTenant()
    const lease = await createLease(studio.id, t.id, { type: 'FURNISHED' })
    await paid(lease.id, 3)
    for (const cookie of [undefined, claire.cookie]) {
      const r = (await (cookie ? api(cookie) : api()).get('/api/tax/return/2025').expect(200)).body
      expect(r.members.map((m: { declarant: number }) => m.declarant)).toEqual([1, 2])
      expect(r.furnished.properties[0]).toMatchObject({ share: 1, result: 850 })
      expect(r.boxes).toEqual([
        expect.objectContaining({ form: '2042-C-PRO', box: '5NI', declarant: 1, amount: 510 }),
        expect.objectContaining({ form: '2042-C-PRO', box: '5OI', declarant: 2, amount: 340 }),
      ])
    }
    // Quitter le foyer : chacun retrouve ses choix
    await api(claire.cookie).delete('/api/tax/household').expect(200)
    expect((await api(claire.cookie).get('/api/tax/profile').expect(200)).body.profiles).toEqual([])
    await api(claire.cookie).delete('/api/tax/household').expect(404)
  })

  it('copropriétaire d’un autre foyer : sa quote-part sur les biens partagés, sans régime', async () => {
    const claire = await createUser()
    const other = await createUser('autre@local.dev', 'Autre', 'Personne')
    const p = await rentedFlat()
    await rentedFlat({ name: 'Bien à moi seul' })
    await api().put(`/api/properties/${p.id}/owners`).send({ owners: [{ userId: DEV_USER_ID, share: 0.5 }, { userId: claire.id, share: 0.5 }] }).expect(200)

    const people = (await api().get('/api/tax/return/people').expect(200)).body
    expect(people).toEqual({ household: [{ id: DEV_USER_ID, name: 'Admin Test', declarant: 1 }], coOwners: [{ id: claire.id, name: 'Claire Copro' }] })
    const r = (await api().get(`/api/tax/return/2025?for=${claire.id}`).expect(200)).body
    expect(r).toMatchObject({ scope: 'CO_OWNER', regimes: { land: null }, boxes: [], members: [{ id: claire.id }] })
    expect(r.land.properties).toHaveLength(1)
    expect(r.land.properties[0]).toMatchObject({ share: 0.5, regime: null })
    expect(lineOf(r.land.properties[0], '211')).toBe(600)
    expect(lineOf(r.land.properties[0], '222')).toBe(10)
    // Le foyer de l'utilisateur : sa moitié du bien partagé et son autre bien
    const mine = (await api().get('/api/tax/return/2025').expect(200)).body
    expect(mine.land.properties.map((x: { share: number }) => x.share)).toEqual([1, 0.5])
    await api().get(`/api/tax/return/2025/pdf?for=${claire.id}`).expect(200)
    // Personne sans bien en commun
    await api().get(`/api/tax/return/2025?for=${other.id}`).expect(404)
    await api().get('/api/tax/return/1990x').expect(400)
  })
})
