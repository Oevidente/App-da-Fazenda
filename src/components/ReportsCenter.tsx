import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  FileCheck,
  FileSpreadsheet,
  FileText,
  CheckSquare,
  Square,
  RefreshCw,
  Loader2,
  AlertTriangle,
  PawPrint,
  Archive,
  Sprout,
  Coins,
} from 'lucide-react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Animal, AnimalHealthRecord, Invoice } from '../types';
import {
  ReportExportOptions,
  filterInvoicesForReport,
  exportToCSV,
  exportToPDF,
  exportTableCSV,
  exportTablePDF,
} from '../lib/exportReports';

export type ReportType = 'financeiro' | 'rebanho' | 'estoque' | 'tarefas' | 'lavouras';

const REPORT_TYPES: Array<{
  id: ReportType;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'financeiro',
    label: 'Financeiro',
    description: 'Livro Caixa, entradas e saídas',
    icon: Coins,
  },
  {
    id: 'rebanho',
    label: 'Rebanho',
    description: 'Animais, tratamentos e baixas',
    icon: PawPrint,
  },
  {
    id: 'estoque',
    label: 'Estoque',
    description: 'Insumos, mínimos e críticos',
    icon: Archive,
  },
  {
    id: 'tarefas',
    label: 'Tarefas',
    description: 'Pendências, atrasos e equipe',
    icon: CheckSquare,
  },
  {
    id: 'lavouras',
    label: 'Lavouras',
    description: 'Safras, área e produtividade',
    icon: Sprout,
  },
];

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

const TASK_CATEGORIES = ['todas', 'Lavoura', 'Pecuária', 'Financeiro', 'Maquinário', 'Geral'];

interface InventoryRecord {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  minThreshold: number;
  location: string;
}

interface TaskRecord {
  id: string;
  title: string;
  dueDate: string;
  assignedTo: string;
  priority: string;
  category: string;
  completed: boolean;
  createdAt?: number;
}

interface CropRecord {
  id: string;
  name: string;
  cropType: string;
  area: number;
  stage: string;
  expectedYield: number;
  startDate: string;
}

