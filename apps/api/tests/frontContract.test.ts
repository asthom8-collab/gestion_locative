import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { api, resetDb, prisma, createProperty, createTenant, createLease, createUser } from './helpers'
import { DEV_USER_ID } from '../src/lib/devUser'
import { notificationsService } from '../src/services/notifications'
import { fakeLoanPdf } from './loanPdf'

beforeEach(resetDb)
afterAll(() => prisma.$disconnect())

/**
 * Contrat avec le front : les champs que lisent les écrans (et que simulent les tests du front,
 * dans apps/web/src/test/utils.tsx et les *.test.tsx). Si l'un de ces tests casse, il faut mettre à jour
 * les types (apps/web/src/types) et les données simulées du front en même temps.
 */
const keys = (o: object) => Object.keys(o).sort()

describe('contrat API ↔ front', () => {
  it('biens, locataires et baux : champs et relations utilisés par les écrans', async () => {
    const p = await createProperty()
    const t = await createTenant()
    await createLease(p.id, t.id)

    const [property] = (await api().get('/api/properties').expect(200)).body
    expect(keys(property)).toEqual(expect.arrayContaining(
      ['id', 'name', 'address', 'zipCode', 'city', 'type', 'surface', 'fiscalRegime', 'irlQuarter', 'leases', 'ownerships']))
    expect(keys(property.leases[0])).toEqual(expect.arrayContaining(['id', 'active', 'tenant']))
    expect(keys(property.ownerships[0].user)).toEqual(['firstName', 'id', 'lastName'])

    const [tenant] = (await api().get('/api/tenants').expect(200)).body
    expect(keys(tenant)).toEqual(expect.arrayContaining(['id', 'firstName', 'lastName', 'email', 'phone', 'leases']))
    expect(keys(tenant.leases[0].property)).toEqual(['city', 'id', 'name'])

    const [lease] = (await api().get('/api/leases').expect(200)).body
    expect(keys(lease)).toEqual(expect.arrayContaining(
      ['id', 'propertyId', 'tenantId', 'type', 'startDate', 'endDate', 'rentAmount', 'chargesAmount', 'rentDayOfMonth', 'active']))
    // Pas de date de fin : null (et pas absent), le front teste `if (l.endDate)`
    expect(lease.endDate).toBeNull()
    expect(keys(lease.property)).toEqual(['address', 'city', 'id', 'name'])
    expect(keys(lease.tenant)).toEqual(['email', 'firstName', 'id', 'lastName'])
  })

  it('échéances : champs lus par la page Loyers et le tableau de bord', async () => {
    const p = await createProperty()
    const t = await createTenant()
    await createLease(p.id, t.id)
    await api().post('/api/rent-payments/generate').send({ year: 2026, month: 4 }).expect(201)

    const [rp] = (await api().get('/api/rent-payments?year=2026&month=4').expect(200)).body
    expect(keys(rp)).toEqual(expect.arrayContaining([
      'id', 'leaseId', 'periodYear', 'periodMonth', 'periodStart', 'periodEnd', 'rentAmount', 'chargesAmount',
      'expectedAmount', 'receivedAmount', 'paymentDate', 'status', 'dueDate', 'receipt', 'lease']))
    expect(rp.receipt).toBeNull()
    expect(['PENDING', 'RECEIVED', 'PARTIAL', 'LATE']).toContain(rp.status)
    // Le tableau de bord retrouve le type du bien via lease.property.id
    expect(rp.lease.property.id).toBe(p.id)
    expect(keys(rp.lease)).toEqual(['id', 'property', 'rentDayOfMonth', 'tenant'])
  })

  it('fiche du bail : bail, bien complet, locataire complet, et échéances filtrées par bail', async () => {
    const p = await createProperty()
    const t = await createTenant({ phone: '0601020304' })
    const l = await createLease(p.id, t.id)
    await api().post('/api/rent-payments/generate').send({ year: 2026, month: 4 }).expect(201)

    const lease = (await api().get(`/api/leases/${l.id}`).expect(200)).body
    expect(keys(lease)).toEqual(expect.arrayContaining(['id', 'type', 'startDate', 'endDate', 'rentAmount', 'chargesAmount', 'rentDayOfMonth', 'active', 'property', 'tenant']))
    expect(lease.property).toMatchObject({ id: p.id, type: 'APARTMENT', zipCode: '69003' })
    expect(lease.tenant).toMatchObject({ id: t.id, email: 'jean.dupont@example.com', phone: '0601020304' })

    const payments = (await api().get(`/api/rent-payments?leaseId=${l.id}`).expect(200)).body
    expect(payments).toHaveLength(1)
    expect(payments[0]).toMatchObject({ leaseId: l.id, periodYear: 2026, periodMonth: 4 })
    expect(payments[0].status).toBeDefined()
  })

  it('profil : champs de la page Paramètres et de la barre latérale', async () => {
    const me = (await api().get('/api/me').expect(200)).body
    expect(keys(me)).toEqual(expect.arrayContaining(['id', 'email', 'firstName', 'lastName', 'role', 'address', 'zipCode', 'city', 'mustChangePassword', 'hasSignature',
      'notifyDaysBefore', 'notifyEmail', 'ntfyTopic', 'freeMobileUser', 'hasFreeMobileKey']))
    expect(me).not.toHaveProperty('freeMobileKey')
    expect(me).not.toHaveProperty('signaturePath')
    expect(me).not.toHaveProperty('passwordHash')
  })

  it('phase 4 : révision IRL, charges et régularisation (types de apps/web/src/types, section Phase 4)', async () => {
    const p = await createProperty()
    const t = await createTenant()
    const lease = await createLease(p.id, t.id, { startDate: '2025-01-15T00:00:00.000Z', irlReference: 140, irlQuarter: 2, irlYear: 2024 })
    await api().put('/api/irl').send({ quarter: 2, year: 2025, value: 145.6 }).expect(200)
    expect(keys((await api().get('/api/irl')).body[0])).toEqual(expect.arrayContaining(['id', 'quarter', 'year', 'value']))

    const preview = (await api().get(`/api/leases/${lease.id}/revisions/preview?date=2026-01-15T00:00:00.000Z`).expect(200)).body
    expect(keys(preview)).toEqual(['computedRent', 'currentRent', 'effectiveDate', 'expectedIndex', 'lastRevisionDate', 'leaseId', 'missing', 'newIndex', 'nextRevisionDate', 'reference'])
    expect(keys(preview.newIndex)).toEqual(['quarter', 'value', 'year'])
    await api().post(`/api/leases/${lease.id}/revisions`).send({ effectiveDate: '2026-01-15T00:00:00.000Z' }).expect(201)
    const [rev] = (await api().get(`/api/leases/${lease.id}/revisions`)).body
    expect(keys(rev)).toEqual(expect.arrayContaining(['id', 'leaseId', 'effectiveDate', 'previousRent', 'newRent', 'previousIrlValue', 'previousIrlQuarter', 'previousIrlYear', 'newIrlValue', 'newIrlYear', 'createdAt']))
    const [listed] = (await api().get('/api/leases')).body
    expect(listed.rentRevisions).toEqual([{ effectiveDate: '2026-01-15T00:00:00.000Z' }])

    const charge = (await api().post('/api/charges').send({ propertyId: p.id, year: 2025, label: 'Eau', amount: 300 }).expect(201)).body
    expect(keys(charge)).toEqual(expect.arrayContaining(['id', 'propertyId', 'year', 'quarter', 'label', 'amount']))
    const reg = (await api().get(`/api/leases/${lease.id}/regularizations/preview?year=2025`).expect(200)).body
    expect(keys(reg)).toEqual(['charges', 'daysInYear', 'existing', 'missingMonths', 'occupiedDays', 'outdated', 'suggestedMonthlyCharges', 'totalCharged', 'totalCharges', 'totalReal', 'year', 'balance'].sort())
    expect(keys(reg.charges[0])).toEqual(['amount', 'id', 'label', 'occupiedDays', 'periodDays', 'quarter', 'share'])
    await api().post(`/api/leases/${lease.id}/regularizations`).send({ year: 2025 }).expect(201)
    const [saved] = (await api().get(`/api/leases/${lease.id}/regularizations`)).body
    expect(keys(saved)).toEqual(expect.arrayContaining(['id', 'leaseId', 'year', 'occupiedDays', 'daysInYear', 'totalCharged', 'totalReal', 'balance', 'sentAt', 'createdAt']))
    // Charge modifiée après coup : la régularisation enregistrée est signalée (OutdatedRegularization)
    await api().patch(`/api/charges/${charge.id}`).send({ amount: 400 }).expect(200)
    const [stale] = (await api().get('/api/charges/outdated-regularizations').expect(200)).body
    expect(keys(stale)).toEqual(['balance', 'createdAt', 'currentBalance', 'id', 'leaseId', 'propertyName', 'tenantName', 'year'])
    const [alloc] = (await api().get('/api/charges/allocation?year=2025').expect(200)).body
    expect(keys(alloc.tenants[0].regularization)).toEqual(['balance', 'currentBalance', 'id', 'outdated'])
  })

  it('notifications, quotes-parts datées et répartition des charges', async () => {
    const p = await createProperty()
    const t = await createTenant()
    await createLease(p.id, t.id, { startDate: '2025-01-01T00:00:00.000Z', irlReference: 140, irlQuarter: 2, irlYear: 2024 })
    await notificationsService.runRevisionReminders(new Date('2025-12-01'))
    const [n] = (await api().get('/api/notifications').expect(200)).body
    expect(keys(n)).toEqual(['body', 'createdAt', 'dueDate', 'id', 'kind', 'leaseId', 'link', 'readAt', 'title'])
    const owners = (await api().put(`/api/properties/${p.id}/owners`).send({ owners: [{ userId: DEV_USER_ID, share: 1, startDate: '2020-01-01' }] }).expect(200)).body
    expect(keys(owners[0])).toEqual(expect.arrayContaining(['id', 'userId', 'share', 'startDate', 'endDate', 'user']))
    await api().post('/api/charges').send({ propertyId: p.id, year: 2026, quarter: 1, label: 'Eau', amount: 100 }).expect(201)
    const [a] = (await api().get('/api/charges/allocation?year=2026').expect(200)).body
    expect(keys(a)).toEqual(['owners', 'propertyId', 'propertyName', 'tenants', 'total', 'vacancy'])
    expect(keys(a.owners[0])).toEqual(['amount', 'endDate', 'name', 'share', 'startDate', 'userId'])
    expect(keys(a.tenants[0])).toEqual(['balance', 'endDate', 'leaseId', 'missingMonths', 'occupiedDays', 'provisions', 'regularization', 'share', 'startDate', 'tenantName'])
    const [u] = (await api().get('/api/notifications/upcoming').expect(200)).body
    expect(keys(u)).toEqual(['anniversary', 'daysLeft', 'leaseId', 'propertyName', 'remindOn', 'sentAt', 'status', 'tenantName'])
  })

  it('interventions : champs lus par la page Interventions et la fiche du bail (types Intervention*)', async () => {
    const p = await createProperty()
    const l = await createLease(p.id, (await createTenant()).id)
    const created = (await api().post('/api/interventions').send({
      propertyId: p.id, leaseId: l.id, title: 'Fuite', kind: 'PLUMBING', date: '2026-03-12T00:00:00.000Z', cost: 100,
    }).expect(201)).body
    await api().post(`/api/documents?interventionId=${created.id}&category=INVOICE&fileName=f.pdf`)
      .set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4')).expect(201)
    const list = (await api().get('/api/interventions').expect(200)).body
    expect(keys(list)).toEqual(['items', 'totals', 'years'])
    expect(keys(list.totals)).toEqual(['deductible', 'depreciable', 'ownerCost', 'planned'])
    const [i] = list.items
    expect(keys(i)).toEqual(expect.arrayContaining(['id', 'propertyId', 'leaseId', 'title', 'kind', 'date', 'status', 'doneBy',
      'providerName', 'cost', 'paidBy', 'fiscalNature', 'notes', 'property', 'lease', 'documents', 'tax']))
    expect(i.providerName).toBeNull()
    expect(keys(i.property)).toEqual(['fiscalRegime', 'id', 'name', 'type'])
    expect(keys(i.lease.tenant)).toEqual(['firstName', 'id', 'lastName'])
    expect(keys(i.documents[0])).toEqual(['category', 'id', 'label', 'mimeType'])
    expect(keys(i.tax)).toEqual(['amount', 'code', 'label'])
    const [doc] = (await api().get('/api/documents').expect(200)).body
    expect(keys(doc.intervention)).toEqual(['date', 'id', 'title'])
  })

  it('emprunts : champs lus par le front (liste, fiche, aperçu)', async () => {
    const p = await createProperty()
    const pdf = await fakeLoanPdf()
    const preview = (await api().post('/api/loans/preview').set('Content-Type', 'application/pdf').send(pdf).expect(200)).body
    expect(keys(preview)).toEqual(['checks', 'durationMonths', 'installments', 'label', 'lender', 'phases', 'principal', 'rate', 'reference', 'years'])
    expect(keys(preview.years[0])).toEqual(['count', 'insurance', 'interest', 'paid', 'principal', 'remaining', 'year'])
    expect(keys(preview.phases[0])).toEqual(['firstRank', 'label', 'months', 'rate'])
    await api().post(`/api/loans/import?propertyId=${p.id}&fileName=t.pdf`).set('Content-Type', 'application/pdf').send(pdf).expect(201)
    const list = (await api().get('/api/loans?year=2025').expect(200)).body
    expect(keys(list)).toEqual(['items', 'totals', 'year', 'years'])
    expect(keys(list.totals)).toEqual(['deductibleShare', 'insurance', 'interest', 'paid'])
    const [l] = list.items
    expect(keys(l)).toEqual(expect.arrayContaining(['id', 'propertyId', 'label', 'lender', 'reference', 'principal', 'durationMonths', 'rate',
      'source', 'phases', 'notes', 'property', 'documents', 'firstDate', 'lastDate', 'count', 'totalInterest', 'year']))
    expect(keys(l.property)).toEqual(['fiscalRegime', 'id', 'name'])
    expect(keys(l.documents[0])).toEqual(['category', 'id', 'label', 'mimeType'])
    expect(keys(l.year)).toEqual(['count', 'insurance', 'interest', 'paid', 'principal', 'remaining', 'share', 'tax', 'year'])
    expect(keys(l.year.share)).toEqual(['insurance', 'interest'])
    expect(keys(l.year.tax)).toEqual(['deductible', 'label', 'regime'])
    const detail = (await api().get(`/api/loans/${l.id}`).expect(200)).body
    expect(keys(detail.installments[0])).toEqual(expect.arrayContaining(['rank', 'date', 'amount', 'principal', 'interest', 'insurance', 'remaining', 'deferredInterest']))
    const [doc] = (await api().get('/api/documents').expect(200)).body
    expect(keys(doc.loan)).toEqual(['id', 'label'])
  })

  it('déclaration et foyer fiscal : champs lus par le front', async () => {
    const claire = await createUser()
    const p = await createProperty()
    await api().post('/api/expenses').send({ propertyId: p.id, category: 'PROPERTY_TAX', label: 'TF', date: '2025-10-15T00:00:00.000Z', amount: 900 }).expect(201)
    const r = (await api().get('/api/tax/return/2025').expect(200)).body
    expect(keys(r)).toEqual(expect.arrayContaining(['boxes', 'furnished', 'land', 'members', 'regimes', 'scope', 'warnings', 'year']))
    expect(keys(r.members[0])).toEqual(['declarant', 'id', 'name'])
    expect(keys(r.regimes)).toEqual(['furnished', 'land'])
    expect(keys(r.land)).toEqual(['deficit', 'properties', 'totals'])
    expect(keys(r.land.totals)).toEqual(['charges', 'interest', 'receipts', 'result'])
    expect(keys(r.land.deficit)).toEqual(['global', 'land', 'result'])
    expect(keys(r.furnished)).toEqual(['properties', 'totals'])
    const [col] = r.land.properties
    expect(keys(col)).toEqual(['byMember', 'kind', 'lines', 'priorDeficits', 'property', 'regime', 'rented', 'result', 'share', 'warnings'])
    expect(keys(col.property)).toEqual(['address', 'city', 'id', 'name', 'nature', 'type', 'zipCode'])
    const tf = col.lines.find((l: { code: string }) => l.code === '227')
    expect(keys(tf)).toEqual(['amount', 'code', 'items', 'label'])
    expect(keys(tf.items[0])).toEqual(['amount', 'date', 'label', 'share'])
    expect(keys(r.boxes[0])).toEqual(['amount', 'box', 'form', 'label'])
    expect(keys((await api().get('/api/tax/return/people').expect(200)).body)).toEqual(['coOwners', 'household'])
    expect((await api().get('/api/tax/household').expect(200)).body).toEqual({ status: 'NONE' })
    const inv = (await api().post('/api/tax/household/invite').send({ email: 'claire@local.dev' }).expect(201)).body
    expect(keys(inv)).toEqual(['acceptedAt', 'declarant', 'id', 'partner', 'status'])
    expect(keys(inv.partner)).toEqual(['email', 'id', 'name'])
    expect(claire.id).toBe(inv.partner.id)
  })

  it('réduction Pinel : champs lus par le front', async () => {
    const p = await createProperty({ fiscalRegime: 'PINEL' })
    const saved = (await api().put(`/api/tax/pinel/${p.id}`).send({
      acquisitionDate: '2024-03-15', completionDate: '2025-06-30', costPrice: 200000, initialYears: 9, extensions: 1, pinelPlus: false,
    }).expect(200)).body
    expect(keys(saved)).toEqual(expect.arrayContaining(['acquisitionDate', 'completionDate', 'costPrice', 'extensions', 'id', 'initialYears', 'pinelPlus', 'propertyId']))
    const [e] = (await api().get('/api/tax/pinel').expect(200)).body
    expect(keys(e)).toEqual(['base', 'investment', 'property', 'rates', 'schedule', 'share', 'startYear', 'total'])
    expect(keys(e.property)).toEqual(['id', 'name', 'nature', 'surface'])
    expect(keys(e.schedule[0])).toEqual(['phaseLabel', 'rate', 'reduction', 'year'])
    const r = (await api().get('/api/tax/return/2025').expect(200)).body
    expect(keys(r.pinel)).toEqual(['items', 'total'])
    expect(keys(r.pinel.items[0])).toEqual(['property', 'share', 'year'])
    expect(keys(r.pinel.items[0].property)).toEqual(['id', 'name'])
    expect(keys(r.pinel.items[0].year)).toEqual(['base', 'box', 'boxAmount', 'boxLabel', 'endYear', 'notes', 'phase', 'phaseLabel', 'rank', 'rate', 'reduction', 'startYear', 'years'])
  })

  it('LMNP au réel : champs lus par le front', async () => {
    const p = await createProperty({ fiscalRegime: 'LMNP' })
    await api().put(`/api/lmnp/${p.id}/setup`).send({ openingYear: 2025, deferredDepreciation: 0, deficits: [{ year: 2023, amount: 100 }] }).expect(200)
    await api().post(`/api/lmnp/${p.id}/grid`).send({ price: 100000, startDate: '2020-01-01', furniture: 3000 }).expect(201)
    const [e] = (await api().get('/api/lmnp?year=2025').expect(200)).body
    expect(keys(e)).toEqual(['accounts', 'assets', 'current', 'history', 'opened', 'property', 'setup', 'share', 'warnings'])
    expect(keys(e.property)).toEqual(['address', 'city', 'id', 'name', 'nature', 'zipCode'])
    expect(keys(e.setup)).toEqual(['deferredDepreciation', 'deficits', 'openingYear'])
    expect(keys(e.accounts)).toEqual(['charges', 'lines', 'receipts', 'toCapitalize'])
    expect(keys(e.accounts.lines[0])).toEqual(['amount', 'code', 'items', 'label'])
    expect(keys(e.assets[0])).toEqual(expect.arrayContaining(['amount', 'id', 'interventionId', 'kind', 'label', 'priorDepreciation', 'startDate', 'year', 'years']))
    expect(keys(e.assets[0].year)).toEqual(['after', 'before', 'depreciation', 'net'])
    expect(keys(e.current)).toEqual(['beforeDepreciation', 'charges', 'deferredAfter', 'deferredBefore', 'deficitsAfter', 'deficitsBefore',
      'deficitsUsed', 'depreciation', 'depreciationUsed', 'receipts', 'result', 'year'])
  })

  it('dépenses et régime du foyer : champs lus par le front', async () => {
    const p = await createProperty()
    const created = (await api().post('/api/expenses').send({
      propertyId: p.id, category: 'PROPERTY_TAX', label: 'Taxe foncière', date: '2026-10-15T00:00:00.000Z', amount: 900, nonDeductibleAmount: 120,
    }).expect(201)).body
    await api().post(`/api/documents?expenseId=${created.id}&category=PROPERTY_TAX&fileName=tf.pdf`)
      .set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4')).expect(201)
    const list = (await api().get('/api/expenses').expect(200)).body
    expect(keys(list)).toEqual(['items', 'totals', 'years'])
    expect(keys(list.totals)).toEqual(['deductible', 'nonDeductible', 'paid'])
    const [e] = list.items
    expect(keys(e)).toEqual(expect.arrayContaining(['id', 'propertyId', 'category', 'label', 'date', 'amount', 'nonDeductibleAmount',
      'notes', 'property', 'documents', 'tax']))
    expect(keys(e.property)).toEqual(['fiscalRegime', 'id', 'name', 'type'])
    expect(keys(e.documents[0])).toEqual(['category', 'id', 'label', 'mimeType'])
    const [doc] = (await api().get('/api/documents').expect(200)).body
    expect(keys(doc.expense)).toEqual(['date', 'id', 'label'])

    const profile = (await api().put('/api/tax/profile/2026').send({ landRegime: 'REAL', furnishedRegime: 'MICRO' }).expect(200)).body
    expect(keys(profile)).toEqual(['defaults', 'profiles', 'warnings'])
    expect(keys(profile.profiles[0])).toEqual(['furnishedRegime', 'landRegime', 'year'])
    expect(keys(profile.defaults)).toEqual(['fromYear', 'furnishedRegime', 'landRegime'])
    const [params] = (await api().get('/api/tax/parameters').expect(200)).body
    expect(keys(params)).toEqual(['confirmed', 'landDeficitCap', 'landDeficitCapEnergy', 'managementFlatFee', 'microBicLongTerm',
      'microBicTourismRated', 'microBicTourismUnrated', 'microFoncier', 'year'])
    expect(keys(params.microFoncier)).toEqual(['allowance', 'ceiling'])
  })
})
