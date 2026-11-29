import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDeleteTaxProfile, useSetTaxProfile, useTaxProfile } from '../hooks/useTax'
import { useActionError } from '../hooks/useActionError'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { ErrorAlert } from '../components/ui/ErrorAlert'
import { Field, inputCls } from '../components/ui/Field'
import { Choice } from '../components/ui/Choice'
import { AlertCircle, Trash2, ChevronRight } from '../components/icons'
import type { TaxRegime } from '../types'

const LAND: Record<TaxRegime, string> = { MICRO: 'Micro-foncier', REAL: 'Réel (2044)' }
const FURNISHED: Record<TaxRegime, string> = { MICRO: 'Micro-BIC', REAL: 'Réel (liasse 2031)' }

/** Impôts : régime du foyer par année (les déclarations viendront ensuite sur cette page). */
export function Taxes() {
  const { data } = useTaxProfile()
  const setM = useSetTaxProfile()
  const deleteM = useDeleteTaxProfile()
  const { error, run, clear } = useActionError()
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear - 1)
  const profiles = data?.profiles ?? []
  const current = profiles.find(p => p.year === year)
  const [land, setLand] = useState<TaxRegime | null>(null)
  const [furnished, setFurnished] = useState<TaxRegime | null>(null)
  // Valeurs proposées : le choix de l'année s'il existe, sinon celui qui s'applique (année antérieure ou défaut)
  const applicable = [...profiles].reverse().find(p => p.year <= year) ?? data?.defaults
  const landValue = land ?? current?.landRegime ?? applicable?.landRegime ?? 'REAL'
  const furnishedValue = furnished ?? current?.furnishedRegime ?? applicable?.furnishedRegime ?? 'MICRO'
  const pickYear = (y: number) => { setYear(y); setLand(null); setFurnished(null) }
  const save = () => run(async () => {
    await setM.mutateAsync({ year, landRegime: landValue, furnishedRegime: furnishedValue })
    setLand(null); setFurnished(null)
  })
  const years = Array.from({ length: thisYear - 2018 }, (_, i) => thisYear - i)

  return (
    <div>
      <PageHeader title="Impôts" subtitle="Régime de votre foyer, puis les montants à déclarer chaque année" />

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-1">Régime de votre foyer fiscal</h3>
        <p className="text-sm text-slate-600 mb-3">
          Le choix micro ou réel vaut pour tout le foyer, pas bien par bien : un pour les revenus fonciers (location nue, Pinel),
          un pour les meublés. Il s’applique à partir de l’année choisie, et aux suivantes jusqu’au prochain changement. Le Pinel
          impose le réel. Sans choix : réel en location nue, micro-BIC en meublé. Chaque copropriétaire choisit pour son foyer.
        </p>
        {data?.warnings.map(w => (
          <div key={w} className="flex gap-2 items-start text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />{w}
          </div>
        ))}
        <ErrorAlert message={error} onClose={clear} />

        {profiles.length > 0 && (
          <table className="w-full text-sm mb-4">
            <thead><tr className="text-left text-xs text-slate-500"><th className="font-medium pb-2">À partir de</th><th className="font-medium pb-2">Revenus fonciers</th><th className="font-medium pb-2">Meublé</th><th /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {profiles.map(p => (
                <tr key={p.year}>
                  <td className="py-2 font-medium">{p.year}</td>
                  <td className="py-2">{LAND[p.landRegime]}</td>
                  <td className="py-2">{FURNISHED[p.furnishedRegime]}</td>
                  <td className="py-2 text-right">
                    <button aria-label={`Supprimer le choix ${p.year}`} className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                      disabled={deleteM.isPending} onClick={() => run(() => deleteM.mutateAsync(p.year))}><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="border-t border-slate-100 pt-4">
          <Field label="Année de revenus">
            <select className={`${inputCls} sm:w-48`} value={year} onChange={e => pickYear(Number(e.target.value))}>
              {years.map(y => <option key={y} value={y}>{y}{y === thisYear - 1 ? ' (déclarée cette année)' : ''}</option>)}
            </select>
          </Field>
          <Choice<TaxRegime> label="Revenus fonciers" value={landValue} options={LAND} onChange={setLand} />
          <Choice<TaxRegime> label="Location meublée" value={furnishedValue} options={FURNISHED} onChange={setFurnished} />
          <Button onClick={save} disabled={setM.isPending}>{current ? `Modifier le choix ${year}` : `Enregistrer à partir de ${year}`}</Button>
        </div>
      </Card>

      <Card className="p-5 mb-4">
        <h3 className="font-semibold tracking-tight mb-1">Ce qui alimente la déclaration</h3>
        <ul className="text-sm text-slate-600 space-y-1.5">
          <li><Link to="/expenses" className="text-indigo-600 hover:underline">Dépenses</Link> : taxe foncière, assurances, frais de gestion, copropriété.</li>
          <li><Link to="/interventions" className="text-indigo-600 hover:underline">Interventions</Link> : travaux déductibles ou à amortir.</li>
          <li><Link to="/loans" className="text-indigo-600 hover:underline">Emprunts</Link> : intérêts, assurance et frais des prêts.</li>
          <li>Loyers encaissés (Loyers et quittances).</li>
        </ul>
        <p className="text-xs text-slate-400 mt-3">Les montants à reporter (2044, micro-foncier, micro-BIC) viendront ensuite sur cette page.</p>
      </Card>

      <Link to="/tax-rules" className="inline-flex items-center gap-1 text-sm text-indigo-600 hover:underline">Règles fiscales et seuils de l’année<ChevronRight size={15} /></Link>
    </div>
  )
}
