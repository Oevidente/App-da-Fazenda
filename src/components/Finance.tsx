import React, { useState, useEffect, useMemo } from 'react';
import { 
  PiggyBank, 
  Users, 
  Calculator, 
  CheckCircle2, 
  DollarSign, 
  Plus, 
  X, 
  FileText, 
  Trash2, 
  TrendingUp, 
  TrendingDown, 
  Coins, 
  Sparkles, 
  Camera, 
  Eye, 
  Search, 
  Filter, 
  Calendar as CalendarIcon, 
  Building2, 
  CreditCard, 
  Tag, 
  Receipt, 
  ArrowDownCircle, 
  ArrowUpCircle,
  Download,
  BarChart3,
  Edit3
} from 'lucide-react';
import { Worker, Invoice, CashClosing } from '../types';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, query, orderBy, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import DailyRatesSection from './DailyRatesSection';
import QuickInvoiceScanner, { ScannedInvoiceData } from './QuickInvoiceScanner';
import FinanceDashboard from './FinanceDashboard';
import ConfirmModal from './ConfirmModal';

const CATEGORIES = [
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

const PAYMENT_METHODS = [
  'Dinheiro',
  'Pix',
  'Boleto',
  'Cartão',
  'Transferência',
  'Cheque',
];

interface FinanceProps {
  activeTabOverride?: 'dashboard' | 'invoices' | 'cash' | 'daily';
  onTabChange?: (tab: 'dashboard' | 'invoices' | 'cash' | 'daily') => void;
  onNavigateToReports?: () => void;
  actionSignal?: { action: string; seq: number } | null;
  farmName?: string;
}

export default function Finance({ activeTabOverride, onTabChange, onNavigateToReports, actionSignal, farmName }: FinanceProps = {}) {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'invoices' | 'cash' | 'daily'>(activeTabOverride || 'dashboard');
  const [workers, setWorkers] = useState<Worker[]>([]);

  // Invoices state
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [reachedInvoiceLimit, setReachedInvoiceLimit] = useState(false);
  const [showAddInvoice, setShowAddInvoice] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [invoiceFormError, setInvoiceFormError] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [scannedSuccessBanner, setScannedSuccessBanner] = useState(false);
  const [previewReceiptImage, setPreviewReceiptImage] = useState<string | null>(null);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('todos');
  const [filterCategory, setFilterCategory] = useState<string>('todas');

  const todayStr = new Date().toISOString().split('T')[0];

  const initialInvoiceForm = {
    movementType: 'Saída' as 'Entrada' | 'Saída',
    issueDate: todayStr,
    paymentDate: todayStr,
    documentNumber: '',
    partyName: '',
    category: 'Ração & Nutrição',
    totalAmount: 0,
    paymentMethod: 'Pix' as 'Dinheiro' | 'Pix' | 'Boleto' | 'Cartão' | 'Transferência' | 'Cheque',
    notes: '',
    receiptUrl: '',
  };

  const [newInvoice, setNewInvoice] = useState(initialInvoiceForm);

  // Cash Closings state
  const [closings, setClosings] = useState<CashClosing[]>([]);
  const [isClosingCash, setIsClosingCash] = useState(false);
  const [editingClosingId, setEditingClosingId] = useState<string | null>(null);
  const [newClosing, setNewClosing] = useState({ 
    date: todayStr, 
    totalIncome: 0, 
    totalExpense: 0,
    notes: '' 
  });

  useEffect(() => {
    const handleOpenWorkers = () => {
      setActiveTab('daily');
      setIsClosingCash(false);
      setEditingClosingId(null);
      setShowAddInvoice(false);
      setEditingInvoiceId(null);
    };
    const handleOpenCash = () => {
      setActiveTab('cash');
      setEditingClosingId(null);
      setNewClosing({ date: todayStr, totalIncome: 0, totalExpense: 0, notes: '' });
      setIsClosingCash(true);
      setShowAddInvoice(false);
      setEditingInvoiceId(null);
    };
    const handleOpenInvoices = () => {
      setActiveTab('invoices');
      setEditingInvoiceId(null);
      setInvoiceFormError(null);
      setNewInvoice(initialInvoiceForm);
      setShowAddInvoice(true);
      setIsClosingCash(false);
      setEditingClosingId(null);
    };
    const handleCloseAll = () => {
      setIsClosingCash(false);
      setEditingClosingId(null);
      setShowAddInvoice(false);
      setEditingInvoiceId(null);
      setInvoiceFormError(null);
    };

    window.addEventListener('tour-open-finance-workers', handleOpenWorkers);
    window.addEventListener('tour-open-finance-cash', handleOpenCash);
    window.addEventListener('tour-open-finance-invoices', handleOpenInvoices);
    window.addEventListener('tour-close-all-finance', handleCloseAll);

    // Consulta otimizada com limite para respeitar o teto de 40.000 leituras diárias no Firestore
    const qWorkers = query(collection(db, 'financeWorkers'), orderBy('createdAt', 'desc'), limit(50));
    const unsubWorkers = onSnapshot(qWorkers, (snapshot) => {
      setWorkers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Worker[]);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'financeWorkers'));

    const qInvoices = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(500));
    const unsubInvoices = onSnapshot(qInvoices, (snapshot) => {
      setReachedInvoiceLimit(snapshot.docs.length >= 500);
      const docs = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          movementType: data.movementType || (data.type === 'Receita' ? 'Entrada' : 'Saída'),
          issueDate: data.issueDate || data.date || todayStr,
          paymentDate: data.paymentDate || data.date || todayStr,
          documentNumber: data.documentNumber || 'N/A',
          partyName: data.partyName || data.description || 'Não especificado',
          category: data.category || 'Outras Entradas/Saídas',
          totalAmount: Number(data.totalAmount ?? data.value ?? 0),
          paymentMethod: data.paymentMethod || 'Pix',
          notes: data.notes || data.description || '',
          receiptUrl: data.receiptUrl || '',
          workerPaymentId: data.workerPaymentId || undefined,
          animalId: data.animalId || undefined,
          createdAt: data.createdAt || Date.now(),
        } as Invoice;
      });
      setInvoices(docs);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'invoices'));

    const qClosings = query(collection(db, 'cashClosings'), orderBy('createdAt', 'desc'), limit(50));
    const unsubClosings = onSnapshot(qClosings, (snapshot) => {
      setClosings(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as CashClosing[]);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'cashClosings'));

    return () => {
      unsubWorkers();
      unsubInvoices();
      unsubClosings();
      window.removeEventListener('tour-open-finance-workers', handleOpenWorkers);
      window.removeEventListener('tour-open-finance-cash', handleOpenCash);
      window.removeEventListener('tour-open-finance-invoices', handleOpenInvoices);
      window.removeEventListener('tour-close-all-finance', handleCloseAll);
    };
  }, []);

  useEffect(() => {
    if (activeTabOverride) {
      setActiveTab(activeTabOverride);
    }
  }, [activeTabOverride]);

  useEffect(() => {
    if (!actionSignal) return;
    if (actionSignal.action === 'scan-invoice') {
      setActiveTab('invoices');
      onTabChange?.('invoices');
      setShowScanner(true);
      setShowAddInvoice(false);
      setEditingInvoiceId(null);
      setIsClosingCash(false);
      setEditingClosingId(null);
    } else if (actionSignal.action === 'new-invoice') {
      setActiveTab('invoices');
      onTabChange?.('invoices');
      setEditingInvoiceId(null);
      setInvoiceFormError(null);
      setNewInvoice(initialInvoiceForm);
      setShowAddInvoice(true);
      setShowScanner(false);
      setScannedSuccessBanner(false);
    } else if (actionSignal.action === 'close-cash') {
      setActiveTab('cash');
      onTabChange?.('cash');
      setEditingClosingId(null);
      setNewClosing({ date: todayStr, totalIncome: 0, totalExpense: 0, notes: '' });
      setIsClosingCash(true);
      setShowAddInvoice(false);
      setEditingInvoiceId(null);
    }
  }, [actionSignal]);

  const resetInvoiceForm = () => {
    setEditingInvoiceId(null);
    setInvoiceFormError(null);
    setNewInvoice(initialInvoiceForm);
    setShowAddInvoice(false);
    setScannedSuccessBanner(false);
  };

  const startEditInvoice = (invoice: Invoice) => {
    if (invoice.workerPaymentId || !invoice.id) return;
    setEditingInvoiceId(invoice.id);
    setInvoiceFormError(null);
    setScannedSuccessBanner(false);
    setNewInvoice({
      movementType: invoice.movementType || 'Saída',
      issueDate: invoice.issueDate || todayStr,
      paymentDate: invoice.paymentDate || todayStr,
      documentNumber: invoice.documentNumber === 'N/A' ? '' : (invoice.documentNumber || ''),
      partyName: invoice.partyName || '',
      category: invoice.category || 'Outras Entradas/Saídas',
      totalAmount: Number(invoice.totalAmount || 0),
      paymentMethod: invoice.paymentMethod || 'Pix',
      notes: invoice.notes || '',
      receiptUrl: invoice.receiptUrl || '',
    });
    setShowAddInvoice(true);
  };

  // Save new or edited invoice to Firestore
  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInvoice.partyName || !newInvoice.partyName.trim()) {
      setInvoiceFormError('Por favor, informe o Fornecedor ou Cliente da Nota Fiscal.');
      return;
    }
    if (!newInvoice.totalAmount || Number(newInvoice.totalAmount) <= 0) {
      setInvoiceFormError('Por favor, informe um Valor Total válido em R$.');
      return;
    }

    setInvoiceFormError(null);
    const docNum = (newInvoice.documentNumber || '').trim() || 'N/A';
    const party = newInvoice.partyName.trim();
    const amount = Number(newInvoice.totalAmount);

    const payload = {
      movementType: newInvoice.movementType,
      issueDate: newInvoice.issueDate,
      paymentDate: newInvoice.paymentDate,
      documentNumber: docNum,
      partyName: party,
      category: newInvoice.category,
      totalAmount: amount,
      paymentMethod: newInvoice.paymentMethod,
      notes: newInvoice.notes || '',

      // Mantidos para compatibilidade retroativa
      description: `${party} - ${docNum}`,
      value: amount,
      type: newInvoice.movementType === 'Entrada' ? 'Receita' : 'Despesa',
      date: newInvoice.paymentDate,
    };

    try {
      if (editingInvoiceId) {
        await updateDoc(doc(db, 'invoices', editingInvoiceId), payload);
      } else {
        await addDoc(collection(db, 'invoices'), {
          ...payload,
          createdAt: Date.now()
        });
      }

      resetInvoiceForm();
    } catch (error) {
      handleFirestoreError(error, editingInvoiceId ? OperationType.UPDATE : OperationType.CREATE, editingInvoiceId ? `invoices/${editingInvoiceId}` : 'invoices');
    }
  };

  // Delete confirmation modal state
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    isOpen: boolean;
    type: 'invoice' | 'closing' | null;
    id: string | null;
    title: string;
    description: string;
  }>({
    isOpen: false,
    type: null,
    id: null,
    title: '',
    description: ''
  });

  const requestDeleteInvoice = (invoice: Invoice) => {
    if (invoice.workerPaymentId || !invoice.id) return;
    setDeleteConfirmModal({
      isOpen: true,
      type: 'invoice',
      id: invoice.id,
      title: 'Excluir Nota Fiscal / Recibo',
      description: `Tem certeza que deseja excluir o lançamento de "${invoice.partyName}" (Doc: ${invoice.documentNumber}) no valor de R$ ${Number(invoice.totalAmount || 0).toFixed(2)}? Esta ação não poderá ser desfeita.`
    });
  };

  const requestDeleteClosing = (closing: CashClosing) => {
    setDeleteConfirmModal({
      isOpen: true,
      type: 'closing',
      id: closing.id || null,
      title: 'Excluir Fechamento de Caixa',
      description: `Tem certeza que deseja excluir o fechamento de caixa do dia ${closing.date}? Esta ação não poderá ser desfeita.`
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmModal.id || !deleteConfirmModal.type) return;
    try {
      if (deleteConfirmModal.type === 'invoice') {
        await deleteDoc(doc(db, 'invoices', deleteConfirmModal.id));
        if (editingInvoiceId === deleteConfirmModal.id) {
          resetInvoiceForm();
        }
      } else if (deleteConfirmModal.type === 'closing') {
        await deleteDoc(doc(db, 'cashClosings', deleteConfirmModal.id));
        if (editingClosingId === deleteConfirmModal.id) {
          resetClosingForm();
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${deleteConfirmModal.type === 'invoice' ? 'invoices' : 'cashClosings'}/${deleteConfirmModal.id}`);
    } finally {
      setDeleteConfirmModal({ isOpen: false, type: null, id: null, title: '', description: '' });
    }
  };

  // Handler for quick scanner completion
  const handleScanComplete = (scannedData: ScannedInvoiceData) => {
    setEditingInvoiceId(null);
    setInvoiceFormError(null);
    setNewInvoice({
      movementType: scannedData.movementType,
      issueDate: scannedData.issueDate,
      paymentDate: scannedData.paymentDate,
      documentNumber: scannedData.documentNumber,
      partyName: scannedData.partyName,
      category: scannedData.category,
      totalAmount: scannedData.totalAmount,
      paymentMethod: scannedData.paymentMethod,
      notes: scannedData.notes,
      receiptUrl: '',
    });
    setShowScanner(false);
    setShowAddInvoice(true);
    setScannedSuccessBanner(true);
  };

  const resetClosingForm = () => {
    setEditingClosingId(null);
    setIsClosingCash(false);
    setNewClosing({ date: todayStr, totalIncome: 0, totalExpense: 0, notes: '' });
  };

  const startEditClosing = (closing: CashClosing) => {
    if (!closing.id) return;
    setEditingClosingId(closing.id);
    setNewClosing({
      date: closing.date || todayStr,
      totalIncome: Number(closing.totalIncome || 0),
      totalExpense: Number(closing.totalExpense || 0),
      notes: closing.notes || '',
    });
    setIsClosingCash(true);
  };

  // Cash Closing Save
  const handleCloseCash = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const balance = Number(newClosing.totalIncome) - Number(newClosing.totalExpense);
      const payload = {
        date: newClosing.date,
        totalIncome: Number(newClosing.totalIncome),
        totalExpense: Number(newClosing.totalExpense),
        balance,
        notes: newClosing.notes || '',
      };
      if (editingClosingId) {
        await updateDoc(doc(db, 'cashClosings', editingClosingId), payload);
      } else {
        await addDoc(collection(db, 'cashClosings'), {
          ...payload,
          createdAt: Date.now()
        });
      }
      resetClosingForm();
    } catch (error) {
      handleFirestoreError(error, editingClosingId ? OperationType.UPDATE : OperationType.CREATE, editingClosingId ? `cashClosings/${editingClosingId}` : 'cashClosings');
    }
  };



  // Auto calculate daily income & expense from registered invoices on selected closing date
  const importPaidInvoicesForDate = () => {
    const selectedDate = newClosing.date;
    const paidToday = invoices.filter(inv => inv.paymentDate === selectedDate);
    
    let totalIn = 0;
    let totalOut = 0;

    paidToday.forEach(inv => {
      if (inv.movementType === 'Entrada') {
        totalIn += Number(inv.totalAmount || 0);
      } else {
        totalOut += Number(inv.totalAmount || 0);
      }
    });

    setNewClosing(prev => ({
      ...prev,
      totalIncome: Number(totalIn.toFixed(2)),
      totalExpense: Number(totalOut.toFixed(2)),
      notes: `Importado de ${paidToday.length} nota(s) paga(s)/recebida(s) no dia ${selectedDate}.`
    }));
  };

  // Filtered invoices
  const filteredInvoices = useMemo(() => {
    return invoices.filter(inv => {
      const matchesSearch = 
        (inv.partyName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (inv.documentNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (inv.notes || '').toLowerCase().includes(searchTerm.toLowerCase());

      const matchesType = 
        filterType === 'todos' || 
        (filterType === 'Entrada' && inv.movementType === 'Entrada') ||
        (filterType === 'Saída' && inv.movementType === 'Saída');

      const matchesCategory = 
        filterCategory === 'todas' || inv.category === filterCategory;

      return matchesSearch && matchesType && matchesCategory;
    });
  }, [invoices, searchTerm, filterType, filterCategory]);

  // Totals calculations
  const totalReceitas = useMemo(() => {
    return invoices
      .filter(i => i.movementType === 'Entrada')
      .reduce((acc, i) => acc + Number(i.totalAmount || 0), 0);
  }, [invoices]);

  const totalDespesas = useMemo(() => {
    return invoices
      .filter(i => i.movementType === 'Saída')
      .reduce((acc, i) => acc + Number(i.totalAmount || 0), 0);
  }, [invoices]);

  return (
    <div id="tour-finance-content" className="space-y-6">
      
      {/* Sub-navigation Header Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-gray-50 dark:bg-white/5 backdrop-blur-xl border border-gray-200 dark:border-white/10 p-2 rounded-2xl">
        <div className="grid grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto">
          
          <button
            onClick={() => { setActiveTab('dashboard'); onTabChange?.('dashboard'); }}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 whitespace-nowrap ${
              activeTab === 'dashboard'
                ? 'bg-emerald-600 text-white shadow-lg border border-emerald-500/30'
                : 'text-gray-600 dark:text-white/70 hover:text-gray-800 dark:text-white hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            Dashboard
          </button>

          <button
            onClick={() => { setActiveTab('invoices'); onTabChange?.('invoices'); }}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 whitespace-nowrap ${
              activeTab === 'invoices'
                ? 'bg-emerald-600 text-white shadow-lg border border-emerald-500/30'
                : 'text-gray-600 dark:text-white/70 hover:text-gray-800 dark:text-white hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5'
            }`}
          >
            <FileText className="w-4 h-4 shrink-0" />
            Notas Fiscais
          </button>

          <button
            onClick={() => { setActiveTab('daily'); onTabChange?.('daily'); }}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 whitespace-nowrap ${
              activeTab === 'daily'
                ? 'bg-emerald-600 text-white shadow-lg border border-emerald-500/30'
                : 'text-gray-600 dark:text-white/70 hover:text-gray-800 dark:text-white hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            Diárias Rurais
          </button>

          <button
            onClick={() => { setActiveTab('cash'); onTabChange?.('cash'); }}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 whitespace-nowrap ${
              activeTab === 'cash'
                ? 'bg-emerald-600 text-white shadow-lg border border-emerald-500/30'
                : 'text-gray-600 dark:text-white/70 hover:text-gray-800 dark:text-white hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5'
            }`}
          >
            <Calculator className="w-4 h-4 shrink-0" />
            Fechamento de Caixa
          </button>

        </div>

        <p className="text-[11px] text-[#00602B] dark:text-emerald-400 font-semibold px-3 py-1 hidden xl:block">
          Módulo de Gestão Financeira & Notas Fiscais
        </p>
      </div>

      {/* 1. Dashboard Tab */}
      {activeTab === 'dashboard' && (
        <FinanceDashboard invoices={invoices} onNavigateToReports={onNavigateToReports} />
      )}

      {/* 3. Daily Rates Tab */}
      {activeTab === 'daily' && (
        <DailyRatesSection workers={workers} farmName={farmName} />
      )}

      {/* 4. Cash Closing Tab */}
      {activeTab === 'cash' && (
        <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl rounded-3xl p-6 text-gray-800 dark:text-white border border-gray-200 dark:border-white/10 shadow-sm space-y-6">
          <div className="flex flex-wrap justify-between items-center border-b border-gray-200 dark:border-white/10 pb-4 gap-4">
            <div>
              <h3 className="text-xl font-semibold flex items-center gap-2">
                <Calculator className="w-6 h-6 text-emerald-400" />
                Fechamento de Caixa Diário
              </h3>
              <p className="text-xs text-gray-500 dark:text-white/60 mt-0.5">Acompanhamento e apuração física e bancária do caixa diário da fazenda.</p>
            </div>
            <button 
              onClick={() => {
                if (isClosingCash) {
                  resetClosingForm();
                } else {
                  setEditingClosingId(null);
                  setNewClosing({ date: todayStr, totalIncome: 0, totalExpense: 0, notes: '' });
                  setIsClosingCash(true);
                }
              }} 
              className="text-xs text-emerald-400 font-semibold border border-emerald-500/30 px-4 py-2.5 rounded-xl hover:bg-emerald-500/10 transition flex items-center gap-1.5"
            >
              {isClosingCash ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {isClosingCash ? 'Cancelar Fechamento' : '+ Fechar Caixa Hoje'}
            </button>
          </div>

          {isClosingCash && (
            <form id="tour-finance-cash-form" onSubmit={handleCloseCash} className="bg-gray-100 dark:bg-black/30 p-5 rounded-2xl border border-gray-200 dark:border-white/10 space-y-4">
              
              <div className="flex justify-between items-center flex-wrap gap-2">
                <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Coins className="w-4 h-4" /> {editingClosingId ? 'Editar Fechamento de Caixa' : 'Novo Lançamento de Caixa'}
                </span>
                
                <button
                  type="button"
                  onClick={importPaidInvoicesForDate}
                  className="text-xs bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/30 px-3 py-1.5 rounded-xl transition font-semibold flex items-center gap-1.5"
                  title="Calcula automaticamente as notas fiscais pagas/recebidas nesta data"
                >
                  <Download className="w-3.5 h-3.5" />
                  Importar Notas Pagas do Dia ({newClosing.date})
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">Data do Fechamento</label>
                  <input 
                    type="date" 
                    value={newClosing.date} 
                    onChange={e => setNewClosing({...newClosing, date: e.target.value})} 
                    className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" 
                    required 
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">Total de Entradas / Vendas (R$)</label>
                  <input 
                    type="number" 
                    step="0.01" 
                    value={newClosing.totalIncome} 
                    onChange={e => setNewClosing({...newClosing, totalIncome: Number(e.target.value)})} 
                    className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-sm text-emerald-400 font-mono font-semibold focus:outline-none focus:border-emerald-500" 
                    required 
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">Total de Saídas / Despesas (R$)</label>
                  <input 
                    type="number" 
                    step="0.01" 
                    value={newClosing.totalExpense} 
                    onChange={e => setNewClosing({...newClosing, totalExpense: Number(e.target.value)})} 
                    className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-sm text-red-400 font-mono font-semibold focus:outline-none focus:border-emerald-500" 
                    required 
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">Observações do Caixa</label>
                <input 
                  type="text" 
                  value={newClosing.notes} 
                  onChange={e => setNewClosing({...newClosing, notes: e.target.value})} 
                  placeholder="Ex: Saldo verificado com extrato bancário do Banco do Brasil e gaveta física" 
                  className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" 
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="text-xs">
                  <span className="text-gray-500 dark:text-white/60">Saldo Líquido: </span>
                  <span className={`font-mono font-semibold ${newClosing.totalIncome - newClosing.totalExpense >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    R$ {(newClosing.totalIncome - newClosing.totalExpense).toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={resetClosingForm}
                    className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/20 text-xs font-semibold text-gray-600 dark:text-white/70 hover:bg-gray-200/50 dark:hover:bg-white/10 transition"
                  >
                    Cancelar
                  </button>
                  <button type="submit" className="bg-emerald-600 border border-emerald-500 hover:bg-emerald-500 text-white px-6 py-2.5 rounded-xl text-xs font-semibold transition">
                    {editingClosingId ? 'Salvar alterações' : 'Salvar Fechamento de Caixa'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {closings.length === 0 ? (
              <p className="text-gray-500 dark:text-white/60 text-sm italic col-span-full text-center py-8">Nenhum fechamento de caixa registrado ainda.</p>
            ) : closings.map(closing => (
              <div key={closing.id} className="bg-gray-100 dark:bg-black/30 p-4 rounded-2xl border border-gray-200 dark:border-white/10 relative group hover:border-gray-200 dark:border-white/20 transition space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-gray-800 dark:text-white text-sm flex items-center gap-1.5">
                    <CalendarIcon className="w-3.5 h-3.5 text-emerald-400" />
                    {closing.date}
                  </span>
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${closing.balance >= 0 ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-red-500/20 text-red-400 border border-red-500/30'}`}>
                    {closing.balance >= 0 ? '+' : ''}R$ {closing.balance.toFixed(2)}
                  </span>
                </div>

                <div className="flex justify-between text-xs text-gray-600 dark:text-white/70 font-mono pt-2 border-t border-gray-200 dark:border-white/10">
                  <span className="flex items-center gap-1 text-emerald-400"><TrendingUp className="w-3.5 h-3.5"/> R$ {closing.totalIncome.toFixed(2)}</span>
                  <span className="flex items-center gap-1 text-red-400"><TrendingDown className="w-3.5 h-3.5"/> R$ {closing.totalExpense.toFixed(2)}</span>
                </div>

                {closing.notes && (
                  <p className="text-[11px] text-gray-500 dark:text-white/50 italic line-clamp-2 pt-1">{closing.notes}</p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => startEditClosing(closing)}
                    title="Editar fechamento de caixa"
                    aria-label={`Editar fechamento do dia ${closing.date}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/20 transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => requestDeleteClosing(closing)}
                    title="Excluir fechamento de caixa"
                    aria-label={`Excluir fechamento do dia ${closing.date}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Invoices Section Tab */}
      {activeTab === 'invoices' && (
        <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl rounded-3xl p-6 border border-gray-200 dark:border-white/10 shadow-sm space-y-6">
          
          {/* Header & Quick Actions */}
          <div className="flex flex-wrap justify-between items-center border-b border-gray-200 dark:border-white/10 pb-4 gap-3">
            <div>
              <h3 className="text-xl font-semibold text-gray-800 dark:text-white flex items-center gap-2">
                <FileText className="w-6 h-6 text-emerald-400" />
                Registro de Notas Fiscais e Recibos
              </h3>
              <p className="text-xs text-gray-500 dark:text-white/60 mt-0.5">
                Controle completo de compras, vendas, fornecedores e comprovantes fiscais.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Quick Scanner Button */}
              <button
                onClick={() => setShowScanner(true)}
                className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 font-semibold px-4 py-2 rounded-xl text-xs transition flex items-center gap-2 shadow-lg shadow-emerald-950/20"
              >
                <Sparkles className="w-4 h-4 text-emerald-400 animate-pulse" />
                <span>Escaneamento Rápido</span>
              </button>

              <button 
                onClick={() => {
                  if (showAddInvoice) {
                    resetInvoiceForm();
                  } else {
                    setEditingInvoiceId(null);
                    setInvoiceFormError(null);
                    setNewInvoice(initialInvoiceForm);
                    setShowAddInvoice(true);
                    setScannedSuccessBanner(false);
                  }
                }} 
                className="text-xs text-gray-800 dark:text-white font-semibold bg-gray-100 dark:bg-white/10 border border-gray-200 dark:border-white/20 px-4 py-2 rounded-xl hover:bg-white/20 transition flex items-center gap-1.5"
              >
                {showAddInvoice ? <X className="w-4 h-4"/> : <Plus className="w-4 h-4"/>}
                {showAddInvoice ? 'Cancelar' : 'Nova Nota Manual'}
              </button>
            </div>
          </div>

          {/* Quick Scanner Modal Popup */}
          {showScanner && (
            <QuickInvoiceScanner
              onScanComplete={handleScanComplete}
              onClose={() => setShowScanner(false)}
            />
          )}

          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-gray-100 dark:bg-black/30 border border-emerald-500/20 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-emerald-400 font-semibold uppercase tracking-wider block">Total Entradas (Receitas)</span>
                <span className="text-xl font-semibold font-mono text-emerald-400">R$ {totalReceitas.toFixed(2)}</span>
              </div>
              <ArrowUpCircle className="w-8 h-8 text-emerald-500/40" />
            </div>

            <div className="bg-gray-100 dark:bg-black/30 border border-red-500/20 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-red-400 font-semibold uppercase tracking-wider block">Total Saídas (Despesas)</span>
                <span className="text-xl font-semibold font-mono text-red-400">R$ {totalDespesas.toFixed(2)}</span>
              </div>
              <ArrowDownCircle className="w-8 h-8 text-red-500/40" />
            </div>

            <div className="bg-gray-100 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-gray-500 dark:text-white/60 font-semibold uppercase tracking-wider block">Balanço do Período</span>
                <span className={`text-xl font-semibold font-mono ${totalReceitas - totalDespesas >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  R$ {(totalReceitas - totalDespesas).toFixed(2)}
                </span>
              </div>
              <Coins className="w-8 h-8 text-gray-800 dark:text-white/20" />
            </div>
          </div>

          {/* Add / Edit Invoice Form */}
          {showAddInvoice && (
            <form id="tour-finance-invoice-form" onSubmit={handleSaveInvoice} className="bg-gray-50 dark:bg-black/40 p-5 rounded-2xl border border-emerald-500/30 space-y-4 animate-in fade-in duration-300">
              
              {scannedSuccessBanner && (
                <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl flex items-center gap-2 text-emerald-300 text-xs font-semibold">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>✨ Dados extraídos automaticamente da nota! Verifique as informações abaixo e clique em Salvar.</span>
                </div>
              )}

              {invoiceFormError && (
                <div className="p-3 bg-red-500/15 border border-red-500/40 rounded-xl text-red-600 dark:text-red-300 text-xs font-semibold">
                  {invoiceFormError}
                </div>
              )}

              <div className="flex items-center justify-between border-b border-gray-200 dark:border-white/10 pb-2">
                <span className="text-xs font-semibold text-gray-800 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-emerald-400" /> {editingInvoiceId ? 'Editar Nota Fiscal' : 'Formatos & Dados da Nota Fiscal'}
                </span>
                <span className="text-[11px] text-gray-500 dark:text-white/50">Campos obrigatórios (*)</span>
              </div>

              {/* Row 1: Tipo, Documento, Fornecedor/Cliente */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs text-gray-700 dark:text-white/80 font-medium mb-1 block">Tipo de Movimentação *</label>
                  <select 
                    value={newInvoice.movementType} 
                    onChange={e => setNewInvoice({...newInvoice, movementType: e.target.value as 'Entrada' | 'Saída'})} 
                    className="w-full bg-gray-50 dark:bg-black/60 border border-gray-200 dark:border-white/20 rounded-xl px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500 font-semibold"
                  >
                    <option value="Saída" className="bg-slate-900 text-red-400 font-semibold">Saída (Despesa / Compra)</option>
                    <option value="Entrada" className="bg-slate-900 text-emerald-400 font-semibold">Entrada (Receita / Venda)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-gray-700 dark:text-white/80 font-medium mb-1 block">Número do Documento (NF-e/NFC-e) *</label>
                  <input 
                    type="text" 
                    value={newInvoice.documentNumber} 
                    onChange={e => setNewInvoice({...newInvoice, documentNumber: e.target.value})} 
                    className="w-full bg-gray-50 dark:bg-black/60 border border-gray-200 dark:border-white/20 rounded-xl px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500 font-mono" 
                    placeholder="Ex: NF-e 001294 ou Recibo 45" 
                    required 
                  />
                </div>

                <div>
                  <label className="text-xs text-gray-700 dark:text-white/80 font-medium mb-1 block">Fornecedor / Cliente *</label>
                  <input 
                    type="text" 
                    value={newInvoice.partyName} 
                    onChange={e => setNewInvoice({...newInvoice, partyName: e.target.value})} 
                    className="w-full bg-gray-50 dark:bg-black/60 border border-gray-200 dark:border-white/20 rounded-xl px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" 
                    placeholder="Ex: Agropecuária Zebu, Frigorífico, Posto" 
                    required 
                  />
                </div>
              </div>

              {/* Row 2: Datas, Categoria, Valor, Forma Pagamento */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="text-xs text-gray-700 dark:text-white/80 font-medium mb-1 block">Data de Emissão *</label>
                  <input 
                    type="date" 
                    value={newInvoice.issueDate} 
                    onChange={e => setNewInvoice({...newInvoice, issueDate: e.target.value})} 
                    className="w-full bg-gray-50 dark:bg-black/60 border border-gray-200 dark:border-white/20 rounded-xl px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" 
                    required 
                  />
                </div>

                <div>
                  <label className="text-xs text-gray-700 dark:text-white/80 font-medium mb-1 block">Data Pagamento/Recebimento *</label>
                  <input 
                    type="date" 
                    value={newInvoice.paymentDate} 
                    onChange={e => setNewInvoice({...newInvoice, paymentDate: e.target.value})} 
                    className="w-full bg-gray-50 dark:bg-black/60 border border-gray-200 dark:border-white/20 rounded-xl px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" 
                    title="Crucial para o fechamento exato do caixa diário"
                    required 
                  />
                </div>

                <div>
                  <label className="text-xs text-gray-700 dark:text-white/80 font-medium mb-1 block">Categoria (Centro de Custo) *</label>
                  <select 
                    value={newInvoice.category} 
                    onChange={e => setNewInvoice({...newInvoice, category: e.target.value})} 
                    className="w-full bg-gray-50 dark:bg-black/60 border border-gray-200 dark:border-white/20 rounded-xl px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                  >
                    {CATEGORIES.map(cat => (
                      <option key={cat} value={cat} className="bg-slate-900">{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-gray-700 dark:text-white/80 font-medium mb-1 block">Valor Total (R$) *</label>
                  <input 
                    type="number" 
                    step="0.01" 
                    value={newInvoice.totalAmount} 
                    onChange={e => setNewInvoice({...newInvoice, totalAmount: Number(e.target.value)})} 
                    className="w-full bg-gray-50 dark:bg-black/60 border border-gray-200 dark:border-white/20 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-emerald-400 focus:outline-none focus:border-emerald-500" 
                    placeholder="0.00"
                    required 
                  />
                </div>
              </div>

              {/* Row 3: Forma Pagamento, Observações & Comprovante */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs text-gray-700 dark:text-white/80 font-medium mb-1 block">Forma de Pagamento *</label>
                  <select 
                    value={newInvoice.paymentMethod} 
                    onChange={e => setNewInvoice({...newInvoice, paymentMethod: e.target.value as any})} 
                    className="w-full bg-gray-50 dark:bg-black/60 border border-gray-200 dark:border-white/20 rounded-xl px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                  >
                    {PAYMENT_METHODS.map(pm => (
                      <option key={pm} value={pm} className="bg-slate-900">{pm}</option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs text-gray-700 dark:text-white/80 font-medium mb-1 block">Observações e Detalhes da Nota</label>
                  <input 
                    type="text" 
                    value={newInvoice.notes} 
                    onChange={e => setNewInvoice({...newInvoice, notes: e.target.value})} 
                    className="w-full bg-gray-50 dark:bg-black/60 border border-gray-200 dark:border-white/20 rounded-xl px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" 
                    placeholder="Ex: 10 sacas de ração 22% proteína, entregue no galpão 2" 
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button 
                  type="button" 
                  onClick={resetInvoiceForm}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/20 text-xs font-semibold text-gray-600 dark:text-white/70 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/10 transition"
                >
                  Cancelar
                </button>
                <button type="submit" className="bg-emerald-600 border border-emerald-500 hover:bg-emerald-500 text-white px-6 py-2.5 rounded-xl text-xs font-semibold transition shadow-lg">
                  {editingInvoiceId ? 'Salvar alterações' : 'Salvar Nota Fiscal'}
                </button>
              </div>
            </form>
          )}

          {/* Filters & Search Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-gray-100 dark:bg-black/30 p-3 rounded-2xl border border-gray-200 dark:border-white/10">
            
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400 dark:text-white/40" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Buscar fornecedor, cliente, número de nota ou item..."
                className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-gray-800 dark:text-white placeholder-white/30 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* Filter Movement Type & Category */}
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Filter className="w-3.5 h-3.5 text-emerald-400 shrink-0 hidden sm:block" />
              
              <select
                value={filterType}
                onChange={e => setFilterType(e.target.value)}
                className="flex-1 sm:flex-none bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/10 rounded-xl px-2.5 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="todos" className="bg-slate-900">Todos Tipos</option>
                <option value="Entrada" className="bg-slate-900">Entradas (Receitas)</option>
                <option value="Saída" className="bg-slate-900">Saídas (Despesas)</option>
              </select>

              <select
                value={filterCategory}
                onChange={e => setFilterCategory(e.target.value)}
                className="flex-1 sm:flex-none bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/10 rounded-xl px-2.5 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500 max-w-full sm:max-w-[160px]"
              >
                <option value="todas" className="bg-slate-900">Todas Categorias</option>
                {CATEGORIES.map(c => (
                  <option key={c} value={c} className="bg-slate-900">{c}</option>
                ))}
              </select>
            </div>
          </div>

          {reachedInvoiceLimit && (
            <div className="bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 px-4 py-3 rounded-2xl text-xs font-medium flex flex-wrap items-center justify-between gap-2">
              <span>Exibindo os 500 lançamentos mais recentes.</span>
              {onNavigateToReports && (
                <button
                  type="button"
                  onClick={onNavigateToReports}
                  className="text-xs font-semibold underline hover:no-underline text-emerald-700 dark:text-emerald-300"
                >
                  Consultar histórico completo em Relatórios
                </button>
              )}
            </div>
          )}

          {/* Invoices List - Mobile Cards View */}
          <div className="block sm:hidden space-y-3">
            {filteredInvoices.length === 0 ? (
              <div className="p-8 text-center bg-gray-100 dark:bg-black/20 rounded-2xl border border-gray-200 dark:border-white/10 text-gray-400 dark:text-white/40 italic text-xs">
                Nenhuma nota fiscal encontrada para os filtros selecionados.
              </div>
            ) : (
              filteredInvoices.map(invoice => (
                <div key={invoice.id} className="bg-gray-100 dark:bg-black/30 p-4 rounded-2xl border border-gray-200 dark:border-white/10 space-y-3">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <span className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full text-[10px] border mb-1.5 ${
                        invoice.movementType === 'Entrada'
                          ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                          : 'bg-red-500/20 text-red-400 border-red-500/30'
                      }`}>
                        {invoice.movementType === 'Entrada' ? <TrendingUp className="w-3 h-3"/> : <TrendingDown className="w-3 h-3"/>}
                        {invoice.movementType}
                      </span>
                      <h4 className="font-semibold text-gray-800 dark:text-white text-sm leading-tight">{invoice.partyName}</h4>
                      <p className="text-[11px] text-gray-500 dark:text-white/60 font-mono mt-0.5">Nº {invoice.documentNumber}</p>
                    </div>

                    <div className="text-right">
                      <span className={`font-mono font-semibold text-sm block ${
                        invoice.movementType === 'Entrada' ? 'text-emerald-400' : 'text-red-400'
                      }`}>
                        {invoice.movementType === 'Entrada' ? '+' : '-'}R$ {Number(invoice.totalAmount).toFixed(2)}
                      </span>
                      <span className="text-[10px] text-gray-400 dark:text-white/40 block">Emissão: {invoice.issueDate}</span>
                    </div>
                  </div>

                  {invoice.notes && (
                    <p className="text-[11px] text-gray-600 dark:text-white/70 bg-gray-50 dark:bg-white/5 p-2 rounded-xl border border-gray-200 dark:border-white/5">
                      {invoice.notes}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-200 dark:border-white/10 text-[11px] text-gray-500 dark:text-white/60">
                    <div className="flex items-center gap-2">
                      <span className="bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 px-2 py-0.5 rounded-md text-[10px]">
                        {invoice.category}
                      </span>
                      <span className="text-emerald-400 font-mono">{invoice.paymentMethod}</span>
                    </div>

                    {invoice.workerPaymentId ? (
                      <span className="text-[11px] text-amber-600 dark:text-amber-300/90 font-medium">
                        Lançamento gerado pelas Diárias Rurais. Altere pela tela de Diárias.
                      </span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditInvoice(invoice)}
                          title="Editar nota"
                          aria-label={`Editar nota ${invoice.partyName}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/20 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        <button 
                          type="button"
                          onClick={() => requestDeleteInvoice(invoice)} 
                          title="Excluir nota"
                          aria-label={`Excluir nota ${invoice.partyName}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Excluir</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Invoices Table - Desktop View */}
          <div className="hidden sm:block overflow-x-auto rounded-2xl border border-gray-200 dark:border-white/10 bg-gray-100 dark:bg-black/20">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 dark:border-white/10 text-[11px] text-gray-500 dark:text-white/50 uppercase tracking-wider bg-gray-50 dark:bg-white/5">
                  <th className="py-3 px-4 font-semibold">Tipo</th>
                  <th className="py-3 px-4 font-semibold">Nº Doc</th>
                  <th className="py-3 px-4 font-semibold">Fornecedor / Cliente</th>
                  <th className="py-3 px-4 font-semibold">Categoria</th>
                  <th className="py-3 px-4 font-semibold">Pagamento</th>
                  <th className="py-3 px-4 font-semibold text-right">Valor</th>
                  <th className="py-3 px-4 font-semibold text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-xs">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-gray-400 dark:text-white/40 italic">
                      Nenhuma nota fiscal encontrada para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map(invoice => (
                    <tr key={invoice.id} className="hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5 transition group">
                      
                      {/* Movement Type Badge */}
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1 font-semibold px-2.5 py-1 rounded-full text-[10px] border ${
                          invoice.movementType === 'Entrada'
                            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                            : 'bg-red-500/20 text-red-400 border-red-500/30'
                        }`}>
                          {invoice.movementType === 'Entrada' ? <TrendingUp className="w-3 h-3"/> : <TrendingDown className="w-3 h-3"/>}
                          {invoice.movementType}
                        </span>
                      </td>

                      {/* Document Number & Issue Date */}
                      <td className="py-3 px-4 font-mono font-medium text-gray-800 dark:text-white/90">
                        <div>{invoice.documentNumber}</div>
                        <div className="text-[10px] text-gray-400 dark:text-white/40">Emissão: {invoice.issueDate}</div>
                      </td>

                      {/* Party Name & Notes */}
                      <td className="py-3 px-4 font-medium text-gray-800 dark:text-white">
                        <div className="font-semibold">{invoice.partyName}</div>
                        {invoice.notes && (
                          <div className="text-[10px] text-gray-500 dark:text-white/50 truncate max-w-[220px]">{invoice.notes}</div>
                        )}
                      </td>

                      {/* Category */}
                      <td className="py-3 px-4 text-gray-700 dark:text-white/80">
                        <span className="bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 px-2 py-0.5 rounded-md text-[11px]">
                          {invoice.category}
                        </span>
                      </td>

                      {/* Payment Method & Date */}
                      <td className="py-3 px-4 text-gray-700 dark:text-white/80">
                        <div>{invoice.paymentMethod}</div>
                        <div className="text-[10px] text-emerald-400 font-mono">Pago: {invoice.paymentDate}</div>
                      </td>

                      {/* Amount */}
                      <td className={`py-3 px-4 text-right font-mono font-semibold ${
                        invoice.movementType === 'Entrada' ? 'text-emerald-400' : 'text-red-400'
                      }`}>
                        {invoice.movementType === 'Entrada' ? '+' : '-'}R$ {Number(invoice.totalAmount).toFixed(2)}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        {invoice.workerPaymentId ? (
                          <span className="inline-block max-w-[200px] text-[11px] leading-snug text-amber-600 dark:text-amber-300/90 font-medium">
                            Lançamento gerado pelas Diárias Rurais. Altere pela tela de Diárias.
                          </span>
                        ) : (
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditInvoice(invoice)}
                              title="Editar nota"
                              aria-label={`Editar nota ${invoice.partyName}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/20 transition"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                            <button 
                              type="button"
                              onClick={() => requestDeleteInvoice(invoice)} 
                              title="Excluir nota"
                              aria-label={`Excluir nota ${invoice.partyName}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Excluir</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={deleteConfirmModal.isOpen}
        title={deleteConfirmModal.title}
        description={deleteConfirmModal.description}
        confirmText="Sim, Excluir"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteConfirmModal({ isOpen: false, type: null, id: null, title: '', description: '' })}
      />

    </div>
  );
}
