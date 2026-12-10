import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { Printer } from 'lucide-react'
import { useBudgetBaseline } from '@/hooks/useBudgetBaseline'
import { useExecutiveSummary } from '@/hooks/useExecutiveSummary'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn, formatCurrency, limaToday } from '@/lib/utils'
import { DEFAULT_BUDGET_PARAMS, projectYear, type BudgetParams } from '@/lib/budget'

const PARAM_FIELDS: { key: keyof BudgetParams; label: string; hint?: string }[] = [
  { key: 'fullTimeGuards', label: 'Vigilantes a tiempo completo', hint: 'Diurno + nocturno' },
  { key: 'monthlySalary', label: 'Sueldo mensual (S/)', hint: 'Por vigilante' },
  { key: 'sundayGuards', label: 'Vigilantes que también trabajan domingo' },
  { key: 'sundayPay', label: 'Pago por domingo (S/)', hint: 'Vigilante a tiempo completo' },
  { key: 'holidayPay', label: 'Pago por feriado (S/)', hint: 'A cada vigilante a tiempo completo' },
  { key: 'relieverSundayPay', label: 'Descansero por domingo (S/)' },
  { key: 'bonusPercent', label: 'Gratificación (% del sueldo)', hint: 'Julio y diciembre' },
  { key: 'otherMonthlyExpenses', label: 'Gastos recurrentes al mes (S/)', hint: 'Gas, bolsas de basura, limpieza, ITF…' },
  { key: 'reserveAnnual', label: 'Fondo de emergencias al año (S/)', hint: 'Arreglo del perímetro, reparaciones…' },
]

const MONTH_NAMES = Array.from({ length: 12 }, (_, m) =>
  format(new Date(2000, m, 1), 'MMMM', { locale: es })
)

