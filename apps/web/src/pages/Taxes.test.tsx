import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { Taxes } from './Taxes'
import { mockApi, renderWithProviders } from '../test/utils'

const thisYear = new Date().getFullYear()
const state = (profiles: unknown[] = [], warnings: string[] = []) => ({ profiles, defaults: { landRegime: 'REAL', furnishedRegime: 'MICRO', fromYear: null }, warnings })

afterEach(() => vi.restoreAllMocks())

describe('page Impôts', () => {
  it('affiche les choix du foyer, les avertissements, et enregistre un choix pour l’année', async () => {
    const fetchMock = mockApi({
      '/api/tax/profile': state([{ year: 2024, landRegime: 'MICRO', furnishedRegime: 'REAL' }], ['Micro-foncier choisi alors que vous avez un bien Pinel']),
      [`PUT /api/tax/profile/${thisYear - 1}`]: state([{ year: 2024, landRegime: 'MICRO', furnishedRegime: 'REAL' }, { year: thisYear - 1, landRegime: 'REAL', furnishedRegime: 'REAL' }]),
    })
    renderWithProviders(<Taxes />)
    expect(await screen.findByText(/alors que vous avez un bien Pinel/)).toBeInTheDocument()
    expect(screen.getByText('Micro-foncier', { selector: 'td' })).toBeInTheDocument()
    // L'année déclarée cette année reprend le choix de 2024 (meublé au réel) ; on passe le foncier au réel
    expect(screen.getByRole('radio', { name: 'Réel (liasse 2031)' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Réel (2044)' }))
    fireEvent.click(screen.getByRole('button', { name: `Enregistrer à partir de ${thisYear - 1}` }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true))
    const [, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'PUT')!
    expect(JSON.parse(init!.body as string)).toEqual({ landRegime: 'REAL', furnishedRegime: 'REAL' })
    expect(await screen.findByText(String(thisYear - 1), { selector: 'td' })).toBeInTheDocument()
  })
})
