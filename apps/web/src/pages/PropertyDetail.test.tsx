import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { PropertyDetail } from './PropertyDetail'
import { lease, mockApi, property, renderWithProviders } from '../test/utils'

afterEach(() => vi.restoreAllMocks())

const owner = { id: 'o1', userId: 'u1', share: 1, startDate: null, endDate: null, user: { id: 'u1', firstName: 'Admin', lastName: 'Test' } }
const render = () => renderWithProviders(<Routes><Route path="/properties/:id" element={<PropertyDetail />} /></Routes>, '/properties/p1')

describe('fiche du bien', () => {
  it('regroupe propriétaires, baux, documents, interventions, dépenses et emprunts, avec un lien vers chaque onglet', async () => {
    mockApi({
      '/api/properties/p1': property({ ownerships: [owner], leases: [lease()] }),
      '/api/documents?propertyId=p1': [{ id: 'd1', label: 'DPE 2024', category: 'DIAGNOSTIC', createdAt: '2025-02-01T00:00:00.000Z' }],
      '/api/interventions?propertyId=p1': { items: [{ id: 'i1', title: 'Fuite évier', date: '2025-03-10T00:00:00.000Z', kind: 'PLUMBING', status: 'DONE', cost: 180 }], totals: {}, years: [] },
      '/api/expenses?propertyId=p1': { items: [{ id: 'e1', label: 'Taxe foncière 2025', date: '2025-10-15T00:00:00.000Z', category: 'PROPERTY_TAX', amount: 900 }], totals: {}, years: [] },
      '/api/loans?propertyId=p1': { year: 2025, items: [{ id: 'k1', label: 'Prêt immobilier', lender: 'Banque test', principal: 150000, firstDate: '2024-01-05', lastDate: '2044-01-05' }], totals: {}, years: [] },
    })
    render()
    expect(await screen.findByRole('heading', { name: 'T3 Lyon 3e' })).toBeInTheDocument()
    const section = (title: string) => screen.getByRole('heading', { name: new RegExp(`^${title}`) }).closest('div.p-5') as HTMLElement
    expect(await screen.findByText('DPE 2024')).toBeInTheDocument()
    expect(within(section('Propriétaires')).getByText('Admin Test')).toBeInTheDocument()
    expect(within(section('Propriétaires')).getByRole('link', { name: /Tout voir/ })).toHaveAttribute('href', '/owners?property=p1')
    expect(within(section('Locations')).getByRole('link', { name: 'Jean Dupont' })).toHaveAttribute('href', '/leases/l1')
    expect(within(section('Documents')).getByRole('link', { name: /Tout voir/ })).toHaveAttribute('href', '/documents?property=p1')
    expect(await screen.findByText('Fuite évier')).toBeInTheDocument()
    expect(within(section('Interventions')).getByRole('link', { name: /Tout voir/ })).toHaveAttribute('href', '/interventions?property=p1')
    expect(await screen.findByText('Taxe foncière 2025')).toBeInTheDocument()
    expect(within(section('Dépenses')).getByRole('link', { name: /Tout voir/ })).toHaveAttribute('href', '/expenses?property=p1')
    expect(await screen.findByText('Prêt immobilier')).toBeInTheDocument()
    expect(within(section('Emprunts')).getByRole('link', { name: /Tout voir/ })).toHaveAttribute('href', '/loans?property=p1')
  })
})
