import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { 
  Tractor, 
  Sprout, 
  PiggyBank, 
  MapPin, 
  PawPrint,
  CheckSquare,
  Sun,
  Moon,
  Cloud,
  Layers,
  Archive,
  FileText,
  Users,
  Settings as SettingsIcon,
  Menu,
  X,
  BookOpen,
  TrendingUp,
  TrendingDown,
  Award,
  ChevronLeft,
  ChevronRight,
  Search,
  Plus,
  Wrench,
  BarChart3,
  Calculator,
  FileCheck,
  Sparkles,
  Stethoscope,
  Baby,
  ShieldAlert,
  AlertCircle,
  Tag,
  Package,
  Gauge,
  Leaf,
  Network,
  FileSpreadsheet,
  RefreshCw
} from 'lucide-react';
import { ModuleType, Invoice } from './types';
import { collection, doc, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './lib/firebase';
import { slideFill } from './lib/slideFill';
import { useFirestoreCollection } from './lib/useFirestoreCollection';
import { migrateLocalKey } from './lib/migrateLocal';

// Components
import Overview from './components/Overview';
import Animals from './components/Animals';
import Sales from './components/Sales';
import Machinery from './components/Machinery';
import Finance from './components/Finance';
import Logistics from './components/Logistics';
import Notes from './components/Notes';
import Units from './components/Units';
import Crops from './components/Crops';
import Tasks from './components/Tasks';
import Weather from './components/Weather';
import Inventory from './components/Inventory';
import Team from './components/Team';
import Settings from './components/Settings';
import ReportsCenter from './components/ReportsCenter';
import { AgriLogoSymbol } from './components/AgriLogoSymbol';

interface ModuleSubsection {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface ModuleAction {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  signal: string;
  targetModule?: ModuleType;
}

interface ModuleDef {
  id: ModuleType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  subsections: ModuleSubsection[];
  actions: ModuleAction[];
}

const BASE_MODULES: Array<{
  id: ModuleType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Início', icon: Sun },
  { id: 'units', label: 'Unidades Rurais', icon: Layers },
  { id: 'crops', label: 'Lavouras & Safras', icon: Sprout },
  { id: 'animals', label: 'Animais', icon: PawPrint },
  { id: 'tasks', label: 'Tarefas', icon: CheckSquare },
  { id: 'weather', label: 'Clima', icon: Cloud },
  { id: 'machinery', label: 'Máquinas', icon: Tractor },
  { id: 'inventory', label: 'Estoque', icon: Archive },
  { id: 'finance', label: 'Financeiro', icon: PiggyBank },
  { id: 'sales', label: 'Vendas & Clientes', icon: TrendingUp },
  { id: 'reports', label: 'Relatórios', icon: FileText },
  { id: 'team', label: 'Equipe', icon: Users },
  { id: 'logistics', label: 'Logística', icon: MapPin },
  { id: 'notes', label: 'Anotações', icon: BookOpen },
  { id: 'settings', label: 'Configurações', icon: SettingsIcon },
];

const normalizeSearchText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleType>('overview');
  const [activeSub, setActiveSub] = useState<string | null>(null);
  const [actionSignal, setActionSignal] = useState<{ action: string; seq: number } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [farmName, setFarmName] = useState(() => {
    return localStorage.getItem('agro_farm_name') || 'Fazenda VerdeVale';
  });

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('verdevane-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('verdevane-theme', theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const [manualDesktopExpanded, setManualDesktopExpanded] = useState<boolean | null>(() => {
    try {
      const savedExpanded = localStorage.getItem('agro_sidebar_expanded');
      if (savedExpanded !== null) {
        return savedExpanded === 'true';
      }
      const legacyCollapsed = localStorage.getItem('agro_sidebar_collapsed');
      if (legacyCollapsed !== null) {
        return legacyCollapsed !== 'true';
      }
      return null;
    } catch {
      return null;
    }
  });

  const [tabletPanelOpen, setTabletPanelOpen] = useState(false);

  const [isBelowLg, setIsBelowLg] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-width: 1023px)').matches;
  });

  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mqLg = window.matchMedia('(max-width: 1023px)');
    const mqMd = window.matchMedia('(max-width: 767px)');
    setIsBelowLg(mqLg.matches);
    setIsMobile(mqMd.matches);

    const onChangeLg = (e: MediaQueryListEvent) => {
      setIsBelowLg(e.matches);
      if (e.matches) {
        setTabletPanelOpen(false);
      }
    };
    const onChangeMd = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
      if (!e.matches) {
        setMobileMenuOpen(false);
      }
    };

    if (typeof mqLg.addEventListener === 'function') {
      mqLg.addEventListener('change', onChangeLg);
      mqMd.addEventListener('change', onChangeMd);
      return () => {
        mqLg.removeEventListener('change', onChangeLg);
        mqMd.removeEventListener('change', onChangeMd);
      };
    }
    mqLg.addListener(onChangeLg);
    mqMd.addListener(onChangeMd);
    return () => {
      mqLg.removeListener(onChangeLg);
      mqMd.removeListener(onChangeMd);
    };
  }, []);

  const [moduleSearch, setModuleSearch] = useState('');

  useEffect(() => {
    migrateLocalKey('agro_tasks', 'tasks');
    migrateLocalKey('agro_inventory', 'inventory');
    migrateLocalKey('agro_team', 'team');
    migrateLocalKey('agro_units', 'units');
  }, []);

  const { items: taskItems } = useFirestoreCollection<{
    id: string;
    completed?: boolean;
    priority?: string;
    category?: string;
  }>('tasks');
  const { items: inventoryItems } = useFirestoreCollection<{
    id: string;
    category?: string;
  }>('inventory');

  const effectiveExpanded = isMobile
    ? mobileMenuOpen
    : isBelowLg
      ? tabletPanelOpen
      : manualDesktopExpanded ?? true;

  const [railTooltip, setRailTooltip] = useState<{
    label: string;
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (manualDesktopExpanded !== null) {
      try {
        localStorage.setItem('agro_sidebar_expanded', String(manualDesktopExpanded));
      } catch {
        // Ignore storage write errors
      }
    }
  }, [manualDesktopExpanded]);

  const appRootRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const transitionOverlayRef = useRef<HTMLDivElement | null>(null);
  const transitionTokenRef = useRef(0);

  // Dark rail refs
  const railNavRef = useRef<HTMLElement | null>(null);
  const railScrollRef = useRef<HTMLDivElement | null>(null);
  const railListRef = useRef<HTMLDivElement | null>(null);
  const railIndicatorRef = useRef<HTMLDivElement | null>(null);
  const railItemRefs = useRef<Partial<Record<ModuleType, HTMLButtonElement | null>>>({});

  // Light contextual panel refs
  const panelScrollRef = useRef<HTMLDivElement | null>(null);
  const panelListRef = useRef<HTMLDivElement | null>(null);
  const panelIndicatorRef = useRef<HTMLDivElement | null>(null);
  const panelItemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const prevRailModuleRef = useRef<ModuleType>(activeModule);
  const prevSubContextRef = useRef<{ module: ModuleType; sub: string | null }>({
    module: activeModule,
    sub: activeSub,
  });
  const activeModuleRef = useRef<ModuleType>(activeModule);
  const activeSubRef = useRef<string | null>(activeSub);
  const hasRailInitializedRef = useRef(false);

  activeModuleRef.current = activeModule;
  activeSubRef.current = activeSub;

  const [invoices, setInvoices] = useState<Invoice[]>([]);

  useEffect(() => {
    if (activeModule !== 'reports') return;

    const qInvoices = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(100));
    const unsubscribe = onSnapshot(
      qInvoices,
      (snapshot) => {
        const docs = snapshot.docs.map((doc) => {
          const data = doc.data();
          const todayStr = new Date().toISOString().split('T')[0];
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
            createdAt: data.createdAt || Date.now(),
          } as Invoice;
        });
        setInvoices(docs);
      },
      () => {
        console.warn('Silent fallback for reports database fetch');
      }
    );

    return () => unsubscribe();
  }, [activeModule]);

  // Build real module definitions with existing subsections, actions, and real Firestore badges
  const modules: ModuleDef[] = useMemo(() => {
    const pendingTasks = taskItems.filter((t) => !t.completed);
    const taskBadge = (filterFn: (t: { completed?: boolean; priority?: string; category?: string }) => boolean) => {
      const count = pendingTasks.filter(filterFn).length;
      return count > 0 ? count : undefined;
    };

    const invBadge = (cat?: string) => {
      if (inventoryItems.length === 0) return undefined;
      const count = cat
        ? inventoryItems.filter((i) => i.category === cat).length
        : inventoryItems.length;
      return count > 0 ? count : undefined;
    };

    const incomeCount = invoices.filter(
      (i) => i.movementType === 'Entrada' || i.type === 'Receita'
    ).length;
    const expenseCount = invoices.filter(
      (i) => i.movementType === 'Saída' || i.type === 'Despesa'
    ).length;

    return [
      {
        id: 'overview',
        label: 'Início',
        icon: Sun,
        subsections: [],
        actions: [
          {
            id: 'go-new-task',
            label: 'Nova Tarefa',
            icon: Plus,
            signal: 'new-task',
            targetModule: 'tasks',
          },
        ],
      },
      {
        id: 'units',
        label: 'Unidades Rurais',
        icon: Layers,
        subsections: [],
        actions: [{ id: 'new-unit', label: 'Nova Unidade', icon: Plus, signal: 'new-unit' }],
      },
      {
        id: 'crops',
        label: 'Lavouras & Safras',
        icon: Sprout,
        subsections: [],
        actions: [{ id: 'new-crop', label: 'Novo Ciclo', icon: Plus, signal: 'new-crop' }],
      },
      {
        id: 'animals',
        label: 'Animais',
        icon: PawPrint,
        subsections: [
          { id: 'overview', label: 'Visão Geral', icon: PawPrint },
          { id: 'animal-form', label: 'Cadastrar Animal', icon: Baby },
          { id: 'health-form', label: 'Registrar Saúde', icon: Stethoscope },
          { id: 'alert-form', label: 'Novo Alerta', icon: ShieldAlert },
        ],
        actions: [],
      },
      {
        id: 'tasks',
        label: 'Tarefas',
        icon: CheckSquare,
        subsections: [
          { id: 'all', label: 'Todas as Tarefas', icon: CheckSquare, badge: taskBadge(() => true) },
          { id: 'urgent', label: 'Prioridade Urgente', icon: AlertCircle, badge: taskBadge((t) => t.priority === 'URGENTE') },
          { id: 'cat:Lavoura', label: 'Lavoura', icon: Sprout, badge: taskBadge((t) => t.category === 'Lavoura') },
          { id: 'cat:Pecuária', label: 'Pecuária', icon: PawPrint, badge: taskBadge((t) => t.category === 'Pecuária') },
          { id: 'cat:Maquinário', label: 'Maquinário', icon: Tractor, badge: taskBadge((t) => t.category === 'Maquinário') },
          { id: 'cat:Financeiro', label: 'Financeiro', icon: PiggyBank, badge: taskBadge((t) => t.category === 'Financeiro') },
          { id: 'cat:Geral', label: 'Geral', icon: Tag, badge: taskBadge((t) => t.category === 'Geral') },
        ],
        actions: [{ id: 'new-task', label: 'Nova Tarefa', icon: Plus, signal: 'new-task' }],
      },
      {
        id: 'weather',
        label: 'Clima',
        icon: Cloud,
        subsections: [],
        actions: [],
      },
      {
        id: 'machinery',
        label: 'Máquinas',
        icon: Tractor,
        subsections: [
          { id: 'frota', label: 'Tratores & Frota', icon: Tractor },
          { id: 'ferramentas', label: 'Ferramentas & Compras', icon: Wrench },
        ],
        actions: [
          { id: 'new-machine', label: 'Nova Máquina', icon: Plus, signal: 'new-machine' },
          { id: 'new-purchase', label: 'Novo Produto', icon: Plus, signal: 'new-purchase' },
        ],
      },
      {
        id: 'inventory',
        label: 'Estoque',
        icon: Archive,
        subsections: [
          { id: 'todos', label: 'Todas Categorias', icon: Archive, badge: invBadge() },
          { id: 'Fertilizantes', label: 'Fertilizantes', icon: Sprout, badge: invBadge('Fertilizantes') },
          { id: 'Sementes', label: 'Sementes', icon: Leaf, badge: invBadge('Sementes') },
          { id: 'Defensivos', label: 'Defensivos', icon: ShieldAlert, badge: invBadge('Defensivos') },
          { id: 'Ração/Nutrição', label: 'Ração / Nutrição', icon: Package, badge: invBadge('Ração/Nutrição') },
          { id: 'Combustível', label: 'Combustível', icon: Gauge, badge: invBadge('Combustível') },
          { id: 'Outros', label: 'Outros', icon: Layers, badge: invBadge('Outros') },
        ],
        actions: [{ id: 'new-item', label: 'Cadastrar Item', icon: Plus, signal: 'new-item' }],
      },
      {
        id: 'finance',
        label: 'Financeiro',
        icon: PiggyBank,
        subsections: [
          { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
          { id: 'invoices', label: 'Notas Fiscais', icon: FileText },
          { id: 'daily', label: 'Diárias Rurais', icon: Users },
          { id: 'cash', label: 'Fechamento de Caixa', icon: Calculator },
          { id: 'reports', label: 'Central de Relatórios', icon: FileCheck },
        ],
        actions: [
          { id: 'scan-invoice', label: 'Escaneamento Rápido', icon: Sparkles, signal: 'scan-invoice' },
          { id: 'new-invoice', label: 'Nova Nota Manual', icon: Plus, signal: 'new-invoice' },
          { id: 'close-cash', label: 'Fechar Caixa Hoje', icon: Calculator, signal: 'close-cash' },
        ],
      },
      {
        id: 'sales',
        label: 'Vendas & Clientes',
        icon: TrendingUp,
        subsections: [],
        actions: [{ id: 'new-buyer', label: 'Adicionar Comprador', icon: Plus, signal: 'new-buyer' }],
      },
      {
        id: 'reports',
        label: 'Relatórios',
        icon: FileText,
        subsections: [
          {
            id: 'full',
            label: 'Balanço Completo',
            icon: FileCheck,
            badge: invoices.length > 0 ? invoices.length : undefined,
          },
          {
            id: 'income',
            label: 'Apenas Receitas',
            icon: TrendingUp,
            badge: incomeCount > 0 ? incomeCount : undefined,
          },
          {
            id: 'expenses',
            label: 'Apenas Despesas',
            icon: TrendingDown,
            badge: expenseCount > 0 ? expenseCount : undefined,
          },
        ],
        actions: [
          { id: 'export-pdf', label: 'Exportar PDF Contábil', icon: FileText, signal: 'export-pdf' },
          { id: 'export-csv', label: 'Exportar CSV / Excel', icon: FileSpreadsheet, signal: 'export-csv' },
        ],
      },
      {
        id: 'team',
        label: 'Equipe',
        icon: Users,
        subsections: [],
        actions: [{ id: 'new-member', label: 'Adicionar Integrante', icon: Plus, signal: 'new-member' }],
      },
      {
        id: 'logistics',
        label: 'Logística',
        icon: MapPin,
        subsections: [],
        actions: [{ id: 'new-trip', label: 'Nova Viagem', icon: Plus, signal: 'new-trip' }],
      },
      {
        id: 'notes',
        label: 'Anotações',
        icon: BookOpen,
        subsections: [
          { id: 'list', label: 'Minhas Notas', icon: FileText },
          { id: 'graph', label: 'Mapa de Ligações', icon: Network },
          { id: 'cat:geral', label: 'Categoria: Geral', icon: Tag },
          { id: 'cat:animals', label: 'Categoria: Animais', icon: PawPrint },
          { id: 'cat:sales', label: 'Categoria: Vendas & Safra', icon: TrendingUp },
          { id: 'cat:machinery', label: 'Categoria: Máquinas', icon: Tractor },
          { id: 'cat:finance', label: 'Categoria: Financeiro', icon: PiggyBank },
          { id: 'cat:logistics', label: 'Categoria: Logística', icon: MapPin },
        ],
        actions: [{ id: 'new-note', label: 'Nova Nota', icon: Plus, signal: 'new-note' }],
      },
      {
        id: 'settings',
        label: 'Configurações',
        icon: SettingsIcon,
        subsections: [],
        actions: [{ id: 'reset-cache', label: 'Limpar Cache Local', icon: RefreshCw, signal: 'reset-cache' }],
      },
    ];
  }, [taskItems, inventoryItems, invoices]);

  const currentModule = modules.find((m) => m.id === activeModule) ?? modules[0];
  const normalizedQuery = normalizeSearchText(moduleSearch);
  const matchingModules = useMemo(() => {
    if (!normalizedQuery) return [];
    return modules.filter((m) => normalizeSearchText(m.label).includes(normalizedQuery));
  }, [modules, normalizedQuery]);

  const showRailTooltip = (label: string, target: HTMLElement) => {
    if (isMobile) return;
    const rect = target.getBoundingClientRect();
    const railRect = railNavRef.current?.getBoundingClientRect();
    setRailTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: (railRect ? railRect.right : rect.right) + 12,
    });
  };

  const hideRailTooltip = () => {
    setRailTooltip(null);
  };

  const resetTransitionOverlay = () => {
    const overlay = transitionOverlayRef.current;
    if (!overlay) return;
    if (typeof overlay.getAnimations === 'function') {
      for (const anim of overlay.getAnimations()) {
        anim.cancel();
      }
    }
    overlay.style.opacity = '0';
    overlay.style.clipPath = '';
    overlay.style.visibility = 'hidden';
  };

  const triggerModuleTransition = (originEl: HTMLElement | null) => {
    const overlay = transitionOverlayRef.current;
    const targetEl = mainRef.current;
    const containerEl = appRootRef.current;

    const token = ++transitionTokenRef.current;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || !overlay || !originEl || !targetEl || !containerEl) {
      resetTransitionOverlay();
      return;
    }

    if (typeof overlay.getAnimations === 'function') {
      for (const anim of overlay.getAnimations()) {
        anim.cancel();
      }
    }

    overlay.style.visibility = 'visible';
    overlay.style.opacity = '1';

    const animation = slideFill(overlay, originEl, targetEl, containerEl);
    if (!animation) {
      resetTransitionOverlay();
      return;
    }

    animation.addEventListener('finish', () => {
      if (transitionTokenRef.current !== token) return;

      if (typeof overlay.animate !== 'function') {
        resetTransitionOverlay();
        return;
      }

      const fadeOut = overlay.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        {
          duration: 200,
          easing: 'ease-out',
          fill: 'forwards',
        }
      );

      fadeOut.addEventListener('finish', () => {
        if (transitionTokenRef.current !== token) return;
        resetTransitionOverlay();
      });
    });
  };

  const handleToggleSidebar = () => {
    hideRailTooltip();
    if (isMobile) {
      setMobileMenuOpen((prev) => !prev);
      return;
    }
    if (isBelowLg) {
      setTabletPanelOpen((prev) => !prev);
      return;
    }
    setManualDesktopExpanded(!(manualDesktopExpanded ?? true));
  };

  const selectModule = (
    moduleId: ModuleType,
    clickedEl: HTMLElement | null,
    options?: { clearSearch?: boolean; fromRail?: boolean; initialSub?: string | null }
  ) => {
    hideRailTooltip();
    const targetDef = modules.find((m) => m.id === moduleId);
    const defaultSub =
      options?.initialSub !== undefined
        ? options.initialSub
        : targetDef?.subsections[0]?.id ?? null;

    if (moduleId !== activeModule) {
      triggerModuleTransition(clickedEl);
      setActionSignal(null);
      setActiveModule(moduleId);
      setActiveSub(defaultSub);
      if (isBelowLg && !isMobile) {
        setTabletPanelOpen(true);
      }
    } else if (options?.fromRail && isBelowLg && !isMobile) {
      setTabletPanelOpen((prev) => !prev);
    }

    if (options?.clearSearch) {
      setModuleSearch('');
    }
  };

  const selectSubsection = (subId: string) => {
    setActionSignal(null);
    setActiveSub(subId);
    if (isBelowLg && !isMobile) {
      setTabletPanelOpen(false);
    }
    if (isMobile) {
      setMobileMenuOpen(false);
    }
  };

  const triggerModuleAction = (action: ModuleAction, clickedEl: HTMLElement | null) => {
    if (action.targetModule && action.targetModule !== activeModule) {
      const targetDef = modules.find((m) => m.id === action.targetModule);
      triggerModuleTransition(clickedEl);
      setActiveModule(action.targetModule);
      setActiveSub(targetDef?.subsections[0]?.id ?? null);
    } else if (action.signal === 'scan-invoice' || action.signal === 'new-invoice') {
      setActiveSub('invoices');
    } else if (action.signal === 'close-cash') {
      setActiveSub('cash');
    } else if (action.signal === 'new-machine') {
      setActiveSub('frota');
    } else if (action.signal === 'new-purchase') {
      setActiveSub('ferramentas');
    }

    setActionSignal((prev) => ({
      action: action.signal,
      seq: (prev?.seq ?? 0) + 1,
    }));

    if (isBelowLg && !isMobile) {
      setTabletPanelOpen(false);
    }
    if (isMobile) {
      setMobileMenuOpen(false);
    }
  };

  // Sync dark rail active slideFill indicator
  useLayoutEffect(() => {
    const overlay = railIndicatorRef.current;
    const container = railListRef.current;
    const targetEl = railItemRefs.current[activeModule] ?? null;

    if (!overlay || !container || !targetEl) return;

    if (!hasRailInitializedRef.current) {
      hasRailInitializedRef.current = true;
      prevRailModuleRef.current = activeModule;
      slideFill(overlay, targetEl, targetEl, container, { immediate: true });
      return;
    }

    const prevModule = prevRailModuleRef.current;
    if (prevModule !== activeModule) {
      const originEl = railItemRefs.current[prevModule] ?? targetEl;
      slideFill(overlay, originEl, targetEl, container);
      prevRailModuleRef.current = activeModule;
      if (typeof targetEl.scrollIntoView === 'function') {
        targetEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, [activeModule]);

  // Sync contextual panel subsection slideFill indicator
  useLayoutEffect(() => {
    const overlay = panelIndicatorRef.current;
    const container = panelListRef.current;
    const targetEl = activeSub ? panelItemRefs.current[activeSub] ?? null : null;

    if (!overlay || !container) return;

    if (normalizedQuery.length > 0 || !activeSub || !targetEl) {
      if (typeof overlay.getAnimations === 'function') {
        for (const anim of overlay.getAnimations()) {
          anim.cancel();
        }
      }
      overlay.style.opacity = '0';
      prevSubContextRef.current = { module: activeModule, sub: activeSub };
      return;
    }

    overlay.style.opacity = '1';

    const prev = prevSubContextRef.current;
    if (prev.module === activeModule && prev.sub && prev.sub !== activeSub) {
      const originEl = panelItemRefs.current[prev.sub] ?? null;
      const originRect = originEl?.getBoundingClientRect();
      if (originEl && originRect && originRect.width > 0 && originRect.height > 0) {
        slideFill(overlay, originEl, targetEl, container);
      } else {
        slideFill(overlay, targetEl, targetEl, container, { immediate: true });
      }
    } else {
      slideFill(overlay, targetEl, targetEl, container, { immediate: true });
    }

    prevSubContextRef.current = { module: activeModule, sub: activeSub };
  }, [activeModule, activeSub, effectiveExpanded, normalizedQuery]);

  // Keep indicators aligned on resize and scroll
  useEffect(() => {
    const repositionRail = () => {
      const overlay = railIndicatorRef.current;
      const container = railListRef.current;
      const activeEl = railItemRefs.current[activeModuleRef.current] ?? null;
      if (!overlay || !container || !activeEl) return;
      slideFill(overlay, activeEl, activeEl, container, { immediate: true });
    };

    const repositionPanel = () => {
      const overlay = panelIndicatorRef.current;
      const container = panelListRef.current;
      const subId = activeSubRef.current;
      const activeEl = subId ? panelItemRefs.current[subId] ?? null : null;
      if (!overlay || !container || !activeEl) return;
      const rect = activeEl.getBoundingClientRect();
      if (rect.height <= 0 || rect.width <= 0) return;
      slideFill(overlay, activeEl, activeEl, container, { immediate: true });
    };

    const handleViewportChange = () => {
      repositionRail();
      repositionPanel();
      setRailTooltip(null);
    };

    window.addEventListener('resize', handleViewportChange);
    const railScrollEl = railScrollRef.current;
    const panelScrollEl = panelScrollRef.current;
    railScrollEl?.addEventListener('scroll', repositionRail, { passive: true });
    panelScrollEl?.addEventListener('scroll', repositionPanel, { passive: true });

    let railObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && railListRef.current) {
      railObserver = new ResizeObserver(repositionRail);
      railObserver.observe(railListRef.current);
    }

    let panelObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && panelListRef.current) {
      panelObserver = new ResizeObserver(repositionPanel);
      panelObserver.observe(panelListRef.current);
    }

    return () => {
      window.removeEventListener('resize', handleViewportChange);
      railScrollEl?.removeEventListener('scroll', repositionRail);
      panelScrollEl?.removeEventListener('scroll', repositionPanel);
      railObserver?.disconnect();
      panelObserver?.disconnect();
      resetTransitionOverlay();
    };
  }, []);

  // Sync settings changes from Firestore and local fast-cache event
  useEffect(() => {
    const handleSettingsChange = () => {
      setFarmName(localStorage.getItem('agro_farm_name') || 'Fazenda VerdeVale');
    };
    window.addEventListener('agro_settings_changed', handleSettingsChange);

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'farm'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (typeof data.farmName === 'string' && data.farmName.trim()) {
            setFarmName(data.farmName);
            localStorage.setItem('agro_farm_name', data.farmName);
          }
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/farm');
      }
    );

    return () => {
      window.removeEventListener('agro_settings_changed', handleSettingsChange);
      unsubSettings();
    };
  }, []);

  // When Overview navigates directly via setActiveModule (e.g., "+ Nova Tarefa")
  const handleExternalSetActiveModule = (nextModule: ModuleType) => {
    const targetDef = modules.find((m) => m.id === nextModule);
    setActionSignal(null);
    setActiveModule(nextModule);
    setActiveSub(targetDef?.subsections[0]?.id ?? null);
  };

  return (
    <div
      ref={appRootRef}
      className="min-h-screen font-sans flex flex-col md:flex-row relative overflow-hidden transition-colors duration-200 motion-reduce:transition-none bg-[#f7f5ee] dark:bg-[#183028] text-[#14231a] dark:text-[#FEF3DF]"
    >
      {/* Module Transition Overlay */}
      <div
        ref={transitionOverlayRef}
        aria-hidden="true"
        style={{ opacity: 0, visibility: 'hidden' }}
        className="pointer-events-none absolute inset-0 z-[15] bg-[linear-gradient(135deg,rgba(0,132,61,0.22)_0%,rgba(5,150,72,0.14)_48%,rgba(199,233,149,0.08)_100%)]"
      />

      {/* Visual background lights (dark mode only so light mode stays crisp solid cream) */}
      <div className="hidden dark:block absolute top-[-100px] left-[-100px] w-[500px] h-[500px] bg-[#00843D]/20 blur-[120px] rounded-full pointer-events-none" />
      <div className="hidden dark:block absolute bottom-[-100px] right-[-100px] w-[500px] h-[500px] bg-[#FF8C2E]/10 blur-[120px] rounded-full pointer-events-none" />

      {/* Mobile Header (Solid Dark VerdeVale) */}
      <div className="md:hidden px-4 py-2.5 flex justify-between items-center border-b z-20 sticky top-0 bg-[#0c1410] border-emerald-900/50 text-emerald-50">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="bg-[#00843D] p-1.5 rounded-xl border border-[#C7E995]/40 shrink-0">
            <AgriLogoSymbol className="w-5 h-5 text-[#FEF3DF]" />
          </div>
          <h1 className="font-bold text-base text-emerald-50 truncate">{farmName}</h1>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
          aria-expanded={mobileMenuOpen}
          className="min-h-[48px] min-w-[48px] rounded-xl grid place-items-center text-[#C7E995] hover:bg-emerald-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Tablet & Mobile Solid Scrim Backdrop (no blur/glass) */}
      {isMobile && mobileMenuOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-black/65 z-30 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      {!isMobile && isBelowLg && tabletPanelOpen && (
        <div
          aria-hidden="true"
          className="hidden md:block lg:hidden fixed inset-0 bg-black/55 z-30"
          onClick={() => setTabletPanelOpen(false)}
        />
      )}

      {/* Dual-Rail Solid Sidebar Wrapper (Dark Icon Rail + Contextual Submenu Panel) */}
      <div
        className={`fixed inset-y-0 left-0 z-40 flex h-screen shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.455,0.03,0.515,0.955)] motion-reduce:transition-none md:static md:inset-auto md:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* 1) Always-Visible Solid Dark Icon Rail (bg-[#0c1410], 76px) */}
        <nav
          ref={railNavRef}
          aria-label="Módulos principais"
          className={`always-dark relative z-40 w-[76px] h-full bg-[#0c1410] text-emerald-50 flex flex-col items-center shrink-0 ${
            effectiveExpanded ? 'border-r-0' : 'border-r border-emerald-900/40'
          }`}
        >
          {/* Logo at top of dark rail */}
          <div className="w-full py-3.5 px-3 flex items-center justify-center border-b border-emerald-900/40 shrink-0">
            <button
              type="button"
              onClick={(e) => selectModule('overview', e.currentTarget, { fromRail: true })}
              onMouseEnter={(e) => showRailTooltip(farmName, e.currentTarget)}
              onMouseLeave={hideRailTooltip}
              onFocus={(e) => showRailTooltip(farmName, e.currentTarget)}
              onBlur={hideRailTooltip}
              aria-label={`${farmName} — Ir para Início`}
              className="min-h-[48px] min-w-[48px] w-12 h-12 rounded-2xl bg-[#00843D] border border-[#C7E995]/50 shadow-lg grid place-items-center hover:bg-[#007034] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c1410]"
            >
              <AgriLogoSymbol className="w-7 h-7 text-[#FEF3DF]" />
            </button>
          </div>

          {/* Scrollable module icons */}
          <div
            ref={railScrollRef}
            className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div ref={railListRef} className="relative flex flex-col items-center gap-1.5">
              {/* Sliding emerald active pill indicator */}
              <div
                ref={railIndicatorRef}
                aria-hidden="true"
                style={{ clipPath: 'inset(0px 100% 100% 0px round 12px)' }}
                className="pointer-events-none absolute inset-0 z-0 bg-emerald-600"
              />

              {BASE_MODULES.map((item) => {
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    id={`tour-nav-${item.id}`}
                    ref={(el) => {
                      railItemRefs.current[item.id] = el;
                    }}
                    type="button"
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    onMouseEnter={(e) => showRailTooltip(item.label, e.currentTarget)}
                    onMouseLeave={hideRailTooltip}
                    onFocus={(e) => showRailTooltip(item.label, e.currentTarget)}
                    onBlur={hideRailTooltip}
                    onClick={(e) =>
                      selectModule(
                        item.id,
                        railItemRefs.current[item.id] ?? e.currentTarget,
                        { fromRail: true }
                      )
                    }
                    className={`relative z-10 min-h-[48px] min-w-[48px] w-12 h-12 rounded-xl grid place-items-center transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c1410] ${
                      isActive
                        ? 'text-white'
                        : 'text-[#7CE09B] hover:bg-emerald-500/15 hover:text-white'
                    }`}
                  >
                    <item.icon className="h-5 w-5 shrink-0" />
                    {isActive && effectiveExpanded && (
                      <span
                        aria-hidden="true"
                        className="absolute right-[-14px] top-1/2 -translate-y-1/2 h-8 w-[14px] rounded-l-md bg-[#f7f5ee] pointer-events-none"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rail Footer: Theme Toggle (when collapsed) + Expand / Collapse Button (48x48px) */}
          <div className="w-full p-3 border-t border-emerald-900/40 flex flex-col items-center gap-2 shrink-0 bg-[#0c1410]">
            {!effectiveExpanded && (
              <button
                type="button"
                onClick={toggleTheme}
                aria-pressed={theme === 'dark'}
                aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
                onMouseEnter={(e) =>
                  showRailTooltip(
                    theme === 'dark' ? 'Tema claro' : 'Tema escuro',
                    e.currentTarget
                  )
                }
                onMouseLeave={hideRailTooltip}
                onFocus={(e) =>
                  showRailTooltip(
                    theme === 'dark' ? 'Tema claro' : 'Tema escuro',
                    e.currentTarget
                  )
                }
                onBlur={hideRailTooltip}
                className="min-h-[48px] min-w-[48px] w-12 h-12 rounded-xl grid place-items-center bg-[#112019] hover:bg-emerald-500/15 border border-emerald-900/50 text-[#C7E995] hover:text-white transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c1410]"
              >
                {theme === 'dark' ? (
                  <Sun className="h-5 w-5" />
                ) : (
                  <Moon className="h-5 w-5" />
                )}
              </button>
            )}

            <button
              type="button"
              aria-label={effectiveExpanded ? 'Recolher painel' : 'Expandir painel'}
              aria-expanded={effectiveExpanded}
              onMouseEnter={(e) =>
                showRailTooltip(
                  effectiveExpanded ? 'Recolher painel' : 'Expandir painel',
                  e.currentTarget
                )
              }
              onMouseLeave={hideRailTooltip}
              onFocus={(e) =>
                showRailTooltip(
                  effectiveExpanded ? 'Recolher painel' : 'Expandir painel',
                  e.currentTarget
                )
              }
              onBlur={hideRailTooltip}
              onClick={handleToggleSidebar}
              className="min-h-[48px] min-w-[48px] w-12 h-12 rounded-xl grid place-items-center bg-[#112019] hover:bg-emerald-500/15 border border-emerald-900/50 text-[#C7E995] hover:text-white transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c1410]"
            >
              {effectiveExpanded ? (
                <ChevronLeft className="h-5 w-5" />
              ) : (
                <ChevronRight className="h-5 w-5" />
              )}
            </button>
          </div>
        </nav>

        {/* 2) Solid Light Contextual Submenu Panel (bg-[#f7f5ee], text-[#14231a]) */}
        <aside
          aria-label={`Submenu de ${currentModule.label}`}
          aria-hidden={!effectiveExpanded}
          className={`bg-[#f7f5ee] text-[#14231a] h-full overflow-hidden shrink-0 transition-[width,opacity] duration-300 ease-[cubic-bezier(0.455,0.03,0.515,0.955)] motion-reduce:transition-none ${
            isBelowLg && !isMobile
              ? 'fixed inset-y-0 left-[76px] z-40 shadow-2xl'
              : 'relative'
          } ${
            effectiveExpanded
              ? 'w-[248px] max-w-[calc(100vw-76px)] opacity-100 pointer-events-auto border-r border-[#14231a]/15'
              : 'w-0 opacity-0 pointer-events-none border-r-0'
          }`}
        >
          <div className="w-[248px] max-w-[calc(100vw-76px)] flex h-full flex-col">
            {/* Panel Header: Active Module Name + Tablet/Mobile Close Button */}
            <div className="px-4 py-3.5 border-b border-[#14231a]/15 flex items-center justify-between gap-2 shrink-0 bg-[#f7f5ee]">
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#006830]">
                  Módulo ativo
                </span>
                <h2 className="font-bold text-lg leading-tight tracking-tight text-[#14231a] truncate">
                  {currentModule.label}
                </h2>
              </div>
              {isBelowLg && (
                <button
                  type="button"
                  onClick={() => {
                    if (isMobile) {
                      setMobileMenuOpen(false);
                    } else {
                      setTabletPanelOpen(false);
                    }
                  }}
                  aria-label="Fechar painel do menu"
                  className="lg:hidden min-h-[48px] min-w-[48px] rounded-xl grid place-items-center text-[#14231a] hover:bg-[#e5e1d3] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007034]"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Module Search Input */}
            <div className="px-3 pt-3 pb-2 shrink-0 bg-[#f7f5ee]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#264232] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={moduleSearch}
                  onChange={(e) => setModuleSearch(e.target.value)}
                  placeholder="Buscar módulo..."
                  aria-label="Buscar módulo"
                  tabIndex={effectiveExpanded ? 0 : -1}
                  className="w-full min-h-[48px] pl-10 pr-10 rounded-xl bg-white text-[#14231a] placeholder:text-[#4b5d52] text-sm font-medium border border-[#14231a]/25 focus:outline-none focus:ring-2 focus:ring-[#007034] focus:border-[#007034]"
                />
                {moduleSearch && (
                  <button
                    type="button"
                    onClick={() => setModuleSearch('')}
                    aria-label="Limpar busca"
                    tabIndex={effectiveExpanded ? 0 : -1}
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-lg grid place-items-center text-[#264232] hover:bg-[#e5e1d3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007034]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Contextual Subsections / Search Results / Module Actions */}
            <div
              ref={panelScrollRef}
              className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 pb-4"
            >
              {normalizedQuery.length > 0 ? (
                <div className="flex flex-col gap-1 pt-1">
                  <span className="px-2 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#244030]">
                    Módulos encontrados
                  </span>
                  {matchingModules.length === 0 ? (
                    <div className="py-5 px-2 text-center">
                      <p className="text-sm font-medium text-[#264232]">
                        Nenhum módulo encontrado para “{moduleSearch}”.
                      </p>
                      <button
                        type="button"
                        onClick={() => setModuleSearch('')}
                        className="mt-3 min-h-[48px] px-4 rounded-xl bg-[#dcebe0] hover:bg-[#cde2d3] text-[#14231a] font-semibold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007034]"
                      >
                        Limpar busca
                      </button>
                    </div>
                  ) : (
                    matchingModules.map((mod) => {
                      const isActive = mod.id === activeModule;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          tabIndex={effectiveExpanded ? 0 : -1}
                          onClick={(e) =>
                            selectModule(mod.id, e.currentTarget, { clearSearch: true })
                          }
                          className={`min-h-[48px] w-full flex items-center gap-3 px-3 py-2 rounded-xl font-semibold text-sm text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007034] ${
                            isActive
                              ? 'bg-[#007034] text-white'
                              : 'text-[#14231a] hover:bg-[#dfece2]'
                          }`}
                        >
                          <mod.icon
                            className={`h-5 w-5 shrink-0 ${
                              isActive ? 'text-white' : 'text-[#006830]'
                            }`}
                          />
                          <span className="truncate">{mod.label}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-4 pt-1">
                  {/* Real Subsections for Active Module */}
                  {currentModule.subsections.length > 0 ? (
                    <div>
                      <span className="block px-2 pb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#244030]">
                        Subseções
                      </span>
                      <div ref={panelListRef} className="relative flex flex-col gap-1">
                        {/* Sliding green active pill indicator */}
                        <div
                          ref={panelIndicatorRef}
                          aria-hidden="true"
                          style={{ clipPath: 'inset(0px 100% 100% 0px round 12px)' }}
                          className="pointer-events-none absolute inset-0 z-0 bg-[#007034]"
                        />

                        {currentModule.subsections.map((sub) => {
                          const isSubActive = activeSub === sub.id;
                          return (
                            <button
                              key={sub.id}
                              ref={(el) => {
                                panelItemRefs.current[sub.id] = el;
                              }}
                              type="button"
                              tabIndex={effectiveExpanded ? 0 : -1}
                              aria-current={isSubActive ? 'true' : undefined}
                              onClick={() => selectSubsection(sub.id)}
                              className={`relative z-10 min-h-[48px] w-full flex items-center gap-3 px-3 py-2 rounded-xl font-semibold text-sm text-left transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007034] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f5ee] ${
                                isSubActive
                                  ? 'text-white'
                                  : 'text-[#14231a] hover:bg-[#dfece2] hover:text-[#0d1f15]'
                              }`}
                            >
                              <sub.icon
                                className={`h-5 w-5 shrink-0 ${
                                  isSubActive ? 'text-white' : 'text-[#006830]'
                                }`}
                              />
                              <span className="truncate flex-1">{sub.label}</span>
                              {sub.badge != null && (
                                <span
                                  className={`ml-auto rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                                    isSubActive
                                      ? 'bg-[#004d22] text-white'
                                      : 'bg-[#dfece2] text-[#14231a]'
                                  }`}
                                >
                                  {sub.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="px-3 py-3 rounded-xl bg-[#efeadd] border border-[#14231a]/15">
                      <p className="text-xs font-semibold text-[#244030] leading-relaxed">
                        Este módulo possui tela única, sem subseções internas.
                      </p>
                    </div>
                  )}

                  {/* Existing Real Actions for Active Module */}
                  {currentModule.actions.length > 0 && (
                    <div>
                      <span className="block px-2 pb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#244030]">
                        Ações do módulo
                      </span>
                      <div className="flex flex-col gap-1.5">
                        {currentModule.actions.map((act) => (
                          <button
                            key={act.id}
                            type="button"
                            tabIndex={effectiveExpanded ? 0 : -1}
                            onClick={(e) => triggerModuleAction(act, e.currentTarget)}
                            className="min-h-[48px] w-full flex items-center gap-3 px-3 py-2 rounded-xl bg-[#e6efe8] hover:bg-[#d2e6d7] border border-[#007034]/25 text-[#14231a] font-semibold text-sm text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007034]"
                          >
                            <act.icon className="h-4 w-4 text-[#006830] shrink-0" />
                            <span className="truncate">{act.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Panel Footer: Theme Toggle + Farm Identity + VerdeVale OS Badge */}
            <div className="px-3 py-3 border-t border-[#14231a]/15 bg-[#efeadd] shrink-0 space-y-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-pressed={theme === 'dark'}
                aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
                tabIndex={effectiveExpanded ? 0 : -1}
                className="flex w-full items-center gap-3 rounded-xl px-3 min-h-[48px] text-left text-sm font-semibold text-[#14231a] bg-[#e6efe8] hover:bg-[#d2e6d7] border border-[#007034]/25 transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007034]"
              >
                {theme === 'dark' ? (
                  <Sun className="h-5 w-5 shrink-0 text-[#c96215]" />
                ) : (
                  <Moon className="h-5 w-5 shrink-0 text-[#006830]" />
                )}
                <span className="truncate flex-1">
                  {theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
                </span>
              </button>

              <button
                type="button"
                tabIndex={effectiveExpanded ? 0 : -1}
                onClick={(e) => selectModule('settings', e.currentTarget)}
                aria-label={`${farmName} — Abrir Configurações`}
                className="w-full min-h-[48px] px-2.5 py-2 rounded-xl flex items-center gap-3 text-left hover:bg-[#e3decb] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007034]"
              >
                <div className="w-9 h-9 rounded-xl bg-[#007034] text-white grid place-items-center shrink-0">
                  <AgriLogoSymbol className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#14231a] truncate leading-tight">
                    {farmName}
                  </p>
                  <p className="text-[11px] font-semibold text-[#264232] truncate">
                    VerdeVale OS • Beta v1.0.13
                  </p>
                </div>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Solid High-Contrast Tooltip for Dark Icon Rail */}
      {!isMobile && railTooltip && (
        <div
          role="tooltip"
          style={{
            top: `${railTooltip.top}px`,
            left: `${railTooltip.left}px`,
          }}
          className="hidden md:flex items-center fixed -translate-y-1/2 z-50 pointer-events-none px-3.5 py-2 rounded-xl bg-[#0c1410] text-emerald-50 text-sm font-bold border border-emerald-700/80 shadow-2xl whitespace-nowrap"
        >
          <span className="w-2 h-2 bg-[#0c1410] border-l border-b border-emerald-700/80 rotate-45 -ml-4.5 mr-2 shrink-0" />
          <span>{railTooltip.label}</span>
        </div>
      )}

      {/* Main Content Area */}
      <main ref={mainRef} className="flex-1 min-w-0 w-full overflow-y-auto h-screen relative">
        <div className="w-full px-4 md:px-6 xl:px-8 py-6 pb-24">
          
          {/* Top Desktop Breadcrumb */}
          <header className="mb-6 hidden md:block border-b border-[#14231a]/15 dark:border-[#00843D]/10 pb-4 transition-colors duration-200 motion-reduce:transition-none">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#244030] dark:text-[#FEF3DF]/50">Painel Operacional</span>
                <h2 className="text-2xl font-bold text-[#14231a] dark:text-[#FEF3DF] tracking-tight">
                  {currentModule.label}
                </h2>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#e6efe8] dark:bg-green-500/10 border border-[#006830]/25 dark:border-green-500/20 text-[10px] font-bold text-[#005a2a] dark:text-[#C7E995]">
                <Award className="w-3.5 h-3.5" />
                <span>Gestão Segura • Offline Mode</span>
              </div>
            </div>
          </header>

          {/* Module Router View */}
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {activeModule === 'overview' && (
              <Overview setActiveModule={handleExternalSetActiveModule} farmName={farmName} />
            )}
            {activeModule === 'units' && <Units actionSignal={actionSignal} />}
            {activeModule === 'crops' && <Crops actionSignal={actionSignal} />}
            {activeModule === 'animals' && (
              <Animals activeSubOverride={activeSub} onSubChange={setActiveSub} />
            )}
            {activeModule === 'tasks' && (
              <Tasks
                activeSubOverride={activeSub}
                onSubChange={setActiveSub}
                actionSignal={actionSignal}
              />
            )}
            {activeModule === 'weather' && <Weather />}
            {activeModule === 'machinery' && (
              <Machinery
                activeTabOverride={
                  activeSub === 'ferramentas' ? 'ferramentas' : 'frota'
                }
                onTabChange={(tab) => setActiveSub(tab)}
                actionSignal={actionSignal}
              />
            )}
            {activeModule === 'inventory' && (
              <Inventory
                activeSubOverride={activeSub}
                onSubChange={setActiveSub}
                actionSignal={actionSignal}
              />
            )}
            {activeModule === 'finance' && (
              <Finance
                activeTabOverride={
                  (activeSub as 'dashboard' | 'invoices' | 'reports' | 'cash' | 'daily') ||
                  'dashboard'
                }
                onTabChange={(tab) => setActiveSub(tab)}
                actionSignal={actionSignal}
              />
            )}
            {activeModule === 'sales' && <Sales actionSignal={actionSignal} />}
            {activeModule === 'reports' && (
              <ReportsCenter
                invoices={invoices}
                activeSubOverride={activeSub}
                onSubChange={setActiveSub}
                actionSignal={actionSignal}
              />
            )}
            {activeModule === 'team' && <Team actionSignal={actionSignal} />}
            {activeModule === 'logistics' && <Logistics actionSignal={actionSignal} />}
            {activeModule === 'notes' && (
              <Notes
                activeSubOverride={activeSub}
                onSubChange={setActiveSub}
                actionSignal={actionSignal}
              />
            )}
            {activeModule === 'settings' && (
              <Settings
                farmName={farmName}
                setFarmName={setFarmName}
                actionSignal={actionSignal}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
