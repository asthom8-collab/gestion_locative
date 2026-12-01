import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { Lmnp } from './Lmnp'
import { mockApi, renderWithProviders } from '../test/utils'
import type { LmnpEntry } from '../types'

afterEach(() => vi.restoreAllMocks())

const year = new Date().getFullYear() - 1
const line = (code: string, label: string, amount: number) => ({ code, label, amount, items: [] })
const entry = (over: Partial<LmnpEntry> = {}): LmnpEntry => ({
  property: { id: 'p1', name: 'Studio meublé', address: '1 rue Test', zipCode: '69003', city: 'Lyon', nature: 'LMNP' },
  share: 1,
  opened: true,
  setup: { openingYear: year, deferredDepreciation: 1000, deficits: [{ year: year - 2, amount: 500 }] },
  accounts: {
    lines: [line('REC', 'Recettes', 10200), line('TAX', 'Impôts et taxes (taxe foncière)', 900), line('FIN', 'Intérêts et frais d’emprunt', 1320)],
    receipts: 10200, charges: 2220,
    toCapitalize: [{ id: 'i1', title: 'Cuisine équipée', date: `${year}-06-01`, amount: 3000 }],
  },
  assets: [{
    id: 'a1', kind: 'STRUCTURE', label: 'Gros œuvre', amount: 100000, startDate: '2018-01-01T00:00:00.000Z', years: 50, priorDepreciation: 14000,
    interventionId: null, year: { before: 14000, depreciation: 2000, after: 16000, net: 84000 },
  }],
  current: {
    year, receipts: 10200, charges: 2220, beforeDepreciation: 7980, depreciation: 2000, deferredBefore: 1000, depreciationUsed: 3000,
    deferredAfter: 0, result: 4980, deficitsBefore: [{ year: year - 2, amount: 500 }], deficitsUsed: 500, deficitsAfter: [],
  },
  history: [],
  warnings: ['Travaux « Cuisine équipée » (3 000 €) : amélioration à immobiliser (onglet LMNP).'],
  ...over,
})
const profile = { profiles: [{ year, landRegime: 'REAL', furnishedRegime: 'REAL' }], defaults: { landRegime: 'REAL', furnishedRegime: 'MICRO', fromYear: null }, warnings: [] }

describe('LMNP au réel', () => {
  it('résultat de l’année, immobilisations, travaux à immobiliser et dossier PDF', async () => {
    const fetchMock = mockApi({ [`/api/lmnp?year=${year}`]: [entry()], '/api/tax/profile': profile, 'POST /api/lmnp/capitalize/i1': { id: 'a2' } })
    renderWithProviders(<Lmnp />)
    expect(await screen.findByRole('heading', { name: 'Studio meublé' })).toBeInTheDocument()
    expect(screen.getByText('Bénéfice').closest('tr')).toHaveTextContent('4 980,00 €')
    expect(screen.getByText('Amortissements déduits (dans la limite du résultat)').closest('tr')).toHaveTextContent('3 000,00 €')
    expect(screen.getByText(/en case 5NA \/ 5OA/)).toBeInTheDocument()
    expect(screen.getByText('Gros œuvre').closest('tr')).toHaveTextContent('84 000,00 €')
    expect(screen.getByRole('link', { name: /Dossier pour le comptable/ })).toHaveAttribute('href', `/api/lmnp/p1/pdf?year=${year}`)
    expect(screen.queryByText(/micro-BIC en/)).not.toBeInTheDocument()
    // Détail des charges
    fireEvent.click(screen.getByText('Charges (hors amortissements)'))
    expect(screen.getByText('Intérêts et frais d’emprunt')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Immobiliser' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/lmnp/capitalize/i1', expect.objectContaining({ method: 'POST' })))
  })

  it('ouverture du suivi : reprise des différés et des déficits de la dernière liasse', async () => {
    const fetchMock = mockApi({
      [`/api/lmnp?year=${year}`]: [entry({ opened: false, assets: [], current: null, setup: { openingYear: year, deferredDepreciation: 0, deficits: [] } })],
      '/api/tax/profile': { ...profile, profiles: [] },
      'PUT /api/lmnp/p1/setup': {},
    })
    renderWithProviders(<Lmnp />)
    expect(await screen.findByText(/micro-BIC en/)).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: /Ouvrir le suivi/ }))
    fireEvent.change(screen.getByLabelText(/Amortissements réputés différés/), { target: { value: '1 250,50' } })
    fireEvent.change(screen.getByLabelText(`Déficit ${year - 3}`), { target: { value: '800' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/lmnp/p1/setup', expect.objectContaining({ method: 'PUT' })))
    const call = fetchMock.mock.calls.find(c => c[0] === '/api/lmnp/p1/setup')!
    expect(JSON.parse(call[1]!.body as string)).toEqual({ openingYear: year, deferredDepreciation: 1250.5, deficits: [{ year: year - 3, amount: 800 }] })
  })

  it('grille de composants : aperçu puis création', async () => {
    const fetchMock = mockApi({ [`/api/lmnp?year=${year}`]: [entry({ assets: [] })], '/api/tax/profile': profile, 'POST /api/lmnp/p1/grid': [] })
    renderWithProviders(<Lmnp />)
    fireEvent.click(await screen.findByRole('button', { name: 'Répartir le prix du bien' }))
    fireEvent.change(screen.getByLabelText(/Prix d’acquisition/), { target: { value: '200000' } })
    fireEvent.change(screen.getByLabelText(/Date de mise en location/), { target: { value: '2018-01-01' } })
    fireEvent.change(screen.getByLabelText(/Mobilier et équipements/), { target: { value: '5000' } })
    expect(screen.getByText('Gros œuvre').closest('tr')).toHaveTextContent('100 000,00 €')
    fireEvent.click(screen.getByRole('button', { name: 'Créer les composants' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/lmnp/p1/grid', expect.objectContaining({ method: 'POST' })))
    const call = fetchMock.mock.calls.find(c => c[0] === '/api/lmnp/p1/grid')!
    expect(JSON.parse(call[1]!.body as string)).toEqual({ price: 200000, startDate: '2018-01-01', furniture: 5000 })
  })
})
