import { describe, it, expect, vi, afterEach } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { Taxes } from './Taxes'
import { mockApi, renderWithProviders } from '../test/utils'

const thisYear = new Date().getFullYear()
const state = (profiles: unknown[] = [], warnings: string[] = []) => ({ profiles, defaults: { landRegime: 'REAL', furnishedRegime: 'MICRO', fromYear: null }, warnings })

afterEach(() => vi.restoreAllMocks())

const Y = thisYear - 1
const people = (coOwners: unknown[] = []) => ({ household: [{ id: 'u1', name: 'Admin Test', declarant: 1 }], coOwners })
const line = (code: string, label: string, amount: number, items: unknown[] = []) => ({ code, label, amount, items })
const taxReturn = (over: Record<string, unknown> = {}) => ({
  scope: 'HOUSEHOLD', year: Y, members: [{ id: 'u1', name: 'Admin Test', declarant: 1 }], regimes: { land: 'REAL', furnished: 'MICRO' },
  land: {
    properties: [{
      property: { id: 'p1', name: 'T3 Lyon', address: '1 rue Test', zipCode: '69003', city: 'Lyon', type: 'APARTMENT', nature: 'NU' },
      kind: 'LAND', regime: 'REAL', rented: true, share: 1, result: -1700, byMember: [], priorDeficits: [], warnings: [],
      lines: [line('211', 'Loyers bruts encaissés (hors charges)', 1200, [{ label: 'Loyer de 01/2025', date: '2025-01-05', amount: 800, share: 800 }]),
        line('240', 'Total des frais et charges', 2620), line('250', 'Intérêts et frais d’emprunt', 280), line('263', 'Revenu ou déficit du bien', -1700)],
    }],
    totals: { receipts: 1200, charges: 2620, interest: 280, result: -1700 }, deficit: { result: -1700, global: 1700, land: 0 },
  },
  furnished: { properties: [], totals: { receipts: 0, result: 0 } },
  pinel: { items: [], total: 0 },
  boxes: [{ form: '2042', box: '4BC', label: 'Déficit imputable sur le revenu global (plafond de 10700 €)', amount: 1700 }],
  warnings: ['Case 4BD (déficits fonciers des années antérieures non encore imputés) : à reprendre'],
  ...over,
})
const base = (over: Record<string, unknown> = {}) => ({
  '/api/tax/profile': state(), '/api/tax/household': { status: 'NONE' }, '/api/tax/return/people': people(), '/api/tax/pinel': [],
  [`/api/tax/return/${Y}`]: taxReturn(), ...over,
})

