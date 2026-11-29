import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { api, resetDb, prisma, createProperty, createUser } from './helpers'
import { fakeLoanPdf } from './loanPdf'
import { parseAmount, parseLoanPdf } from '../src/lib/loanSchedulePdf'
import { generateSchedule, yearlySummary } from '../src/lib/loanSchedule'
import { DEV_USER_ID } from '../src/lib/devUser'

beforeEach(resetDb)
afterAll(() => prisma.$disconnect())

const importPdf = (propertyId: string, pdf: Buffer, extra = '', cookie?: string) =>
  (cookie ? api(cookie) : api()).post(`/api/loans/import?propertyId=${propertyId}&fileName=tableau.pdf${extra}`)
    .set('Content-Type', 'application/pdf').send(pdf)

describe('lecture du tableau d’amortissement', () => {
  it('lit les montants coupés aux milliers et contrôle le tableau', async () => {
    expect(parseAmount('52 000,00')).toBe(52000)
    expect(parseAmount('1234,56')).toBe(1234.56)
    expect(parseAmount('abc')).toBeNull()
    const r = await parseLoanPdf(await fakeLoanPdf({ principal: 150_000, months: 24 }))
    expect(r).toMatchObject({ label: 'PRET TEST', lender: 'BANQUE FICTIVE', reference: '123456/789', principal: 150000, durationMonths: 24,
      phases: [{ label: 'Amortissement', months: 24, rate: 1.2, firstRank: 1 }], checks: [] })
    expect(r.installments).toHaveLength(24)
    expect(r.installments[0]).toMatchObject({ rank: 1, remaining: expect.any(Number), interest: 150 })
    expect(r.installments[0].remaining).toBeGreaterThan(100_000) // « 143 » + « 834,xx » recollés
    expect(r.installments[23].remaining).toBe(0)
  })

  it('signale un total de période faux et une échéance manquante', async () => {
    const wrong = await parseLoanPdf(await fakeLoanPdf({ wrongTotal: true }))
    expect(wrong.checks).toEqual(expect.arrayContaining([expect.objectContaining({ level: 'error', message: expect.stringContaining('Total des intérêts de la période 2025') })]))
    const gap = await parseLoanPdf(await fakeLoanPdf({ dropRank: 5 }))
    expect(gap.checks.map((c) => c.message)).toEqual(expect.arrayContaining([
      expect.stringContaining('Échéances manquantes'), expect.stringContaining('Capital restant dû incohérent'),
    ]))
  })

  it('échéancier manuel et cumul par année selon la quote-part datée', () => {
    const rows = generateSchedule({ principal: 10_000, ratePct: 0, months: 10, firstDate: new Date('2025-10-31T00:00:00Z'), monthlyInsurance: 5 })
    expect(rows.map((r) => r.date.toISOString().slice(0, 10)).slice(0, 3)).toEqual(['2025-10-31', '2025-11-30', '2025-12-31'])
    expect(rows.reduce((s, r) => s + r.principal, 0)).toBeCloseTo(10_000, 6)
    expect(rows[9].remaining).toBe(0)
    const withRate = generateSchedule({ principal: 100_000, ratePct: 2.4, months: 240, firstDate: new Date('2026-01-05T00:00:00Z') })
    expect(withRate[0]).toMatchObject({ interest: 200, amount: 525.04 })
    expect(withRate[239].remaining).toBe(0)
    // 100 % jusqu'au 31/12/2025, puis 50 %
    const owners = [
      { userId: 'u', share: 1, startDate: null, endDate: new Date('2025-12-31T00:00:00Z') },
      { userId: 'u', share: 0.5, startDate: new Date('2026-01-01T00:00:00Z'), endDate: null },
    ]
    const years = yearlySummary(withRate.slice(0, 12).map((r) => ({ ...r, date: new Date(Date.UTC(2025, 6 + r.rank - 1, 5)) })), owners, 'u')
    expect(years.map((y) => y.count)).toEqual([6, 6])
    expect(years[0].share.interest).toBe(years[0].interest)
    expect(years[1].share.interest).toBeCloseTo(years[1].interest / 2, 2)
  })
})

