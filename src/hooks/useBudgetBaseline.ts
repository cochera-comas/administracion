import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export type FeeGroup = {
  clientType: 'owner' | 'tenant'
  fee: number
  count: number
}

// Datos reales que sirven de punto de partida para la proyección: cuotas de
// los clientes activos y el promedio mensual de otros egresos registrados.
export function useBudgetBaseline() {
  return useQuery({
    queryKey: ['budget_baseline'],
    queryFn: async () => {
      const [clientsRes, expensesRes] = await Promise.all([
        supabase.from('clients').select('client_type, monthly_fee').eq('is_active', true),
        supabase.from('manual_movements').select('amount, movement_date').eq('type', 'expense'),
      ])
      if (clientsRes.error) throw clientsRes.error
      if (expensesRes.error) throw expensesRes.error

      const groups = new Map<string, FeeGroup>()
      for (const c of clientsRes.data) {
        const fee = Number(c.monthly_fee)
        const key = `${c.client_type}-${fee}`
        const group = groups.get(key) ?? { clientType: c.client_type, fee, count: 0 }
        group.count++
        groups.set(key, group)
      }
      const feeGroups = [...groups.values()].sort(
        (a, b) => a.clientType.localeCompare(b.clientType) || a.fee - b.fee
      )

      const expenseMonths = new Set(expensesRes.data.map((e) => e.movement_date.slice(0, 7)))
      const totalOtherExpenses = expensesRes.data.reduce((s, e) => s + Number(e.amount), 0)
      const avgOtherMonthlyExpenses =
        expenseMonths.size > 0 ? totalOtherExpenses / expenseMonths.size : 0

      return { feeGroups, avgOtherMonthlyExpenses }
    },
  })
}
