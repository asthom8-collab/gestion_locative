import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLmnp, useCapitalize } from '../hooks/useLmnp'
import { useTaxProfile } from '../hooks/useTax'
import { useActionError } from '../hooks/useActionError'
import { api } from '../api/client'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Empty } from '../components/ui/Empty'
import { ErrorAlert } from '../components/ui/ErrorAlert'
import { AlertCircle, ChevronRight, Download, Pencil, Plus, Sofa } from '../components/icons'
import { AssetModal, GridModal, SetupModal } from '../components/lmnp/LmnpModals'
import { eur, fmtDate } from '../lib/format'
import { LMNP_KINDS } from '../lib/lmnp'
import type { LmnpAsset, LmnpEntry } from '../types'

const pct = (n: number) => `${Math.round(n * 10000) / 100} %`
const GRID_KINDS = ['LAND', 'STRUCTURE', 'ROOF_FACADE', 'INSTALLATIONS', 'FITTINGS']

function Row({ label, value, bold, muted }: { label: string; value: number; bold?: boolean; muted?: boolean }) {
  return (
    <tr className={`border-t border-slate-100 ${bold ? 'font-semibold' : ''} ${muted ? 'text-slate-500' : ''}`}>
      <td className="py-1.5 pr-2">{label}</td><td className="py-1.5 text-right tabular-nums">{eur(value)}</td>
    </tr>
  )
}

