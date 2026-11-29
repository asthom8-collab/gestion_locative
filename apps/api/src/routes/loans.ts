import express, { Router } from 'express'
import { z } from 'zod'
import { validate, validateQuery } from '../middlewares/validate'
import { handle } from '../controllers/handle'
import { currentUser } from '../middlewares/auth'
import { MAX_LOAN_PDF_BYTES, loansService } from '../services/loans'

// Emprunts des biens : import du tableau d'amortissement (PDF) ou saisie manuelle ; intérêts et frais par année
const router = Router()

const text = (max: number) => z.string().trim().max(max)
const listSchema = z.object({
  propertyId: z.string().optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
})
const importSchema = z.object({
  propertyId: z.string().min(1),
  fileName: z.string().min(1).max(255),
  label: text(160).optional(),
  // Nouveau tableau d'un prêt déjà enregistré (révision du taux, remboursement anticipé)
  replace: z.string().min(1).optional(),
})
const manualSchema = z.object({
  propertyId: z.string().min(1),
  label: text(160).min(1),
  lender: text(160).nullable().optional(),
  reference: text(80).nullable().optional(),
  principal: z.number().positive().max(100_000_000),
  rate: z.number().min(0).max(30),
  durationMonths: z.number().int().min(1).max(600),
  firstDate: z.string().datetime(),
  monthlyInsurance: z.number().min(0).max(100_000).optional(),
  notes: z.string().max(4000).nullable().optional(),
})
const updateSchema = z.object({
  label: text(160).min(1).optional(),
  lender: text(160).nullable().optional(),
  reference: text(80).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
})
const pdfBody = express.raw({ type: () => true, limit: MAX_LOAN_PDF_BYTES })
const body = (req: express.Request) => (Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0))

router.get('/', validateQuery(listSchema), handle(async (req, res) => {
  res.json(await loansService.list(currentUser(req).id, req.query as z.infer<typeof listSchema>))
}))
// Le PDF est envoyé brut dans le corps ; l'aperçu n'enregistre rien
router.post('/preview', pdfBody, handle(async (req, res) => {
  res.json(await loansService.preview(body(req)))
}))
router.post('/import', pdfBody, validateQuery(importSchema), handle(async (req, res) => {
  const q = req.query as z.infer<typeof importSchema>
  res.status(201).json(await loansService.importPdf({ userId: currentUser(req).id, ...q, content: body(req) }))
}))
router.post('/', validate(manualSchema), handle(async (req, res) => {
  res.status(201).json(await loansService.createManual(currentUser(req).id, req.body))
}))
router.get('/:id', handle(async (req, res) => {
  res.json(await loansService.get(req.params.id, currentUser(req).id))
}))
router.patch('/:id', validate(updateSchema), handle(async (req, res) => {
  res.json(await loansService.update(req.params.id, currentUser(req).id, req.body))
}))
router.delete('/:id', handle(async (req, res) => {
  await loansService.remove(req.params.id, currentUser(req).id)
  res.status(204).end()
}))

export default router