describe('page Impôts', () => {
  it('affiche les choix du foyer, les avertissements, et enregistre un choix pour l’année', async () => {
    const fetchMock = mockApi({
      ...base(),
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

  it('déclaration de l’année : cases, colonne de la 2044 dépliable, PDF, copropriétaire', async () => {
    mockApi(base({
      '/api/tax/return/people': people([{ id: 'c1', name: 'Claire Copro' }]),
      [`/api/tax/return/${Y}?for=c1`]: taxReturn({ scope: 'CO_OWNER', members: [{ id: 'c1', name: 'Claire Copro', declarant: 1 }], boxes: [], regimes: { land: null, furnished: null } }),
    }))
    renderWithProviders(<Taxes />)
    expect(await screen.findByText('4BC')).toBeInTheDocument()
    expect(screen.getByText(/Déficit imputable sur le revenu global/).closest('li')).toHaveTextContent('1 700,00 €')
    expect(screen.getByText(/Case 4BD/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Récapitulatif PDF/ })).toHaveAttribute('href', `/api/tax/return/${Y}/pdf`)
    fireEvent.click(screen.getByText('Loyers bruts encaissés (hors charges)'))
    expect(screen.getByText(/Loyer de 01\/2025/)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Pour'), { target: { value: 'c1' } })
    expect(await screen.findByText(/Chiffres de/)).toHaveTextContent('Claire Copro')
    expect(screen.queryByText('4BC')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Récapitulatif PDF/ })).toHaveAttribute('href', `/api/tax/return/${Y}/pdf?for=c1`)
  })

  it('foyer fiscal : invitation, puis acceptation par le déclarant 2', async () => {
    const fetchMock = mockApi(base({
      'POST /api/tax/household/invite': { status: 'INVITED', id: 'h1', declarant: 1, partner: { id: 'c1', name: 'Claire Copro', email: 'claire@local.dev' } },
    }))
    renderWithProviders(<Taxes />)
    fireEvent.change(await screen.findByLabelText('E-mail de connexion de l’autre déclarant'), { target: { value: 'claire@local.dev' } })
    fireEvent.click(screen.getByRole('button', { name: 'Inviter' }))
    expect(await screen.findByText(/Invitation envoyée à/)).toHaveTextContent('Claire Copro')
    const [, init] = fetchMock.mock.calls.find(([u]) => u === '/api/tax/household/invite')!
    expect(JSON.parse(init!.body as string)).toEqual({ email: 'claire@local.dev' })
  })

  it('foyer fiscal : invitation reçue à accepter', async () => {
    const fetchMock = mockApi(base({
      '/api/tax/household': { status: 'TO_ACCEPT', id: 'h1', declarant: 2, partner: { id: 'u2', name: 'Alex Martin', email: 'alex@local.dev' } },
      'POST /api/tax/household/accept': { status: 'LINKED', id: 'h1', declarant: 2, partner: { id: 'u2', name: 'Alex Martin', email: 'alex@local.dev' } },
    }))
    renderWithProviders(<Taxes />)
    expect(await screen.findByText(/vous invite à former son foyer fiscal/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Accepter' }))
    expect(await screen.findByText(/Vous déclarez avec/)).toHaveTextContent('déclarant 2')
    expect(fetchMock.mock.calls.some(([u, i]) => u === '/api/tax/household/accept' && i?.method === 'POST')).toBe(true)
  })

  it('Pinel : saisie de l’investissement, réduction et case de la 2042-RICI dans la déclaration', async () => {
    const pinelYear = { phase: 0, phaseLabel: 'engagement initial de 9 ans', rank: 1, years: 9, rate: 12, base: 247500, reduction: 3300,
      boxAmount: 247500, box: '7SE', boxLabel: 'Pinel, engagement initial de 9 ans, 1re année : montant de l’investissement', startYear: 2025, endYear: 2033,
      notes: ['Première année : joindre à la déclaration l’engagement de location (pièces à vérifier sur impots.gouv.fr).'] }
    const fetchMock = mockApi(base({
      '/api/tax/pinel': [{ property: { id: 'p2', name: 'Pinel Nantes', surface: 45, nature: 'PINEL' }, investment: null, share: 0, base: null, rates: null, startYear: null, schedule: [], total: 0 }],
      'PUT /api/tax/pinel/p2': { id: 'i1' },
      [`/api/tax/return/${Y}`]: taxReturn({
        pinel: { items: [{ property: { id: 'p2', name: 'Pinel Nantes' }, share: 1, year: pinelYear }], total: 3300 },
        boxes: [{ form: '2042-RICI', box: '7SE', label: `Pinel Nantes — ${pinelYear.boxLabel}`, amount: 247500 }],
      }),
    }))
    renderWithProviders(<Taxes />)
    expect(await screen.findByText('7SE')).toBeInTheDocument()
    expect(screen.getByText('Réduction de l’année').closest('tr')).toHaveTextContent('3 300,00 €')
    expect(screen.getByText(/joindre à la déclaration l’engagement/)).toBeInTheDocument()

    expect(screen.getByText('Investissement à renseigner pour calculer la réduction')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Renseigner/ }))
    fireEvent.change(screen.getByLabelText(/Date de l’acte/), { target: { value: '2024-03-15' } })
    fireEvent.change(screen.getByLabelText(/Prix de revient/), { target: { value: '250 000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([u, i]) => String(u).includes('/tax/pinel/p2') && i?.method === 'PUT')).toBe(true))
    const [, init] = fetchMock.mock.calls.find(([u, i]) => String(u).includes('/tax/pinel/p2') && i?.method === 'PUT')!
    expect(JSON.parse(init!.body as string)).toEqual({ acquisitionDate: '2024-03-15', completionDate: null, costPrice: 250000, initialYears: 9, extensions: 0, pinelPlus: false })
  })
})
