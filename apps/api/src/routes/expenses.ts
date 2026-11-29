import { Router } from 'express'
import { z } from 'zod'
import { ExpenseCategory } from '@prisma/client'
import { validate, validateQuery } from '../middlewares/validate'
import { handle } from '../controllers/handle'
import { currentUser } from '../middlewares/auth'
import { expensesService } from '../services/expenses'

// Dépenses du propriétaire hors travaux (taxe foncière, assurances, frais de gestion, copropriété)
const router = Router()

const category = z.nativeEnum(ExpenseCategory)
const amount = z.number().min(0).max(10_000_000)
const createSchema = z.object({
  propertyId: z.string().min(1),
  category,
  label: z.string().trim().min(1).max(160),
  date: z.string().datetime(),
  amount,
  nonDeductibleAmount: amount.optional(),
  notes: z.string().max(4000).nullable().optional(),
})
const updateSchema = createSchema.omit({ propertyId: true }).partial()
const listSchema = z.object({
  propertyId: z.string().optional(),
  category: category.optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
})

router.get('/', validateQuery(listSchema), handle(async (req, res) => {
  res.json(await expensesService.list({ userId: currentUser(req).id, ...(req.query as z.infer<typeof listSchema>) }))
}))
router.get('/:id', handle(async (req, res) => {
  res.json(await expensesService.get(req.params.id, currentUser(req).id))
}))
router.post('/', validate(createSchema), handle(async (req, res) => {
  res.status(201).json(await expensesService.create(currentUser(req).id, req.body))
}))
router.patch('/:id', validate(updateSchema), handle(async (req, res) => {
  res.json(await expensesService.update(req.params.id, currentUser(req).id, req.body))
}))
router.delete('/:id', handle(async (req, res) => {
  await expensesService.remove(req.params.id, currentUser(req).id)
  res.status(204).end()
}))

export default router
