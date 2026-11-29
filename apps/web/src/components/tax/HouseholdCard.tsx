import { useState } from 'react'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { ErrorAlert } from '../ui/ErrorAlert'
import { Field, inputCls } from '../ui/Field'
import { Users2 } from '../icons'
import { useAcceptHousehold, useHousehold, useInviteHousehold, useLeaveHousehold } from '../../hooks/useTax'
import { useActionError } from '../../hooks/useActionError'

/** Foyer fiscal : relier le compte de l'autre déclarant (couple marié ou pacsé), qui accepte l'invitation. */
export function HouseholdCard() {
  const { data } = useHousehold()
  const inviteM = useInviteHousehold()
  const acceptM = useAcceptHousehold()
  const leaveM = useLeaveHousehold()
  const { error, run, clear } = useActionError()
  const [email, setEmail] = useState('')
  if (!data) return null
  const partner = data.partner
  const leave = (question: string) => { if (confirm(question)) run(() => leaveM.mutateAsync()) }

  return (
    <Card className="p-5 mb-4">
      <h3 className="font-semibold tracking-tight mb-1 flex items-center gap-2"><Users2 size={18} className="text-indigo-600" />Foyer fiscal</h3>
      <ErrorAlert message={error} onClose={clear} />
      {data.status === 'NONE' && (
        <>
          <p className="text-sm text-slate-600 mb-3">
            Vous déclarez à deux (mariage, Pacs) et l’autre déclarant a son compte ? Reliez vos comptes : une seule
            déclaration pour le foyer, avec les biens de chacun, et un seul choix micro / réel (le vôtre, déclarant 1).
            Il voit alors vos chiffres fiscaux, et vous les siens.
          </p>
          <form className="flex flex-col sm:flex-row gap-2 sm:items-end" onSubmit={e => { e.preventDefault(); run(async () => { await inviteM.mutateAsync(email); setEmail('') }) }}>
            <div className="flex-1"><Field label="E-mail de connexion de l’autre déclarant">
              <input type="email" className={inputCls} value={email} onChange={e => setEmail(e.target.value)} />
            </Field></div>
            <div className="mb-3.5"><Button type="submit" disabled={!email.trim() || inviteM.isPending}>Inviter</Button></div>
          </form>
        </>
      )}
      {data.status === 'INVITED' && partner && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600">Invitation envoyée à <strong>{partner.name}</strong> : l’invitation est à accepter depuis son compte, page Impôts.</p>
          <Button variant="ghost" onClick={() => leave('Annuler l’invitation ?')}>Annuler l’invitation</Button>
        </div>
      )}
      {data.status === 'TO_ACCEPT' && partner && (
        <>
          <p className="text-sm text-slate-600 mb-3">
            <strong>{partner.name}</strong> vous invite à former son foyer fiscal (vous serez déclarant 2). Son choix micro / réel
            s’appliquera à vos biens et vous partagerez la déclaration ; vos propres choix sont gardés pour le jour où vous quitteriez le foyer.
          </p>
          <div className="flex gap-2">
            <Button onClick={() => run(() => acceptM.mutateAsync())} disabled={acceptM.isPending}>Accepter</Button>
            <Button variant="ghost" onClick={() => leave('Refuser l’invitation ?')}>Refuser</Button>
          </div>
        </>
      )}
      {data.status === 'LINKED' && partner && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600">
            Vous déclarez avec <strong>{partner.name}</strong> : vous êtes déclarant {data.declarant}.
            {data.declarant === 2 ? ' Le régime est celui choisi par le déclarant 1.' : ''}
          </p>
          <Button variant="ghost" onClick={() => leave(`Quitter le foyer formé avec ${partner.name} ? Chacun retrouvera ses propres choix de régime.`)}>Quitter le foyer</Button>
        </div>
      )}
    </Card>
  )
}
