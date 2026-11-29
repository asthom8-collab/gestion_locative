import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { Loans } from './Loans'
import { monthlyPayment } from '../components/loans/LoanManualModal'
import { mockApi, renderWithProviders, property, reply } from '../test/utils'

const render = (route = '/loans?year=2026') => renderWithProviders(<Routes><Route path="/loans" element={<Loans />} /></Routes>, route)

const year = (over: Record<string, unknown> = {}) => ({
  year: 2026, paid: 14_812.40, principal: 11_701.95, interest: 3110.45, insurance: 0, remaining: 231_480.10, count: 12,
  share: { interest: 3110.45, insurance: 0 }, tax: { regime: 'REAL', deductible: true, label: 'Déductible des revenus fonciers (ligne 250 de la 2044)' },
  ...over,
})
const loan = (over: Record<string, unknown> = {}) => ({
  id: 'k1', propertyId: 'p1', label: 'Prêt principal', lender: 'Banque', reference: '123/456', principal: 250_000, durationMonths: 300,
  rate: 1.3, source: 'PDF', phases: null, notes: null, property: { id: 'p1', name: 'T3 Lyon 3e', fiscalRegime: 'NU' },
  documents: [{ id: 'd1', label: 'Tableau d’amortissement — Prêt principal', category: 'LOAN_SCHEDULE', mimeType: 'application/pdf' }],
  firstDate: '2020-01-03T00:00:00.000Z', lastDate: '2050-03-05T00:00:00.000Z', count: 364, totalInterest: 66_000,
  ...over,
})
const list = (items: unknown[]) => ({ year: 2026, items, totals: { paid: 14_812.40, interest: 3110.45, insurance: 0, deductibleShare: 3110.45 }, years: [2025, 2026] })
const preview = (over: Record<string, unknown> = {}) => ({
  label: 'PRET TEST', lender: 'BANQUE FICTIVE', reference: '123456/789', principal: 12_000, durationMonths: 12, rate: 1.2,
  phases: [{ label: 'Amortissement', months: 12, rate: 1.2, firstRank: 1 }],
  installments: [
    { rank: 1, date: '2025-07-05T00:00:00.000Z', amount: 1006.51, principal: 994.51, interest: 12, insurance: 0, remaining: 11_005.49, deferredInterest: 0 },
    { rank: 12, date: '2026-06-05T00:00:00.000Z', amount: 1006.51, principal: 1005.5, interest: 1.01, insurance: 0, remaining: 0, deferredInterest: 0 },
  ],
  checks: [],
  years: [{ year: 2025, paid: 6039.06, principal: 5970, interest: 69.06, insurance: 0, remaining: 6030, count: 6 }],
  ...over,
})
const pdf = () => new File(['%PDF-1.4'], 'tableau.pdf', { type: 'application/pdf' })

afterEach(() => vi.restoreAllMocks())

