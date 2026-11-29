import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import { Expenses } from './Expenses'
import { mockApi, renderWithProviders, property } from '../test/utils'

const render = (route = '/expenses') => renderWithProviders(<Routes><Route path="/expenses" element={<Expenses />} /></Routes>, route)

const expense = (over: Record<string, unknown> = {}) => ({
  id: 'e1', propertyId: 'p1', category: 'PROPERTY_TAX', label: 'Taxe foncière 2026', date: '2026-10-15T00:00:00.000Z',
  amount: 900, nonDeductibleAmount: 120, notes: null,
  property: { id: 'p1', name: 'T3 Lyon 3e', type: 'APARTMENT', fiscalRegime: 'NU' },
  documents: [{ id: 'd1', label: 'Avis 2026', category: 'PROPERTY_TAX', mimeType: 'application/pdf' }],
  tax: { code: 'DEDUCTIBLE', label: 'Déductible des revenus fonciers (hors part non déductible)', amount: 780 },
  ...over,
})
const list = (items: unknown[]) => ({ items, totals: { paid: 900, deductible: 780, nonDeductible: 120 }, years: [2026] })

afterEach(() => vi.restoreAllMocks())

describe('page Dépenses', () => {
  it('liste les dépenses avec le traitement fiscal, les justificatifs et les totaux', async () => {
    mockApi({ '/api/properties': [property()], '/api/expenses': list([expense()]) })
    render()
    expect(await screen.findByText('Taxe foncière 2026')).toBeInTheDocument()
    expect(screen.getByText(/dont 120,00 € non déductible/)).toBeInTheDocument()
    expect(screen.getByText(/hors part non déductible\) : 780,00 €/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Avis 2026/ })).toHaveAttribute('href', '/api/documents/d1/file')
    expect(screen.getByText('Déductible ou en charges').previousSibling).toHaveTextContent('780,00 €')
  })

  it('crée une dépense avec la part non déductible et filtre par l’URL', async () => {
    const fetchMock = mockApi({
      '/api/properties': [property()], '/api/expenses?propertyId=p1&year=2026': list([]), 'POST /api/expenses': expense(),
    })
    render('/expenses?property=p1&year=2026')
    expect(await screen.findByText('Aucune dépense pour ces filtres')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Nouvelle dépense/ }))
    fireEvent.change(screen.getByLabelText('Montant payé (€)'), { target: { value: '900' } })
    fireEvent.change(screen.getByLabelText('Dont part non déductible (€, facultatif)'), { target: { value: '1000' } })
    expect(screen.getByText('La part non déductible dépasse le montant payé.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Dont part non déductible (€, facultatif)'), { target: { value: '120' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true))
    const [, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST')!
    expect(JSON.parse(init!.body as string)).toMatchObject({ propertyId: 'p1', category: 'PROPERTY_TAX', label: 'Taxe foncière', amount: 900, nonDeductibleAmount: 120 })
  })
})
