import { Router } from 'express'
import { z } from 'zod'
import { LmnpAssetKind } from '@prisma/client'
import { validate } from '../middlewares/validate'
import { handle } from '../controllers/handle'
import { currentUser } from '../middlewares/auth'
import { AppError } from '../middlewares/errorHandler'
import { lmnpService } from '../services/lmnp'

// Meublé au réel : ouverture du suivi (reprise de la dernière liasse), immobilisations, dossier pour le comptable
const router = Router()

const yearOf = (raw: unknown) => {
  const year = Number(raw ?? new Date().getFullYear() - 1)
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new AppError(400, 'Année invalide')
  return year
}
const money = z.number().min(0).max(100_000_000)
const setupSchema = z.object({
  openingYear: z.number().int().min(2000).max(2100),
  deferredDepreciation: money,
  deficits: z.array(z.object({ year: z.number().int().min(1990).max(2100), amount: money })).max(10),
})
const assetSchema = z.object({
  kind: z.nativeEnum(LmnpAssetKind),
  label: z.string().trim().min(1).max(200),
  amount: z.number().positive().max(100_000_000),
  startDate: z.coerce.date(),
  years: z.number().int().min(0).max(100),
  priorDepreciation: money.default(0),
}).refine((a) => a.priorDepreciation <= a.amount, { message: 'Le cumul des amortissements dépasse la valeur', path: ['priorDepreciation'] })
const gridSchema = z.object({ price: z.number().positive().max(100_000_000), startDate: z.coerce.date(), furniture: money.default(0) })

router.get('/', handle(async (req, res) => {
  res.json(await lmnpService.list(currentUser(req).id, yearOf(req.query.year)))
}))
router.get('/:propertyId/pdf', handle(async (req, res) => {
  const year = yearOf(req.query.year)
  const pdf = await lmnpService.pdf(currentUser(req).id, req.params.propertyId, year)
  res.type('application/pdf').setHeader('Content-Disposition', `inline; filename="dossier-lmnp-${year}.pdf"`)
  res.send(pdf)
}))
router.put('/:propertyId/setup', validate(setupSchema), handle(async (req, res) => {
  res.json(await lmnpService.setSetup(currentUser(req).id, req.params.propertyId, req.body))
}))
router.delete('/:propertyId/setup', handle(async (req, res) => {
  await lmnpService.removeSetup(currentUser(req).id, req.params.propertyId)
  res.status(204).end()
}))
router.post('/:propertyId/grid', validate(gridSchema), handle(async (req, res) => {
  res.status(201).json(await lmnpService.applyGrid(currentUser(req).id, req.params.propertyId, req.body))
}))
router.post('/:propertyId/assets', validate(assetSchema), handle(async (req, res) => {
  res.status(201).json(await lmnpService.createAsset(currentUser(req).id, req.params.propertyId, req.body))
}))
router.post('/capitalize/:interventionId', handle(async (req, res) => {
  res.status(201).json(await lmnpService.capitalize(currentUser(req).id, req.params.interventionId))
}))
router.put('/assets/:id', validate(assetSchema), handle(async (req, res) => {
  res.json(await lmnpService.updateAsset(currentUser(req).id, req.params.id, req.body))
}))
router.delete('/assets/:id', handle(async (req, res) => {
  await lmnpService.removeAsset(currentUser(req).id, req.params.id)
  res.status(204).end()
}))

export default router
