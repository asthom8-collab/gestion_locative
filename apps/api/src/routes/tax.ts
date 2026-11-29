import { Router } from 'express'
import { z } from 'zod'
import { TaxRegime } from '@prisma/client'
import { validate } from '../middlewares/validate'
import { handle } from '../controllers/handle'
import { currentUser } from '../middlewares/auth'
import { taxProfilesService } from '../services/taxProfiles'
import { AppError } from '../middlewares/errorHandler'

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

export default router
