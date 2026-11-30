import { Link, useParams } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useProperty } from '../hooks/useProperties'
import { useDocuments } from '../hooks/useDocuments'
import { useInterventions } from '../hooks/useInterventions'
import { useExpenses } from '../hooks/useExpenses'
import { useLoans } from '../hooks/useLoans'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { PropTypeIcon } from '../components/ui/PropTypeIcon'
import { ChevronLeft, ChevronRight, FileSignature, MapPin, Paperclip, PiggyBank, Receipt, UserCircle2, Wrench } from '../components/icons'
import { eur, fmtDate, fmtMonth, fullName, FISCAL_REGIMES, PROPERTY_TYPE_LABELS } from '../lib/format'
import { DOCUMENT_CATEGORIES } from '../lib/documents'
import { INTERVENTION_KINDS, INTERVENTION_STATUS } from '../lib/interventions'
import { EXPENSE_CATEGORIES } from '../lib/expenses'

/** Nombre d'éléments récents montrés par bloc ; le lien mène à la liste complète, filtrée sur le bien. */
const RECENT = 5

function Section({ title, Icon, to, count, children }: { title: string; Icon: typeof Paperclip; to: string; count?: number; children: ReactNode }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="font-semibold tracking-tight flex items-center gap-2">
          <Icon size={17} className="text-indigo-600" />{title}{count !== undefined && <span className="text-xs font-normal text-slate-400">({count})</span>}
        </h3>
        <Link to={to} className="text-xs text-indigo-600 hover:underline inline-flex items-center gap-0.5">Tout voir<ChevronRight size={13} /></Link>
      </div>
      {children}
    </Card>
  )
}

const Row = ({ left, sub, right }: { left: ReactNode; sub?: ReactNode; right?: ReactNode }) => (
  <li className="flex items-center justify-between gap-3 py-2">
    <div className="min-w-0">
      <p className="text-sm text-slate-900 truncate">{left}</p>
      {sub && <p className="text-xs text-slate-500 truncate">{sub}</p>}
    </div>
    {right !== undefined && <span className="text-sm tabular-nums shrink-0">{right}</span>}
  </li>
)
const Nothing = ({ children }: { children: ReactNode }) => <p className="text-sm text-slate-400">{children}</p>

