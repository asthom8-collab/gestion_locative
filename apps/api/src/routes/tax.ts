import { Router } from 'express'
import { z } from 'zod'
import { TaxRegime } from '@prisma/client'
import { validate } from '../middlewares/validate'
import { handle } from '../controllers/handle'
import { currentUser } from '../middlewares/auth'
import { taxProfilesService } from '../services/taxProfiles'
import { AppError } from '../middlewares/errorHandler'
import { householdsService } from '../services/households'
import { taxReturnService } from '../services/taxReturn'
import { pinelService } from '../services/pinel'

// Impôts : choix micro / réel du foyer par année, seuils et taux par année de revenus
const router = Router()

const profileSchema = z.object({ landRegime: z.nativeEnum(TaxRegime), furnishedRegime: z.nativeEnum(TaxRegime) })
const yearParam = (raw: string) => {
  const year = Number(raw)
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new AppError(400, 'Année invalide')
  return year
}

router.get('/profile', handle(async (req, res) => {
  res.json(await taxProfilesService.get(currentUser(req).id))
}))
router.put('/profile/:year', validate(profileSchema), handle(async (req, res) => {
  res.json(await taxProfilesService.set(currentUser(req).id, yearParam(req.params.year), req.body))
}))
router.delete('/profile/:year', handle(async (req, res) => {
  res.json(await taxProfilesService.remove(currentUser(req).id, yearParam(req.params.year)))
}))
router.get('/parameters', handle(async (_req, res) => {
  res.json(taxProfilesService.parameters())
}))

// Foyer fiscal : relier le compte de l'autre déclarant (invitation, acceptation, départ)
router.get('/household', handle(async (req, res) => {
  res.json(await householdsService.get(currentUser(req).id))
}))
router.post('/household/invite', validate(z.object({ email: z.string().trim().email().max(200) })), handle(async (req, res) => {
  res.status(201).json(await householdsService.invite(currentUser(req).id, req.body.email))
}))
router.post('/household/accept', handle(async (req, res) => {
  res.json(await householdsService.accept(currentUser(req).id))
}))
router.delete('/household', handle(async (req, res) => {
  res.json(await householdsService.leave(currentUser(req).id))
}))

// Déclaration d'une année : cases et colonnes de la 2044 du foyer, ou d'un copropriétaire (?for=) sur les biens partagés
const forParam = (q: unknown) => (typeof q === 'string' && q ? q : undefined)
router.get('/return/people', handle(async (req, res) => {
  res.json(await taxReturnService.people(currentUser(req).id))
}))
router.get('/return/:year', handle(async (req, res) => {
  res.json(await taxReturnService.get(currentUser(req).id, yearParam(req.params.year), forParam(req.query.for)))
}))
router.get('/return/:year/pdf', handle(async (req, res) => {
  const year = yearParam(req.params.year)
  const pdf = await taxReturnService.pdf(currentUser(req).id, year, forParam(req.query.for))
  res.type('application/pdf').setHeader('Content-Disposition', `inline; filename="recapitulatif-impots-${year}.pdf"`)
  res.send(pdf)
}))

// Réduction Pinel : investissement de chaque bien (prix de revient, dates, engagement) et échéancier
const pinelSchema = z.object({
  acquisitionDate: z.coerce.date(),
  completionDate: z.coerce.date().nullable(),
  costPrice: z.number().positive().max(10_000_000),
  initialYears: z.union([z.literal(6), z.literal(9)]),
  extensions: z.number().int().min(0).max(2),
  pinelPlus: z.boolean(),
})
router.get('/pinel', handle(async (req, res) => {
  res.json(await pinelService.list(currentUser(req).id))
}))
router.put('/pinel/:propertyId', validate(pinelSchema), handle(async (req, res) => {
  res.json(await pinelService.set(currentUser(req).id, req.params.propertyId, req.body))
}))
router.delete('/pinel/:propertyId', handle(async (req, res) => {
  await pinelService.remove(currentUser(req).id, req.params.propertyId)
  res.status(204).end()
}))

export default router
