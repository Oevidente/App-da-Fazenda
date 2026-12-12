import React, { useState, useMemo } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  ArrowUpRight, 
  ArrowDownRight, 
  Calendar, 
  PieChart, 
  Layers, 
  Coins, 
  Receipt,
  Minus,
  FileText,
  ArrowRight
} from 'lucide-react';
import { Invoice } from '../types';
import { 
  TIME_PERIODS, 
  TimePeriodKey, 
  calculatePeriodComparison, 
  groupInvoicesByCategory 
} from '../lib/financialCalculations';

interface FinanceDashboardProps {
  invoices: Invoice[];
  onNavigateToReports?: () => void;
}

export default function FinanceDashboard({ invoices, onNavigateToReports }: FinanceDashboardProps) {
  const [selectedPeriod, setSelectedPeriod] = useState<TimePeriodKey>('1m');

  // Cálculo das métricas de comparação usando a função estrita: ((Período Atual - Período Anterior) / Período Anterior) * 100
  const metrics = useMemo(() => {
    return calculatePeriodComparison(invoices, selectedPeriod);
  }, [invoices, selectedPeriod]);

  // Agrupamento por Centro de Custo (Categorias)
  const categoryBreakdown = useMemo(() => {
    return groupInvoicesByCategory(invoices);
  }, [invoices]);

  const selectedPeriodLabel = TIME_PERIODS.find(p => p.key === selectedPeriod)?.label || '1 Mês';

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* Time Filter Header Bar */}
      <div className="bg-gray-100 dark:bg-black/30 backdrop-blur-xl border border-gray-200 dark:border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/30">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-800 dark:text-white">Indicadores de Desempenho Financeiro</h3>
            <p className="text-xs text-gray-500 dark:text-white/60">Análise de crescimento do período atual em relação ao período anterior</p>
          </div>
        </div>

        {/* 4 Predefined Period Filter Buttons + Link to Reports */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="grid grid-cols-4 gap-1.5 bg-gray-50 dark:bg-black/40 p-1.5 rounded-xl border border-gray-200 dark:border-white/10">
            {TIME_PERIODS.map((period) => (
              <button
                key={period.key}
                onClick={() => setSelectedPeriod(period.key)}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                  selectedPeriod === period.key
                    ? 'bg-emerald-600 text-white shadow-lg border border-emerald-400/40'
                    : 'text-gray-500 dark:text-white/60 hover:text-gray-800 dark:text-white hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5'
                }`}
              >
                <span>{period.label}</span>
              </button>
            ))}
          </div>

          {onNavigateToReports && (
            <button
              type="button"
              onClick={onNavigateToReports}
              className="py-2.5 px-3.5 rounded-xl text-xs font-semibold bg-[#00843D]/10 hover:bg-[#00843D]/20 text-[#006830] dark:text-[#C7E995] border border-[#00843D]/30 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Ir para Relatórios</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {/* Main Metric Cards: Total Gasto, Total Apurado, Saldo Líquido */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        
        {/* Card 1: Total Gasto (Despesas) */}
        <div className="bg-gray-50 dark:bg-black/40 backdrop-blur-xl rounded-3xl p-5 border border-red-500/30 shadow-lg relative overflow-hidden space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-red-400 uppercase tracking-wider flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4" /> Total Gasto
            </span>
            <span className="text-[10px] text-gray-500 dark:text-white/50 bg-gray-50 dark:bg-white/5 px-2.5 py-1 rounded-full border border-gray-200 dark:border-white/10">
              {selectedPeriodLabel}
            </span>
          </div>

          <div>
            <span className="text-2xl sm:text-3xl font-bold font-mono text-gray-800 dark:text-white tracking-tight">
              R$ {metrics.currentExpense.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          {/* Bind da Porcentagem: Verde se positivo (>0), Vermelho se negativo (<0) */}
          <div className="pt-2 border-t border-gray-200 dark:border-white/10 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              {metrics.expenseGrowthPercent > 0 ? (
                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold bg-emerald-500/20 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  +{metrics.expenseGrowthPercent.toFixed(1)}%
                </span>
              ) : metrics.expenseGrowthPercent < 0 ? (
                <span className="inline-flex items-center gap-1 text-red-400 font-semibold bg-red-500/20 border border-red-500/30 px-2.5 py-1 rounded-lg">
                  <ArrowDownRight className="w-3.5 h-3.5" />
                  {metrics.expenseGrowthPercent.toFixed(1)}%
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-gray-500 dark:text-white/60 font-semibold bg-gray-100 dark:bg-white/10 border border-gray-200 dark:border-white/10 px-2.5 py-1 rounded-lg">
                  <Minus className="w-3.5 h-3.5" />
                  0.0%
                </span>
              )}
              <span className="text-gray-500 dark:text-white/50 text-[11px]">vs. período anterior</span>
            </div>

            <div className="text-[10px] text-gray-400 dark:text-white/40 font-mono">
              Ant: R$ {metrics.previousExpense.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        {/* Card 2: Total Apurado (Receitas) */}
        <div className="bg-gray-50 dark:bg-black/40 backdrop-blur-xl rounded-3xl p-5 border border-emerald-500/30 shadow-lg relative overflow-hidden space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" /> Total Apurado
            </span>
            <span className="text-[10px] text-gray-500 dark:text-white/50 bg-gray-50 dark:bg-white/5 px-2.5 py-1 rounded-full border border-gray-200 dark:border-white/10">
              {selectedPeriodLabel}
            </span>
          </div>

          <div>
            <span className="text-2xl sm:text-3xl font-bold font-mono text-emerald-400 tracking-tight">
              R$ {metrics.currentIncome.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          {/* Bind da Porcentagem: Verde se positivo (>0), Vermelho se negativo (<0) */}
          <div className="pt-2 border-t border-gray-200 dark:border-white/10 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              {metrics.incomeGrowthPercent > 0 ? (
                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold bg-emerald-500/20 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  +{metrics.incomeGrowthPercent.toFixed(1)}%
                </span>
              ) : metrics.incomeGrowthPercent < 0 ? (
                <span className="inline-flex items-center gap-1 text-red-400 font-semibold bg-red-500/20 border border-red-500/30 px-2.5 py-1 rounded-lg">
                  <ArrowDownRight className="w-3.5 h-3.5" />
                  {metrics.incomeGrowthPercent.toFixed(1)}%
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-gray-500 dark:text-white/60 font-semibold bg-gray-100 dark:bg-white/10 border border-gray-200 dark:border-white/10 px-2.5 py-1 rounded-lg">
                  <Minus className="w-3.5 h-3.5" />
                  0.0%
                </span>
              )}
              <span className="text-gray-500 dark:text-white/50 text-[11px]">vs. período anterior</span>
            </div>

            <div className="text-[10px] text-gray-400 dark:text-white/40 font-mono">
              Ant: R$ {metrics.previousIncome.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        {/* Card 3: Saldo Líquido (Apurado - Gasto) */}
        <div className="bg-gray-50 dark:bg-black/40 backdrop-blur-xl rounded-3xl p-5 border border-gray-200 dark:border-white/20 shadow-lg relative overflow-hidden space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-800 dark:text-white/90 uppercase tracking-wider flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-emerald-400" /> Saldo Líquido
            </span>
            <span className="text-[10px] text-gray-500 dark:text-white/50 bg-gray-50 dark:bg-white/5 px-2.5 py-1 rounded-full border border-gray-200 dark:border-white/10">
              {selectedPeriodLabel}
            </span>
          </div>

          <div>
            <span className={`text-2xl sm:text-3xl font-bold font-mono tracking-tight ${
              metrics.currentNetBalance >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}>
              R$ {metrics.currentNetBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          {/* Bind da Porcentagem: Verde se positivo (>0), Vermelho se negativo (<0) */}
          <div className="pt-2 border-t border-gray-200 dark:border-white/10 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              {metrics.netBalanceGrowthPercent > 0 ? (
                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold bg-emerald-500/20 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  +{metrics.netBalanceGrowthPercent.toFixed(1)}%
                </span>
              ) : metrics.netBalanceGrowthPercent < 0 ? (
                <span className="inline-flex items-center gap-1 text-red-400 font-semibold bg-red-500/20 border border-red-500/30 px-2.5 py-1 rounded-lg">
                  <ArrowDownRight className="w-3.5 h-3.5" />
                  {metrics.netBalanceGrowthPercent.toFixed(1)}%
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-gray-500 dark:text-white/60 font-semibold bg-gray-100 dark:bg-white/10 border border-gray-200 dark:border-white/10 px-2.5 py-1 rounded-lg">
                  <Minus className="w-3.5 h-3.5" />
                  0.0%
                </span>
              )}
              <span className="text-gray-500 dark:text-white/50 text-[11px]">vs. período anterior</span>
            </div>

            <div className="text-[10px] text-gray-400 dark:text-white/40 font-mono">
              Ant: R$ {metrics.previousNetBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

      </div>

      {/* Category Breakdown (Centro de Custo) */}
      <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl rounded-3xl p-6 border border-gray-200 dark:border-white/10 space-y-4">
        <div className="flex items-center justify-between border-b border-gray-200 dark:border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-400" />
            <h4 className="font-semibold text-gray-800 dark:text-white text-base">Distribuição por Categoria (Centro de Custo)</h4>
          </div>
          <span className="text-xs text-gray-500 dark:text-white/50 font-mono">{categoryBreakdown.length} categorias ativas</span>
        </div>

        {categoryBreakdown.length === 0 ? (
          <p className="text-gray-400 dark:text-white/40 text-xs italic py-6 text-center">Nenhum lançamento registrado no período.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {categoryBreakdown.map((cat) => (
              <div key={cat.category} className="bg-gray-100 dark:bg-black/30 p-4 rounded-2xl border border-gray-200 dark:border-white/10 space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-gray-800 dark:text-white">{cat.category}</span>
                  <span className="text-gray-500 dark:text-white/50 font-mono">{cat.percentageOfExpenses.toFixed(1)}% das despesas</span>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-gray-100 dark:bg-black/50 rounded-full h-2 overflow-hidden border border-gray-200 dark:border-white/5">
                  <div 
                    className="bg-emerald-500 h-full rounded-full transition-all duration-500" 
                    style={{ width: `${Math.min(100, Math.max(2, cat.percentageOfExpenses))}%` }}
                  />
                </div>

                <div className="flex justify-between items-center text-[11px] font-mono pt-1">
                  <span className="text-emerald-400">Receita: R$ {cat.totalIncome.toFixed(2)}</span>
                  <span className="text-red-400">Despesa: R$ {cat.totalExpense.toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}
