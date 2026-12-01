import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { ErrorAlert } from '../ui/ErrorAlert'
import { Field, inputCls } from '../ui/Field'
import { Choice } from '../ui/Choice'
import { useActionError } from '../../hooks/useActionError'
import { useDeleteLmnpAsset, useDeleteLmnpSetup, useLmnpGrid, useSaveLmnpAsset, useSetLmnpSetup } from '../../hooks/useLmnp'
import { eur } from '../../lib/format'
import { FURNITURE_YEARS, LMNP_DEFAULT_YEARS, LMNP_GRID, LMNP_KINDS, parseAmount } from '../../lib/lmnp'
import type { LmnpAsset, LmnpAssetKind, LmnpEntry } from '../../types'

const str = (n: number) => (n ? String(n).replace('.', ',') : '')

/** Ouverture du suivi : 1re année calculée, et ce que la dernière liasse reporte (amortissements différés, déficits). */
export function SetupModal({ entry, onClose }: { entry: LmnpEntry; onClose: () => void }) {
  const thisYear = new Date().getFullYear()
  const setM = useSetLmnpSetup()
  const deleteM = useDeleteLmnpSetup()
  const { error, run, clear } = useActionError()
  const s = entry.opened ? entry.setup : null
  const [openingYear, setOpening] = useState(String(s?.openingYear ?? thisYear - 1))
  const [deferred, setDeferred] = useState(str(s?.deferredDepreciation ?? 0))
  const [deficits, setDeficits] = useState<Record<number, string>>(Object.fromEntries((s?.deficits ?? []).map(d => [d.year, str(d.amount)])))
  const y = Number(openingYear)
  const validYear = Number.isInteger(y) && y >= 2000 && y <= 2100
  const years = validYear ? Array.from({ length: 10 }, (_, i) => y - 10 + i) : []
  const save = () => run(async () => {
    await setM.mutateAsync({ propertyId: entry.property.id, data: {
      openingYear: y,
      deferredDepreciation: parseAmount(deferred),
      deficits: years.map(year => ({ year, amount: parseAmount(deficits[year] ?? '') })).filter(d => d.amount > 0),
    } })
    onClose()
  })
  const remove = () => run(async () => {
    if (!confirm('Fermer le suivi au réel de ce bien ? Les immobilisations sont conservées.')) return
    await deleteM.mutateAsync(entry.property.id)
    onClose()
  })

  return (
    <Modal title={`Suivi au réel — ${entry.property.name}`} onClose={onClose} wide>
      <ErrorAlert message={error} onClose={clear} />
      <p className="text-sm text-slate-600 mb-3">
        Les années avant l’ouverture restent celles de vos liasses déposées. Reprenez de la dernière (celle de l’année
        précédant l’ouverture) les amortissements réputés différés et les déficits encore reportables. Pour un bien qui
        passe au réel cette année, laissez-les à zéro.
      </p>
      <Field label="Première année calculée par l’application">
        <input inputMode="numeric" className={inputCls} value={openingYear} onChange={e => setOpening(e.target.value)} />
      </Field>
      <Field label={`Amortissements réputés différés au 1er janvier${validYear ? ` ${y}` : ''} (bien entier)`}>
        <input inputMode="decimal" className={inputCls} value={deferred} onChange={e => setDeferred(e.target.value)} />
      </Field>
      {validYear && (
        <>
          <span className="block text-xs font-medium text-slate-600 mb-1.5">Déficits restant à reporter, par année d’origine (10 ans au plus)</span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
            {years.map(year => (
              <label key={year} className="text-xs text-slate-500">
                {year}
                <input inputMode="decimal" aria-label={`Déficit ${year}`} className={inputCls} value={deficits[year] ?? ''}
                  onChange={e => setDeficits({ ...deficits, [year]: e.target.value })} />
              </label>
            ))}
          </div>
        </>
      )}
      <div className="flex justify-between gap-2">
        <div>{entry.opened && <Button variant="danger" onClick={remove} disabled={deleteM.isPending}>Fermer le suivi</Button>}</div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button onClick={save} disabled={!validYear || Number.isNaN(parseAmount(deferred)) || setM.isPending}>Enregistrer</Button>
        </div>
      </div>
    </Modal>
  )
}

