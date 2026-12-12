import React, { useState, useMemo, useEffect } from 'react';
import { 
  FileCheck, 
  Download, 
  FileSpreadsheet, 
  FileText, 
  Filter, 
  Calendar, 
  CheckSquare, 
  Square, 
  TrendingUp, 
  TrendingDown, 
  Coins, 
  Printer, 
  Sparkles,
  Building2
} from 'lucide-react';
import { Invoice } from '../types';
import { 
  ReportExportOptions, 
  filterInvoicesForReport, 
  exportToCSV, 
  exportToPDF 
} from '../lib/exportReports';

const CATEGORIES = [
  'todas',
  'Ração & Nutrição',
  'Medicamentos & Vacinas',
  'Combustível & Lubrificantes',
  'Manutenção & Peças',
  'Adubos & Fertilizantes',
  'Sementes & Defensivos',
  'Venda de Leite',
  'Venda de Gado',
  'Venda de Grãos',
  'Mão de Obra & Diárias',
  'Ferramentas & Materiais',
  'Outras Entradas/Saídas',
];

interface ReportsCenterProps {
  invoices: Invoice[];
  activeSubOverride?: string | null;
  onSubChange?: (subId: string) => void;
  actionSignal?: { action: string; seq: number } | null;
}

export default function ReportsCenter({ invoices, activeSubOverride, onSubChange, actionSignal }: ReportsCenterProps) {
  // Estado dos checkboxes de escopo de exportação
  const [includeExpenses, setIncludeExpenses] = useState(true);
  const [includeIncome, setIncludeIncome] = useState(true);
  const [isFullCashBook, setIsFullCashBook] = useState(true); // Balanço Completo (Livro Caixa)

  // Filtros de Data e Categoria
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('todas');
  const [farmName, setFarmName] = useState('Fazenda Boa Vista');

  useEffect(() => {
    if (!activeSubOverride) return;
    if (activeSubOverride === 'full') {
      setIsFullCashBook(true);
      setIncludeIncome(true);
      setIncludeExpenses(true);
    } else if (activeSubOverride === 'income') {
      setIsFullCashBook(false);
      setIncludeIncome(true);
      setIncludeExpenses(false);
    } else if (activeSubOverride === 'expenses') {
      setIsFullCashBook(false);
      setIncludeIncome(false);
      setIncludeExpenses(true);
    }
  }, [activeSubOverride]);

  // Ao marcar 'Balanço Completo', ativa automaticamente Despesas e Receitas
  const handleToggleFullCashBook = () => {
    const nextVal = !isFullCashBook;
    setIsFullCashBook(nextVal);
    if (nextVal) {
      setIncludeExpenses(true);
      setIncludeIncome(true);
      onSubChange?.('full');
    }
  };

  const handleToggleExpenses = () => {
    const nextVal = !includeExpenses;
    setIncludeExpenses(nextVal);
    if (!nextVal || !includeIncome) {
      setIsFullCashBook(false);
      if (nextVal && !includeIncome) onSubChange?.('expenses');
      else if (!nextVal && includeIncome) onSubChange?.('income');
    } else if (nextVal && includeIncome) {
      setIsFullCashBook(true);
      onSubChange?.('full');
    }
  };

  const handleToggleIncome = () => {
    const nextVal = !includeIncome;
    setIncludeIncome(nextVal);
    if (!nextVal || !includeExpenses) {
      setIsFullCashBook(false);
      if (nextVal && !includeExpenses) onSubChange?.('income');
      else if (!nextVal && includeExpenses) onSubChange?.('expenses');
    } else if (nextVal && includeExpenses) {
      setIsFullCashBook(true);
      onSubChange?.('full');
    }
  };

  const reportOptions: ReportExportOptions = {
    includeExpenses,
    includeIncome,
    isFullCashBook,
    startDate,
    endDate,
    categoryFilter,
    farmName
  };

  // Preview dos dados filtrados
  const filteredData = useMemo(() => {
    return filterInvoicesForReport(invoices, reportOptions);
  }, [invoices, includeExpenses, includeIncome, isFullCashBook, startDate, endDate, categoryFilter, farmName]);

  // Totais do Preview
  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    filteredData.forEach(inv => {
      const isInc = inv.movementType === 'Entrada' || inv.type === 'Receita';
      const val = Number(inv.totalAmount ?? inv.value ?? 0);
      if (isInc) income += val;
      else expense += val;
    });
    return {
      income,
      expense,
      net: income - expense,
      count: filteredData.length
    };
  }, [filteredData]);

  // Triggers de Exportação
  const handleExportPDF = () => {
    if (filteredData.length === 0) {
      alert('Nenhum registro encontrado para exportar com os filtros selecionados.');
      return;
    }
    exportToPDF(invoices, reportOptions);
  };

  const handleExportCSV = () => {
    if (filteredData.length === 0) {
      alert('Nenhum registro encontrado para exportar com os filtros selecionados.');
      return;
    }
    exportToCSV(invoices, reportOptions);
  };

  useEffect(() => {
    if (!actionSignal) return;
    if (actionSignal.action === 'export-pdf') {
      handleExportPDF();
    } else if (actionSignal.action === 'export-csv') {
      handleExportCSV();
    }
  }, [actionSignal]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-50 dark:from-emerald-950/80 via-emerald-100/50 dark:via-black/50 to-emerald-50 dark:to-emerald-900/40 border border-emerald-500/30 rounded-3xl p-6 text-gray-800 dark:text-white space-y-2">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-2xl border border-emerald-500/30">
            <FileCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-semibold">Central de Relatórios & Livro Caixa Agrícola</h3>
            <p className="text-xs text-emerald-300">
              Gere documentos Fiscais e Contábeis em PDF e CSV/Excel formatados para a Receita Federal do Brasil.
            </p>
          </div>
        </div>
      </div>

      {/* Main Configuration Card */}
      <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl rounded-3xl p-6 border border-gray-200 dark:border-white/10 space-y-6">
        
        {/* Section 1: Checkboxes de Seleção de Tipo de Relatório */}
        <div className="space-y-3">
          <label className="text-xs font-semibold text-emerald-400 uppercase tracking-wider block">
            1. Seleção do Escopo do Relatório (Obrigatório)
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            
            {/* Option A: Despesas */}
            <button
              type="button"
              onClick={handleToggleExpenses}
              className={`p-4 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                includeExpenses && !isFullCashBook
                  ? 'bg-red-500/20 border-red-500 text-gray-800 dark:text-white shadow-lg'
                  : includeExpenses && isFullCashBook
                  ? 'bg-gray-100 dark:bg-white/10 border-gray-200 dark:border-white/20 text-gray-800 dark:text-white'
                  : 'bg-gray-100 dark:bg-black/20 border-gray-200 dark:border-white/10 text-gray-500 dark:text-white/50 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5'
              }`}
            >
              <div className="shrink-0">
                {includeExpenses ? (
                  <CheckSquare className="w-5 h-5 text-red-400" />
                ) : (
                  <Square className="w-5 h-5 text-gray-800 dark:text-white/30" />
                )}
              </div>
              <div>
                <span className="font-semibold text-sm block">Despesas (Saídas)</span>
                <span className="text-[11px] opacity-75">Apenas pagamentos, compras e custos</span>
              </div>
            </button>

            {/* Option B: Receitas */}
            <button
              type="button"
              onClick={handleToggleIncome}
              className={`p-4 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                includeIncome && !isFullCashBook
                  ? 'bg-emerald-500/20 border-emerald-500 text-gray-800 dark:text-white shadow-lg'
                  : includeIncome && isFullCashBook
                  ? 'bg-gray-100 dark:bg-white/10 border-gray-200 dark:border-white/20 text-gray-800 dark:text-white'
                  : 'bg-gray-100 dark:bg-black/20 border-gray-200 dark:border-white/10 text-gray-500 dark:text-white/50 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5'
              }`}
            >
              <div className="shrink-0">
                {includeIncome ? (
                  <CheckSquare className="w-5 h-5 text-emerald-400" />
                ) : (
                  <Square className="w-5 h-5 text-gray-800 dark:text-white/30" />
                )}
              </div>
              <div>
                <span className="font-semibold text-sm block">Receitas (Entradas)</span>
                <span className="text-[11px] opacity-75">Apenas recebimentos e vendas</span>
              </div>
            </button>

            {/* Option C: Balanço Completo (Livro Caixa) */}
            <button
              type="button"
              onClick={handleToggleFullCashBook}
              className={`p-4 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                isFullCashBook
                  ? 'bg-emerald-600/30 border-emerald-400 text-gray-800 dark:text-white shadow-lg shadow-emerald-950/40 ring-2 ring-emerald-500/40'
                  : 'bg-gray-100 dark:bg-black/20 border-gray-200 dark:border-white/10 text-gray-500 dark:text-white/50 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5'
              }`}
            >
              <div className="shrink-0">
                {isFullCashBook ? (
                  <CheckSquare className="w-5 h-5 text-emerald-300" />
                ) : (
                  <Square className="w-5 h-5 text-gray-800 dark:text-white/30" />
                )}
              </div>
              <div>
                <span className="font-semibold text-sm block text-emerald-300">Balanço Completo (Livro Caixa)</span>
                <span className="text-[11px] opacity-80">Entradas + Saídas + Saldo Acumulado</span>
              </div>
            </button>

          </div>
        </div>

        {/* Section 2: Filtros de Data, Categoria e Nome da Fazenda */}
        <div className="space-y-3 pt-2 border-t border-gray-200 dark:border-white/10">
          <label className="text-xs font-semibold text-emerald-400 uppercase tracking-wider block">
            2. Período e Identificação Contábil
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            
            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">Nome da Fazenda / Produtor</label>
              <input
                type="text"
                value={farmName}
                onChange={e => setFarmName(e.target.value)}
                className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                placeholder="Ex: Fazenda Boa Vista"
              />
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">Data Inicial</label>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">Data Final</label>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">Categoria (Centro de Custo)</label>
              <select
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value)}
                className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
              >
                {CATEGORIES.map(c => (
                  <option key={c} value={c} className="bg-slate-900">{c === 'todas' ? 'Todas as Categorias' : c}</option>
                ))}
              </select>
            </div>

          </div>
        </div>

        {/* Section 3: Botoes de Ação para Exportação Automaticas (PDF & CSV) */}
        <div className="pt-4 border-t border-gray-200 dark:border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          
          {/* Summary Indicator */}
          <div className="text-xs text-gray-600 dark:text-white/70 flex items-center gap-3 flex-wrap">
            <span className="font-semibold text-gray-800 dark:text-white bg-gray-100 dark:bg-white/10 px-3 py-1 rounded-lg border border-gray-200 dark:border-white/10">
              {totals.count} registro(s) selecionado(s)
            </span>
            <span className="text-emerald-400 font-mono">Entradas: R$ {totals.income.toFixed(2)}</span>
            <span className="text-red-400 font-mono">Saídas: R$ {totals.expense.toFixed(2)}</span>
          </div>

          {/* Export Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            
            <button
              onClick={handleExportCSV}
              className="w-full sm:w-auto bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-500/40 px-5 py-3 sm:py-2.5 rounded-xl font-semibold text-xs transition flex items-center justify-center gap-2 shadow-lg"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>Exportar CSV / Excel</span>
            </button>

            <button
              onClick={handleExportPDF}
              className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-gray-800 dark:text-white border border-emerald-400/30 px-6 py-3 sm:py-2.5 rounded-xl font-semibold text-xs transition flex items-center justify-center gap-2 shadow-lg"
            >
              <FileText className="w-4 h-4" />
              <span>Exportar PDF Contábil</span>
            </button>

          </div>

        </div>

      </div>

      {/* Preview Table for verification before export */}
      <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl rounded-3xl p-6 border border-gray-200 dark:border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 dark:border-white/10 pb-3">
          <h4 className="font-semibold text-gray-800 dark:text-white text-sm flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-400" />
            Pré-visualização do Relatório / Livro Caixa
          </h4>
          <span className="text-xs text-emerald-400 font-mono font-semibold bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/50 self-start sm:self-auto">
            Saldo Final: R$ {totals.net.toFixed(2)}
          </span>
        </div>

        <div className="rounded-2xl border border-gray-200 dark:border-white/10 bg-gray-100 dark:bg-black/20 overflow-hidden">
          
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-200 dark:border-white/10 text-[11px] text-gray-500 dark:text-white/50 uppercase tracking-wider bg-gray-50 dark:bg-white/5">
                  <th className="py-3 px-4 font-semibold">Data</th>
                  <th className="py-3 px-4 font-semibold">Nº Doc</th>
                  <th className="py-3 px-4 font-semibold">Fornecedor / Cliente</th>
                  <th className="py-3 px-4 font-semibold">Categoria</th>
                  <th className="py-3 px-4 font-semibold text-right">Entrada (R$)</th>
                  <th className="py-3 px-4 font-semibold text-right">Saída (R$)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredData.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-400 dark:text-white/40 italic">
                      Nenhum lançamento encontrado para os critérios selecionados.
                    </td>
                  </tr>
                ) : (
                  filteredData.slice(0, 15).map((inv, idx) => {
                    const isInc = inv.movementType === 'Entrada' || inv.type === 'Receita';
                    const val = Number(inv.totalAmount ?? inv.value ?? 0);
                    return (
                      <tr key={inv.id || idx} className="hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5 transition">
                        <td className="py-2.5 px-4 font-mono text-gray-700 dark:text-white/80">{inv.paymentDate || inv.issueDate || inv.date}</td>
                        <td className="py-2.5 px-4 font-mono text-gray-800 dark:text-white/90">{inv.documentNumber || 'N/A'}</td>
                        <td className="py-2.5 px-4 font-medium text-gray-800 dark:text-white">{inv.partyName || inv.description}</td>
                        <td className="py-2.5 px-4 text-gray-600 dark:text-white/70">{inv.category}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-emerald-400 font-semibold">
                          {isInc ? `+R$ ${val.toFixed(2)}` : '-'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-red-400 font-semibold">
                          {!isInc ? `-R$ ${val.toFixed(2)}` : '-'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden flex flex-col divide-y divide-gray-200 dark:divide-white/10">
            {filteredData.length === 0 ? (
              <div className="py-8 px-4 text-center text-gray-400 dark:text-white/40 italic text-xs">
                Nenhum lançamento encontrado para os critérios selecionados.
              </div>
            ) : (
              filteredData.slice(0, 15).map((inv, idx) => {
                const isInc = inv.movementType === 'Entrada' || inv.type === 'Receita';
                const val = Number(inv.totalAmount ?? inv.value ?? 0);
                return (
                  <div key={inv.id || idx} className="p-4 flex flex-col gap-2 bg-gray-50 dark:bg-white/5">
                    <div className="flex justify-between items-start gap-3">
                      <span className="font-semibold text-gray-800 dark:text-white text-sm line-clamp-2">
                        {inv.partyName || inv.description}
                      </span>
                      <span className={`font-mono font-bold text-sm shrink-0 ${isInc ? 'text-emerald-500' : 'text-red-500'}`}>
                        {isInc ? '+' : '-'}R$ {val.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs text-gray-500 dark:text-white/60">
                      <span className="font-mono">{inv.paymentDate || inv.issueDate || inv.date}</span>
                      <span className="bg-gray-200 dark:bg-white/10 px-2 py-0.5 rounded-md">{inv.category}</span>
                    </div>
                    <div className="text-xs text-gray-500 dark:text-white/50">
                      Doc: <span className="font-mono text-gray-700 dark:text-white/80">{inv.documentNumber || 'N/A'}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {filteredData.length > 15 && (
            <p className="p-3 text-center text-xs text-gray-400 dark:text-white/40 italic bg-gray-100 dark:bg-black/30 border-t border-gray-200 dark:border-white/5">
              Exibindo os primeiros 15 registros da pré-visualização. O PDF/CSV exportado conterá todos os {filteredData.length} registros.
            </p>
          )}
        </div>
      </div>

    </div>
  );
}
