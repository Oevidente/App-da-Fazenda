import { Invoice } from '../types';

export type TimePeriodKey = '1m' | '3m' | '6m' | '1y' | 'all';

export interface TimePeriodOption {
  key: TimePeriodKey;
  label: string;
  days: number;
}

export const TIME_PERIODS: TimePeriodOption[] = [
  { key: '1m', label: '1 Mês', days: 30 },
  { key: '3m', label: '3 Meses', days: 90 },
  { key: '6m', label: '6 Meses', days: 180 },
  { key: '1y', label: '1 Ano', days: 365 },
];

export interface PeriodComparisonMetrics {
  currentIncome: number;
  previousIncome: number;
  incomeGrowthPercent: number;

  currentExpense: number;
  previousExpense: number;
  expenseGrowthPercent: number;

  currentNetBalance: number;
  previousNetBalance: number;
  netBalanceGrowthPercent: number;

  currentTransactionCount: number;
  previousTransactionCount: number;
}

/**
 * Função estrita de cálculo de porcentagem de crescimento/queda.
 * Fórmula requerida: ((Período Atual - Período Anterior) / Período Anterior) * 100
 */
export function calculateGrowthPercentage(currentVal: number, previousVal: number): number {
  if (previousVal === 0) {
    if (currentVal === 0) return 0;
    return currentVal > 0 ? 100 : -100;
  }
  return ((currentVal - previousVal) / Math.abs(previousVal)) * 100;
}

/**
 * Converte data em string ("YYYY-MM-DD" ou ISO) para timestamp em milissegundos.
 */
export function parseInvoiceDateToMs(dateStr: string): number {
  if (!dateStr) return 0;
  // Trata formato YYYY-MM-DD sem problemas de fuso horário
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length === 3) {
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return new Date(year, month, day, 12, 0, 0).getTime();
  }
  return new Date(dateStr).getTime() || 0;
}

/**
 * Filtra as Notas Fiscais por intervalo de datas em milissegundos.
 */
export function filterInvoicesByDateRange(
  invoices: Invoice[],
  startTimestamp: number,
  endTimestamp: number
): Invoice[] {
  return invoices.filter((inv) => {
    const dateStr = inv.paymentDate || inv.issueDate || inv.date || '';
    const invMs = parseInvoiceDateToMs(dateStr);
    return invMs >= startTimestamp && invMs <= endTimestamp;
  });
}

/**
 * Calcula métricas do período atual comparado com o período anterior de igual duração.
 */
export function calculatePeriodComparison(
  invoices: Invoice[],
  periodKey: TimePeriodKey,
  referenceDate: Date = new Date()
): PeriodComparisonMetrics {
  const periodOpt = TIME_PERIODS.find((p) => p.key === periodKey) || TIME_PERIODS[0];
  const days = periodOpt.days;

  const msInDay = 24 * 60 * 60 * 1000;
  const nowMs = referenceDate.getTime();
  
  // Período Atual: [now - days, now]
  const currentEndMs = nowMs;
  const currentStartMs = nowMs - days * msInDay;

  // Período Anterior: [now - 2*days, now - days]
  const previousEndMs = currentStartMs - 1;
  const previousStartMs = currentStartMs - days * msInDay;

  const currentInvoices = filterInvoicesByDateRange(invoices, currentStartMs, currentEndMs);
  const previousInvoices = filterInvoicesByDateRange(invoices, previousStartMs, previousEndMs);

  // Totais do Período Atual
  let currentIncome = 0;
  let currentExpense = 0;
  currentInvoices.forEach((inv) => {
    const amount = Number(inv.totalAmount ?? inv.value ?? 0);
    const isIncome = inv.movementType === 'Entrada' || inv.type === 'Receita';
    if (isIncome) {
      currentIncome += amount;
    } else {
      currentExpense += amount;
    }
  });

  // Totais do Período Anterior
  let previousIncome = 0;
  let previousExpense = 0;
  previousInvoices.forEach((inv) => {
    const amount = Number(inv.totalAmount ?? inv.value ?? 0);
    const isIncome = inv.movementType === 'Entrada' || inv.type === 'Receita';
    if (isIncome) {
      previousIncome += amount;
    } else {
      previousExpense += amount;
    }
  });

  const currentNetBalance = currentIncome - currentExpense;
  const previousNetBalance = previousIncome - previousExpense;

  // Aplicando a fórmula estrita: ((Período Atual - Período Anterior) / Período Anterior) * 100
  const incomeGrowthPercent = calculateGrowthPercentage(currentIncome, previousIncome);
  const expenseGrowthPercent = calculateGrowthPercentage(currentExpense, previousExpense);
  const netBalanceGrowthPercent = calculateGrowthPercentage(currentNetBalance, previousNetBalance);

  return {
    currentIncome,
    previousIncome,
    incomeGrowthPercent,

    currentExpense,
    previousExpense,
    expenseGrowthPercent,

    currentNetBalance,
    previousNetBalance,
    netBalanceGrowthPercent,

    currentTransactionCount: currentInvoices.length,
    previousTransactionCount: previousInvoices.length,
  };
}

/**
 * Agrupa transações por Categoria (Centro de Custo) com totais e porcentagem sobre o total.
 */
export interface CategoryBreakdown {
  category: string;
  totalIncome: number;
  totalExpense: number;
  netAmount: number;
  percentageOfExpenses: number;
}

export function groupInvoicesByCategory(invoices: Invoice[]): CategoryBreakdown[] {
  const categoryMap: { [cat: string]: { income: number; expense: number } } = {};

  let totalAllExpenses = 0;

  invoices.forEach((inv) => {
    const cat = inv.category || 'Outras Entradas/Saídas';
    if (!categoryMap[cat]) {
      categoryMap[cat] = { income: 0, expense: 0 };
    }

    const amount = Number(inv.totalAmount ?? inv.value ?? 0);
    const isIncome = inv.movementType === 'Entrada' || inv.type === 'Receita';

    if (isIncome) {
      categoryMap[cat].income += amount;
    } else {
      categoryMap[cat].expense += amount;
      totalAllExpenses += amount;
    }
  });

  const result: CategoryBreakdown[] = Object.keys(categoryMap).map((cat) => {
    const income = categoryMap[cat].income;
    const expense = categoryMap[cat].expense;
    return {
      category: cat,
      totalIncome: income,
      totalExpense: expense,
      netAmount: income - expense,
      percentageOfExpenses: totalAllExpenses > 0 ? (expense / totalAllExpenses) * 100 : 0,
    };
  });

  // Ordena por maior despesa ou maior receita
  return result.sort((a, b) => b.totalExpense - a.totalExpense || b.totalIncome - a.totalIncome);
}