/** Fiche d'un bien : ce qui s'y rattache (propriétaires, baux, documents, travaux, dépenses, emprunts), avec un lien vers chaque onglet. */
export function PropertyDetail() {
  const { id = '' } = useParams()
  const { data: p, isLoading, error } = useProperty(id)
  const { data: documents = [] } = useDocuments({ propertyId: id })
  const { data: interventions } = useInterventions({ propertyId: id })
  const { data: expenses } = useExpenses({ propertyId: id })
  const { data: loans } = useLoans({ propertyId: id })

  if (isLoading) return <div className="text-slate-400 text-sm py-8 text-center">Chargement…</div>
  if (error || !p) return <div className="text-sm text-rose-600 py-8 text-center">{error?.message ?? 'Bien introuvable'}</div>

  const fiscal = FISCAL_REGIMES[p.fiscalRegime]
  const owners = p.ownerships ?? []
  const leases = p.leases ?? []
  const occupied = leases.some(l => l.active)
  const q = `?property=${p.id}`

  return (
    <div>
      <Link to="/properties" className="text-sm text-slate-500 hover:text-slate-700 inline-flex items-center gap-1 mb-2"><ChevronLeft size={15} />Mes biens</Link>
      <PageHeader title={p.name} />
      <Card className="p-5 mb-4">
        <div className="flex items-center gap-2 flex-wrap">
          <PropTypeIcon type={p.type} />
          <span className="text-sm text-slate-700">{PROPERTY_TYPE_LABELS[p.type]}{p.surface ? ` · ${p.surface} m²` : ''}</span>
          {fiscal.badge && <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-medium ${fiscal.color}`}>{fiscal.badge}</span>}
          <span className="text-xs text-slate-500">{fiscal.label} · révision IRL au trimestre {p.irlQuarter}</span>
          <Badge ok={occupied} on="Occupé" off="Vacant" />
        </div>
        <p className="text-sm text-slate-500 flex items-center gap-1 mt-2"><MapPin size={13} className="shrink-0" />{p.address}, {p.zipCode} {p.city}</p>
      </Card>

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Section title="Propriétaires" Icon={UserCircle2} to={`/owners${q}`} count={owners.length}>
          <ul className="divide-y divide-slate-100">
            {owners.map(o => (
              <Row key={o.id} left={fullName(o.user)} right={`${Math.round(o.share * 10000) / 100} %`}
                sub={o.startDate || o.endDate ? `${o.startDate ? `depuis le ${fmtDate(o.startDate)}` : ''}${o.endDate ? ` jusqu’au ${fmtDate(o.endDate)}` : ''}` : undefined} />
            ))}
          </ul>
        </Section>

        <Section title="Locations" Icon={FileSignature} to="/leases" count={leases.length}>
          {leases.length ? (
            <ul className="divide-y divide-slate-100">
              {leases.slice(0, RECENT).map(l => (
                <Row key={l.id}
                  left={<Link to={`/leases/${l.id}`} className="hover:text-indigo-600">{fullName(l.tenant)}</Link>}
                  sub={`${fmtMonth(l.startDate)} → ${l.active ? 'en cours' : fmtMonth(l.endDate)}`}
                  right={eur(l.rentAmount + l.chargesAmount)} />
              ))}
            </ul>
          ) : <Nothing>Aucun bail.</Nothing>}
        </Section>

        <Section title="Documents" Icon={Paperclip} to={`/documents${q}`} count={documents.length}>
          {documents.length ? (
            <ul className="divide-y divide-slate-100">
              {documents.slice(0, RECENT).map(d => <Row key={d.id} left={d.label} sub={`${DOCUMENT_CATEGORIES[d.category]} · ${fmtDate(d.createdAt)}`} />)}
            </ul>
          ) : <Nothing>Aucun document.</Nothing>}
        </Section>

        <Section title="Interventions" Icon={Wrench} to={`/interventions${q}`} count={interventions?.items.length}>
          {interventions?.items.length ? (
            <ul className="divide-y divide-slate-100">
              {interventions.items.slice(0, RECENT).map(i => (
                <Row key={i.id} left={i.title} sub={`${fmtDate(i.date)} · ${INTERVENTION_KINDS[i.kind]} · ${INTERVENTION_STATUS[i.status]}`} right={eur(i.cost)} />
              ))}
            </ul>
          ) : <Nothing>Aucune intervention.</Nothing>}
        </Section>

        <Section title="Dépenses" Icon={Receipt} to={`/expenses${q}`} count={expenses?.items.length}>
          {expenses?.items.length ? (
            <ul className="divide-y divide-slate-100">
              {expenses.items.slice(0, RECENT).map(e => (
                <Row key={e.id} left={e.label} sub={`${fmtDate(e.date)} · ${EXPENSE_CATEGORIES[e.category].label}`} right={eur(e.amount)} />
              ))}
            </ul>
          ) : <Nothing>Aucune dépense.</Nothing>}
        </Section>

        <Section title="Emprunts" Icon={PiggyBank} to={`/loans${q}`} count={loans?.items.length}>
          {loans?.items.length ? (
            <ul className="divide-y divide-slate-100">
              {loans.items.map(l => (
                <Row key={l.id} left={l.label}
                  sub={[l.lender, l.firstDate && l.lastDate ? `${fmtMonth(l.firstDate)} → ${fmtMonth(l.lastDate)}` : null].filter(Boolean).join(' · ') || undefined}
                  right={eur(l.principal)} />
              ))}
            </ul>
          ) : <Nothing>Aucun emprunt.</Nothing>}
        </Section>
      </div>
    </div>
  )
}