/** Un meublé : ouverture du suivi, résultat de l'année, immobilisations, travaux à immobiliser, dossier PDF. */
function PropertyCard({ e, year }: { e: LmnpEntry; year: number }) {
  const [modal, setModal] = useState<'setup' | 'grid' | 'asset' | null>(null)
  const [asset, setAsset] = useState<LmnpAsset | null>(null)
  const [detail, setDetail] = useState(false)
  const capitalizeM = useCapitalize()
  const { error, run, clear } = useActionError()
  const c = e.current
  const hasGrid = e.assets.some(a => GRID_KINDS.includes(a.kind))
  const openAsset = (a: LmnpAsset | null) => { setAsset(a); setModal('asset') }

  return (
    <Card className="p-5 mb-4">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="font-semibold tracking-tight">{e.property.name}</h3>
          <p className="text-xs text-slate-500">{e.property.address}, {e.property.zipCode} {e.property.city} · part du foyer {pct(e.share)}</p>
        </div>
        <a href={api.lmnp.pdfUrl(e.property.id, year)} target="_blank" rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700">
          <Download size={15} />Dossier pour le comptable
        </a>
      </div>
      <ErrorAlert message={error} onClose={clear} />
      {e.warnings.map(w => (
        <div key={w} className="flex gap-2 items-start text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />{w}
        </div>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-slate-100 mb-3">
        <p className="text-sm text-slate-700">
          {e.opened
            ? <>Suivi depuis <strong>{e.setup.openingYear}</strong> · différés repris {eur(e.setup.deferredDepreciation)}
              {e.setup.deficits.length > 0 && <> · déficits repris {e.setup.deficits.map(d => `${d.year} : ${eur(d.amount)}`).join(', ')}</>}</>
            : 'Suivi au réel pas encore ouvert : indiquez la première année calculée et les reports de votre dernière liasse.'}
        </p>
        <Button variant={e.opened ? 'ghost' : 'primary'} onClick={() => setModal('setup')}><Pencil size={14} />{e.opened ? 'Modifier' : 'Ouvrir le suivi'}</Button>
      </div>

      {c && (
        <div className="mb-4">
          <h4 className="text-sm font-semibold text-slate-900 mb-1">Résultat {year} (bien entier)</h4>
          <table className="w-full text-sm">
            <tbody>
              <Row label="Recettes" value={c.receipts} />
              <tr className="border-t border-slate-100 cursor-pointer hover:bg-slate-50" onClick={() => setDetail(!detail)}>
                <td className="py-1.5 pr-2">Charges (hors amortissements)<ChevronRight size={13} className={`inline ml-1 text-slate-400 transition-transform ${detail ? 'rotate-90' : ''}`} /></td>
                <td className="py-1.5 text-right tabular-nums">{eur(c.charges)}</td>
              </tr>
              {detail && e.accounts.lines.slice(1).filter(l => l.amount).map(l => (
                <tr key={l.code} className="text-xs text-slate-500"><td className="py-0.5 pl-4">{l.label}</td><td className="py-0.5 text-right tabular-nums">{eur(l.amount)}</td></tr>
              ))}
              <Row label="Résultat avant amortissements" value={c.beforeDepreciation} bold />
              <Row label="Dotations de l’année" value={c.depreciation} muted />
              <Row label="Amortissements différés au 1er janvier" value={c.deferredBefore} muted />
              <Row label="Amortissements déduits (dans la limite du résultat)" value={c.depreciationUsed} />
              <Row label="Amortissements différés au 31 décembre" value={c.deferredAfter} muted />
              <Row label={c.result >= 0 ? 'Bénéfice' : 'Déficit'} value={Math.abs(c.result)} bold />
            </tbody>
          </table>
          <p className="text-xs text-slate-500 mt-1">
            Part du foyer : {eur(Math.round(Math.abs(c.result) * e.share))} en case {c.result >= 0 ? '5NA / 5OA' : '5NY / 5OY'} de la 2042-C-PRO (voir <Link to="/taxes" className="text-indigo-600 hover:underline">Impôts</Link>).
            {c.deficitsBefore.length > 0 && <> Déficits antérieurs : {c.deficitsBefore.map(d => `${d.year} : ${eur(d.amount)}`).join(', ')}{c.deficitsUsed ? `, dont ${eur(c.deficitsUsed)} imputés cette année (estimation)` : ''}.</>}
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <h4 className="text-sm font-semibold text-slate-900">Immobilisations et amortissements {year}</h4>
        <div className="flex gap-1">
          {!hasGrid && <Button variant="ghost" onClick={() => setModal('grid')}>Répartir le prix du bien</Button>}
          <Button variant="ghost" onClick={() => openAsset(null)}><Plus size={14} />Ajouter</Button>
        </div>
      </div>
      {e.assets.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead><tr className="text-left text-xs text-slate-500">
              <th className="font-medium py-1">Composant</th><th className="font-medium py-1">Mise en service</th><th className="font-medium py-1 text-right">Valeur</th>
              <th className="font-medium py-1 text-right">Durée</th><th className="font-medium py-1 text-right">Dotation</th><th className="font-medium py-1 text-right">Valeur nette</th>
            </tr></thead>
            <tbody>
              {e.assets.map(a => (
                <tr key={a.id} className="border-t border-slate-100 cursor-pointer hover:bg-slate-50" onClick={() => openAsset(a)}>
                  <td className="py-1.5 pr-2">{!a.label.startsWith(LMNP_KINDS[a.kind]) && <span className="text-xs text-slate-400 mr-1">{LMNP_KINDS[a.kind]}</span>}{a.label}</td>
                  <td className="py-1.5">{fmtDate(a.startDate)}</td>
                  <td className="py-1.5 text-right">{eur(a.amount)}</td>
                  <td className="py-1.5 text-right">{a.years ? `${a.years} ans` : '—'}</td>
                  <td className="py-1.5 text-right">{eur(a.year.depreciation)}</td>
                  <td className="py-1.5 text-right">{eur(a.year.net)}</td>
                </tr>
              ))}
              <tr className="border-t border-slate-200 font-semibold">
                <td className="py-1.5" colSpan={2}>Total</td>
                <td className="py-1.5 text-right">{eur(e.assets.reduce((s, a) => s + a.amount, 0))}</td><td />
                <td className="py-1.5 text-right">{eur(e.assets.reduce((s, a) => s + a.year.depreciation, 0))}</td>
                <td className="py-1.5 text-right">{eur(e.assets.reduce((s, a) => s + a.year.net, 0))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : <p className="text-sm text-slate-400">Aucune immobilisation : répartissez le prix du bien en composants, puis ajoutez le mobilier.</p>}

      {e.accounts.toCapitalize.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-semibold text-slate-900 mb-1">Travaux à immobiliser</h4>
          <ul className="divide-y divide-slate-100">
            {e.accounts.toCapitalize.map(w => (
              <li key={w.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span>{w.title} <span className="text-xs text-slate-500">· {fmtDate(w.date)} · {eur(w.amount)}</span></span>
                <Button variant="ghost" disabled={capitalizeM.isPending} onClick={() => run(() => capitalizeM.mutateAsync(w.id))}>Immobiliser</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {modal === 'setup' && <SetupModal entry={e} onClose={() => setModal(null)} />}
      {modal === 'grid' && <GridModal entry={e} onClose={() => setModal(null)} />}
      {modal === 'asset' && <AssetModal entry={e} asset={asset} onClose={() => setModal(null)} />}
    </Card>
  )
}

/** LMNP au réel : immobilisations et amortissements de chaque meublé, résultat de l'année, dossier pour le comptable. */
export function Lmnp() {
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear - 1)
  const { data, isLoading } = useLmnp(year)
  const { data: profile } = useTaxProfile()
  const applicable = [...(profile?.profiles ?? [])].reverse().find(p => p.year <= year) ?? profile?.defaults
  const years = [thisYear, thisYear - 1, thisYear - 2, thisYear - 3]

  return (
    <div>
      <PageHeader title="LMNP au réel" subtitle="Immobilisations, amortissements et résultat de vos meublés, et le dossier pour votre comptable (liasse 2031 / 2033)" />
      <div role="radiogroup" aria-label="Année" className="flex flex-wrap gap-2 mb-4">
        {years.map(y => (
          <button key={y} role="radio" aria-checked={year === y} onClick={() => setYear(y)}
            className={`text-sm px-3 py-1.5 rounded-full border ${year === y ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{y}</button>
        ))}
      </div>
      {applicable && applicable.furnishedRegime !== 'REAL' && (
        <div className="flex gap-2 items-start text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 mb-4">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>Votre foyer est au micro-BIC en {year} : ces calculs ne servent qu’au régime réel (choix sur la page <Link to="/taxes" className="text-indigo-600 hover:underline">Impôts</Link>).</span>
        </div>
      )}
      {isLoading ? <p className="text-sm text-slate-400">Chargement…</p> : !data?.length ? (
        <Card><Empty Icon={Sofa} title="Aucun meublé" hint="Les biens de nature « Location meublée (LMNP) » apparaissent ici. La nature se choisit sur la fiche du bien." /></Card>
      ) : data.map(e => <PropertyCard key={e.property.id} e={e} year={year} />)}
      <p className="text-xs text-slate-400 mt-3">
        Amortissement linéaire par composant, prorata la première année ; l’amortissement ne peut pas créer de déficit (il est
        différé) ; les déficits se reportent 10 ans sur les seules locations meublées. Règles : <Link to="/tax-rules" className="text-indigo-600 hover:underline">Règles fiscales</Link>.
      </p>
    </div>
  )
}
