import React, { useState, useEffect } from 'react';
import { 
  Sprout, 
  PawPrint, 
  Tractor, 
  TrendingUp, 
  Clock, 
  Calendar, 
  AlertTriangle, 
  TrendingDown, 
  ArrowRight, 
  Sun, 
  CloudRain, 
  DollarSign, 
  CheckCircle2, 
  Info,
  Layers,
  Thermometer,
  ShieldCheck,
  Zap,
  Activity,
  HeartPulse
} from 'lucide-react';
import { collection, onSnapshot, query, where, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

interface OverviewProps {
  setActiveModule: (module: any) => void;
  farmName: string;
}

export default function Overview({ setActiveModule, farmName }: OverviewProps) {
  const [urgentTasks, setUrgentTasks] = useState<any[]>([]);
  const [pendingTasksCount, setPendingTasksCount] = useState(0);
  const [animalCount, setAnimalCount] = useState(0);
  const [activeTreatmentsCount, setActiveTreatmentsCount] = useState(0);
  const [crops, setCrops] = useState<any[]>([]);
  const [totalRevenues, setTotalRevenues] = useState(0);
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [activeMachinery, setActiveMachinery] = useState<any[]>([]);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);
  const [farmAreaTotal, setFarmAreaTotal] = useState(() => {
    return localStorage.getItem('agro_farm_area_total') || '1248';
  });

  // Weather states
  const [weatherData, setWeatherData] = useState<any>({
    temp: 28,
    condition: 'Parcial nublado',
    humidity: 65,
    windSpeed: 12,
    location: 'São Gabriel - RS'
  });

  useEffect(() => {
    // Sync local task count and recent activities
    const updateTasksData = () => {
      const savedTasks = localStorage.getItem('agro_tasks');
      if (savedTasks) {
        try {
          const parsed = JSON.parse(savedTasks);
          setPendingTasksCount(parsed.filter((t: any) => !t.completed).length);
          setRecentActivities(parsed.slice(0, 4));
        } catch (e) {
          setPendingTasksCount(0);
          setRecentActivities([]);
        }
      } else {
        setPendingTasksCount(0);
        setRecentActivities([]);
      }
    };
    updateTasksData();
    window.addEventListener('agro_tasks_changed', updateTasksData);

    // Sync crops
    const updateCropsData = () => {
      const saved = localStorage.getItem('agro_crops');
      if (saved) {
        try {
          setCrops(JSON.parse(saved));
        } catch (e) {
          setCrops([]);
        }
      } else {
        setCrops([]);
      }
    };
    updateCropsData();
    window.addEventListener('agro_crops_changed', updateCropsData);

    // Sync farm settings
    const updateSettingsData = () => {
      setFarmAreaTotal(localStorage.getItem('agro_farm_area_total') || '1248');
    };
    window.addEventListener('agro_settings_changed', updateSettingsData);

    // Load dynamic counts from Firestore
    let herdAnimalIds: string[] = [];
    let latestHealthDocs: any[] = [];

    const updateHealthStats = () => {
      const activeTreatments = latestHealthDocs.filter(h => herdAnimalIds.includes(h.animalId));
      setActiveTreatmentsCount(activeTreatments.length);
    };

    const unsubAnimals = onSnapshot(collection(db, 'animals'), (snapshot) => {
      const herdAnimals = snapshot.docs.filter(doc => {
        const data = doc.data();
        const speciesStr = (data.species || '').toLowerCase();
        const nameStr = (data.name || '').toLowerCase();
        const terms = ['vaca', 'boi', 'bezerro', 'gado', 'bovino', 'bovina'];
        return terms.some(term => speciesStr.includes(term) || nameStr.includes(term));
      });
      herdAnimalIds = herdAnimals.map(doc => doc.id);
      setAnimalCount(herdAnimals.length);
      updateHealthStats();
    }, () => {});

    const unsubHealth = onSnapshot(query(collection(db, 'animalHealthRecords'), where('resolved', '==', false)), (snapshot) => {
      latestHealthDocs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      updateHealthStats();
    }, () => {});

    const qAlerts = query(collection(db, 'animalAlerts'), where('resolved', '==', false));
    const unsubAlerts = onSnapshot(qAlerts, (snapshot) => {
      const alerts = snapshot.docs.map(doc => ({
        id: doc.id,
        title: `${doc.data().animal} - ${doc.data().message}`,
        type: doc.data().type || 'health',
        time: doc.data().time || 'Agora'
      }));
      setUrgentTasks(alerts);
    }, () => {});

    const unsubMachinery = onSnapshot(collection(db, 'machinery'), (snapshot) => {
      const items = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setActiveMachinery(items);
    }, () => {});

    const unsubInvoices = onSnapshot(collection(db, 'invoices'), (snapshot) => {
      let revs = 0;
      let exps = 0;
      snapshot.docs.forEach(d => {
        const data = d.data();
        const amt = Number(data.totalAmount ?? data.value ?? 0);
        const isRev = data.movementType === 'Entrada' || data.type === 'Receita';
        if (isRev) {
          revs += amt;
        } else {
          exps += amt;
        }
      });
      setTotalRevenues(revs);
      setTotalExpenses(exps);
    }, () => {});

    // Try finding real GPS weather
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true&timezone=auto`);
          const data = await res.json();
          if (data && data.current_weather) {
            setWeatherData({
              temp: Math.round(data.current_weather.temperature),
              condition: 'Tempo Real',
              humidity: 64,
              windSpeed: Math.round(data.current_weather.windspeed),
              location: 'Sua Localização'
            });
          }
        } catch (e) {}
      }, () => {});
    }

    return () => {
      unsubAnimals();
      unsubHealth();
      unsubAlerts();
      unsubMachinery();
      unsubInvoices();
      window.removeEventListener('agro_tasks_changed', updateTasksData);
      window.removeEventListener('agro_crops_changed', updateCropsData);
      window.removeEventListener('agro_settings_changed', updateSettingsData);
    };
  }, []);

  const formattedDate = new Date().toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  return (
    <div className="space-y-8 text-gray-800 dark:text-[#FEF3DF]">
      
      {/* Top Welcome Panel inspired by screenshot */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sprout className="w-7 h-7 text-[#00843D] dark:text-[#C7E995]" />
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[#FEF3DF]">
              Bem-vindo à {farmName || 'Fazenda VerdeVale'}
            </h2>
          </div>
          <p className="text-[#C7E995] text-sm mt-1 font-medium">
            Aqui está o resumo geral de sua propriedade hoje.
          </p>
        </div>

        {/* Action controls */}
        <div className="flex items-center gap-3 w-full lg:w-auto">
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 flex items-center gap-2 shadow-sm text-xs font-semibold flex-1 lg:flex-none">
            <Calendar className="w-4 h-4 text-[#00843D] dark:text-[#C7E995]" />
            <span>{formattedDate}</span>
          </div>
          <button 
            onClick={() => setActiveModule('tasks')}
            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-[#00843D] hover:bg-[#00843D]/90 text-[#FEF3DF] font-semibold rounded-xl text-xs transition-all shadow-md border border-[#C7E995]/30 flex-1 lg:flex-none"
          >
            + Nova Tarefa
          </button>
        </div>
      </div>

      {/* Grid of 6 Stat Cards (direct translation of the screenshot) */}
      <div className="always-dark grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        
        {/* Card 1: Area Total */}
        <div 
          onClick={() => setActiveModule('units')}
          className="bg-[#183028] text-[#FEF3DF] p-4 rounded-3xl border border-[#00843D]/40 shadow-md flex flex-col justify-between h-[130px] cursor-pointer hover:scale-[1.02] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#C7E995]">Área Total</span>
            <div className="bg-[#00843D] p-1.5 rounded-lg text-white">
              <Layers className="w-3.5 h-3.5" />
            </div>
          </div>
          <div>
            <h4 className="text-xl md:text-2xl font-bold">{Number(farmAreaTotal).toLocaleString('pt-BR')} ha</h4>
            <p className="text-[9px] text-[#C7E995] mt-1 font-semibold flex items-center gap-1">
              Configurações
            </p>
          </div>
        </div>

        {/* Card 2: Lavouras Ativas */}
        <div 
          onClick={() => setActiveModule('crops')}
          className="bg-[#00843D] text-[#FEF3DF] p-4 rounded-3xl border border-[#C7E995]/20 shadow-md flex flex-col justify-between h-[130px] cursor-pointer hover:scale-[1.02] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#C7E995]/80">Lavouras Ativas</span>
            <div className="bg-[#183028] p-1.5 rounded-lg text-[#C7E995]">
              <Sprout className="w-3.5 h-3.5" />
            </div>
          </div>
          <div>
            <h4 className="text-xl md:text-2xl font-bold">{crops.length}</h4>
            <p className="text-[9px] text-[#FEF3DF]/80 mt-1 font-semibold">
              {crops.length === 1 ? '1 ciclo ativo' : `${crops.length} ciclos ativos`}
            </p>
          </div>
        </div>

        {/* Card 3: Rebanho Total */}
        <div 
          onClick={() => setActiveModule('animals')}
          className="bg-[#FF8C2E] text-white p-4 rounded-3xl shadow-md flex flex-col justify-between h-[130px] cursor-pointer hover:scale-[1.02] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-wider text-white/95">Rebanho Total</span>
            <div className="bg-white/20 p-1.5 rounded-lg">
              <PawPrint className="w-3.5 h-3.5" />
            </div>
          </div>
          <div>
            <h4 className="text-xl md:text-2xl font-bold">{animalCount}</h4>
            <p className="text-[9px] text-white/90 mt-1 font-semibold">
              {animalCount === 1 ? '1 animal registrado' : `${animalCount} animais registrados`}
            </p>
          </div>
        </div>

        {/* Card 4: Previsão do Clima */}
        <div 
          onClick={() => setActiveModule('weather')}
          className="bg-[#C7E995] text-[#183028] p-4 rounded-3xl shadow-md flex flex-col justify-between h-[130px] cursor-pointer hover:scale-[1.02] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#183028]/70">Clima</span>
            <div className="bg-[#183028]/10 p-1.5 rounded-lg">
              <Sun className="w-3.5 h-3.5 text-[#00843D]" />
            </div>
          </div>
          <div>
            <h4 className="text-xl md:text-2xl font-bold">{weatherData.temp}°C</h4>
            <p className="text-[9px] text-[#183028]/80 mt-1 font-bold uppercase">
              {weatherData.condition}
            </p>
          </div>
        </div>

        {/* Card 5: Faturamento */}
        <div 
          onClick={() => setActiveModule('finance')}
          className="bg-[#FEF3DF] text-[#183028] p-4 rounded-3xl border border-[#FF8C2E]/20 shadow-md flex flex-col justify-between h-[130px] cursor-pointer hover:scale-[1.02] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#183028]/70">Faturamento</span>
            <div className="bg-amber-100 p-1.5 rounded-lg">
              <DollarSign className="w-3.5 h-3.5 text-amber-700" />
            </div>
          </div>
          <div>
            <h4 className="text-base md:text-lg font-bold truncate">R$ {totalRevenues.toLocaleString('pt-BR')}</h4>
            <p className="text-[9px] text-emerald-700 dark:text-[#C7E995] mt-1 font-semibold">
              Receitas totais
            </p>
          </div>
        </div>

        {/* Card 6: Tarefas Pendentes */}
        <div 
          onClick={() => setActiveModule('tasks')}
          className="bg-white dark:bg-[#183028] text-gray-800 dark:text-[#FEF3DF] p-4 rounded-3xl border border-gray-100 dark:border-[#00843D]/20 shadow-md flex flex-col justify-between h-[130px] cursor-pointer hover:scale-[1.02] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 dark:text-[#FEF3DF]/60">Tarefas</span>
            <div className="bg-gray-100 dark:bg-black/20 p-1.5 rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00843D]" />
            </div>
          </div>
          <div>
            <h4 className="text-xl md:text-2xl font-bold">{pendingTasksCount}</h4>
            <p className="text-[9px] text-[#00843D] dark:text-[#C7E995] mt-1 font-semibold">
              Ver todas →
            </p>
          </div>
        </div>

      </div>

      {/* Row 1 Content Grid: 3 Equal Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Column 1: Resumo das Lavouras */}
        <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-5 shadow-sm flex flex-col justify-between h-[380px]">
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-semibold text-sm uppercase tracking-wider text-gray-500 dark:text-[#FEF3DF]/70">Resumo das Lavouras</h4>
              <Sprout className="w-4 h-4 text-[#00843D]" />
            </div>

            {/* Simulated Donut Chart using simple SVG */}
            <div className="flex items-center justify-center py-4 relative">
              <svg className="w-36 h-36 transform -rotate-90">
                {/* Background Track */}
                <circle cx="72" cy="72" r="54" stroke="transparent" strokeWidth="12" fill="transparent" />
                {(() => {
                  const sojaArea = crops.filter(c => c.cropType === 'Soja').reduce((sum, c) => sum + Number(c.area), 0);
                  const milhoArea = crops.filter(c => c.cropType === 'Milho').reduce((sum, c) => sum + Number(c.area), 0);
                  const algodaoArea = crops.filter(c => c.cropType === 'Algodão').reduce((sum, c) => sum + Number(c.area), 0);
                  const outrosArea = crops.filter(c => c.cropType !== 'Soja' && c.cropType !== 'Milho' && c.cropType !== 'Algodão').reduce((sum, c) => sum + Number(c.area), 0);
                  const totalCropArea = crops.reduce((sum, c) => sum + Number(c.area), 0);

                  const totalCircumference = 339;
                  const sojaLength = totalCropArea > 0 ? (sojaArea / totalCropArea) * totalCircumference : 0;
                  const milhoLength = totalCropArea > 0 ? (milhoArea / totalCropArea) * totalCircumference : 0;
                  const algodaoLength = totalCropArea > 0 ? (algodaoArea / totalCropArea) * totalCircumference : 0;
                  const outrosLength = totalCropArea > 0 ? (outrosArea / totalCropArea) * totalCircumference : 0;

                  if (totalCropArea === 0) {
                    return <circle cx="72" cy="72" r="54" stroke="#D1D5DB" strokeWidth="8" fill="transparent" strokeDasharray="339 339" />;
                  }

                  return (
                    <>
                      {sojaLength > 0 && <circle cx="72" cy="72" r="54" stroke="#00843D" strokeWidth="12" fill="transparent" strokeDasharray={`${sojaLength} 339`} strokeDashoffset="0" strokeLinecap="round" />}
                      {milhoLength > 0 && <circle cx="72" cy="72" r="54" stroke="#FF8C2E" strokeWidth="12" fill="transparent" strokeDasharray={`${milhoLength} 339`} strokeDashoffset={-sojaLength} strokeLinecap="round" />}
                      {algodaoLength > 0 && <circle cx="72" cy="72" r="54" stroke="#C7E995" strokeWidth="12" fill="transparent" strokeDasharray={`${algodaoLength} 339`} strokeDashoffset={-(sojaLength + milhoLength)} strokeLinecap="round" />}
                      {outrosLength > 0 && <circle cx="72" cy="72" r="54" stroke="#FEF3DF" strokeWidth="12" fill="transparent" strokeDasharray={`${outrosLength} 339`} strokeDashoffset={-(sojaLength + milhoLength + algodaoLength)} strokeLinecap="round" />}
                    </>
                  );
                })()}
              </svg>
              {/* Total label inside center */}
              <div className="absolute text-center">
                <p className="text-xl font-bold text-gray-800 dark:text-[#FEF3DF]">
                  {crops.reduce((sum, c) => sum + Number(c.area), 0).toLocaleString('pt-BR')}
                </p>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold uppercase">Hectares</p>
              </div>
            </div>

            {/* Legend layout */}
            {(() => {
              const sojaArea = crops.filter(c => c.cropType === 'Soja').reduce((sum, c) => sum + Number(c.area), 0);
              const milhoArea = crops.filter(c => c.cropType === 'Milho').reduce((sum, c) => sum + Number(c.area), 0);
              const algodaoArea = crops.filter(c => c.cropType === 'Algodão').reduce((sum, c) => sum + Number(c.area), 0);
              const outrosArea = crops.filter(c => c.cropType !== 'Soja' && c.cropType !== 'Milho' && c.cropType !== 'Algodão').reduce((sum, c) => sum + Number(c.area), 0);
              const totalCropArea = crops.reduce((sum, c) => sum + Number(c.area), 0);

              return (
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs mt-3">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00843D]" />
                    <span className="text-gray-600 dark:text-[#FEF3DF]/80 font-semibold">Soja: {sojaArea} ha ({totalCropArea > 0 ? Math.round((sojaArea / totalCropArea) * 100) : 0}%)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF8C2E]" />
                    <span className="text-gray-600 dark:text-[#FEF3DF]/80 font-semibold">Milho: {milhoArea} ha ({totalCropArea > 0 ? Math.round((milhoArea / totalCropArea) * 100) : 0}%)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#C7E995]" />
                    <span className="text-gray-600 dark:text-[#FEF3DF]/80 font-semibold">Algodão: {algodaoArea} ha ({totalCropArea > 0 ? Math.round((algodaoArea / totalCropArea) * 100) : 0}%)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FEF3DF] border border-gray-200" />
                    <span className="text-gray-600 dark:text-[#FEF3DF]/80 font-semibold">Outros: {outrosArea} ha ({totalCropArea > 0 ? Math.round((outrosArea / totalCropArea) * 100) : 0}%)</span>
                  </div>
                </div>
              );
            })()}
          </div>

          <button 
            onClick={() => setActiveModule('crops')}
            className="text-xs font-semibold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1 hover:underline pt-2 border-t border-gray-50 dark:border-[#00843D]/10"
          >
            Ver todas as lavouras <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Column 2: Atividades Recentes */}
        <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-5 shadow-sm flex flex-col justify-between h-[380px]">
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-semibold text-sm uppercase tracking-wider text-gray-500 dark:text-[#FEF3DF]/70">Atividades Recentes</h4>
              <Clock className="w-4 h-4 text-[#FF8C2E]" />
            </div>

            <div className="space-y-3">
              {recentActivities.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Clock className="w-8 h-8 text-gray-300 dark:text-[#C7E995]/20 mb-2" />
                  <p className="text-xs text-gray-400 dark:text-[#FEF3DF]/40 font-semibold">Nenhuma atividade recente cadastrada.</p>
                </div>
              ) : (
                recentActivities.map((task) => {
                  const isCompleted = task.completed;
                  return (
                    <div key={task.id} className="flex items-start gap-3 p-2.5 rounded-2xl bg-gray-50 dark:bg-black/10 border border-gray-100 dark:border-[#00843D]/10">
                      <div className={`p-2 rounded-xl mt-0.5 ${
                        task.category === 'Lavoura' ? 'bg-[#00843D]/10 text-[#00843D]' :
                        task.category === 'Pecuária' ? 'bg-[#FF8C2E]/10 text-[#FF8C2E]' :
                        task.category === 'Maquinário' ? 'bg-blue-100 dark:bg-blue-950/20 text-blue-500' :
                        task.category === 'Financeiro' ? 'bg-emerald-100 dark:bg-emerald-950/20 text-emerald-500' :
                        'bg-gray-100 dark:bg-gray-950/25 text-gray-500'
                      }`}>
                        {task.category === 'Lavoura' ? <Sprout className="w-4 h-4" /> :
                         task.category === 'Pecuária' ? <PawPrint className="w-4 h-4" /> :
                         task.category === 'Maquinário' ? <Tractor className="w-4 h-4" /> :
                         task.category === 'Financeiro' ? <DollarSign className="w-4 h-4" /> :
                         <Clock className="w-4 h-4" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs font-bold truncate ${isCompleted ? 'line-through opacity-60' : ''}`}>{task.title}</p>
                        <p className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold">
                          {isCompleted ? 'Concluído por' : 'Pendente com'} {task.assignedTo || 'Qualquer'} • Prazo: {task.dueDate}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <button 
            onClick={() => setActiveModule('tasks')}
            className="text-xs font-semibold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1 hover:underline pt-2 border-t border-gray-50 dark:border-[#00843D]/10"
          >
            Ver todas as tarefas <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Column 3: Saude do Rebanho */}
        <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-5 shadow-sm flex flex-col justify-between h-[380px]">
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-semibold text-sm uppercase tracking-wider text-gray-500 dark:text-[#FEF3DF]/70">Saúde do Rebanho</h4>
              <HeartPulse className="w-4 h-4 text-red-500" />
            </div>

            {/* Full 360° Circular Donut Chart */}
            <div className="flex items-center justify-center py-4 relative">
              <svg className="w-36 h-36 transform -rotate-90">
                {/* Background track circle */}
                <circle 
                  cx="72" 
                  cy="72" 
                  r="54" 
                  stroke="currentColor" 
                  strokeWidth="12" 
                  fill="transparent" 
                  className="text-gray-100 dark:text-[#FEF3DF]/10" 
                />
                {(() => {
                  if (animalCount === 0) return null;
                  
                  const totalCircumference = 339;
                  const healthyCount = Math.max(0, animalCount - activeTreatmentsCount);
                  const healthyLength = (healthyCount / animalCount) * totalCircumference;
                  const treatmentLength = (activeTreatmentsCount / animalCount) * totalCircumference;

                  return (
                    <>
                      {healthyLength > 0 && (
                        <circle 
                          cx="72" 
                          cy="72" 
                          r="54" 
                          stroke="#00843D" 
                          strokeWidth="12" 
                          fill="transparent" 
                          strokeDasharray={`${healthyLength} 339`} 
                          strokeDashoffset="0" 
                          strokeLinecap="round" 
                        />
                      )}
                      {treatmentLength > 0 && (
                        <circle 
                          cx="72" 
                          cy="72" 
                          r="54" 
                          stroke="#FF8C2E" 
                          strokeWidth="12" 
                          fill="transparent" 
                          strokeDasharray={`${treatmentLength} 339`} 
                          strokeDashoffset={-healthyLength} 
                          strokeLinecap="round" 
                        />
                      )}
                    </>
                  );
                })()}
              </svg>
              {/* Internal absolute labels */}
              <div className="absolute text-center flex flex-col items-center justify-center">
                <p className="text-[10px] text-gray-400 dark:text-gray-500 font-bold uppercase">
                  {animalCount === 0 ? 'Sem Rebanho' : activeTreatmentsCount === 0 ? 'Excelente' : 'Atenção'}
                </p>
                <p className="text-2xl font-bold text-gray-800 dark:text-[#FEF3DF]">
                  {animalCount === 0 ? '0%' : `${Math.round(((animalCount - activeTreatmentsCount) / animalCount) * 100)}%`}
                </p>
                <p className="text-[9px] text-[#00843D] dark:text-[#C7E995] font-semibold">
                  Saúde
                </p>
              </div>
            </div>

            {/* Health detail parameters list */}
            <div className="space-y-1.5 text-xs mt-3">
              {animalCount === 0 ? (
                <p className="text-center text-gray-400 dark:text-gray-500 font-semibold py-4">Nenhum animal cadastrado no momento.</p>
              ) : (
                <>
                  <div className="flex justify-between items-center font-semibold">
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#00843D]" /> Saudáveis</span>
                    <span>{animalCount - activeTreatmentsCount} cab. ({Math.round(((animalCount - activeTreatmentsCount) / animalCount) * 100)}%)</span>
                  </div>
                  <div className="flex justify-between items-center font-semibold text-gray-600 dark:text-[#FEF3DF]/80">
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#FF8C2E]" /> Em tratamento</span>
                    <span>{activeTreatmentsCount} cab. ({Math.round((activeTreatmentsCount / animalCount) * 100)}%)</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <button 
            onClick={() => setActiveModule('animals')}
            className="text-xs font-semibold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1 hover:underline pt-2 border-t border-gray-50 dark:border-[#00843D]/10"
          >
            Ver detalhes do rebanho <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

      </div>

      {/* Row 2 Content Grid: Equipments, Alerts, Finance comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Equipamentos em Uso */}
        <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-5 shadow-sm flex flex-col justify-between h-[390px]">
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-semibold text-sm uppercase tracking-wider text-gray-500 dark:text-[#FEF3DF]/70">Equipamentos em Uso</h4>
              <Tractor className="w-4 h-4 text-[#00843D]" />
            </div>

            {/* Illustrative modern tractor block or mock render */}
            <div className="bg-gray-50 dark:bg-black/20 rounded-2xl p-3 border border-gray-100 dark:border-[#00843D]/10 flex items-center gap-4 mb-4">
              <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-[#00843D]/10 to-[#C7E995]/20 flex items-center justify-center text-[#00843D]">
                <Tractor className="w-8 h-8" />
              </div>
              <div>
                <p className="text-xs font-bold">Patrulha Agrícola Ativa</p>
                <p className="text-[10px] text-gray-400 dark:text-gray-500">Tratores operando em conformidade</p>
              </div>
            </div>

            <div className="space-y-3">
              {activeMachinery.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Tractor className="w-8 h-8 text-gray-300 dark:text-[#C7E995]/20 mb-2" />
                  <p className="text-xs text-gray-400 dark:text-[#FEF3DF]/40 font-semibold">Nenhum equipamento cadastrado.</p>
                </div>
              ) : (
                activeMachinery.slice(0, 3).map((item) => (
                  <div key={item.id} className="flex justify-between items-center text-xs p-1 border-b border-gray-50 dark:border-white/5 pb-2">
                    <div>
                      <p className="font-semibold">{item.name || item.model}</p>
                      <p className="text-[10px] text-gray-400 dark:text-gray-500">{item.status || 'Ativo'} • {item.location || 'Sede'}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full font-semibold text-[9px] ${
                      item.status === 'Disponível' || item.status === 'Em Uso' || item.status === 'Ativo'
                        ? 'bg-green-100 dark:bg-green-950/40 text-green-800 dark:text-green-300'
                        : 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                    }`}>{item.status || 'Ativo'}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <button 
            onClick={() => setActiveModule('machinery')}
            className="text-xs font-semibold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1 hover:underline pt-2 border-t border-gray-50 dark:border-[#00843D]/10"
          >
            Ver todos equipamentos <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Alertas Importantes */}
        <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-5 shadow-sm flex flex-col justify-between h-[390px]">
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-semibold text-sm uppercase tracking-wider text-gray-500 dark:text-[#FEF3DF]/70">Alertas Importantes</h4>
              <AlertTriangle className="w-4 h-4 text-[#FF8C2E]" />
            </div>

            <div className="space-y-3.5">
              {urgentTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <ShieldCheck className="w-8 h-8 text-green-500/30 mb-2" />
                  <p className="text-xs text-green-600/80 dark:text-[#C7E995]/60 font-semibold">Tudo sob controle! Nenhum alerta ativo.</p>
                </div>
              ) : (
                urgentTasks.slice(0, 3).map((alert) => (
                  <div key={alert.id} className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex gap-3">
                    <AlertTriangle className="text-[#FF8C2E] w-5 h-5 shrink-0 mt-0.5" />
                    <div>
                      <h5 className="text-xs font-semibold">{alert.title}</h5>
                      <span className="text-[9px] font-semibold text-gray-400 dark:text-gray-500 mt-1 inline-block">{alert.time}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <button 
            onClick={() => setActiveModule('inventory')}
            className="text-xs font-semibold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1 hover:underline pt-2 border-t border-gray-50 dark:border-[#00843D]/10"
          >
            Ver todos os alertas <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Financeiro do Mês */}
        <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-5 shadow-sm flex flex-col justify-between h-[390px]">
          <div>
            <div className="flex justify-between items-center mb-3">
              <h4 className="font-semibold text-sm uppercase tracking-wider text-gray-500 dark:text-[#FEF3DF]/70">Financeiro do Mês</h4>
              <div className="flex gap-2 text-[9px] font-bold uppercase">
                <span className="flex items-center gap-1 text-[#00843D]"><span className="w-1.5 h-1.5 bg-[#00843D] rounded-full" /> Receitas</span>
                <span className="flex items-center gap-1 text-[#FF8C2E]"><span className="w-1.5 h-1.5 bg-[#FF8C2E] rounded-full" /> Despesas</span>
              </div>
            </div>

            {/* Professional Interactive Line/Area SVG chart */}
            <div className="h-44 flex flex-col justify-end py-2 relative mt-2">
              {totalRevenues === 0 && totalExpenses === 0 ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4">
                  <TrendingUp className="w-8 h-8 text-gray-300 dark:text-[#C7E995]/20 mb-2" />
                  <p className="text-xs text-gray-400 dark:text-[#FEF3DF]/40 font-semibold">Sem movimentações financeiras no período.</p>
                </div>
              ) : (
                <>
                  {/* Grid lines */}
                  <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-40">
                    <div className="border-b border-gray-100 dark:border-[#00843D]/10 w-full" />
                    <div className="border-b border-gray-100 dark:border-[#00843D]/10 w-full" />
                    <div className="border-b border-gray-100 dark:border-[#00843D]/10 w-full" />
                    <div className="border-b border-gray-100 dark:border-[#00843D]/10 w-full" />
                  </div>

                  {/* Graphic container */}
                  <svg className="w-full h-full relative z-10 overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
                    {/* Receitas Area & Line */}
                    <path d="M 0 70 Q 25 55, 50 35 T 100 20 L 100 100 L 0 100 Z" fill="url(#receitasGrad)" opacity="0.2" />
                    <path d="M 0 70 Q 25 55, 50 35 T 100 20" fill="none" stroke="#00843D" strokeWidth="2.5" strokeLinecap="round" />

                    {/* Despesas Area & Line */}
                    <path d="M 0 85 Q 25 78, 50 60 T 100 50 L 100 100 L 0 100 Z" fill="url(#despesasGrad)" opacity="0.15" />
                    <path d="M 0 85 Q 25 78, 50 60 T 100 50" fill="none" stroke="#FF8C2E" strokeWidth="2.5" strokeLinecap="round" />

                    {/* Gradients declaration */}
                    <defs>
                      <linearGradient id="receitasGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#00843D" />
                        <stop offset="100%" stopColor="#00843D" stopOpacity="0" />
                      </linearGradient>
                      <linearGradient id="despesasGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FF8C2E" />
                        <stop offset="100%" stopColor="#FF8C2E" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                  </svg>
                </>
              )}

              {/* X Axis months */}
              <div className="flex justify-between items-center text-[10px] font-semibold text-gray-400 dark:text-gray-500 mt-2 px-1">
                <span>Jan</span>
                <span>Fev</span>
                <span>Mar</span>
                <span>Abr</span>
                <span>Mai</span>
              </div>
            </div>

            {/* Aggregated values layout */}
            <div className="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-gray-50 dark:border-[#00843D]/10">
              <div>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 uppercase font-semibold">Receitas Totais</p>
                <p className="text-sm font-bold text-green-700 dark:text-green-300">
                  {totalRevenues === 0 ? 'R$ 0,00' : `R$ ${totalRevenues.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                </p>
                {totalRevenues > 0 && <span className="text-[9px] text-green-600 font-semibold">+8,3% vs anterior</span>}
              </div>
              <div>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 uppercase font-semibold">Despesas Totais</p>
                <p className="text-sm font-bold text-[#FF8C2E]">
                  {totalExpenses === 0 ? 'R$ 0,00' : `R$ ${totalExpenses.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                </p>
                {totalExpenses > 0 && <span className="text-[9px] text-green-600 font-semibold">+5,7% vs anterior</span>}
              </div>
            </div>
          </div>

          <button 
            onClick={() => setActiveModule('finance')}
            className="text-xs font-semibold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1 hover:underline pt-2 border-t border-gray-50 dark:border-[#00843D]/10"
          >
            Ver relatório financeiro <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

      </div>

      {/* Row 3: Indicadores de Produtividade (horizontal cards as requested) */}
      <div>
        <h4 className="text-sm font-bold uppercase text-gray-500 dark:text-[#FEF3DF]/70 mb-4 tracking-wider">Indicadores de Produtividade</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          
          {/* Card 1 */}
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-2xl p-4 shadow-sm flex items-center gap-3">
            <div className="p-3 bg-[#00843D]/10 rounded-xl text-[#00843D] dark:text-[#C7E995]">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] text-gray-500 dark:text-[#FEF3DF]/60 font-semibold uppercase leading-tight">Produtividade Soja</p>
              <h5 className="text-base font-bold">62 sc/ha</h5>
              <span className="text-[9px] text-green-600 font-semibold">+5,2% vs safra anterior</span>
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-2xl p-4 shadow-sm flex items-center gap-3">
            <div className="p-3 bg-[#FF8C2E]/10 rounded-xl text-[#FF8C2E]">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] text-gray-500 dark:text-[#FEF3DF]/60 font-semibold uppercase leading-tight">Produtividade Milho</p>
              <h5 className="text-base font-bold">118 sc/ha</h5>
              <span className="text-[9px] text-green-600 font-semibold">+3,1% vs safra anterior</span>
            </div>
          </div>

          {/* Card 3 */}
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-2xl p-4 shadow-sm flex items-center gap-3">
            <div className="p-3 bg-purple-100 dark:bg-purple-950/20 rounded-xl text-purple-600">
              <PawPrint className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] text-gray-500 dark:text-[#FEF3DF]/60 font-semibold uppercase leading-tight">Taxa de Lotação</p>
              <h5 className="text-base font-bold">2,8 UA/ha</h5>
              <span className="text-[9px] text-green-600 font-semibold">+2,3% vs mês anterior</span>
            </div>
          </div>

          {/* Card 4 */}
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-2xl p-4 shadow-sm flex items-center gap-3">
            <div className="p-3 bg-blue-100 dark:bg-blue-950/20 rounded-xl text-blue-500">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] text-gray-500 dark:text-[#FEF3DF]/60 font-semibold uppercase leading-tight">Conversão Alimentar</p>
              <h5 className="text-base font-bold">6,2 kg/kg</h5>
              <span className="text-[9px] text-green-600 font-semibold">-1,2% vs mês anterior</span>
            </div>
          </div>

        </div>
      </div>

    </div>
  );
}
