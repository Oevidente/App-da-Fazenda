import React, { useState, useEffect, useMemo } from 'react';
import {
  Phone,
  MessageSquare,
  Search,
  Plus,
  X,
  Trash2,
  Edit3,
  TrendingUp,
  CheckCircle2,
  Clock,
  Users,
  ShoppingBag,
  RotateCcw,
} from 'lucide-react';
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  limit,
  deleteField,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Sale, SaleProduct, SaleUnit, SalesContact, Invoice } from '../types';
import ConfirmModal from './ConfirmModal';

interface SalesProps {
  actionSignal?: { action: string; seq: number } | null;
}

type SalesTab = 'vendas' | 'compradores';

const PRODUCT_OPTIONS: SaleProduct[] = ['Soja', 'Milho', 'Algodão', 'Leite', 'Gado', 'Outro'];
const UNIT_OPTIONS: { value: SaleUnit; label: string }[] = [
  { value: 'sc', label: 'sc (sacas)' },
  { value: 'kg', label: 'kg' },
  { value: 'ton', label: 'ton' },
  { value: 'L', label: 'L (litros)' },
  { value: 'cab', label: 'cab (cabeças)' },
];
const PAYMENT_METHODS: Invoice['paymentMethod'][] = [
  'Pix',
  'Dinheiro',
  'Transferência',
  'Boleto',
  'Cartão',
  'Cheque',
];

const getTodayStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(val) || 0);

