import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { ExpenseFilter, ExpenseInput } from '../types'

export const useExpenses = (filter: ExpenseFilter = {}) =>
  useQuery({ queryKey: ['expenses', filter], queryFn: () => api.expenses.list(filter) })

function useExpenseMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['expenses'] })
      qc.invalidateQueries({ queryKey: ['documents'] }) // un justificatif perd son lien quand la dépense est supprimée
    },
  })
}

export const useCreateExpense = () => useExpenseMutation((data: ExpenseInput) => api.expenses.create(data))
export const useUpdateExpense = () =>
  useExpenseMutation(({ id, data }: { id: string; data: Partial<Omit<ExpenseInput, 'propertyId'>> }) => api.expenses.update(id, data))
export const useDeleteExpense = () => useExpenseMutation((id: string) => api.expenses.delete(id))