/** Répartition du prix du bien selon la grille proposée, et mobilier ; chaque composant reste modifiable ensuite. */
export function GridModal({ entry, onClose }: { entry: LmnpEntry; onClose: () => void }) {
  const gridM = useLmnpGrid()
  const { error, run, clear } = useActionError()
  const [price, setPrice] = useState('')
  const [startDate, setStart] = useState('')
  const [furniture, setFurniture] = useState('')
  const p = parseAmount(price)
  const f = parseAmount(furniture)
  const save = () => run(async () => {
    await gridM.mutateAsync({ propertyId: entry.property.id, data: { price: p, startDate, furniture: f } })
    onClose()
  })

  return (
    <Modal title={`Composants — ${entry.property.name}`} onClose={onClose} wide>
      <ErrorAlert message={error} onClose={clear} />
      <Field label="Prix d’acquisition, frais de notaire et d’agence compris (hors mobilier)">
        <input inputMode="decimal" className={inputCls} value={price} onChange={e => setPrice(e.target.value)} />
      </Field>
      <Field label="Date de mise en location meublée (début de l’amortissement)">
        <input type="date" className={inputCls} value={startDate} onChange={e => setStart(e.target.value)} />
      </Field>
      <Field label={`Mobilier et équipements (amortis sur ${FURNITURE_YEARS} ans ; 0 si aucun)`}>
        <input inputMode="decimal" className={inputCls} value={furniture} onChange={e => setFurniture(e.target.value)} />
      </Field>
      <table className="w-full text-sm mb-2 tabular-nums">
        <thead><tr className="text-left text-xs text-slate-500"><th className="font-medium pb-1">Composant</th><th className="font-medium pb-1 text-right">Part</th><th className="font-medium pb-1 text-right">Durée</th><th className="font-medium pb-1 text-right">Montant</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {LMNP_GRID.map(g => (
            <tr key={g.kind}><td className="py-1">{g.label}</td><td className="text-right">{g.pct} %</td><td className="text-right">{g.years ? `${g.years} ans` : '—'}</td><td className="text-right">{p > 0 ? eur(p * g.pct / 100) : '—'}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-slate-500 mb-4">
        Grille d’usage, à ajuster composant par composant (ou à remplacer par la répartition de votre comptable). Le terrain
        ne s’amortit pas : en appartement, sa part est souvent plus faible qu’en maison.
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Annuler</Button>
        <Button onClick={save} disabled={!(p > 0) || !startDate || Number.isNaN(f) || gridM.isPending}>Créer les composants</Button>
      </div>
    </Modal>
  )
}

/** Saisie d'une immobilisation ; le cumul déjà amorti ne compte que si elle a été mise en service avant l'ouverture. */
export function AssetModal({ entry, asset, onClose }: { entry: LmnpEntry; asset: LmnpAsset | null; onClose: () => void }) {
  const saveM = useSaveLmnpAsset()
  const deleteM = useDeleteLmnpAsset()
  const { error, run, clear } = useActionError()
  const [kind, setKind] = useState<LmnpAssetKind>(asset?.kind ?? 'FURNITURE')
  const [label, setLabel] = useState(asset?.label ?? '')
  const [amount, setAmount] = useState(str(asset?.amount ?? 0))
  const [startDate, setStart] = useState(asset?.startDate.slice(0, 10) ?? '')
  const [years, setYears] = useState(String(asset?.years ?? LMNP_DEFAULT_YEARS.FURNITURE))
  const [prior, setPrior] = useState(str(asset?.priorDepreciation ?? 0))
  const opening = entry.opened ? entry.setup.openingYear : null
  const resumed = opening !== null && !!startDate && Number(startDate.slice(0, 4)) < opening
  const a = parseAmount(amount)
  const pr = resumed ? parseAmount(prior) : 0
  const pickKind = (k: LmnpAssetKind) => {
    setKind(k)
    if (!asset) setYears(String(LMNP_DEFAULT_YEARS[k]))
  }
  const save = () => run(async () => {
    await saveM.mutateAsync({ id: asset?.id, propertyId: entry.property.id, data: {
      kind, label: label.trim() || LMNP_KINDS[kind], amount: a, startDate, years: Number(years), priorDepreciation: pr,
    } })
    onClose()
  })
  const remove = () => run(async () => {
    if (!asset || !confirm('Supprimer cette immobilisation ?')) return
    await deleteM.mutateAsync(asset.id)
    onClose()
  })

  return (
    <Modal title={asset ? 'Immobilisation' : 'Nouvelle immobilisation'} onClose={onClose}>
      <ErrorAlert message={error} onClose={clear} />
      <Choice label="Nature" value={kind} options={LMNP_KINDS} onChange={pickKind} />
      <Field label="Libellé">
        <input className={inputCls} value={label} placeholder={LMNP_KINDS[kind]} onChange={e => setLabel(e.target.value)} />
      </Field>
      <Field label="Valeur d’origine (TTC, frais compris)">
        <input inputMode="decimal" className={inputCls} value={amount} onChange={e => setAmount(e.target.value)} />
      </Field>
      <Field label="Mise en service">
        <input type="date" className={inputCls} value={startDate} onChange={e => setStart(e.target.value)} />
      </Field>
      <Field label="Durée d’amortissement en années (0 : non amortissable)">
        <input inputMode="numeric" className={inputCls} value={years} onChange={e => setYears(e.target.value)} />
      </Field>
      {resumed && (
        <Field label={`Amortissements déjà pratiqués au 31/12/${opening! - 1} (dernière liasse)`}>
          <input inputMode="decimal" className={inputCls} value={prior} onChange={e => setPrior(e.target.value)} />
        </Field>
      )}
      <div className="flex justify-between gap-2">
        <div>{asset && <Button variant="danger" onClick={remove} disabled={deleteM.isPending}>Supprimer</Button>}</div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button onClick={save} disabled={!(a > 0) || !startDate || !Number.isInteger(Number(years)) || Number.isNaN(pr) || pr > a || saveM.isPending}>Enregistrer</Button>
        </div>
      </div>
    </Modal>
  )
}