const formatDateBR = (dateStr?: string) => {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const getSaleInvoiceCategory = (product: SaleProduct): string => {
  if (product === 'Leite') return 'Venda de Leite';
  if (product === 'Gado') return 'Venda de Gado';
  if (product === 'Soja' || product === 'Milho' || product === 'Algodão') return 'Venda de Grãos';
  return 'Outras Entradas/Saídas';
};

const formatRelativeContact = (lastContactAt?: number, legacyLastContact?: string): string => {
  if (typeof lastContactAt === 'number' && Number.isFinite(lastContactAt)) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startOfContactDay = new Date(lastContactAt);
    startOfContactDay.setHours(0, 0, 0, 0);
    const diffDays = Math.round(
      (startOfToday.getTime() - startOfContactDay.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays <= 0) return 'hoje';
    if (diffDays === 1) return 'há 1 dia';
    return `há ${diffDays} dias`;
  }
  if (legacyLastContact === 'Agora') return 'hoje';
  if (legacyLastContact) return legacyLastContact;
  return 'Sem registro';
};

const getPhoneDigits = (phone?: string) => (phone || '').replace(/\D/g, '');

const getWhatsAppUrl = (phone?: string): string | null => {
  const digits = getPhoneDigits(phone);
  if (digits.length < 8) return null;
  const withCountry = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${withCountry}`;
};

interface SaleFormState {
  date: string;
  buyerSelection: string;
  customBuyerName: string;
  product: SaleProduct;
  description: string;
  quantity: string;
  unit: SaleUnit;
  unitPrice: string;
  paymentMethod: Invoice['paymentMethod'];
  status: 'Pendente' | 'Recebido';
  receivedDate: string;
}

const createInitialSaleForm = (): SaleFormState => {
  const today = getTodayStr();
  return {
    date: today,
    buyerSelection: '',
    customBuyerName: '',
    product: 'Soja',
    description: '',
    quantity: '',
    unit: 'sc',
    unitPrice: '',
    paymentMethod: 'Pix',
    status: 'Pendente',
    receivedDate: today,
  };
};

export default function Sales({ actionSignal }: SalesProps = {}) {
  const [activeTab, setActiveTab] = useState<SalesTab>('vendas');

  // Data state
  const [sales, setSales] = useState<Sale[]>([]);
  const [contacts, setContacts] = useState<SalesContact[]>([]);

  // Search
  const [searchQuery, setSearchQuery] = useState('');

  // Sales form & confirm modals
  const [showSaleForm, setShowSaleForm] = useState(false);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [saleForm, setSaleForm] = useState<SaleFormState>(createInitialSaleForm);
  const [saleFormError, setSaleFormError] = useState<string | null>(null);
  const [isSavingSale, setIsSavingSale] = useState(false);

  const [saleToDelete, setSaleToDelete] = useState<Sale | null>(null);
  const [saleToRevert, setSaleToRevert] = useState<{
    sale: Sale;
    pendingFormUpdate?: {
      date: string;
      buyerId?: string;
      buyerName: string;
      product: SaleProduct;
      description: string;
      quantity: number;
      unit: SaleUnit;
      unitPrice: number;
      total: number;
      paymentMethod: Invoice['paymentMethod'];
    };
  } | null>(null);

  // Contacts form & confirm modal
  const [showAddContactForm, setShowAddContactForm] = useState(false);
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactToDelete, setContactToDelete] = useState<SalesContact | null>(null);
  const [newContact, setNewContact] = useState({
    name: '',
    type: 'Atacadista',
    phone: '',
    status: 'Novo Contato',
  });

  useEffect(() => {
    if (actionSignal?.action === 'new-buyer') {
      setActiveTab('compradores');
      setEditingContactId(null);
      setNewContact({ name: '', type: 'Atacadista', phone: '', status: 'Novo Contato' });
      setShowAddContactForm(true);
    }
  }, [actionSignal]);

  useEffect(() => {
    const handleOpenBuyer = () => {
      setActiveTab('compradores');
      setEditingContactId(null);
      setNewContact({ name: '', type: 'Atacadista', phone: '', status: 'Novo Contato' });
      setShowAddContactForm(true);
    };
    const handleCloseAll = () => {
      setShowAddContactForm(false);
      setEditingContactId(null);
      setNewContact({ name: '', type: 'Atacadista', phone: '', status: 'Novo Contato' });
      setShowSaleForm(false);
      setEditingSale(null);
      setSaleForm(createInitialSaleForm());
    };

    window.addEventListener('tour-open-sales-buyer', handleOpenBuyer);
    window.addEventListener('tour-close-all-sales', handleCloseAll);

    const qSales = query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(200));
    const unsubscribeSales = onSnapshot(
      qSales,
      (snapshot) => {
        const salesData = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            date: data.date || getTodayStr(),
            buyerId: data.buyerId || undefined,
            buyerName: data.buyerName || 'Comprador não informado',
            product: (data.product as SaleProduct) || 'Outro',
            description: data.description || '',
            quantity: Number(data.quantity || 0),
            unit: (data.unit as SaleUnit) || 'sc',
            unitPrice: Number(data.unitPrice || 0),
            total: Number(data.total || 0),
            paymentMethod: (data.paymentMethod as Invoice['paymentMethod']) || 'Pix',
            status: data.status === 'Recebido' ? 'Recebido' : 'Pendente',
            receivedDate: data.receivedDate || undefined,
            invoiceId: data.invoiceId || undefined,
            createdAt: Number(data.createdAt || Date.now()),
          } as Sale;
        });
        setSales(salesData);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'sales');
      }
    );

    const qContacts = query(collection(db, 'salesContacts'), orderBy('createdAt', 'desc'), limit(100));
    const unsubscribeContacts = onSnapshot(
      qContacts,
      (snapshot) => {
        const contactsData = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        })) as SalesContact[];
        setContacts(contactsData);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'salesContacts');
      }
    );

    return () => {
      unsubscribeSales();
      unsubscribeContacts();
      window.removeEventListener('tour-open-sales-buyer', handleOpenBuyer);
      window.removeEventListener('tour-close-all-sales', handleCloseAll);
    };
  }, []);

  // Monthly summary strictly computed from real sales records
  const currentMonthPrefix = getTodayStr().slice(0, 7);
  const currentMonthLabel = useMemo(() => {
    const now = new Date();
    return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(now);
  }, []);

  const monthlySummary = useMemo(() => {
    const monthSales = sales.filter((s) => (s.date || '').startsWith(currentMonthPrefix));
    const totalSoldMonth = monthSales.reduce((sum, s) => sum + Number(s.total || 0), 0);
    const pendingSales = sales.filter((s) => s.status === 'Pendente');
    const totalReceivable = pendingSales.reduce((sum, s) => sum + Number(s.total || 0), 0);
    return {
      totalSoldMonth,
      totalReceivable,
      pendingCount: pendingSales.length,
      salesCountMonth: monthSales.length,
    };
  }, [sales, currentMonthPrefix]);

  const sortedSales = useMemo(() => {
    return [...sales].sort(
      (a, b) =>
        (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0)
    );
  }, [sales]);

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedSales;
    return sortedSales.filter(
      (s) =>
        s.buyerName.toLowerCase().includes(q) ||
        s.product.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q)
    );
  }, [sortedSales, searchQuery]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.type || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );
  }, [contacts, searchQuery]);

  // Sale form helpers
  const computedTotal = useMemo(() => {
    const qty = parseFloat(saleForm.quantity);
    const price = parseFloat(saleForm.unitPrice);
    if (!Number.isFinite(qty) || !Number.isFinite(price) || qty <= 0 || price < 0) return 0;
    return Math.round(qty * price * 100) / 100;
  }, [saleForm.quantity, saleForm.unitPrice]);

  const resetSaleForm = () => {
    setEditingSale(null);
    setSaleForm(createInitialSaleForm());
    setSaleFormError(null);
    setShowSaleForm(false);
  };

  const startEditSale = (sale: Sale) => {
    const matchingContact =
      sale.buyerId && contacts.some((c) => c.id === sale.buyerId)
        ? sale.buyerId
        : contacts.find((c) => c.name.toLowerCase() === sale.buyerName.toLowerCase())?.id;

    setEditingSale(sale);
    setSaleForm({
      date: sale.date || getTodayStr(),
      buyerSelection: matchingContact || (contacts.length > 0 ? '__custom__' : ''),
      customBuyerName: matchingContact ? '' : sale.buyerName || '',
      product: sale.product || 'Outro',
      description: sale.description || '',
      quantity: String(sale.quantity ?? ''),
      unit: sale.unit || 'sc',
      unitPrice: String(sale.unitPrice ?? ''),
      paymentMethod: sale.paymentMethod || 'Pix',
      status: sale.status || 'Pendente',
      receivedDate: sale.receivedDate || sale.date || getTodayStr(),
    });
    setSaleFormError(null);
    setShowSaleForm(true);
  };

  const buildInvoicePayloadForSale = (params: {
    buyerName: string;
    product: SaleProduct;
    description: string;
    quantity: number;
    unit: SaleUnit;
    total: number;
    paymentMethod: Invoice['paymentMethod'];
    receivedDate: string;
  }) => {
    const documentNumber = `Venda - ${params.product}`;
    const summaryDesc = `${params.buyerName} - ${params.product} (${params.quantity} ${params.unit})`;
    return {
      movementType: 'Entrada' as const,
      issueDate: params.receivedDate,
      paymentDate: params.receivedDate,
      documentNumber,
      partyName: params.buyerName,
      category: getSaleInvoiceCategory(params.product),
      totalAmount: params.total,
      paymentMethod: params.paymentMethod,
      notes: params.description.trim() || summaryDesc,
      // Campos de compatibilidade com Finance.tsx e Relatórios
      description: summaryDesc,
      value: params.total,
      type: 'Receita',
      date: params.receivedDate,
    };
  };

  const handleSaveSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaleFormError(null);

    const isCustomBuyer =
      contacts.length === 0 || saleForm.buyerSelection === '__custom__' || !saleForm.buyerSelection;
    const selectedContact =
      !isCustomBuyer ? contacts.find((c) => c.id === saleForm.buyerSelection) : undefined;

    const buyerId = selectedContact?.id;
    const buyerName = selectedContact ? selectedContact.name : saleForm.customBuyerName.trim();

    if (!buyerName) {
      setSaleFormError('Selecione um comprador da lista ou digite o nome do comprador.');
      return;
    }

    const quantity = parseFloat(saleForm.quantity);
    const unitPrice = parseFloat(saleForm.unitPrice);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setSaleFormError('Informe uma quantidade válida maior que zero.');
      return;
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      setSaleFormError('Informe um preço unitário válido.');
      return;
    }

    const total = Math.round(quantity * unitPrice * 100) / 100;
    const date = saleForm.date || getTodayStr();
    const receivedDate = saleForm.receivedDate || date || getTodayStr();
    const description = saleForm.description.trim();

    // If editing a previously Received sale and changing status back to Pendente, require confirmation first
    if (
      editingSale &&
      editingSale.status === 'Recebido' &&
      saleForm.status === 'Pendente' &&
      editingSale.invoiceId
    ) {
      setSaleToRevert({
        sale: editingSale,
        pendingFormUpdate: {
          date,
          buyerId,
          buyerName,
          product: saleForm.product,
          description,
          quantity,
          unit: saleForm.unit,
          unitPrice,
          total,
          paymentMethod: saleForm.paymentMethod,
        },
      });
      return;
    }

    setIsSavingSale(true);
    try {
      if (editingSale?.id) {
        let invoiceId = editingSale.invoiceId;

        if (saleForm.status === 'Recebido') {
          const invoicePayload = buildInvoicePayloadForSale({
            buyerName,
            product: saleForm.product,
            description,
            quantity,
            unit: saleForm.unit,
            total,
            paymentMethod: saleForm.paymentMethod,
            receivedDate,
          });

          if (invoiceId) {
            await updateDoc(doc(db, 'invoices', invoiceId), invoicePayload);
          } else {
            const invRef = await addDoc(collection(db, 'invoices'), {
              ...invoicePayload,
              createdAt: Date.now(),
            });
            invoiceId = invRef.id;
          }
        }

        await updateDoc(doc(db, 'sales', editingSale.id), {
          date,
          buyerId: buyerId || deleteField(),
          buyerName,
          product: saleForm.product,
          description,
          quantity,
          unit: saleForm.unit,
          unitPrice,
          total,
          paymentMethod: saleForm.paymentMethod,
          status: saleForm.status,
          receivedDate: saleForm.status === 'Recebido' ? receivedDate : deleteField(),
          invoiceId: saleForm.status === 'Recebido' && invoiceId ? invoiceId : deleteField(),
        });
      } else {
        let invoiceId: string | undefined;

        if (saleForm.status === 'Recebido') {
          const invoicePayload = buildInvoicePayloadForSale({
            buyerName,
            product: saleForm.product,
            description,
            quantity,
            unit: saleForm.unit,
            total,
            paymentMethod: saleForm.paymentMethod,
            receivedDate,
          });
          const invRef = await addDoc(collection(db, 'invoices'), {
            ...invoicePayload,
            createdAt: Date.now(),
          });
          invoiceId = invRef.id;
        }

        const newSalePayload: Record<string, unknown> = {
          date,
          buyerName,
          product: saleForm.product,
          description,
          quantity,
          unit: saleForm.unit,
          unitPrice,
          total,
          paymentMethod: saleForm.paymentMethod,
          status: saleForm.status,
          createdAt: Date.now(),
        };
        if (buyerId) newSalePayload.buyerId = buyerId;
        if (saleForm.status === 'Recebido') {
          newSalePayload.receivedDate = receivedDate;
          if (invoiceId) newSalePayload.invoiceId = invoiceId;
        }

        await addDoc(collection(db, 'sales'), newSalePayload);
      }

      resetSaleForm();
    } catch (error) {
      handleFirestoreError(
        error,
        editingSale?.id ? OperationType.UPDATE : OperationType.CREATE,
        editingSale?.id ? `sales/${editingSale.id}` : 'sales'
      );
    } finally {
      setIsSavingSale(false);
    }
  };

  const handleMarkAsReceived = async (sale: Sale) => {
    if (!sale.id || sale.status === 'Recebido') return;
    const receivedDate = getTodayStr();
    try {
      const invoicePayload = buildInvoicePayloadForSale({
        buyerName: sale.buyerName,
        product: sale.product,
        description: sale.description || '',
        quantity: sale.quantity,
        unit: sale.unit,
        total: sale.total,
        paymentMethod: sale.paymentMethod,
        receivedDate,
      });

      const invRef = await addDoc(collection(db, 'invoices'), {
        ...invoicePayload,
        createdAt: Date.now(),
      });

      await updateDoc(doc(db, 'sales', sale.id), {
        status: 'Recebido',
        receivedDate,
        invoiceId: invRef.id,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sales/${sale.id}`);
    }
  };

  const handleRequestRevertToPending = (sale: Sale) => {
    if (!sale.id || sale.status !== 'Recebido') return;
    if (!sale.invoiceId) {
      // No linked invoice: revert directly
      updateDoc(doc(db, 'sales', sale.id), {
        status: 'Pendente',
        receivedDate: deleteField(),
        invoiceId: deleteField(),
      }).catch((error) => handleFirestoreError(error, OperationType.UPDATE, `sales/${sale.id}`));
      return;
    }
    setSaleToRevert({ sale });
  };

  const confirmRevertToPending = async () => {
    if (!saleToRevert?.sale.id) return;
    const { sale, pendingFormUpdate } = saleToRevert;
    try {
      if (sale.invoiceId) {
        await deleteDoc(doc(db, 'invoices', sale.invoiceId));
      }

      if (pendingFormUpdate) {
        await updateDoc(doc(db, 'sales', sale.id!), {
          date: pendingFormUpdate.date,
          buyerId: pendingFormUpdate.buyerId || deleteField(),
          buyerName: pendingFormUpdate.buyerName,
          product: pendingFormUpdate.product,
          description: pendingFormUpdate.description,
          quantity: pendingFormUpdate.quantity,
          unit: pendingFormUpdate.unit,
          unitPrice: pendingFormUpdate.unitPrice,
          total: pendingFormUpdate.total,
          paymentMethod: pendingFormUpdate.paymentMethod,
          status: 'Pendente',
          receivedDate: deleteField(),
          invoiceId: deleteField(),
        });
        resetSaleForm();
      } else {
        await updateDoc(doc(db, 'sales', sale.id!), {
          status: 'Pendente',
          receivedDate: deleteField(),
          invoiceId: deleteField(),
        });
      }
      setSaleToRevert(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sales/${sale.id}`);
    }
  };

  const confirmDeleteSale = async () => {
    if (!saleToDelete?.id) return;
    try {
      if (saleToDelete.status === 'Recebido' && saleToDelete.invoiceId) {
        await deleteDoc(doc(db, 'invoices', saleToDelete.invoiceId));
      }
      await deleteDoc(doc(db, 'sales', saleToDelete.id));
      if (editingSale?.id === saleToDelete.id) {
        resetSaleForm();
      }
      setSaleToDelete(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `sales/${saleToDelete.id}`);
    }
  };

  // Contacts handlers
  const resetContactForm = () => {
    setEditingContactId(null);
    setNewContact({ name: '', type: 'Atacadista', phone: '', status: 'Novo Contato' });
    setShowAddContactForm(false);
  };

  const startEditContact = (contact: SalesContact) => {
    setEditingContactId(contact.id || null);
    setNewContact({
      name: contact.name || '',
      type: contact.type || 'Atacadista',
      phone: contact.phone || '',
      status: contact.status || 'Novo Contato',
    });
    setShowAddContactForm(true);
  };

  const touchContactTimestamp = (contactId?: string) => {
    if (!contactId) return;
    updateDoc(doc(db, 'salesContacts', contactId), {
      lastContactAt: Date.now(),
    }).catch((error) => {
      handleFirestoreError(error, OperationType.UPDATE, `salesContacts/${contactId}`);
    });
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContact.name.trim() || !newContact.phone.trim()) return;

    try {
      if (editingContactId) {
        await updateDoc(doc(db, 'salesContacts', editingContactId), {
          name: newContact.name.trim(),
          type: newContact.type,
          phone: newContact.phone.trim(),
          status: newContact.status,
        });
      } else {
        const now = Date.now();
        await addDoc(collection(db, 'salesContacts'), {
          name: newContact.name.trim(),
          type: newContact.type,
          phone: newContact.phone.trim(),
          status: newContact.status || 'Novo Contato',
          lastContactAt: now,
          createdAt: now,
        });
      }

      resetContactForm();
    } catch (error) {
      handleFirestoreError(
        error,
        editingContactId ? OperationType.UPDATE : OperationType.CREATE,
        editingContactId ? `salesContacts/${editingContactId}` : 'salesContacts'
      );
    }
  };

  const confirmDeleteContact = async () => {
    if (!contactToDelete?.id) return;
    try {
      await deleteDoc(doc(db, 'salesContacts', contactToDelete.id));
      if (editingContactId === contactToDelete.id) {
        resetContactForm();
      }
      setContactToDelete(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `salesContacts/${contactToDelete.id}`);
    }
  };

  return (
    <div id="tour-sales-content" className="space-y-6">
      {/* Header + Search */}
      <div className="flex flex-col md:flex-row gap-4 justify-between md:items-center">
        <p className="text-gray-500 dark:text-white/60">Compradores e vendas da propriedade.</p>

        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-white/40" />
          <input
            type="text"
            placeholder={
              activeTab === 'vendas'
                ? 'Buscar venda, produto ou comprador...'
                : 'Buscar comprador...'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-4 py-2 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl w-full md:w-72 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm text-gray-800 dark:text-white placeholder-gray-400 dark:placeholder-white/40"
          />
        </div>
      </div>

      {/* Monthly Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-white/5 rounded-2xl border border-gray-200 dark:border-white/10 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-white/60">
              Total vendido no mês
            </span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
            {formatCurrency(monthlySummary.totalSoldMonth)}
          </p>
          <p className="text-xs text-gray-500 dark:text-white/50 mt-1 capitalize">
            {currentMonthLabel}
          </p>
        </div>

        <div className="bg-white dark:bg-white/5 rounded-2xl border border-gray-200 dark:border-white/10 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-white/60">
              Total a receber (Pendente)
            </span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {formatCurrency(monthlySummary.totalReceivable)}
          </p>
          <p className="text-xs text-gray-500 dark:text-white/50 mt-1">
            {monthlySummary.pendingCount === 1
              ? '1 venda pendente'
              : `${monthlySummary.pendingCount} vendas pendentes`}
          </p>
        </div>

        <div className="bg-white dark:bg-white/5 rounded-2xl border border-gray-200 dark:border-white/10 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-white/60">
              Quantidade de vendas
            </span>
            <ShoppingBag className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
            {monthlySummary.salesCountMonth}
          </p>
          <p className="text-xs text-gray-500 dark:text-white/50 mt-1">
            Lançadas no mês atual ({sales.length} no total)
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-200 dark:border-white/10 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('vendas')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
            activeTab === 'vendas'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-white/70 hover:bg-gray-200 dark:hover:bg-white/10'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          Vendas ({sales.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('compradores')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
            activeTab === 'compradores'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-white/70 hover:bg-gray-200 dark:hover:bg-white/10'
          }`}
        >
          <Users className="w-4 h-4" />
          Compradores ({contacts.length})
        </button>
      </div>

      {/* TAB 1: VENDAS */}
      {activeTab === 'vendas' && (
        <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl rounded-3xl shadow-sm border border-gray-200 dark:border-white/10 overflow-hidden">
          <div className="p-4 border-b border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5 flex justify-between items-center">
            <h3 className="font-semibold text-gray-800 dark:text-white">
              Histórico de Vendas
            </h3>
            <button
              type="button"
              onClick={() => {
                if (showSaleForm) {
                  resetSaleForm();
                } else {
                  setEditingSale(null);
                  const initForm = createInitialSaleForm();
                  if (contacts.length > 0) {
                    initForm.buyerSelection = contacts[0].id || '__custom__';
                  } else {
                    initForm.buyerSelection = '__custom__';
                  }
                  setSaleForm(initForm);
                  setSaleFormError(null);
                  setShowSaleForm(true);
                }
              }}
              className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold border border-emerald-500/30 px-3 py-1.5 rounded-full hover:bg-emerald-500/10 transition flex items-center gap-1"
            >
              {showSaleForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {showSaleForm ? 'Cancelar' : 'Nova Venda'}
            </button>
          </div>

          {showSaleForm && (
            <div className="p-4 bg-white/70 dark:bg-white/5 border-b border-gray-200 dark:border-white/10">
              <form onSubmit={handleSaveSale} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-gray-800 dark:text-white">
                    {editingSale ? 'Editar Venda' : 'Registrar Nova Venda'}
                  </h4>
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    Total calculado: {formatCurrency(computedTotal)}
                  </span>
                </div>

                {saleFormError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-medium text-red-600 dark:text-red-400">
                    {saleFormError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                      Data da Venda
                    </label>
                    <input
                      type="date"
                      value={saleForm.date}
                      onChange={(e) => setSaleForm({ ...saleForm, date: e.target.value })}
                      className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                      Produto
                    </label>
                    <select
                      value={saleForm.product}
                      onChange={(e) =>
                        setSaleForm({ ...saleForm, product: e.target.value as SaleProduct })
                      }
                      className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    >
                      {PRODUCT_OPTIONS.map((prod) => (
                        <option key={prod} value={prod}>
                          {prod}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                      Forma de Pagamento
                    </label>
                    <select
                      value={saleForm.paymentMethod}
                      onChange={(e) =>
                        setSaleForm({
                          ...saleForm,
                          paymentMethod: e.target.value as Invoice['paymentMethod'],
                        })
                      }
                      className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    >
                      {PAYMENT_METHODS.map((pm) => (
                        <option key={pm} value={pm}>
                          {pm}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Buyer selection from contacts or typed */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {contacts.length > 0 && (
                    <div>
                      <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                        Comprador
                      </label>
                      <select
                        value={saleForm.buyerSelection}
                        onChange={(e) =>
                          setSaleForm({ ...saleForm, buyerSelection: e.target.value })
                        }
                        className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                      >
                        {contacts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.type})
                          </option>
                        ))}
                        <option value="__custom__">Outro comprador (digitar nome)</option>
                      </select>
                    </div>
                  )}

                  {(contacts.length === 0 ||
                    saleForm.buyerSelection === '__custom__' ||
                    !saleForm.buyerSelection) && (
                    <div className={contacts.length === 0 ? 'sm:col-span-2' : ''}>
                      <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                        Nome do Comprador
                      </label>
                      <input
                        type="text"
                        value={saleForm.customBuyerName}
                        onChange={(e) =>
                          setSaleForm({ ...saleForm, customBuyerName: e.target.value })
                        }
                        placeholder="Ex: Cooperativa Regional"
                        className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                        required
                      />
                    </div>
                  )}

                  <div
                    className={
                      contacts.length > 0 &&
                      saleForm.buyerSelection !== '__custom__' &&
                      saleForm.buyerSelection
                        ? ''
                        : 'sm:col-span-2'
                    }
                  >
                    <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                      Descrição / Lote
                    </label>
                    <input
                      type="text"
                      value={saleForm.description}
                      onChange={(e) => setSaleForm({ ...saleForm, description: e.target.value })}
                      placeholder="Ex: Talhão 2, entrega direta na fazenda"
                      className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                      Quantidade
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={saleForm.quantity}
                      onChange={(e) => setSaleForm({ ...saleForm, quantity: e.target.value })}
                      placeholder="0"
                      className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                      Unidade
                    </label>
                    <select
                      value={saleForm.unit}
                      onChange={(e) =>
                        setSaleForm({ ...saleForm, unit: e.target.value as SaleUnit })
                      }
                      className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    >
                      {UNIT_OPTIONS.map((u) => (
                        <option key={u.value} value={u.value}>
                          {u.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                      Preço Unitário (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={saleForm.unitPrice}
                      onChange={(e) => setSaleForm({ ...saleForm, unitPrice: e.target.value })}
                      placeholder="0,00"
                      className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                      Situação
                    </label>
                    <select
                      value={saleForm.status}
                      onChange={(e) =>
                        setSaleForm({
                          ...saleForm,
                          status: e.target.value as 'Pendente' | 'Recebido',
                        })
                      }
                      className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="Pendente">Pendente</option>
                      <option value="Recebido">Recebido (lançar no Financeiro)</option>
                    </select>
                  </div>
                </div>

                {saleForm.status === 'Recebido' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                        Data do Recebimento
                      </label>
                      <input
                        type="date"
                        value={saleForm.receivedDate}
                        onChange={(e) =>
                          setSaleForm({ ...saleForm, receivedDate: e.target.value })
                        }
                        className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                        required
                      />
                    </div>
                    <div className="flex items-end">
                      <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2 w-full">
                        Será criada/atualizada automaticamente uma entrada no Financeiro (
                        {getSaleInvoiceCategory(saleForm.product)}).
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={isSavingSale}
                    className="flex-1 sm:flex-none bg-emerald-600 border border-emerald-500 hover:bg-emerald-500 disabled:opacity-60 text-white px-5 py-2 rounded-lg text-sm font-medium transition"
                  >
                    {isSavingSale
                      ? 'Salvando...'
                      : editingSale
                        ? 'Salvar alterações'
                        : 'Registrar Venda'}
                  </button>
                  <button
                    type="button"
                    onClick={resetSaleForm}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-gray-600 dark:text-white/70 border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/10 transition"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            </div>
          )}

          {filteredSales.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-500 dark:text-white/50">
              {sales.length === 0
                ? 'Nenhuma venda registrada ainda. Clique em "Nova Venda" para começar.'
                : 'Nenhuma venda encontrada para a busca informada.'}
            </div>
          ) : (
            <div className="divide-y divide-gray-200 dark:divide-white/10">
              {filteredSales.map((sale) => (
                <div
                  key={sale.id}
                  className="p-4 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 hover:bg-emerald-50/70 dark:hover:bg-white/5 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                        {sale.product}
                      </span>
                      <h4 className="font-semibold text-gray-900 dark:text-white text-base">
                        {sale.buyerName}
                      </h4>
                      <span className="text-xs text-gray-500 dark:text-white/50">
                        • {formatDateBR(sale.date)}
                      </span>
                    </div>

                    {sale.description && (
                      <p className="text-sm text-gray-600 dark:text-white/70 mt-1">
                        {sale.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-white/60 mt-1.5">
                      <span>
                        {sale.quantity} {sale.unit} × {formatCurrency(sale.unitPrice)}
                      </span>
                      <span>Pagamento: {sale.paymentMethod}</span>
                      {sale.status === 'Recebido' && sale.receivedDate && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Recebido em {formatDateBR(sale.receivedDate)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col lg:items-end gap-2 w-full lg:w-auto">
                    <div className="flex items-center justify-between lg:justify-end gap-3 w-full lg:w-auto">
                      <span className="text-lg font-bold text-gray-900 dark:text-white tabular-nums">
                        {formatCurrency(sale.total)}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2.5 py-1 rounded-lg uppercase tracking-wider border ${
                          sale.status === 'Recebido'
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {sale.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 w-full lg:w-auto">
                      {sale.status === 'Pendente' ? (
                        <button
                          type="button"
                          onClick={() => handleMarkAsReceived(sale)}
                          className="flex-1 lg:flex-none flex justify-center items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Marcar Recebido
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRequestRevertToPending(sale)}
                          className="flex-1 lg:flex-none flex justify-center items-center gap-1.5 px-3 py-2 bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 rounded-lg text-xs font-semibold transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Voltar p/ Pendente
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => startEditSale(sale)}
                        title="Editar venda"
                        aria-label={`Editar venda ${sale.product} - ${sale.buyerName}`}
                        className="flex-1 lg:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 rounded-lg text-xs font-semibold hover:bg-blue-500/20 transition"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Editar
                      </button>

                      <button
                        type="button"
                        onClick={() => setSaleToDelete(sale)}
                        title="Excluir venda"
                        aria-label={`Excluir venda ${sale.product} - ${sale.buyerName}`}
                        className="flex-1 lg:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 rounded-lg text-xs font-semibold hover:bg-red-500/20 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Excluir
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COMPRADORES */}
      {activeTab === 'compradores' && (
        <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl rounded-3xl shadow-sm border border-gray-200 dark:border-white/10 overflow-hidden">
          <div className="p-4 border-b border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5 flex justify-between items-center">
            <h3 className="font-semibold text-gray-800 dark:text-white">
              Lista Rápida de Compradores
            </h3>
            <button
              type="button"
              onClick={() => {
                if (showAddContactForm) {
                  resetContactForm();
                } else {
                  setEditingContactId(null);
                  setNewContact({
                    name: '',
                    type: 'Atacadista',
                    phone: '',
                    status: 'Novo Contato',
                  });
                  setShowAddContactForm(true);
                }
              }}
              className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold border border-emerald-500/30 px-3 py-1.5 rounded-full hover:bg-emerald-500/10 transition flex items-center gap-1"
            >
              {showAddContactForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {showAddContactForm ? 'Cancelar' : 'Adicionar'}
            </button>
          </div>

          {showAddContactForm && (
            <div className="p-4 bg-white/70 dark:bg-white/5 border-b border-gray-200 dark:border-white/10">
              <form id="tour-sales-buyer-form" onSubmit={handleSaveContact} className="space-y-3">
                <h4 className="text-sm font-semibold text-gray-800 dark:text-white">
                  {editingContactId ? 'Editar Comprador' : 'Novo Comprador'}
                </h4>
                <div>
                  <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                    Nome do Comprador
                  </label>
                  <input
                    type="text"
                    value={newContact.name}
                    onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
                    className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    placeholder="Ex: Mercadinho São José"
                    required
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                      Telefone / WhatsApp
                    </label>
                    <input
                      type="text"
                      value={newContact.phone}
                      onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
                      className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                      placeholder="(88) 99999-0000"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                      Tipo
                    </label>
                    <select
                      value={newContact.type}
                      onChange={(e) => setNewContact({ ...newContact, type: e.target.value })}
                      className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="Atacadista">Atacadista</option>
                      <option value="Varejo">Varejo</option>
                      <option value="Feirante">Feirante</option>
                      <option value="Consumidor">Consumidor</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">
                      Status
                    </label>
                    <select
                      value={newContact.status}
                      onChange={(e) => setNewContact({ ...newContact, status: e.target.value })}
                      className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="Novo Contato">Novo Contato</option>
                      <option value="Aguardando">Aguardando</option>
                      <option value="Confirmado">Confirmado</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    className="flex-1 sm:flex-none bg-emerald-600 border border-emerald-500 hover:bg-emerald-500 text-white px-5 py-2 rounded-lg text-sm font-medium transition"
                  >
                    {editingContactId ? 'Salvar alterações' : 'Salvar Contato'}
                  </button>
                  <button
                    type="button"
                    onClick={resetContactForm}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-gray-600 dark:text-white/70 border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/10 transition"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            </div>
          )}

          {filteredContacts.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-500 dark:text-white/50">
              {contacts.length === 0
                ? 'Nenhum comprador cadastrado ainda. Clique em "Adicionar" para salvar um contato.'
                : 'Nenhum comprador encontrado para a busca informada.'}
            </div>
          ) : (
            <div className="divide-y divide-gray-200 dark:divide-white/10">
              {filteredContacts.map((contact) => {
                const whatsappUrl = getWhatsAppUrl(contact.phone);
                const digits = getPhoneDigits(contact.phone);
                const telHref = digits ? `tel:${digits}` : null;

                return (
                  <div
                    key={contact.id}
                    className="p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:bg-emerald-50/70 dark:hover:bg-white/5 transition"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-gray-800 dark:text-white text-lg">
                          {contact.name}
                        </h4>
                        <span className="text-xs bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-white/70 px-2 py-0.5 rounded-full font-medium">
                          {contact.type}
                        </span>
                      </div>
                      <p className="text-sm text-gray-500 dark:text-white/60 mt-1 flex items-center gap-1">
                        <Phone className="w-3 h-3" /> {contact.phone}
                      </p>
                      <p className="text-xs text-gray-400 dark:text-white/40 mt-1">
                        Último contato:{' '}
                        {formatRelativeContact(contact.lastContactAt, contact.lastContact)}
                      </p>
                    </div>

                    <div className="flex flex-col md:items-end gap-2 w-full md:w-auto">
                      <span
                        className={`text-[10px] font-semibold px-2 py-1 rounded-lg uppercase tracking-wider self-start md:self-auto border ${
                          contact.status.includes('Confirmado')
                            ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                            : contact.status.includes('Aguardando')
                              ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30'
                              : 'bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/30'
                        }`}
                      >
                        {contact.status}
                      </span>

                      <div className="flex flex-wrap gap-2 w-full md:w-auto">
                        {whatsappUrl ? (
                          <a
                            href={whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => touchContactTimestamp(contact.id)}
                            className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-gray-100 dark:bg-white/10 text-emerald-600 dark:text-emerald-400 border border-gray-200 dark:border-white/20 rounded-lg text-sm font-medium hover:bg-emerald-500/20 transition"
                          >
                            <MessageSquare className="w-4 h-4" /> Zap
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled
                            title="Telefone inválido para WhatsApp"
                            className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-gray-100 dark:bg-white/5 text-gray-400 dark:text-white/30 border border-gray-200 dark:border-white/10 rounded-lg text-sm font-medium cursor-not-allowed"
                          >
                            <MessageSquare className="w-4 h-4" /> Zap
                          </button>
                        )}

                        {telHref ? (
                          <a
                            href={telHref}
                            onClick={() => touchContactTimestamp(contact.id)}
                            className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-gray-50 dark:bg-white/5 text-gray-600 dark:text-white/70 border border-gray-200 dark:border-white/10 rounded-lg text-sm font-medium hover:bg-emerald-100 dark:hover:bg-white/10 transition"
                          >
                            <Phone className="w-4 h-4" /> Ligar
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled
                            title="Telefone inválido"
                            className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-gray-100 dark:bg-white/5 text-gray-400 dark:text-white/30 border border-gray-200 dark:border-white/10 rounded-lg text-sm font-medium cursor-not-allowed"
                          >
                            <Phone className="w-4 h-4" /> Ligar
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => startEditContact(contact)}
                          title="Editar comprador"
                          aria-label={`Editar ${contact.name}`}
                          className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 rounded-lg text-sm font-medium hover:bg-blue-500/20 transition"
                        >
                          <Edit3 className="w-4 h-4" /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => setContactToDelete(contact)}
                          title="Excluir comprador"
                          aria-label={`Excluir ${contact.name}`}
                          className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 rounded-lg text-sm font-medium hover:bg-red-500/20 transition"
                        >
                          <Trash2 className="w-4 h-4" /> Excluir
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Confirm Delete Sale */}
      <ConfirmModal
        isOpen={saleToDelete !== null}
        title="Excluir Venda"
        description={
          saleToDelete
            ? saleToDelete.status === 'Recebido' && saleToDelete.invoiceId
              ? `Tem certeza que deseja excluir a venda de "${saleToDelete.product}" para "${saleToDelete.buyerName}"? A entrada correspondente no Financeiro também será apagada.`
              : `Tem certeza que deseja excluir a venda de "${saleToDelete.product}" para "${saleToDelete.buyerName}"? Esta ação não poderá ser desfeita.`
            : ''
        }
        confirmText="Sim, Excluir"
        onConfirm={confirmDeleteSale}
        onCancel={() => setSaleToDelete(null)}
      />

      {/* Confirm Revert Received Sale -> Pendente */}
      <ConfirmModal
        isOpen={saleToRevert !== null}
        title="Voltar Venda para Pendente"
        description={
          saleToRevert
            ? `Esta venda de "${saleToRevert.sale.product}" para "${saleToRevert.sale.buyerName}" possui uma entrada registrada no Financeiro. Ao voltar para Pendente, essa entrada será apagada do Financeiro.`
            : ''
        }
        confirmText="Sim, Voltar para Pendente"
        onConfirm={confirmRevertToPending}
        onCancel={() => setSaleToRevert(null)}
      />

      {/* Confirm Delete Contact */}
      <ConfirmModal
        isOpen={contactToDelete !== null}
        title="Excluir Comprador"
        description={
          contactToDelete
            ? `Tem certeza que deseja excluir "${contactToDelete.name}" da lista de compradores? Esta ação não poderá ser desfeita.`
            : ''
        }
        confirmText="Sim, Excluir"
        onConfirm={confirmDeleteContact}
        onCancel={() => setContactToDelete(null)}
      />
    </div>
  );
}
