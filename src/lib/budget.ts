// Proyección de presupuesto anual: calcula mes a mes lo que costará el
// personal de vigilancia y lo compara con lo que se recauda de cuotas.

export type BudgetParams = {
  /** Vigilantes a tiempo completo (diurno + nocturno). */
  fullTimeGuards: number
  /** Sueldo mensual de cada vigilante a tiempo completo. */
  monthlySalary: number
  /** Cuántos vigilantes a tiempo completo además trabajan los domingos. */
  sundayGuards: number
  /** Pago adicional por domingo trabajado (vigilante a tiempo completo). */
  sundayPay: number
  /** Pago por feriado trabajado, a cada vigilante a tiempo completo. */
  holidayPay: number
  /** Pago al descansero por domingo trabajado. */
  relieverSundayPay: number
  /** Gratificación como % del sueldo, pagada en julio y diciembre. */
  bonusPercent: number
  /** Gastos recurrentes al mes (gas, bolsas de basura, limpieza, ITF, etc.). */
  otherMonthlyExpenses: number
  /** Monto que se quiere juntar en el año como fondo de emergencias. */
  reserveAnnual: number
}

export const DEFAULT_BUDGET_PARAMS: BudgetParams = {
  fullTimeGuards: 2,
  monthlySalary: 1450,
  sundayGuards: 1,
  sundayPay: 48,
  holidayPay: 48,
  relieverSundayPay: 50,
  bonusPercent: 50,
  otherMonthlyExpenses: 0,
  reserveAnnual: 0,
}

/** Meses (0 = enero) en que se paga gratificación. */
export const BONUS_MONTHS = [6, 11]

export type Holiday = { date: Date; name: string }

// Domingo de Pascua (algoritmo gregoriano anónimo / Meeus).
function easterSunday(year: number): Date {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(year, month - 1, day)
}

/** Feriados nacionales de Perú (calendario vigente). */
export function peruHolidays(year: number): Holiday[] {
  const easter = easterSunday(year)
  const offset = (days: number) => new Date(year, easter.getMonth(), easter.getDate() + days)
  const fixed = (month: number, day: number, name: string): Holiday => ({
    date: new Date(year, month - 1, day),
    name,
  })
  return [
    fixed(1, 1, 'Año Nuevo'),
    { date: offset(-3), name: 'Jueves Santo' },
    { date: offset(-2), name: 'Viernes Santo' },
    fixed(5, 1, 'Día del Trabajo'),
    fixed(6, 7, 'Batalla de Arica y Día de la Bandera'),
    fixed(6, 29, 'San Pedro y San Pablo'),
    fixed(7, 23, 'Día de la Fuerza Aérea'),
    fixed(7, 28, 'Fiestas Patrias'),
    fixed(7, 29, 'Fiestas Patrias'),
    fixed(8, 6, 'Batalla de Junín'),
    fixed(8, 30, 'Santa Rosa de Lima'),
    fixed(10, 8, 'Combate de Angamos'),
    fixed(11, 1, 'Todos los Santos'),
    fixed(12, 8, 'Inmaculada Concepción'),
    fixed(12, 9, 'Batalla de Ayacucho'),
    fixed(12, 25, 'Navidad'),
  ].sort((x, y) => x.date.getTime() - y.date.getTime())
}

function sundaysInMonth(year: number, month: number): number {
  let count = 0
  for (let d = new Date(year, month, 1); d.getMonth() === month; d.setDate(d.getDate() + 1)) {
    if (d.getDay() === 0) count++
  }
  return count
}

export type MonthProjection = {
  month: number
  sundays: number
  holidays: number
  salaries: number
  sundayExtra: number
  holidayExtra: number
  reliever: number
  bonus: number
  other: number
  reserve: number
  totalExpenses: number
  income: number
  net: number
  cumulative: number
}

export type YearProjection = {
  year: number
  months: MonthProjection[]
  holidays: Holiday[]
  totals: Omit<MonthProjection, 'month' | 'cumulative'>
}

export function projectYear(
  year: number,
  params: BudgetParams,
  monthlyIncome: number,
  openingBalance = 0
): YearProjection {
  const holidays = peruHolidays(year)
  let cumulative = openingBalance

  const months: MonthProjection[] = Array.from({ length: 12 }, (_, month) => {
    const sundays = sundaysInMonth(year, month)
    const monthHolidays = holidays.filter((h) => h.date.getMonth() === month).length

    const salaries = params.fullTimeGuards * params.monthlySalary
    const sundayExtra = params.sundayGuards * sundays * params.sundayPay
    const holidayExtra = params.fullTimeGuards * monthHolidays * params.holidayPay
    const reliever = sundays * params.relieverSundayPay
    const bonus = BONUS_MONTHS.includes(month)
      ? params.fullTimeGuards * params.monthlySalary * (params.bonusPercent / 100)
      : 0
    const other = params.otherMonthlyExpenses
    // El fondo se aparta en partes iguales cada mes.
    const reserve = params.reserveAnnual / 12

    const totalExpenses = salaries + sundayExtra + holidayExtra + reliever + bonus + other + reserve
    const net = monthlyIncome - totalExpenses
    cumulative += net

    return {
      month,
      sundays,
      holidays: monthHolidays,
      salaries,
      sundayExtra,
      holidayExtra,
      reliever,
      bonus,
      other,
      reserve,
      totalExpenses,
      income: monthlyIncome,
      net,
      cumulative,
    }
  })

  const sum = (key: keyof MonthProjection) => months.reduce((s, m) => s + m[key], 0)
  return {
    year,
    months,
    holidays,
    totals: {
      sundays: sum('sundays'),
      holidays: sum('holidays'),
      salaries: sum('salaries'),
      sundayExtra: sum('sundayExtra'),
      holidayExtra: sum('holidayExtra'),
      reliever: sum('reliever'),
      bonus: sum('bonus'),
      other: sum('other'),
      reserve: sum('reserve'),
      totalExpenses: sum('totalExpenses'),
      income: sum('income'),
      net: sum('net'),
    },
  }
}