describe('page Emprunts', () => {
  it('liste les prêts avec les intérêts de l’année et ouvre la fiche', async () => {
    mockApi({
      '/api/properties': [property()], '/api/loans?year=2026': list([loan({ year: year() })]),
      '/api/loans/k1': loan({ years: [year({ year: 2025, interest: 3402.80 }), year()], installments: [] }),
    })
    render()
    expect(await screen.findByText('Prêt principal')).toBeInTheDocument()
    expect(screen.getByText('3 110,45 € d’intérêts')).toBeInTheDocument()
    expect(screen.getByText('Votre part déductible').previousSibling).toHaveTextContent('3 110,45 €')
    fireEvent.click(screen.getByText('Prêt principal'))
    const dialog = (await screen.findByText('Intérêts sur toute la durée')).closest('div.bg-white') as HTMLElement
    expect(within(dialog).getByText('3 402,80 €')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /Tableau d’amortissement/ })).toHaveAttribute('href', '/api/documents/d1/file')
  })

  it('importe un tableau après l’aperçu et ses contrôles', async () => {
    const fetchMock = mockApi({
      '/api/properties': [property()], '/api/loans?year=2026': list([]),
      'POST /api/loans/preview': preview(), 'POST /api/loans/import?propertyId=p1&fileName=tableau.pdf&label=PRET+TEST': loan(),
    })
    render()
    fireEvent.click((await screen.findAllByRole('button', { name: /Importer un tableau/ }))[0])
    fireEvent.change(screen.getByLabelText('Bien financé'), { target: { value: 'p1' } })
    fireEvent.change(screen.getByLabelText('Tableau d’amortissement (PDF de la banque)'), { target: { files: [pdf()] } })
    expect(await screen.findByText(/Tableau vérifié/)).toBeInTheDocument()
    expect(screen.getByText('12 000,00 €')).toBeInTheDocument()
    expect(screen.getByLabelText('Nom du prêt')).toHaveValue('PRET TEST')
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le prêt' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u).startsWith('/api/loans/import'))).toBe(true))
  })

  it('bloque l’enregistrement d’un tableau incohérent et affiche les erreurs de l’API', async () => {
    mockApi({
      '/api/properties': [property()], '/api/loans?property=p1&year=2026': list([]),
      'POST /api/loans/preview': preview({ checks: [{ level: 'error', message: 'Total des intérêts de la période 2025 : 70,06 € dans le PDF, 69,06 € lus' }] }),
    })
    render('/loans?property=p1&year=2026')
    expect(await screen.findByText('Aucun prêt pour ce bien')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /Importer un tableau/ })[0])
    fireEvent.change(screen.getByLabelText('Tableau d’amortissement (PDF de la banque)'), { target: { files: [pdf()] } })
    expect(await screen.findByText(/70,06 € dans le PDF/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enregistrer le prêt' })).toBeDisabled()
  })

  it('affiche le refus de l’API à la lecture du PDF', async () => {
    mockApi({
      '/api/properties': [property()], '/api/loans?year=2026': list([]),
      'POST /api/loans/preview': reply(422, { error: 'Tableau d’amortissement non reconnu' }),
    })
    render()
    fireEvent.click((await screen.findAllByRole('button', { name: /Importer un tableau/ }))[0])
    fireEvent.change(screen.getByLabelText('Tableau d’amortissement (PDF de la banque)'), { target: { files: [pdf()] } })
    expect(await screen.findByText('Tableau d’amortissement non reconnu')).toBeInTheDocument()
  })

  it('saisie manuelle : échéance calculée et envoi', async () => {
    expect(monthlyPayment(100_000, 2.4, 240)).toBeCloseTo(525.04, 2)
    expect(monthlyPayment(12_000, 0, 12)).toBe(1000)
    const fetchMock = mockApi({ '/api/properties': [property()], '/api/loans?year=2026': list([]), 'POST /api/loans': loan({ source: 'MANUAL' }) })
    render()
    fireEvent.click(await screen.findByRole('button', { name: /Saisir un prêt sans tableau/ }))
    fireEvent.change(screen.getByLabelText('Bien financé'), { target: { value: 'p1' } })
    fireEvent.change(screen.getByLabelText('Nom du prêt'), { target: { value: 'Prêt immo' } })
    fireEvent.change(screen.getByLabelText('Montant emprunté (€)'), { target: { value: '100000' } })
    fireEvent.change(screen.getByLabelText('Taux nominal annuel (%)'), { target: { value: '2.4' } })
    fireEvent.change(screen.getByLabelText('Durée (mois)'), { target: { value: '240' } })
    fireEvent.change(screen.getByLabelText('1re échéance'), { target: { value: '2026-01-05' } })
    expect(screen.getByText('525,04 €')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([u, i]) => u === '/api/loans' && i?.method === 'POST')).toBe(true))
    const [, init] = fetchMock.mock.calls.find(([u, i]) => u === '/api/loans' && i?.method === 'POST')!
    expect(JSON.parse(init!.body as string)).toMatchObject({ propertyId: 'p1', label: 'Prêt immo', principal: 100000, rate: 2.4, durationMonths: 240, monthlyInsurance: 0 })
  })
})
