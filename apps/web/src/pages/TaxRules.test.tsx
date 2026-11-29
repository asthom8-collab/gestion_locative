import { describe, it, expect } from 'vitest'
import { screen, within } from '@testing-library/react'
import { TaxRules } from './TaxRules'
import { mockApi, renderWithProviders } from '../test/utils'

const params = (year: number, confirmed = true) => ({
  year, confirmed, microFoncier: { ceiling: 15000, allowance: 0.3 }, microBicLongTerm: { ceiling: 77700, allowance: 0.5 },
  microBicTourismRated: { ceiling: 77700, allowance: 0.5 }, microBicTourismUnrated: { ceiling: 15000, allowance: 0.3 },
  landDeficitCap: 10700, landDeficitCapEnergy: 21400, managementFlatFee: 20,
})

describe('page Règles fiscales', () => {
  it('présente le régime du foyer, les natures, le tableau par régime, les dépenses, les seuils et les sources', async () => {
    mockApi({ '/api/tax/parameters': [params(2026, false), params(2025)] })
    renderWithProviders(<TaxRules />)
    expect(screen.getByText(/vaut pour tout le foyer fiscal/)).toBeInTheDocument()
    // Les définitions sont celles de l'aide du formulaire
    expect(screen.getByText(/isolation, chauffage central, double vitrage/)).toBeInTheDocument()
    const commercial = screen.getByText('Location nue : local commercial').closest('tr')!
    expect(within(commercial).getByText('Non déductible*')).toBeInTheDocument()
    const lmnp = screen.getByText('Meublé (LMNP) au réel').closest('tr')!
    expect(within(lmnp).getAllByText('À amortir')).toHaveLength(2)
    expect(screen.getByText(/main-d’œuvre du propriétaire n’est jamais déductible/)).toBeInTheDocument()
    expect(screen.getByText(/Taxe d’enlèvement des ordures ménagères/)).toBeInTheDocument()
    const y2026 = (await screen.findByText('2026')).closest('tr')!
    expect(within(y2026).getByText('à confirmer')).toBeInTheDocument()
    expect(within(y2026).getAllByText(/abattement 30 %/)).toHaveLength(2)
    expect(screen.getByRole('link', { name: /BOI-RFPI-BASE-20-30-30/ })).toHaveAttribute('href', 'https://bofip.impots.gouv.fr/doctrine/BOI-RFPI-BASE-20-30-30')
  })
})