interface OperationalPreview {
  titulo: string;
  subtitulo: string;
  colunas: string[];
  linhas: Array<Array<string | number>>;
  highlights: Array<'danger' | 'warning' | 'success' | 'neutral'>;
  badges: Array<{ label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' }>;
}

interface ReportsCenterProps {
  farmName: string;
  onInvoicesLoaded?: (invoices: Invoice[]) => void;
  onReportTypeChange?: (type: ReportType) => void;
  activeSubOverride?: string | null;
  onSubChange?: (subId: string) => void;
  actionSignal?: { action: string; seq: number } | null;
}

function formatDateBr(value?: string): string {
  if (!value) return '-';
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString('pt-BR');
}

function isTaskOverdue(dueDate: string, completed: boolean): boolean {
  if (!dueDate || completed) return false;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? new Date(`${dueDate}T23:59:59`) : new Date(dueDate);
  return !Number.isNaN(parsed.getTime()) && parsed < new Date();
}

export default function ReportsCenter({
  farmName: configuredFarmName,
  onInvoicesLoaded,
  onReportTypeChange,
  activeSubOverride,
  onSubChange,
  actionSignal,
}: ReportsCenterProps) {
  const [reportType, setReportType] = useState<ReportType>('financeiro');

  // Financeiro: escopo e dados carregados sem limite via getDocs
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [includeExpenses, setIncludeExpenses] = useState(true);
  const [includeIncome, setIncludeIncome] = useState(true);
  const [isFullCashBook, setIsFullCashBook] = useState(true);

  // Filtros compartilhados / específicos
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('todas');
  const [herdFilter, setHerdFilter] = useState<'todos' | 'ativos' | 'tratamento' | 'baixas'>('todos');
  const [inventoryStatusFilter, setInventoryStatusFilter] = useState<'todos' | 'OK' | 'Crítico' | 'Zerado'>('todos');
  const [taskCategoryFilter, setTaskCategoryFilter] = useState<string>('todas');
  const [taskAssigneeFilter, setTaskAssigneeFilter] = useState<string>('todos');
  const [cropStageFilter, setCropStageFilter] = useState<string>('todas');

  // Nome da fazenda (inicia das Configurações, editável apenas para esta exportação)
  const [farmName, setFarmName] = useState(() => configuredFarmName || 'Fazenda VerdeVale');
  const hasEditedFarmNameRef = useRef(false);

  useEffect(() => {
    if (!hasEditedFarmNameRef.current && configuredFarmName) {
      setFarmName(configuredFarmName);
    }
  }, [configuredFarmName]);

  // Dados operacionais carregados sob demanda (getDocs)
  const [animalsData, setAnimalsData] = useState<{
    animals: Animal[];
    healthRecords: AnimalHealthRecord[];
  } | null>(null);
  const [inventoryData, setInventoryData] = useState<InventoryRecord[] | null>(null);
  const [tasksData, setTasksData] = useState<TaskRecord[] | null>(null);
  const [cropsData, setCropsData] = useState<CropRecord[] | null>(null);

  const [loadingMap, setLoadingMap] = useState<Partial<Record<ReportType, boolean>>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const loadInvoices = useCallback(async () => {
    setLoadingMap((prev) => ({ ...prev, financeiro: true }));
    setLoadError(null);
    try {
      const qInvoices = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(qInvoices);
      const todayStr = new Date().toISOString().split('T')[0];
      const docs = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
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
      onInvoicesLoaded?.(docs);
    } catch {
      setLoadError('Não foi possível carregar os lançamentos financeiros.');
    } finally {
      setLoadingMap((prev) => ({ ...prev, financeiro: false }));
    }
  }, [onInvoicesLoaded]);

  const loadOperationalType = useCallback(async (type: Exclude<ReportType, 'financeiro'>) => {
    setLoadingMap((prev) => ({ ...prev, [type]: true }));
    setLoadError(null);
    try {
      if (type === 'rebanho') {
        const [animalsSnap, healthSnap] = await Promise.all([
          getDocs(collection(db, 'animals')),
          getDocs(collection(db, 'animalHealthRecords')),
        ]);
        const animals = animalsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Animal, 'id'>),
        }));
        const healthRecords = healthSnap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AnimalHealthRecord, 'id'>),
          }))
          .filter((r) => !r.resolved);
        setAnimalsData({ animals, healthRecords });
      } else if (type === 'estoque') {
        const snap = await getDocs(collection(db, 'inventory'));
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || 'Item sem nome'),
            category: String(data.category || 'Outros'),
            quantity: Number(data.quantity ?? 0),
            unit: String(data.unit || 'un'),
            minThreshold: Number(data.minThreshold ?? 0),
            location: String(data.location || '-'),
          };
        });
        items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        setInventoryData(items);
      } else if (type === 'tarefas') {
        const snap = await getDocs(collection(db, 'tasks'));
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || 'Sem título'),
            dueDate: String(data.dueDate || ''),
            assignedTo: String(data.assignedTo || 'Não atribuído'),
            priority: String(data.priority || 'Média'),
            category: String(data.category || 'Geral'),
            completed: Boolean(data.completed),
            createdAt: typeof data.createdAt === 'number' ? data.createdAt : 0,
          };
        });
        setTasksData(items);
      } else if (type === 'lavouras') {
        const snap = await getDocs(collection(db, 'crops'));
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || 'Ciclo sem nome'),
            cropType: String(data.cropType || 'Outro'),
            area: Number(data.area ?? 0),
            stage: String(data.stage || data.status || 'Plantio'),
            expectedYield: Number(data.expectedYield ?? 0),
            startDate: String(data.startDate || data.plantingDate || ''),
          };
        });
        items.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
        setCropsData(items);
      }
    } catch {
      setLoadError('Não foi possível carregar os dados deste relatório.');
    } finally {
      setLoadingMap((prev) => ({ ...prev, [type]: false }));
    }
  }, []);

  // Carrega notas fiscais uma vez ao abrir o módulo Relatórios (sem onSnapshot, sem limite)
  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  // Notifica App.tsx sobre o tipo selecionado para esconder subseções financeiras quando necessário
  useEffect(() => {
    onReportTypeChange?.(reportType);
  }, [reportType, onReportTypeChange]);

  const handleSelectReportType = (nextType: ReportType) => {
    setExportNotice(null);
    setLoadError(null);
    setReportType(nextType);
    if (nextType === 'rebanho' && !animalsData) {
      loadOperationalType('rebanho');
    } else if (nextType === 'estoque' && !inventoryData) {
      loadOperationalType('estoque');
    } else if (nextType === 'tarefas' && !tasksData) {
      loadOperationalType('tarefas');
    } else if (nextType === 'lavouras' && !cropsData) {
      loadOperationalType('lavouras');
    }
  };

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
    farmName,
  };

  // Preview Financeiro
  const filteredData = useMemo(() => {
    return filterInvoicesForReport(invoices, reportOptions);
  }, [invoices, includeExpenses, includeIncome, isFullCashBook, startDate, endDate, categoryFilter, farmName]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    filteredData.forEach((inv) => {
      const isInc = inv.movementType === 'Entrada' || inv.type === 'Receita';
      const val = Number(inv.totalAmount ?? inv.value ?? 0);
      if (isInc) income += val;
      else expense += val;
    });
    return {
      income,
      expense,
      net: income - expense,
      count: filteredData.length,
    };
  }, [filteredData]);

  // Lista de responsáveis para filtro de tarefas
  const taskAssignees = useMemo(() => {
    const set = new Set<string>();
    (tasksData || []).forEach((t) => {
      if (t.assignedTo?.trim()) set.add(t.assignedTo.trim());
    });
    return ['todos', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))];
  }, [tasksData]);

  // Lista de fases para filtro de lavouras
  const cropStages = useMemo(() => {
    const set = new Set<string>();
    (cropsData || []).forEach((c) => {
      if (c.stage?.trim()) set.add(c.stage.trim());
    });
    return ['todas', ...Array.from(set)];
  }, [cropsData]);

  // Construção dos relatórios operacionais (Rebanho, Estoque, Tarefas, Lavouras)
  const operationalPreview = useMemo<OperationalPreview | null>(() => {
    if (reportType === 'financeiro') return null;

    if (reportType === 'rebanho') {
      const animals = animalsData?.animals || [];
      const healthRecords = animalsData?.healthRecords || [];
      const motherMap = new Map<string, string>();
      animals.forEach((a) => motherMap.set(a.id, a.name));

      const treatmentsMap = new Map<string, AnimalHealthRecord[]>();
      healthRecords.forEach((r) => {
        const list = treatmentsMap.get(r.animalId) || [];
        list.push(r);
        treatmentsMap.set(r.animalId, list);
      });

      const isBaixa = (a: Animal) =>
        a.status === 'Vendido' || a.status === 'Morto' || a.status === 'Arquivado';

      const inBaixaPeriod = (a: Animal) => {
        if (!startDate && !endDate) return true;
        const d = a.statusDate || '';
        if (!d) return false;
        if (startDate && d < startDate) return false;
        if (endDate && d > endDate) return false;
        return true;
      };

      const totalAtivos = animals.filter((a) => !isBaixa(a)).length;
      const totalEmTratamento = animals.filter((a) => (treatmentsMap.get(a.id)?.length || 0) > 0).length;
      const totalBaixasPeriodo = animals.filter((a) => isBaixa(a) && inBaixaPeriod(a)).length;

      const filteredAnimals = animals.filter((a) => {
        const baixa = isBaixa(a);
        const hasTreatment = (treatmentsMap.get(a.id)?.length || 0) > 0;
        if ((startDate || endDate) && baixa && !inBaixaPeriod(a)) return false;

        if (herdFilter === 'ativos') return !baixa;
        if (herdFilter === 'tratamento') return hasTreatment;
        if (herdFilter === 'baixas') return baixa;
        return true;
      });

      const sorted = [...filteredAnimals].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

      const linhas: Array<Array<string | number>> = [];
      const highlights: OperationalPreview['highlights'] = [];

      sorted.forEach((a) => {
        const situacao = a.status || 'Ativo';
        const motherName = a.motherId ? motherMap.get(a.motherId) || 'Não encontrada' : '-';
        const birthStr = a.birthDate ? formatDateBr(a.birthDate) : '-';
        const recs = treatmentsMap.get(a.id) || [];
        const treatmentStr =
          recs.length > 0
            ? recs.map((r) => `${r.disease}${r.treatment ? ` (${r.treatment})` : ''}`).join('; ')
            : 'Nenhum';

        let baixaDetails = '-';
        if (isBaixa(a)) {
          const parts = [`${situacao}`];
          if (a.statusDate) parts.push(`em ${formatDateBr(a.statusDate)}`);
          if (a.saleValue) parts.push(`R$ ${Number(a.saleValue).toFixed(2)}`);
          if (a.buyerName) parts.push(a.buyerName);
          if (a.statusNote) parts.push(a.statusNote);
          baixaDetails = parts.join(' • ');
        }

        const speciesSex = [a.species || '-', a.sex || ''].filter(Boolean).join(' / ');
        linhas.push([a.name, speciesSex, situacao, motherName, birthStr, treatmentStr, baixaDetails]);

        if (recs.length > 0) highlights.push('warning');
        else if (isBaixa(a)) highlights.push('danger');
        else highlights.push('success');
      });

      const periodLabel =
        startDate || endDate
          ? `Período de baixas: ${startDate ? formatDateBr(startDate) : 'Início'} até ${endDate ? formatDateBr(endDate) : 'Atual'}`
          : 'Todo o histórico';

      return {
        titulo: 'RELATÓRIO DE REBANHO E SAÚDE ANIMAL',
        subtitulo: `${periodLabel} | Ativos: ${totalAtivos} | Em tratamento: ${totalEmTratamento} | Baixas no período: ${totalBaixasPeriodo}`,
        colunas: ['Animal', 'Espécie / Sexo', 'Situação', 'Mãe', 'Nascimento', 'Tratamentos em andamento', 'Baixa / Detalhes'],
        linhas,
        highlights,
        badges: [
          { label: `${linhas.length} registro(s)`, tone: 'neutral' },
          { label: `Ativos: ${totalAtivos}`, tone: 'success' },
          { label: `Em tratamento: ${totalEmTratamento}`, tone: totalEmTratamento > 0 ? 'warning' : 'neutral' },
          { label: `Baixas no período: ${totalBaixasPeriodo}`, tone: totalBaixasPeriodo > 0 ? 'danger' : 'neutral' },
        ],
      };
    }

    if (reportType === 'estoque') {
      const items = inventoryData || [];
      const getStatus = (item: InventoryRecord): 'Zerado' | 'Crítico' | 'OK' => {
        if (item.quantity <= 0) return 'Zerado';
        if (item.quantity < item.minThreshold) return 'Crítico';
        return 'OK';
      };

      const totalOk = items.filter((i) => getStatus(i) === 'OK').length;
      const totalCritico = items.filter((i) => getStatus(i) === 'Crítico').length;
      const totalZerado = items.filter((i) => getStatus(i) === 'Zerado').length;

      const filtered = items.filter((i) => {
        if (inventoryStatusFilter === 'todos') return true;
        return getStatus(i) === inventoryStatusFilter;
      });

      const linhas = filtered.map((item) => [
        item.name,
        item.category,
        `${item.quantity} ${item.unit}`,
        `${item.minThreshold} ${item.unit}`,
        item.location || '-',
        getStatus(item),
      ]);

      const highlights = filtered.map((item) => {
        const st = getStatus(item);
        if (st === 'Zerado') return 'danger';
        if (st === 'Crítico') return 'warning';
        return 'success';
      });

      return {
        titulo: 'RELATÓRIO DE POSIÇÃO DE ESTOQUE',
        subtitulo: `Itens: ${items.length} | OK: ${totalOk} | Crítico: ${totalCritico} | Zerado: ${totalZerado}`,
        colunas: ['Item', 'Categoria', 'Quantidade', 'Mínimo', 'Localização', 'Situação'],
        linhas,
        highlights,
        badges: [
          { label: `${linhas.length} item(ns)`, tone: 'neutral' },
          { label: `OK: ${totalOk}`, tone: 'success' },
          { label: `Crítico: ${totalCritico}`, tone: totalCritico > 0 ? 'warning' : 'neutral' },
          { label: `Zerado: ${totalZerado}`, tone: totalZerado > 0 ? 'danger' : 'neutral' },
        ],
      };
    }

    if (reportType === 'tarefas') {
      const tasks = tasksData || [];
      const filtered = tasks.filter((t) => {
        if (taskCategoryFilter !== 'todas' && t.category !== taskCategoryFilter) return false;
        if (taskAssigneeFilter !== 'todos' && (t.assignedTo || 'Não atribuído') !== taskAssigneeFilter) return false;
        if (startDate && (!t.dueDate || t.dueDate < startDate)) return false;
        if (endDate && (!t.dueDate || t.dueDate > endDate)) return false;
        return true;
      });

      const getTaskState = (t: TaskRecord): 'Atrasada' | 'Pendente' | 'Concluída' => {
        if (t.completed) return 'Concluída';
        if (isTaskOverdue(t.dueDate, t.completed)) return 'Atrasada';
        return 'Pendente';
      };

      const orderWeight = { Atrasada: 0, Pendente: 1, Concluída: 2 };
      const sorted = [...filtered].sort((a, b) => {
        const w = orderWeight[getTaskState(a)] - orderWeight[getTaskState(b)];
        if (w !== 0) return w;
        return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
      });

      const atrasadas = sorted.filter((t) => getTaskState(t) === 'Atrasada').length;
      const pendentes = sorted.filter((t) => getTaskState(t) === 'Pendente').length;
      const concluidas = sorted.filter((t) => getTaskState(t) === 'Concluída').length;

      const linhas = sorted.map((t) => [
        t.title,
        t.category,
        t.assignedTo || 'Não atribuído',
        formatDateBr(t.dueDate),
        t.priority,
        getTaskState(t),
      ]);

      const highlights = sorted.map((t) => {
        const st = getTaskState(t);
        if (st === 'Atrasada') return 'danger';
        if (st === 'Pendente') return 'warning';
        return 'success';
      });

      return {
        titulo: 'RELATÓRIO OPERACIONAL DE TAREFAS',
        subtitulo: `Pendentes: ${pendentes} | Atrasadas: ${atrasadas} | Concluídas: ${concluidas}`,
        colunas: ['Tarefa', 'Categoria', 'Responsável', 'Prazo', 'Prioridade', 'Situação'],
        linhas,
        highlights,
        badges: [
          { label: `${sorted.length} tarefa(s)`, tone: 'neutral' },
          { label: `Atrasadas: ${atrasadas}`, tone: atrasadas > 0 ? 'danger' : 'neutral' },
          { label: `Pendentes: ${pendentes}`, tone: pendentes > 0 ? 'warning' : 'neutral' },
          { label: `Concluídas: ${concluidas}`, tone: 'success' },
        ],
      };
    }

    // lavouras
    const crops = cropsData || [];
    const filtered = crops.filter((c) => {
      if (cropStageFilter !== 'todas' && c.stage !== cropStageFilter) return false;
      return true;
    });

    const totalArea = filtered.reduce((acc, c) => acc + Number(c.area || 0), 0);
    const totalBags = filtered.reduce(
      (acc, c) => acc + Number(c.area || 0) * Number(c.expectedYield || 0),
      0
    );

    const linhas = filtered.map((c) => [
      c.name,
      c.cropType,
      `${c.area.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ha`,
      c.stage,
      `${c.expectedYield.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} sc/ha`,
      formatDateBr(c.startDate),
    ]);

    const highlights = filtered.map((c) =>
      c.stage === 'Finalizado' ? 'success' : c.stage === 'Colheita' ? 'warning' : 'neutral'
    );

    return {
      titulo: 'RELATÓRIO DE LAVOURAS E SAFRAS',
      subtitulo: `Ciclos: ${filtered.length} | Área total: ${totalArea.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ha | Produção prevista: ${totalBags.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} sc`,
      colunas: ['Ciclo / Talhão', 'Cultura', 'Área (ha)', 'Fase', 'Prod. Prevista', 'Início'],
      linhas,
      highlights,
      badges: [
        { label: `${filtered.length} ciclo(s)`, tone: 'neutral' },
        { label: `Área total: ${totalArea.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ha`, tone: 'success' },
        { label: `Est.: ${totalBags.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} sc`, tone: 'neutral' },
      ],
    };
  }, [
    reportType,
    animalsData,
    inventoryData,
    tasksData,
    cropsData,
    startDate,
    endDate,
    herdFilter,
    inventoryStatusFilter,
    taskCategoryFilter,
    taskAssigneeFilter,
    cropStageFilter,
  ]);

  const isCurrentLoading = Boolean(loadingMap[reportType]);

  const handleExportPDF = useCallback(() => {
    setExportNotice(null);
    if (reportType === 'financeiro') {
      if (filteredData.length === 0) {
        setExportNotice('Nenhum lançamento encontrado para exportar com os filtros selecionados.');
        return;
      }
      exportToPDF(invoices, reportOptions);
      return;
    }

    if (!operationalPreview || operationalPreview.linhas.length === 0) {
      setExportNotice('Nenhum registro encontrado para exportar com os filtros selecionados.');
      return;
    }

    exportTablePDF({
      titulo: operationalPreview.titulo,
      subtitulo: operationalPreview.subtitulo,
      farmName,
      colunas: operationalPreview.colunas,
      linhas: operationalPreview.linhas,
    });
  }, [reportType, filteredData.length, invoices, reportOptions, operationalPreview, farmName]);

  const handleExportCSV = useCallback(() => {
    setExportNotice(null);
    if (reportType === 'financeiro') {
      if (filteredData.length === 0) {
        setExportNotice('Nenhum lançamento encontrado para exportar com os filtros selecionados.');
        return;
      }
      exportToCSV(invoices, reportOptions);
      return;
    }

    if (!operationalPreview || operationalPreview.linhas.length === 0) {
      setExportNotice('Nenhum registro encontrado para exportar com os filtros selecionados.');
      return;
    }

    exportTableCSV({
      titulo: operationalPreview.titulo,
      subtitulo: operationalPreview.subtitulo,
      farmName,
      colunas: operationalPreview.colunas,
      linhas: operationalPreview.linhas,
    });
  }, [reportType, filteredData.length, invoices, reportOptions, operationalPreview, farmName]);

  useEffect(() => {
    if (!actionSignal) return;
    if (actionSignal.action === 'export-pdf') {
      handleExportPDF();
    } else if (actionSignal.action === 'export-csv') {
      handleExportCSV();
    }
  }, [actionSignal, handleExportPDF, handleExportCSV]);

  const handleRefreshCurrent = () => {
    if (reportType === 'financeiro') {
      loadInvoices();
    } else {
      loadOperationalType(reportType);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-50 dark:from-emerald-950/80 via-emerald-100/50 dark:via-black/50 to-emerald-50 dark:to-emerald-900/40 border border-emerald-500/30 rounded-3xl p-6 text-gray-800 dark:text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-2xl border border-emerald-500/30 shrink-0">
            <FileCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-semibold">Central de Relatórios & Livro Caixa Agrícola</h3>
            <p className="text-xs text-emerald-700 dark:text-emerald-300">
              Exporte relatórios financeiros completos e operacionais (Rebanho, Estoque, Tarefas e Lavouras) em PDF e CSV.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefreshCurrent}
          disabled={isCurrentLoading}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/80 dark:bg-white/10 hover:bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 transition flex items-center gap-2 disabled:opacity-50 shrink-0"
        >
          {isCurrentLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          Atualizar dados
        </button>
      </div>

      {/* Main Configuration Card */}
      <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl rounded-3xl p-6 border border-gray-200 dark:border-white/10 space-y-6">
        {/* Seletor de Tipo de Relatório */}
        <div className="space-y-3">
          <label className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
            Tipo de relatório
          </label>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {REPORT_TYPES.map((item) => {
              const isSelected = reportType === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectReportType(item.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                    isSelected
                      ? 'bg-[#00843D] border-emerald-400 text-white shadow-lg'
                      : 'bg-white dark:bg-black/25 border-gray-200 dark:border-white/10 text-gray-700 dark:text-white/80 hover:bg-[#00843D]/10 dark:hover:bg-white/10'
                  }`}
                >
                  <item.icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isSelected ? 'text-[#C7E995]' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <span className="font-semibold text-xs block truncate">{item.label}</span>
                    <span className={`text-[10px] block truncate ${isSelected ? 'text-emerald-100' : 'opacity-70'}`}>
                      {item.description}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 1: Escopo do Financeiro (somente para Financeiro) */}
        {reportType === 'financeiro' && (
          <div className="space-y-3 pt-2 border-t border-gray-200 dark:border-white/10">
            <label className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
              1. Seleção do Escopo Financeiro (Obrigatório)
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    <Square className="w-5 h-5 text-gray-400 dark:text-white/30" />
                  )}
                </div>
                <div>
                  <span className="font-semibold text-sm block">Despesas (Saídas)</span>
                  <span className="text-[11px] opacity-75">Apenas pagamentos, compras e custos</span>
                </div>
              </button>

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
                    <Square className="w-5 h-5 text-gray-400 dark:text-white/30" />
                  )}
                </div>
                <div>
                  <span className="font-semibold text-sm block">Receitas (Entradas)</span>
                  <span className="text-[11px] opacity-75">Apenas recebimentos e vendas</span>
                </div>
              </button>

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
                    <CheckSquare className="w-5 h-5 text-emerald-600 dark:text-emerald-300" />
                  ) : (
                    <Square className="w-5 h-5 text-gray-400 dark:text-white/30" />
                  )}
                </div>
                <div>
                  <span className="font-semibold text-sm block text-emerald-800 dark:text-emerald-300">
                    Balanço Completo (Livro Caixa)
                  </span>
                  <span className="text-[11px] opacity-80">Entradas + Saídas + Saldo Acumulado</span>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Section 2: Filtros e Nome da Fazenda */}
        <div className="space-y-3 pt-2 border-t border-gray-200 dark:border-white/10">
          <label className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
            {reportType === 'financeiro' ? '2. Período e Identificação Contábil' : 'Filtros e Identificação'}
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Nome da Fazenda / Produtor
              </label>
              <input
                type="text"
                value={farmName}
                onChange={(e) => {
                  hasEditedFarmNameRef.current = true;
                  setFarmName(e.target.value);
                }}
                className="w-full bg-white dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                placeholder="Ex: Fazenda VerdeVale"
              />
            </div>

            {(reportType === 'financeiro' || reportType === 'rebanho' || reportType === 'tarefas') && (
              <>
                <div>
                  <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                    {reportType === 'rebanho' ? 'Baixas a partir de' : 'Data Inicial'}
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-white dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                    {reportType === 'rebanho' ? 'Baixas até' : 'Data Final'}
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full bg-white dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </>
            )}

            {reportType === 'financeiro' && (
              <div>
                <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                  Categoria (Centro de Custo)
                </label>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full bg-white dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c} className="bg-white dark:bg-slate-900">
                      {c === 'todas' ? 'Todas as Categorias' : c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {reportType === 'rebanho' && (
              <div>
                <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                  Recorte do Rebanho
                </label>
                <select
                  value={herdFilter}
                  onChange={(e) => setHerdFilter(e.target.value as any)}
                  className="w-full bg-white dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="todos" className="bg-white dark:bg-slate-900">Todos os animais</option>
                  <option value="ativos" className="bg-white dark:bg-slate-900">Apenas ativos</option>
                  <option value="tratamento" className="bg-white dark:bg-slate-900">Em tratamento</option>
                  <option value="baixas" className="bg-white dark:bg-slate-900">Baixas (Vendido / Morto / Arquivado)</option>
                </select>
              </div>
            )}

            {reportType === 'estoque' && (
              <div>
                <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                  Situação do Estoque
                </label>
                <select
                  value={inventoryStatusFilter}
                  onChange={(e) => setInventoryStatusFilter(e.target.value as any)}
                  className="w-full bg-white dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="todos" className="bg-white dark:bg-slate-900">Todas as situações</option>
                  <option value="OK" className="bg-white dark:bg-slate-900">OK</option>
                  <option value="Crítico" className="bg-white dark:bg-slate-900">Crítico</option>
                  <option value="Zerado" className="bg-white dark:bg-slate-900">Zerado</option>
                </select>
              </div>
            )}

            {reportType === 'tarefas' && (
              <div>
                <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                  Categoria / Responsável
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={taskCategoryFilter}
                    onChange={(e) => setTaskCategoryFilter(e.target.value)}
                    className="w-full bg-white dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-2.5 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                  >
                    {TASK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat} className="bg-white dark:bg-slate-900">
                        {cat === 'todas' ? 'Categorias' : cat}
                      </option>
                    ))}
                  </select>
                  <select
                    value={taskAssigneeFilter}
                    onChange={(e) => setTaskAssigneeFilter(e.target.value)}
                    className="w-full bg-white dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-2.5 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                  >
                    {taskAssignees.map((person) => (
                      <option key={person} value={person} className="bg-white dark:bg-slate-900">
                        {person === 'todos' ? 'Responsáveis' : person}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {reportType === 'lavouras' && (
              <div>
                <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                  Fase da Lavoura
                </label>
                <select
                  value={cropStageFilter}
                  onChange={(e) => setCropStageFilter(e.target.value)}
                  className="w-full bg-white dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                >
                  {cropStages.map((stage) => (
                    <option key={stage} value={stage} className="bg-white dark:bg-slate-900">
                      {stage === 'todas' ? 'Todas as fases' : stage}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {(loadError || exportNotice) && (
          <div className="bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 px-4 py-3 rounded-2xl text-xs font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
            <span>{loadError || exportNotice}</span>
          </div>
        )}

        {/* Section 3: Resumo & Exportação */}
        <div className="pt-4 border-t border-gray-200 dark:border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          {reportType === 'financeiro' ? (
            <div className="text-xs text-gray-600 dark:text-white/70 flex items-center gap-3 flex-wrap">
              <span className="font-semibold text-gray-800 dark:text-white bg-gray-100 dark:bg-white/10 px-3 py-1 rounded-lg border border-gray-200 dark:border-white/10">
                {totals.count} registro(s) selecionado(s)
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 font-mono">
                Entradas: R$ {totals.income.toFixed(2)}
              </span>
              <span className="text-red-600 dark:text-red-400 font-mono">
                Saídas: R$ {totals.expense.toFixed(2)}
              </span>
            </div>
          ) : (
            <div className="text-xs flex items-center gap-2 flex-wrap">
              {(operationalPreview?.badges || []).map((badge) => (
                <span
                  key={badge.label}
                  className={`font-semibold px-3 py-1 rounded-lg border ${
                    badge.tone === 'danger'
                      ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30'
                      : badge.tone === 'warning'
                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                      : badge.tone === 'success'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-white border-gray-200 dark:border-white/10'
                  }`}
                >
                  {badge.label}
                </span>
              ))}
            </div>
          )}

          {/* Export Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={isCurrentLoading}
              className="w-full sm:w-auto bg-emerald-950/90 hover:bg-emerald-900 text-emerald-200 border border-emerald-500/40 px-5 py-3 sm:py-2.5 rounded-xl font-semibold text-xs transition flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>Exportar CSV / Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              disabled={isCurrentLoading}
              className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/30 px-6 py-3 sm:py-2.5 rounded-xl font-semibold text-xs transition flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
            >
              <FileText className="w-4 h-4" />
              <span>{reportType === 'financeiro' ? 'Exportar PDF Contábil' : 'Exportar PDF'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Preview Table */}
      <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl rounded-3xl p-6 border border-gray-200 dark:border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 dark:border-white/10 pb-3">
          <h4 className="font-semibold text-gray-800 dark:text-white text-sm flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
            {reportType === 'financeiro'
              ? 'Pré-visualização do Relatório / Livro Caixa'
              : `Pré-visualização — ${REPORT_TYPES.find((r) => r.id === reportType)?.label}`}
          </h4>

          {reportType === 'financeiro' && (
            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-mono font-semibold bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/50 self-start sm:self-auto">
              Saldo Final: R$ {totals.net.toFixed(2)}
            </span>
          )}
        </div>

        {isCurrentLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-gray-500 dark:text-white/60">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
            <span>Carregando dados do relatório...</span>
          </div>
        ) : reportType === 'financeiro' ? (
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
                <tbody className="divide-y divide-gray-200 dark:divide-white/10">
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
                          <td className="py-2.5 px-4 font-mono text-gray-700 dark:text-white/80">
                            {inv.paymentDate || inv.issueDate || inv.date}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-gray-800 dark:text-white/90">
                            {inv.documentNumber || 'N/A'}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-gray-800 dark:text-white">
                            {inv.partyName || inv.description}
                          </td>
                          <td className="py-2.5 px-4 text-gray-600 dark:text-white/70">{inv.category}</td>
                          <td className="py-2.5 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                            {isInc ? `+R$ ${val.toFixed(2)}` : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-red-600 dark:text-red-400 font-semibold">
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
              <p className="p-3 text-center text-xs text-gray-500 dark:text-white/50 italic bg-gray-100 dark:bg-black/30 border-t border-gray-200 dark:border-white/5">
                Exibindo os primeiros 15 registros da pré-visualização. O PDF/CSV exportado conterá todos os {filteredData.length} registros.
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-gray-200 dark:border-white/10 bg-gray-100 dark:bg-black/20 overflow-hidden">
            {/* Desktop Table (Operational) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-white/10 text-[11px] text-gray-500 dark:text-white/50 uppercase tracking-wider bg-gray-50 dark:bg-white/5">
                    {(operationalPreview?.colunas || []).map((col) => (
                      <th key={col} className="py-3 px-4 font-semibold">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-white/10">
                  {!operationalPreview || operationalPreview.linhas.length === 0 ? (
                    <tr>
                      <td
                        colSpan={operationalPreview?.colunas.length || 5}
                        className="py-8 text-center text-gray-400 dark:text-white/40 italic"
                      >
                        Nenhum registro encontrado para os critérios selecionados.
                      </td>
                    </tr>
                  ) : (
                    operationalPreview.linhas.slice(0, 15).map((row, idx) => {
                      const tone = operationalPreview.highlights[idx] || 'neutral';
                      const rowBg =
                        tone === 'danger'
                          ? 'bg-red-500/5 hover:bg-red-500/10'
                          : tone === 'warning'
                          ? 'bg-amber-500/5 hover:bg-amber-500/10'
                          : 'hover:bg-[#00843D]/10 dark:hover:bg-[#00843D]/20 dark:bg-white/5';
                      return (
                        <tr key={idx} className={`${rowBg} transition`}>
                          {row.map((cell, cellIdx) => {
                            const isLast = cellIdx === row.length - 1;
                            return (
                              <td
                                key={cellIdx}
                                className={`py-2.5 px-4 ${
                                  cellIdx === 0
                                    ? 'font-semibold text-gray-800 dark:text-white'
                                    : 'text-gray-700 dark:text-white/80'
                                }`}
                              >
                                {isLast && tone !== 'neutral' ? (
                                  <span
                                    className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                      tone === 'danger'
                                        ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30'
                                        : tone === 'warning'
                                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                    }`}
                                  >
                                    {cell}
                                  </span>
                                ) : (
                                  cell
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards (Operational) */}
            <div className="md:hidden flex flex-col divide-y divide-gray-200 dark:divide-white/10">
              {!operationalPreview || operationalPreview.linhas.length === 0 ? (
                <div className="py-8 px-4 text-center text-gray-400 dark:text-white/40 italic text-xs">
                  Nenhum registro encontrado para os critérios selecionados.
                </div>
              ) : (
                operationalPreview.linhas.slice(0, 15).map((row, idx) => {
                  const tone = operationalPreview.highlights[idx] || 'neutral';
                  return (
                    <div key={idx} className="p-4 flex flex-col gap-1.5 bg-gray-50 dark:bg-white/5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-gray-800 dark:text-white text-sm">
                          {row[0]}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                            tone === 'danger'
                              ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30'
                              : tone === 'warning'
                              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                              : tone === 'success'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : 'bg-gray-200 dark:bg-white/10 text-gray-700 dark:text-white/80 border-gray-300 dark:border-white/10'
                          }`}
                        >
                          {row[row.length - 1]}
                        </span>
                      </div>
                      {operationalPreview.colunas.slice(1, -1).map((colLabel, i) => (
                        <div key={colLabel} className="flex justify-between gap-2 text-gray-600 dark:text-white/70">
                          <span className="text-gray-400 dark:text-white/45">{colLabel}:</span>
                          <span className="text-right font-medium">{row[i + 1]}</span>
                        </div>
                      ))}
                    </div>
                  );
                })
              )}
            </div>

            {operationalPreview && operationalPreview.linhas.length > 15 && (
              <p className="p-3 text-center text-xs text-gray-500 dark:text-white/50 italic bg-gray-100 dark:bg-black/30 border-t border-gray-200 dark:border-white/5">
                Exibindo os primeiros 15 registros da pré-visualização. O PDF/CSV exportado conterá todos os {operationalPreview.linhas.length} registros.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
