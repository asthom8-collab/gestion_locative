import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLoans } from '../hooks/useLoans'
import { useProperties } from '../hooks/useProperties'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Empty } from '../components/ui/Empty'
import { StatCard } from '../components/ui/StatCard'
import { inputCls } from '../components/ui/Field'
import { PiggyBank, Percent, ShieldCheck, CircleCheck, FileUp, Pencil, ChevronRight } from '../components/icons'
import { LoanImportModal } from '../components/loans/LoanImportModal'
import { LoanManualModal } from '../components/loans/LoanManualModal'
import { LoanDetailModal } from '../components/loans/LoanDetailModal'
import { eur, fmtDate } from '../lib/format'
import type { Loan } from '../types'

function LoanRow({ loan, onOpen }: { loan: Loan; onOpen: () => void }) {
  const y = loan.year
  return (
    <button onClick={onOpen} className="w-full text-left flex items-center gap-3 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50 -mx-2 px-2 rounded-lg">
      <div className="flex-1 min-w-0">
        <p className="font-medium text-slate-900 truncate">{loan.label}</p>
        <p className="text-xs text-slate-500 truncate">
          {loan.property.name} · {eur(loan.principal)}{loan.rate !== null ? ` à ${loan.rate.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} %` : ''}
          {loan.lastDate ? ` · jusqu’au ${fmtDate(loan.lastDate)}` : ''}
        </p>
      </div>
      <div className="text-right text-sm tabular-nums">
        {y ? (
          <>
            <p className="text-slate-900">{eur(y.interest)} d’intérêts</p>
            <p className="text-xs text-slate-500">{y.insurance ? `${eur(y.insurance)} d’assurance et frais · ` : ''}{y.tax.deductible ? 'déductible' : 'régime micro'}</p>
          </>
        ) : <p className="text-xs text-slate-400">Aucune échéance cette année</p>}
      </div>
      <ChevronRight size={16} className="text-slate-300" />
    </button>
  )
}

/** Prêts des biens : intérêts, assurance et frais de l'année, à déduire au réel ; import du tableau PDF de la banque. */
export function Loans() {
  const [params, setParams] = useSearchParams()
  const propertyId = params.get('property') || undefined
  const year = Number(params.get('year')) || new Date().getFullYear()
  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    setParams(next)
  }
  const { data: properties = [] } = useProperties()
  const { data, isLoading } = useLoans({ propertyId, year })
  const [modal, setModal] = useState<'import' | 'manual' | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const items = data?.items ?? []
  const years = [...new Set([...(data?.years ?? []), year])].sort((a, b) => b - a)

  return (
    <div>
      <PageHeader title="Emprunts" subtitle="Les prêts de vos biens : intérêts, assurance et frais de chaque année, déductibles au réel"
        action={<Button onClick={() => setModal('import')}><FileUp size={16} />Importer un tableau</Button>} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
        <select aria-label="Filtrer par bien" className={inputCls} value={propertyId ?? ''} onChange={e => setFilter('property', e.target.value)}>
          <option value="">Tous les biens</option>
          {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select aria-label="Année" className={inputCls} value={year} onChange={e => setFilter('year', e.target.value)}>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      {data && items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <StatCard Icon={Percent} tone="indigo" label={`Intérêts ${year}`} value={eur(data.totals.interest)} />
          <StatCard Icon={ShieldCheck} tone="slate" label={`Assurance et frais ${year}`} value={eur(data.totals.insurance)} />
          <StatCard Icon={CircleCheck} tone="green" label="Votre part déductible" value={eur(data.totals.deductibleShare)} />
        </div>
      )}

      {isLoading ? <p className="text-sm text-slate-400">Chargement…</p> : items.length === 0 ? (
        <Card>
          <Empty Icon={PiggyBank} title={propertyId ? 'Aucun prêt pour ce bien' : 'Aucun prêt'}
            hint="Importez le tableau d’amortissement de votre banque (PDF) : intérêts et frais de chaque année se déduisent au réel."
            action={properties.length ? { label: 'Importer un tableau', onClick: () => setModal('import') } : undefined} />
        </Card>
      ) : (
        <Card className="px-5 py-2">{items.map(l => <LoanRow key={l.id} loan={l} onOpen={() => setOpen(l.id)} />)}</Card>
      )}

      <div className="flex justify-end mt-3">
        <Button variant="ghost" onClick={() => setModal('manual')}><Pencil size={16} />Saisir un prêt sans tableau</Button>
      </div>
      <p className="text-xs text-slate-400 mt-3">
        Une assurance emprunteur souscrite à part (hors banque) se note dans les{' '}
        <Link to="/expenses" className="text-indigo-600 hover:underline">dépenses</Link>. Ce qui se déduit dépend du régime de votre
        foyer (<Link to="/taxes" className="text-indigo-600 hover:underline">Impôts</Link>).
      </p>

      {modal === 'import' && <LoanImportModal defaults={{ propertyId }} onClose={() => setModal(null)} />}
      {modal === 'manual' && <LoanManualModal defaults={{ propertyId }} onClose={() => setModal(null)} />}
      {open && <LoanDetailModal id={open} year={year} onClose={() => setOpen(null)} />}
    </div>
  )
}
