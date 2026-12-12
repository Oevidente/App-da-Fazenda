import React, { useState, useEffect } from 'react';
import { 
  Tractor, 
  Sprout, 
  PiggyBank, 
  MapPin, 
  PawPrint,
  CheckCircle2,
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
  Award
} from 'lucide-react';
import { ModuleType, Invoice } from './types';
import { collection, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { db } from './lib/firebase';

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

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleType>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [farmName, setFarmName] = useState(() => {
    return localStorage.getItem('agro_farm_name') || 'Fazenda VerdeVale';
  });
  
  // Sync state changes
  useEffect(() => {
    const handleSettingsChange = () => {
      setFarmName(localStorage.getItem('agro_farm_name') || 'Fazenda VerdeVale');
    };
    window.addEventListener('agro_settings_changed', handleSettingsChange);
    return () => {
      window.removeEventListener('agro_settings_changed', handleSettingsChange);
    };
  }, []);

  const [invoices, setInvoices] = useState<Invoice[]>([]);

  useEffect(() => {
    if (activeModule !== 'reports') return;

    const qInvoices = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(100));
    const unsubscribe = onSnapshot(qInvoices, (snapshot) => {
      const docs = snapshot.docs.map(doc => {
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
    }, (error) => {
      console.warn('Silent fallback for reports database fetch');
    });

    return () => unsubscribe();
  }, [activeModule]);

  const navItems = [
    { id: 'overview' as ModuleType, label: 'Início', icon: Sun },
    { id: 'units' as ModuleType, label: 'Unidades Rurais', icon: Layers },
    { id: 'crops' as ModuleType, label: 'Lavouras & Safras', icon: Sprout },
    { id: 'animals' as ModuleType, label: 'Animais', icon: PawPrint },
    { id: 'tasks' as ModuleType, label: 'Tarefas', icon: CheckSquare },
    { id: 'weather' as ModuleType, label: 'Clima', icon: Cloud },
    { id: 'machinery' as ModuleType, label: 'Máquinas', icon: Tractor },
    { id: 'inventory' as ModuleType, label: 'Estoque', icon: Archive },
    { id: 'finance' as ModuleType, label: 'Financeiro', icon: PiggyBank },
    { id: 'sales' as ModuleType, label: 'Vendas & Clientes', icon: TrendingUp },
    { id: 'reports' as ModuleType, label: 'Relatórios', icon: FileText },
    { id: 'team' as ModuleType, label: 'Equipe', icon: Users },
    { id: 'logistics' as ModuleType, label: 'Logística', icon: MapPin },
    { id: 'notes' as ModuleType, label: 'Anotações', icon: BookOpen },
    { id: 'settings' as ModuleType, label: 'Configurações', icon: SettingsIcon },
  ];

  return (
    <div className={`min-h-screen font-sans flex flex-col md:flex-row relative overflow-hidden transition-colors duration-300 ${
      'bg-[#183028] text-[#FEF3DF]'
    }`}>
      
      {/* Visual background lights in dark mode */}
      {true && (
        <>
          <div className="absolute top-[-100px] left-[-100px] w-[500px] h-[500px] bg-[#00843D]/20 blur-[120px] rounded-full pointer-events-none"></div>
          <div className="absolute bottom-[-100px] right-[-100px] w-[500px] h-[500px] bg-[#FF8C2E]/10 blur-[120px] rounded-full pointer-events-none"></div>
        </>
      )}

      {/* Mobile Header */}
      <div className={`md:hidden p-4 flex justify-between items-center border-b z-20 sticky top-0 backdrop-blur-md transition-colors ${
        'bg-[#183028]/90 border-[#00843D]/30 text-[#FEF3DF]'
      }`}>
        <div className="flex items-center gap-2">
          <div className="bg-[#00843D] p-1.5 rounded-lg border border-[#C7E995]/30 shadow-md">
            <AgriLogoSymbol className="w-5 h-5 text-[#FEF3DF]" />
          </div>
          <h1 className="font-bold text-base text-[#00843D] dark:text-[#FEF3DF]">{farmName}</h1>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="text-[#00843D] dark:text-[#C7E995]">
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation */}
      <nav className={`
        always-dark fixed inset-y-0 left-0 z-30 w-64 transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0 flex flex-col justify-between border-r border-[#155e37] shadow-md md:shadow-none bg-[#052E16] text-white
        ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div>
          <div className="p-6 hidden md:flex items-center gap-3.5 mb-2 border-b border-white/10">
            <div className="bg-[#00843D] p-2 rounded-2xl border border-[#C7E995]/40 shadow-lg shrink-0">
              <AgriLogoSymbol className="w-8 h-8 text-[#FEF3DF]" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-base leading-tight tracking-tight text-white truncate">
                {farmName}
              </h1>
              <span className="inline-block whitespace-nowrap text-[9px] bg-emerald-500/20 text-[#C7E995] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wider">
                VerdeVale OS • Beta v1.0.2
              </span>
            </div>
          </div>
          
          {/* Scrollable menu options */}
          <div className="px-3 pb-6 mt-16 md:mt-4 flex flex-col gap-1 overflow-y-auto max-h-[calc(100vh-160px)]">
            {navItems.map((item) => {
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  id={`tour-nav-${item.id}`}
                  onClick={() => {
                    setActiveModule(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-xl font-semibold text-xs transition-all duration-150 ${
                    isActive 
                      ? 'bg-[#00843D] text-[#FEF3DF] shadow-md border border-[#C7E995]/30 relative scale-[1.02]' 
                      : 'text-gray-200 hover:bg-emerald-500/20 hover:text-white'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-[#FF8C2E] rounded-r-full" />
                  )}
                  <item.icon className={`w-4 h-4 ${isActive ? 'text-[#C7E995]' : 'text-emerald-400'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

      </nav>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto h-screen relative">
        <div className="p-4 md:p-8 max-w-6xl mx-auto pb-24">
          
          {/* Top Desktop Breadcrumb */}
          <header className="mb-6 hidden md:block border-b border-gray-100 dark:border-[#00843D]/10 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-semibold text-gray-400 dark:text-[#FEF3DF]/50">Painel Operacional</span>
                <h2 className="text-2xl font-bold text-gray-800 dark:text-[#FEF3DF] tracking-tight">
                  {navItems.find(i => i.id === activeModule)?.label}
                </h2>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/20 text-[10px] font-semibold text-green-700 dark:text-[#C7E995]">
                <Award className="w-3.5 h-3.5" />
                <span>Gestão Segura • Offline Mode</span>
              </div>
            </div>
          </header>

          {/* Module Router View */}
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {activeModule === 'overview' && <Overview setActiveModule={setActiveModule} farmName={farmName} />}
            {activeModule === 'units' && <Units />}
            {activeModule === 'crops' && <Crops />}
            {activeModule === 'animals' && <Animals />}
            {activeModule === 'tasks' && <Tasks />}
            {activeModule === 'weather' && <Weather />}
            {activeModule === 'machinery' && <Machinery />}
            {activeModule === 'inventory' && <Inventory />}
            {activeModule === 'finance' && <Finance />}
            {activeModule === 'sales' && <Sales />}
            {activeModule === 'reports' && <ReportsCenter invoices={invoices} />}
            {activeModule === 'team' && <Team />}
            {activeModule === 'logistics' && <Logistics />}
            {activeModule === 'notes' && <Notes />}
            {activeModule === 'settings' && (
              <Settings 
                farmName={farmName} 
                setFarmName={setFarmName} 
              />
            )}
          </div>
        </div>
      </main>
      
      {/* Overlay for mobile menu */}
      {mobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-20 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

    </div>
  );
}
