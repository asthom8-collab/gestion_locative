import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useExpenses } from '../hooks/useExpenses'
import { useProperties } from '../hooks/useProperties'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Empty } from '../components/ui/Empty'
import { StatCard } from '../components/ui/StatCard'
import { inputCls } from '../components/ui/Field'
import { Plus, BadgeEuro, Euro, CircleCheck, Ban } from '../components/icons'
import { ExpenseList } from '../components/expenses/ExpenseList'
import { ExpenseModal } from '../components/expenses/ExpenseModal'
import { EXPENSE_CATEGORIES } from '../lib/expenses'
import { eur } from '../lib/format'
import type { ExpenseCategory } from '../types'

/** Dépenses du propriétaire hors travaux (taxe foncière, assurances, gestion, copropriété), filtrables, avec leur traitement aux impôts. */
export function Expenses() {
  const [params, setParams] = useSearchParams()
  const propertyId = params.get('property') || undefined
  const category = (params.get('category') || undefined) as ExpenseCategory | undefined
  const year = Number(params.get('year')) || undefined
  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    setParams(next)
  }
  const { data: properties = [] } = useProperties()
  const { data, isLoading } = useExpenses({ propertyId, category, year })
  const [adding, setAdding] = useState(false)
  const items = data?.items ?? []
  const years = [...new Set([...(data?.years ?? []), ...(year ? [year] : [])])].sort((a, b) => b - a)
  const filtered = !!(propertyId || category || year)

  return (
    <div>
      <PageHeader title="Dépenses" subtitle="Taxe foncière, assurances, frais de gestion, copropriété : ce que vous payez pour vos biens"
        action={<Button onClick={() => setAdding(true)}><Plus size={16} />Nouvelle dépense</Button>} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-4">
        <select aria-label="Filtrer par bien" className={inputCls} value={propertyId ?? ''} onChange={e => setFilter('property', e.target.value)}>
          <option value="">Tous les biens</option>
          {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select aria-label="Filtrer par catégorie" className={inputCls} value={category ?? ''} onChange={e => setFilter('category', e.target.value)}>
          <option value="">Toutes les catégories</option>
          {Object.entries(EXPENSE_CATEGORIES).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
        </select>
        <select aria-label="Filtrer par année" className={inputCls} value={year ?? ''} onChange={e => setFilter('year', e.target.value)}>
          <option value="">Toutes les années</option>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      {data && items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <StatCard Icon={Euro} tone="indigo" label="Payé" value={eur(data.totals.paid)} />
          <StatCard Icon={CircleCheck} tone="green" label="Déductible ou en charges" value={eur(data.totals.deductible)} />
          <StatCard Icon={Ban} tone="slate" label="Part non déductible (TEOM…)" value={eur(data.totals.nonDeductible)} />
        </div>
      )}

      {isLoading ? <p className="text-sm text-slate-400">Chargement…</p> : items.length === 0 ? (
        <Card>
          {filtered
            ? <Empty Icon={BadgeEuro} title="Aucune dépense pour ces filtres" hint="Changez de bien, de catégorie ou d’année." />
            : <Empty Icon={BadgeEuro} title="Aucune dépense" hint="Notez la taxe foncière, les assurances et les frais de vos biens : au réel, ils se déduisent."
                action={properties.length ? { label: 'Ajouter une dépense', onClick: () => setAdding(true) } : undefined} />}
        </Card>
      ) : (
        <Card className="px-5 py-2"><ExpenseList items={items} showProperty={!propertyId} /></Card>
      )}
      <p className="text-xs text-slate-400 mt-3">
        Chaque dépense compte l’année de son paiement. Ce qui se déduit dépend de la nature du bien et du régime de votre foyer
        (<Link to="/taxes" className="text-indigo-600 hover:underline">Impôts</Link>). Les travaux se notent dans les{' '}
        <Link to="/interventions" className="text-indigo-600 hover:underline">interventions</Link>, les intérêts d’emprunt dans les{' '}
        <Link to="/loans" className="text-indigo-600 hover:underline">emprunts</Link>.
      </p>

      {adding && <ExpenseModal defaults={{ propertyId }} onClose={() => setAdding(false)} />}
    </div>
  )
}
