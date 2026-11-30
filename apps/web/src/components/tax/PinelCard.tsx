import { useState } from 'react'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { ErrorAlert } from '../ui/ErrorAlert'
import { Field, inputCls } from '../ui/Field'
import { Landmark, Pencil, Trash2 } from '../icons'
import { useDeletePinel, usePinel, useSetPinel } from '../../hooks/useTax'
import { useActionError } from '../../hooks/useActionError'
import { eur, fmtDate } from '../../lib/format'
import type { PinelEntry } from '../../types'

const pct = (n: number) => `${n.toLocaleString('fr-FR')} %`
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : '')

/** Saisie de l'investissement Pinel d'un bien : dates, prix de revient, engagement de location. */
function PinelModal({ entry, onClose }: { entry: PinelEntry; onClose: () => void }) {
  const inv = entry.investment
  const setM = useSetPinel()
  const { error, run, clear } = useActionError()
  const [acquisitionDate, setAcquisition] = useState(day(inv?.acquisitionDate ?? null))
  const [completionDate, setCompletion] = useState(day(inv?.completionDate ?? null))
  const [costPrice, setCost] = useState(inv ? String(inv.costPrice) : '')
  const [initialYears, setInitial] = useState<6 | 9>(inv?.initialYears ?? 9)
  const [extensions, setExtensions] = useState(inv?.extensions ?? 0)
  const [pinelPlus, setPlus] = useState(inv?.pinelPlus ?? false)
  const maxExt = initialYears === 6 ? 2 : 1
  const cost = Number(costPrice.replace(/\s/g, '').replace(',', '.'))
  const save = () => run(async () => {
    await setM.mutateAsync({ propertyId: entry.property.id, data: {
      acquisitionDate, completionDate: completionDate || null, costPrice: cost, initialYears, extensions: Math.min(extensions, maxExt), pinelPlus,
    } })
    onClose()
  })

  return (
    <Modal title={`Pinel — ${entry.property.name}`} onClose={onClose}>
      <ErrorAlert message={error} onClose={clear} />
      <Field label="Date de l’acte d’acquisition (VEFA : signature de l’acte)">
        <input type="date" className={inputCls} value={acquisitionDate} onChange={e => setAcquisition(e.target.value)} />
      </Field>
      <Field label="Date d’achèvement (vide tant que le logement est en construction)">
        <input type="date" className={inputCls} value={completionDate} onChange={e => setCompletion(e.target.value)} />
      </Field>
      <Field label="Prix de revient du logement entier (prix, frais de notaire, frais d’acquisition)">
        <input inputMode="decimal" className={inputCls} value={costPrice} onChange={e => setCost(e.target.value)} />
      </Field>
      <Field label="Engagement de location initial">
        <select className={inputCls} value={initialYears} onChange={e => setInitial(Number(e.target.value) as 6 | 9)}>
          <option value={6}>6 ans</option>
          <option value={9}>9 ans</option>
        </select>
      </Field>
      <Field label="Prorogations de 3 ans">
        <select className={inputCls} value={Math.min(extensions, maxExt)} onChange={e => setExtensions(Number(e.target.value))}>
          {Array.from({ length: maxExt + 1 }, (_, i) => <option key={i} value={i}>{i === 0 ? 'Aucune' : `${i} (jusqu’à ${initialYears + 3 * i} ans)`}</option>)}
        </select>
      </Field>
      <label className="flex items-start gap-2 text-sm text-slate-700 mb-4">
        <input type="checkbox" className="mt-0.5" checked={pinelPlus} onChange={e => setPlus(e.target.checked)} />
        <span>Pinel + (quartier prioritaire ou critères de qualité et de performance énergétique) : taux non réduits pour une acquisition en 2023 ou 2024</span>
      </label>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Annuler</Button>
        <Button onClick={save} disabled={!acquisitionDate || !(cost > 0) || setM.isPending}>Enregistrer</Button>
      </div>
    </Modal>
  )
}

/** Réduction Pinel : investissement de chaque bien Pinel du foyer et échéancier de la réduction, à hauteur de la part du foyer. */
export function PinelCard() {
  const { data } = usePinel()
  const deleteM = useDeletePinel()
  const { error, run, clear } = useActionError()
  const [editing, setEditing] = useState<PinelEntry | null>(null)
  const [openSchedule, setOpenSchedule] = useState<string | null>(null)
  if (!data?.length) return null

  return (
    <Card className="p-5 mb-4">
      <h3 className="font-semibold tracking-tight mb-1 flex items-center gap-2"><Landmark size={18} className="text-indigo-600" />Réduction Pinel</h3>
      <p className="text-sm text-slate-600 mb-3">
        La réduction se calcule sur le prix de revient, dans la limite de 5 500 €/m² et de 300 000 € par an, à hauteur de la part
        du foyer. Elle commence l’année de l’achèvement et s’étale sur l’engagement de location.
      </p>
      <ErrorAlert message={error} onClose={clear} />
      <ul className="divide-y divide-slate-100">
        {data.map(e => {
          const inv = e.investment
          return (
            <li key={e.property.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-slate-900">{e.property.name}</p>
                  {inv ? (
                    <p className="text-xs text-slate-500">
                      Acquis le {fmtDate(inv.acquisitionDate)} · {inv.completionDate ? `achevé le ${fmtDate(inv.completionDate)}` : 'en construction'} ·
                      {' '}{eur(inv.costPrice)} · {inv.initialYears} ans{inv.extensions ? ` + ${inv.extensions} × 3 ans` : ''}{inv.pinelPlus ? ' · Pinel +' : ''}
                    </p>
                  ) : <p className="text-xs text-amber-700">Investissement à renseigner pour calculer la réduction</p>}
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" onClick={() => setEditing(e)}><Pencil size={14} />{inv ? 'Modifier' : 'Renseigner'}</Button>
                  {inv && (
                    <button aria-label={`Supprimer l’investissement Pinel de ${e.property.name}`} className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                      disabled={deleteM.isPending} onClick={() => { if (confirm('Supprimer l’investissement Pinel de ce bien ?')) run(() => deleteM.mutateAsync(e.property.id)) }}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
              {inv && e.base !== null && e.rates && (
                <div className="mt-2 text-sm text-slate-700">
                  <p>
                    Base {eur(e.base)} (quote-part {pct(Math.round(e.share * 10000) / 100)}) · taux {pct(e.rates[0])}
                    {e.rates.slice(1, 1 + inv.extensions).map(r => ` + ${pct(r)}`).join('')}
                    {e.schedule.length > 0 && <> · réduction totale <strong>{eur(e.total)}</strong>, de {e.schedule[0].year} à {e.schedule[e.schedule.length - 1].year}</>}
                  </p>
                  {e.schedule.length > 0 && (
                    <button className="text-xs text-indigo-600 hover:underline" onClick={() => setOpenSchedule(openSchedule === e.property.id ? null : e.property.id)}>
                      {openSchedule === e.property.id ? 'Masquer l’échéancier' : 'Voir l’échéancier'}
                    </button>
                  )}
                  {openSchedule === e.property.id && (
                    <table className="w-full text-xs mt-1 tabular-nums">
                      <tbody>
                        {e.schedule.map(y => (
                          <tr key={y.year} className="border-t border-slate-100">
                            <td className="py-1 pr-2 font-medium">{y.year}</td>
                            <td className="py-1 pr-2 text-slate-500">{y.phaseLabel}</td>
                            <td className="py-1 text-right">{eur(y.reduction)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {editing && <PinelModal entry={editing} onClose={() => setEditing(null)} />}
    </Card>
  )
}