describe('/api/loans', () => {
  it('aperçu, import avec le PDF rangé dans les documents, chiffres par année', async () => {
    const p = await createProperty()
    const pdf = await fakeLoanPdf()
    const preview = (await api().post('/api/loans/preview').set('Content-Type', 'application/pdf').send(pdf).expect(200)).body
    expect(preview).toMatchObject({ label: 'PRET TEST', principal: 12000, rate: 1.2, checks: [] })
    expect(preview.years.map((y: { year: number; count: number }) => [y.year, y.count])).toEqual([[2025, 6], [2026, 6]])
    expect(await prisma.loan.count()).toBe(0)

    const loan = (await importPdf(p.id, pdf, '&label=Prêt travaux').expect(201)).body
    expect(loan).toMatchObject({ label: 'Prêt travaux', source: 'PDF', principal: 12000, reference: '123456/789', rate: 1.2, count: 12,
      property: { id: p.id }, documents: [{ category: 'LOAN_SCHEDULE', mimeType: 'application/pdf' }] })
    expect(loan.installments).toHaveLength(12)
    expect(loan.years[0]).toMatchObject({ year: 2025, tax: { regime: 'REAL', deductible: true } })
    expect(loan.years[0].share.interest).toBe(loan.years[0].interest)
    const docs = (await api().get(`/api/documents?propertyId=${p.id}`).expect(200)).body
    expect(docs[0]).toMatchObject({ category: 'LOAN_SCHEDULE', loan: { id: loan.id, label: 'Prêt travaux' } })

    const list = (await api().get('/api/loans?year=2026').expect(200)).body
    expect(list.year).toBe(2026)
    expect(list.years).toEqual([2025, 2026])
    expect(list.items[0].installments).toBeUndefined()
    expect(list.items[0].year).toMatchObject({ year: 2026, count: 6 })
    expect(list.totals.interest).toBe(list.items[0].year.interest)
    expect(list.totals.deductibleShare).toBeCloseTo(list.items[0].year.interest, 2)
    expect((await api().get('/api/loans?year=2030').expect(200)).body.items[0].year).toBeNull()
  })

  it('refuse un doublon, remplace le tableau d’un prêt, rejette un tableau incohérent', async () => {
    const p = await createProperty()
    const loan = (await importPdf(p.id, await fakeLoanPdf()).expect(201)).body
    expect((await importPdf(p.id, await fakeLoanPdf()).expect(409)).body.error).toContain('déjà enregistré')
    const replaced = (await importPdf(p.id, await fakeLoanPdf({ months: 24 }), `&replace=${loan.id}`).expect(201)).body
    expect(replaced).toMatchObject({ id: loan.id, label: 'PRET TEST', count: 24 })
    expect(await prisma.loanInstallment.count()).toBe(24)
    expect(replaced.documents).toHaveLength(2) // l'ancien tableau reste en document

    const bad = (await importPdf(p.id, await fakeLoanPdf({ wrongTotal: true, principal: 5000 })).expect(422)).body
    expect(bad.error).toContain('rien n’a été enregistré')
    await importPdf(p.id, Buffer.from('pas un pdf')).expect(415)
    await importPdf(p.id, Buffer.from('%PDF-1.4 tronqué')).expect(422)
    await importPdf('inconnu', await fakeLoanPdf()).expect(404)
  })

  it('saisie manuelle, modification, suppression (le PDF reste)', async () => {
    const p = await createProperty({ fiscalRegime: 'LMNP' })
    const loan = (await api().post('/api/loans').send({
      propertyId: p.id, label: 'Prêt immo', principal: 100_000, rate: 2.4, durationMonths: 240, firstDate: '2026-01-05T00:00:00.000Z', monthlyInsurance: 20,
    }).expect(201)).body
    expect(loan).toMatchObject({ source: 'MANUAL', count: 240, rate: 2.4, lender: null })
    expect(loan.installments[0]).toMatchObject({ interest: 200, insurance: 20, amount: 545.04 })
    // Meublé sans choix du foyer : micro-BIC, rien à déduire
    expect(loan.years[0]).toMatchObject({ year: 2026, insurance: 240, tax: { regime: 'MICRO', deductible: false } })
    expect((await api().get('/api/loans?year=2026').expect(200)).body.totals.deductibleShare).toBe(0)

    const upd = (await api().patch(`/api/loans/${loan.id}`).send({ label: 'Prêt principal', lender: ' ', notes: 'Taux fixe' }).expect(200)).body
    expect(upd).toMatchObject({ label: 'Prêt principal', lender: null, notes: 'Taux fixe' })
    await api().post('/api/loans').send({ propertyId: p.id, label: 'X', principal: 0, rate: 1, durationMonths: 12, firstDate: '2026-01-05T00:00:00.000Z' }).expect(400)

    const imported = (await importPdf(p.id, await fakeLoanPdf()).expect(201)).body
    await api().delete(`/api/loans/${imported.id}`).expect(204)
    await api().get(`/api/loans/${imported.id}`).expect(404)
    expect(await prisma.document.count({ where: { category: 'LOAN_SCHEDULE', loanId: null } })).toBe(1)
  })

  it('compte la part de chaque copropriétaire et isole les prêts des autres', async () => {
    const p = await createProperty()
    const claire = await createUser()
    await prisma.ownership.updateMany({ where: { propertyId: p.id, userId: DEV_USER_ID }, data: { share: 0.4 } })
    await prisma.ownership.create({ data: { propertyId: p.id, userId: claire.id, share: 0.6 } })
    const loan = (await importPdf(p.id, await fakeLoanPdf()).expect(201)).body
    expect(loan.years[0].share.interest).toBeCloseTo(loan.years[0].interest * 0.4, 2)
    const seen = (await api(claire.cookie).get(`/api/loans/${loan.id}`).expect(200)).body
    expect(seen.years[0].share.interest).toBeCloseTo(loan.years[0].interest * 0.6, 2)

    const other = await createUser('autre@local.dev', 'Autre', 'Personne')
    expect((await api(other.cookie).get('/api/loans').expect(200)).body.items).toEqual([])
    await api(other.cookie).get(`/api/loans/${loan.id}`).expect(404)
    await api(other.cookie).patch(`/api/loans/${loan.id}`).send({ label: 'x' }).expect(404)
    await api(other.cookie).delete(`/api/loans/${loan.id}`).expect(404)
    await importPdf(p.id, await fakeLoanPdf(), '', other.cookie).expect(404)
    await api(other.cookie).post(`/api/documents?loanId=${loan.id}&category=LOAN_SCHEDULE&fileName=x.pdf`)
      .set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4')).expect(404)
  })
})