export function BudgetProjectionPage() {
  const baseline = useBudgetBaseline()
  const summary = useExecutiveSummary()
  const thisYear = limaToday().getFullYear()

  const [year, setYear] = useState(thisYear + 1)
  const [params, setParams] = useState<BudgetParams>(DEFAULT_BUDGET_PARAMS)
  const [useOpeningBalance, setUseOpeningBalance] = useState(false)

  // Prellenar "otros gastos" con el promedio real registrado.
  const avgOther = baseline.data?.avgOtherMonthlyExpenses
  useEffect(() => {
    if (avgOther !== undefined) {
      setParams((p) => ({ ...p, otherMonthlyExpenses: Math.ceil(avgOther) }))
    }
  }, [avgOther])

  const feeGroups = useMemo(() => baseline.data?.feeGroups ?? [], [baseline.data])
  const monthlyIncome = feeGroups.reduce((s, g) => s + g.fee * g.count, 0)
  const openingBalance = useOpeningBalance ? (summary.data?.balance ?? 0) : 0

  const projection = useMemo(
    () => projectYear(year, params, monthlyIncome, openingBalance),
    [year, params, monthlyIncome, openingBalance]
  )

  // Ajuste proporcional de cuotas para que lo recaudado en el año cubra el
  // presupuesto (sin contar el saldo en caja). Redondeado al sol hacia arriba.
  const { totals } = projection
  const coverage = totals.totalExpenses > 0 ? totals.income / totals.totalExpenses : 1
  const factor = totals.income > 0 ? totals.totalExpenses / totals.income : 1
  const suggestedGroups = feeGroups.map((g) => ({
    ...g,
    suggested: g.fee > 0 ? Math.ceil(g.fee * factor) : 0,
  }))
  const suggestedMonthlyIncome = suggestedGroups.reduce((s, g) => s + g.suggested * g.count, 0)
  const minCumulative = Math.min(...projection.months.map((m) => m.cumulative))

  if (baseline.isLoading) return <p className="text-sm text-muted-foreground">Cargando...</p>
  if (baseline.isError) return <p className="text-sm text-destructive">Error al cargar los datos.</p>

  function setParam(key: keyof BudgetParams, value: string) {
    const n = Number(value)
    setParams((p) => ({ ...p, [key]: Number.isFinite(n) && n >= 0 ? n : 0 }))
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 print:max-w-none">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">Proyección de presupuesto {year}</h1>
          <p className="text-sm text-muted-foreground">
            ¿Alcanzan las cuotas actuales para cubrir el costo de vigilancia del año?
          </p>
        </div>
        <div className="flex items-end gap-2 print:hidden">
          <div className="space-y-1.5">
            <Label htmlFor="projection_year">Año</Label>
            <Input
              id="projection_year"
              type="number"
              className="w-24"
              value={year}
              onChange={(e) => setYear(Number(e.target.value) || thisYear + 1)}
            />
          </div>
          <Button className="gap-1.5" onClick={() => window.print()}>
            <Printer className="size-4" />
            Imprimir
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Supuestos</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {PARAM_FIELDS.map(({ key, label, hint }) => (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={`param_${key}`} className="text-xs">
                {label}
              </Label>
              <Input
                id={`param_${key}`}
                type="number"
                min={0}
                value={params[key]}
                onChange={(e) => setParam(key, e.target.value)}
              />
              {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid grid-cols-2 gap-6 py-6 text-center sm:grid-cols-4">
          <div>
            <p className="text-sm text-muted-foreground">Presupuesto anual</p>
            <p className="text-2xl font-semibold text-red-600">{formatCurrency(totals.totalExpenses)}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Cuotas proyectadas</p>
            <p className="text-2xl font-semibold text-green-600">{formatCurrency(totals.income)}</p>
            <p className="text-xs text-muted-foreground">{formatCurrency(monthlyIncome)} / mes</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">{totals.net >= 0 ? 'Superávit' : 'Déficit'}</p>
            <p className={cn('text-2xl font-semibold', totals.net >= 0 ? 'text-green-600' : 'text-red-600')}>
              {formatCurrency(totals.net)}
            </p>
            <p className="text-xs text-muted-foreground">{formatCurrency(totals.net / 12)} / mes</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Cobertura</p>
            <p className={cn('text-3xl font-bold', coverage >= 1 ? 'text-green-600' : 'text-red-600')}>
              {(coverage * 100).toFixed(1)}%
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Desglose del presupuesto</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label={`Sueldos (${params.fullTimeGuards} × ${formatCurrency(params.monthlySalary)} × 12)`} value={totals.salaries} />
            <Row label={`Gratificaciones julio y diciembre (${params.bonusPercent}%)`} value={totals.bonus} />
            <Row label={`Domingos vigilante (${totals.sundays} domingos)`} value={totals.sundayExtra} />
            <Row label={`Feriados (${totals.holidays} feriados × ${params.fullTimeGuards} vigilantes)`} value={totals.holidayExtra} />
            <Row label={`Descansero (${totals.sundays} domingos)`} value={totals.reliever} />
            <Row label="Gastos recurrentes (gas, bolsas, etc.)" value={totals.other} />
            <Row label="Fondo de emergencias" value={totals.reserve} />
            <div className="flex justify-between border-t pt-2 font-semibold">
              <span>Total</span>
              <span>{formatCurrency(totals.totalExpenses)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              {coverage >= 1 ? 'Cuotas actuales (alcanzan)' : 'Cuotas sugeridas para cubrir el presupuesto'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 text-xs text-muted-foreground">
              <span>Grupo</span>
              <span className="text-right">Actual</span>
              <span className="text-right">Sugerida</span>
            </div>
            {suggestedGroups.map((g) => (
              <div key={`${g.clientType}-${g.fee}`} className="grid grid-cols-[1fr_auto_auto] gap-x-4">
                <span className="text-muted-foreground">
                  {g.count} {g.clientType === 'owner' ? 'propietario' : 'inquilino'}
                  {g.count === 1 ? '' : 's'}
                  {g.fee === 0 && ' (exonerado)'}
                </span>
                <span className="text-right">{formatCurrency(g.fee)}</span>
                <span className={cn('text-right font-medium', g.suggested > g.fee && 'text-red-600')}>
                  {formatCurrency(g.suggested)}
                </span>
              </div>
            ))}
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 border-t pt-2 font-semibold">
              <span>Recaudación mensual</span>
              <span className="text-right">{formatCurrency(monthlyIncome)}</span>
              <span className="text-right">{formatCurrency(suggestedMonthlyIncome)}</span>
            </div>
            <p className="pt-1 text-xs text-muted-foreground">
              Ajuste proporcional de {((factor - 1) * 100).toFixed(1)}% sobre cada cuota, redondeado al sol. Con
              las cuotas sugeridas se recaudan {formatCurrency(suggestedMonthlyIncome * 12)} al año.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm font-medium">Flujo mes a mes con las cuotas actuales</CardTitle>
          <label className="flex items-center gap-2 text-xs text-muted-foreground print:hidden">
            <input
              type="checkbox"
              checked={useOpeningBalance}
              onChange={(e) => setUseOpeningBalance(e.target.checked)}
            />
            Partir del saldo actual en caja
            {summary.data && ` (${formatCurrency(summary.data.balance)})`}
          </label>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mes</TableHead>
                <TableHead className="text-right">Dom.</TableHead>
                <TableHead className="text-right">Fer.</TableHead>
                <TableHead className="text-right">Sueldos</TableHead>
                <TableHead className="text-right">Dom. + fer.</TableHead>
                <TableHead className="text-right">Descansero</TableHead>
                <TableHead className="text-right">Gratif.</TableHead>
                <TableHead className="text-right">Otros + fondo</TableHead>
                <TableHead className="text-right">Egresos</TableHead>
                <TableHead className="text-right">Cuotas</TableHead>
                <TableHead className="text-right">Saldo mes</TableHead>
                <TableHead className="text-right">Acumulado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projection.months.map((m) => (
                <TableRow key={m.month}>
                  <TableCell className="capitalize">{MONTH_NAMES[m.month]}</TableCell>
                  <TableCell className="text-right">{m.sundays}</TableCell>
                  <TableCell className="text-right">{m.holidays}</TableCell>
                  <TableCell className="text-right">{formatCurrency(m.salaries)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(m.sundayExtra + m.holidayExtra)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(m.reliever)}</TableCell>
                  <TableCell className="text-right">{m.bonus > 0 ? formatCurrency(m.bonus) : '—'}</TableCell>
                  <TableCell className="text-right">{formatCurrency(m.other + m.reserve)}</TableCell>
                  <TableCell className="text-right font-medium">{formatCurrency(m.totalExpenses)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(m.income)}</TableCell>
                  <TableCell className={cn('text-right', m.net < 0 && 'text-red-600')}>
                    {formatCurrency(m.net)}
                  </TableCell>
                  <TableCell className={cn('text-right font-medium', m.cumulative < 0 && 'text-red-600')}>
                    {formatCurrency(m.cumulative)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Total</TableCell>
                <TableCell className="text-right">{totals.sundays}</TableCell>
                <TableCell className="text-right">{totals.holidays}</TableCell>
                <TableCell className="text-right">{formatCurrency(totals.salaries)}</TableCell>
                <TableCell className="text-right">{formatCurrency(totals.sundayExtra + totals.holidayExtra)}</TableCell>
                <TableCell className="text-right">{formatCurrency(totals.reliever)}</TableCell>
                <TableCell className="text-right">{formatCurrency(totals.bonus)}</TableCell>
                <TableCell className="text-right">{formatCurrency(totals.other + totals.reserve)}</TableCell>
                <TableCell className="text-right">{formatCurrency(totals.totalExpenses)}</TableCell>
                <TableCell className="text-right">{formatCurrency(totals.income)}</TableCell>
                <TableCell className="text-right">{formatCurrency(totals.net)}</TableCell>
                <TableCell className="text-right">
                  {formatCurrency(projection.months[11].cumulative)}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
          {minCumulative < 0 && (
            <p className="mt-3 text-xs text-red-600">
              Con las cuotas actuales la caja queda en negativo en algún momento del año (mínimo{' '}
              {formatCurrency(minCumulative)}).
            </p>
          )}
          {totals.reserve > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              El acumulado es la caja disponible después de apartar el fondo de emergencias; a fin de año el fondo
              suma {formatCurrency(totals.reserve)} adicionales.
            </p>
          )}
          {useOpeningBalance && (
            <p className="mt-1 text-xs text-muted-foreground">
              El saldo actual no descuenta los pagos pendientes de lo que queda de {thisYear} (sueldos y
              gratificación de diciembre).
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Feriados nacionales {year} considerados</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {projection.holidays.map((h) => (
            <div key={h.date.toISOString()} className="flex justify-between">
              <span className="text-muted-foreground">{h.name}</span>
              <span>{format(h.date, "EEE d 'de' MMM", { locale: es })}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{formatCurrency(value)}</span>
    </div>
  )
}
