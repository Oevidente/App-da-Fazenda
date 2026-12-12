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
import { collection, doc, onSnapshot, query, where, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { AnimatedNumber } from '../lib/AnimatedNumber';
import { parseInvoiceDateToMs } from '../lib/financialCalculations';

interface OverviewProps {
  setActiveModule: (module: any) => void;
  farmName: string;
}

export default function Overview({ setActiveModule, farmName }: OverviewProps) {
  const [urgentTasks, setUrgentTasks] = useState<any[]>([]);
  const [pendingTasksCount, setPendingTasksCount] = useState(0);
  const [totalTasksCount, setTotalTasksCount] = useState(0);
  const [animalCount, setAnimalCount] = useState(0);
  const [activeTreatmentsCount, setActiveTreatmentsCount] = useState(0);
  const [crops, setCrops] = useState<any[]>([]);
  const [totalRevenues, setTotalRevenues] = useState(0);
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [monthlyFinancials, setMonthlyFinancials] = useState<
    { month: string; revenues: number; expenses: number }[]
  >([
    { month: 'Jan', revenues: 0, expenses: 0 },
    { month: 'Fev', revenues: 0, expenses: 0 },
    { month: 'Mar', revenues: 0, expenses: 0 },
    { month: 'Abr', revenues: 0, expenses: 0 },
    { month: 'Mai', revenues: 0, expenses: 0 },
  ]);
  const [activeMachinery, setActiveMachinery] = useState<any[]>([]);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);
  const [unitsAreaTotal, setUnitsAreaTotal] = useState(0);
  const [hasUnits, setHasUnits] = useState(false);
  const [farmAreaTotal, setFarmAreaTotal] = useState(() => {
    return localStorage.getItem('agro_farm_area_total') || '1248';
  });

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [barsReady, setBarsReady] = useState(() => prefersReducedMotion);

  useEffect(() => {
    if (barsReady) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setBarsReady(true);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [barsReady]);

  // Weather states
  const [weatherData, setWeatherData] = useState<any>({
    temp: 28,
    condition: 'Parcial nublado',
    humidity: 65,
    windSpeed: 12,
    location: 'São Gabriel - RS'
  });

  useEffect(() => {
    // Sync farm settings cache fallback
    const updateSettingsData = () => {
      setFarmAreaTotal(localStorage.getItem('agro_farm_area_total') || '1248');
    };
    window.addEventListener('agro_settings_changed', updateSettingsData);

    const unsubTasks = onSnapshot(
      query(collection(db, 'tasks'), orderBy('createdAt', 'desc')),
      (snapshot) => {
        const docs = snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })) as any[];
        setTotalTasksCount(docs.length);
        setPendingTasksCount(docs.filter(t => !t.completed).length);
        setRecentActivities(docs.slice(0, 4));
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'tasks');
      }
    );

    const unsubCrops = onSnapshot(
      query(collection(db, 'crops'), orderBy('createdAt', 'desc')),
      (snapshot) => {
        const docs = snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }));
        setCrops(docs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'crops');
      }
    );

    const unsubUnits = onSnapshot(
      collection(db, 'units'),
      (snapshot) => {
        setHasUnits(snapshot.size > 0);
        const areaSum = snapshot.docs.reduce(
          (sum, docSnap) => sum + Number(docSnap.data().area || 0),
          0
        );
        setUnitsAreaTotal(areaSum);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'units');
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'farm'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data.farmAreaTotal !== undefined) {
            const areaStr = String(data.farmAreaTotal);
            setFarmAreaTotal(areaStr);
            localStorage.setItem('agro_farm_area_total', areaStr);
          }
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/farm');
      }
    );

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
        if (data.status && data.status !== 'Ativo') {
          return false;
        }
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
      const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai'];
      const series = monthNames.map((month) => ({ month, revenues: 0, expenses: 0 }));

      snapshot.docs.forEach(d => {
        const data = d.data();
        const amt = Number(data.totalAmount ?? data.value ?? 0);
        const isRev = data.movementType === 'Entrada' || data.type === 'Receita';
        if (isRev) {
          revs += amt;
        } else {
          exps += amt;
        }

        const dateStr = data.paymentDate || data.issueDate || data.date || '';
        const ms = dateStr
          ? parseInvoiceDateToMs(dateStr)
          : typeof data.createdAt === 'number'
            ? data.createdAt
            : 0;
        if (ms > 0) {
          const monthIdx = new Date(ms).getMonth();
          if (monthIdx >= 0 && monthIdx < 5) {
            if (isRev) {
              series[monthIdx].revenues += amt;
            } else {
              series[monthIdx].expenses += amt;
            }
          }
        }
      });
      setTotalRevenues(revs);
      setTotalExpenses(exps);
      setMonthlyFinancials(series);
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
      unsubTasks();
      unsubCrops();
      unsubUnits();
      unsubSettings();
      unsubAnimals();
      unsubHealth();
      unsubAlerts();
      unsubMachinery();
      unsubInvoices();
      window.removeEventListener('agro_settings_changed', updateSettingsData);
    };
  }, []);

  const formattedDate = new Date().toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const barTransitionStyle = prefersReducedMotion
    ? 'none'
    : 'width 850ms cubic-bezier(0.65, 0, 0.35, 1)';
  const arcTransitionStyle = prefersReducedMotion
    ? 'none'
    : 'stroke-dasharray 850ms cubic-bezier(0.65, 0, 0.35, 1), stroke-dashoffset 850ms cubic-bezier(0.65, 0, 0.35, 1)';

  const herdHealthyCount = Math.max(0, animalCount - activeTreatmentsCount);
  const herdHealthyPct = animalCount > 0 ? Math.round((herdHealthyCount / animalCount) * 100) : 0;
  const totalFinancialVolume = totalRevenues + totalExpenses;
  const revenueSharePct = totalFinancialVolume > 0 ? Math.round((totalRevenues / totalFinancialVolume) * 100) : 0;
  const completedTasksCount = Math.max(0, totalTasksCount - pendingTasksCount);
  const taskCompletionPct = totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

  const maxMonthlySeriesValue = Math.max(
    0,
    ...monthlyFinancials.flatMap((m) => [m.revenues, m.expenses])
  );

  const cardSurfaceClass =
    'bg-white dark:bg-[#183028] border border-[#14231a]/15 dark:border-[#00843D]/35 rounded-3xl p-5 shadow-sm dark:shadow-[0_10px_30px_-10px_rgba(0,132,61,0.28),inset_0_1px_0_rgba(199,233,149,0.12)] transition-colors duration-200 motion-reduce:transition-none';

  return (
    <div className="space-y-8 text-[#14231a] dark:text-[#FEF3DF]">
      
      {/* Top Welcome Panel inspired by screenshot */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sprout className="w-7 h-7 text-[#00602B] dark:text-[#C7E995]" />
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14231a] dark:text-[#FEF3DF]">
              Bem-vindo à {farmName || 'Fazenda VerdeVale'}
            </h2>
          </div>
          <p className="text-[#00602B] dark:text-[#C7E995] text-sm mt-1 font-semibold">
            Aqui está o resumo geral de sua propriedade hoje.
          </p>
        </div>

        {/* Action controls */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 w-full lg:w-auto">
          <div className="min-h-[48px] bg-white dark:bg-[#183028] border border-[#14231a]/15 dark:border-[#00843D]/35 rounded-xl px-4 py-2.5 flex items-center gap-2 shadow-sm dark:shadow-[0_6px_20px_-8px_rgba(0,132,61,0.3)] text-sm font-semibold flex-1 lg:flex-none text-[#14231a] dark:text-[#FEF3DF]">
            <Calendar className="w-4 h-4 text-[#00602B] dark:text-[#C7E995] shrink-0" />
            <span className="truncate">{formattedDate}</span>
          </div>
          <button 
            onClick={() => setActiveModule('tasks')}
            className="min-h-[48px] flex items-center justify-center gap-2 px-5 py-2.5 bg-[#00843D] hover:bg-[#007034] text-white font-bold rounded-xl text-sm transition-all shadow-md border border-[#C7E995]/40 flex-1 lg:flex-none whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C7E995]"
          >
            + Nova Tarefa
          </button>
        </div>
      </div>

      {/* Grid of 6 Stat Cards */}
      <div className="always-dark grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        
        {/* Card 1: Area Total (no reference ratio — no invented gauge) */}
        <button
          type="button"
          onClick={() => setActiveModule('units')}
          className="text-left bg-[#183028] text-[#FEF3DF] p-4 rounded-3xl border border-[#00843D]/45 shadow-[0_10px_26px_-10px_rgba(0,132,61,0.35),inset_0_1px_0_rgba(199,233,149,0.14)] flex flex-col justify-between min-h-[136px] cursor-pointer hover:scale-[1.02] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C7E995]"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] uppercase font-bold tracking-wider text-[#C7E995]">Área Total</span>
            <div className="bg-[#00843D] p-1.5 rounded-lg text-white">
              <Layers className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="w-full">
            <h4 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">
              <AnimatedNumber value={hasUnits ? unitsAreaTotal : Number(farmAreaTotal) || 0} suffix=" ha" />
            </h4>
            <p className="text-xs text-[#C7E995] mt-1 font-semibold flex items-center gap-1">
              {hasUnits ? 'Soma das unidades' : 'Configurações'}
            </p>
          </div>
        </button>

        {/* Card 2: Lavouras Ativas */}
        <button
          type="button"
          onClick={() => setActiveModule('crops')}
          className="text-left bg-[#00843D] text-white p-4 rounded-3xl border border-[#C7E995]/35 shadow-[0_10px_26px_-10px_rgba(0,132,61,0.5),inset_0_1px_0_rgba(199,233,149,0.2)] flex flex-col justify-between min-h-[136px] cursor-pointer hover:scale-[1.02] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C7E995]"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] uppercase font-bold tracking-wider text-[#FEF3DF]">Lavouras Ativas</span>
            <div className="bg-[#183028] p-1.5 rounded-lg text-[#C7E995]">
              <Sprout className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="w-full">
            <h4 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">
              <AnimatedNumber value={crops.length} />
            </h4>
            <p className="text-xs text-[#FEF3DF] mt-1 font-semibold">
              {crops.length === 1 ? '1 ciclo ativo' : `${crops.length} ciclos ativos`}
            </p>
          </div>
        </button>

        {/* Card 3: Rebanho Total (real healthy herd ratio) */}
        <button
          type="button"
          onClick={() => setActiveModule('animals')}
          className="text-left bg-[#FF8C2E] text-white p-4 rounded-3xl border border-white/25 shadow-md flex flex-col justify-between min-h-[136px] cursor-pointer hover:scale-[1.02] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] uppercase font-bold tracking-wider text-white">Rebanho Total</span>
            <div className="bg-[#183028]/20 p-1.5 rounded-lg text-white">
              <PawPrint className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="w-full">
            <h4 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">
              <AnimatedNumber value={animalCount} />
            </h4>
            <p className="text-xs text-white mt-1 font-semibold">
              {animalCount === 1 ? '1 animal registrado' : `${animalCount} animais registrados`}
            </p>
            <div
              className="mt-2 h-1.5 w-full rounded-full bg-black/20 overflow-hidden"
              title={animalCount > 0 ? `${herdHealthyCount} de ${animalCount} saudáveis (${herdHealthyPct}%)` : 'Sem animais cadastrados'}
            >
              <div
                className="h-full rounded-full bg-white"
                style={{
                  width: barsReady ? `${herdHealthyPct}%` : '0%',
                  transition: barTransitionStyle,
                }}
              />
            </div>
          </div>
        </button>

        {/* Card 4: Previsão do Clima (no reference ratio — no invented gauge) */}
        <button
          type="button"
          onClick={() => setActiveModule('weather')}
          className="text-left bg-[#C7E995] text-[#183028] p-4 rounded-3xl border border-[#00843D]/25 shadow-md flex flex-col justify-between min-h-[136px] cursor-pointer hover:scale-[1.02] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#183028]"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] uppercase font-bold tracking-wider text-[#183028]">Clima</span>
            <div className="bg-[#183028]/15 p-1.5 rounded-lg">
              <Sun className="w-3.5 h-3.5 text-[#00602B]" />
            </div>
          </div>
          <div className="w-full">
            <h4 className="text-xl md:text-2xl font-extrabold tracking-tight text-[#183028]">
              <AnimatedNumber value={Number(weatherData.temp) || 0} suffix="°C" />
            </h4>
            <p className="text-[11px] text-[#183028] mt-1 font-bold uppercase truncate">
              {weatherData.condition}
            </p>
          </div>
        </button>

        {/* Card 5: Faturamento (real revenue share of total financial movement) */}
        <button
          type="button"
          onClick={() => setActiveModule('finance')}
          className="text-left bg-[#FEF3DF] text-[#183028] p-4 rounded-3xl border border-[#FF8C2E]/30 shadow-md flex flex-col justify-between min-h-[136px] cursor-pointer hover:scale-[1.02] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00602B]"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] uppercase font-bold tracking-wider text-[#183028]">Faturamento</span>
            <div className="bg-amber-200/80 p-1.5 rounded-lg">
              <DollarSign className="w-3.5 h-3.5 text-amber-900" />
            </div>
          </div>
          <div className="w-full">
            <h4 className="text-lg md:text-xl font-extrabold tracking-tight text-[#183028] truncate">
              <AnimatedNumber value={totalRevenues} prefix="R$ " />
            </h4>
            <p className="text-xs text-[#00602B] mt-1 font-bold">
              Receitas totais
            </p>
            <div
              className="mt-2 h-1.5 w-full rounded-full bg-[#183028]/15 overflow-hidden"
              title={totalFinancialVolume > 0 ? `Receitas representam ${revenueSharePct}% das movimentações` : 'Sem movimentações'}
            >
              <div
                className="h-full rounded-full bg-[#00843D]"
                style={{
                  width: barsReady ? `${revenueSharePct}%` : '0%',
                  transition: barTransitionStyle,
                }}
              />
            </div>
          </div>
        </button>

        {/* Card 6: Tarefas Pendentes (real completed vs total tasks ratio) */}
        <button
          type="button"
          onClick={() => setActiveModule('tasks')}
          className="text-left bg-white dark:bg-[#183028] text-[#14231a] dark:text-[#FEF3DF] p-4 rounded-3xl border border-[#14231a]/15 dark:border-[#00843D]/40 shadow-md dark:shadow-[0_10px_26px_-10px_rgba(0,132,61,0.3),inset_0_1px_0_rgba(199,233,149,0.12)] flex flex-col justify-between min-h-[136px] cursor-pointer hover:scale-[1.02] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00602B] dark:focus-visible:ring-[#C7E995]"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] uppercase font-bold tracking-wider text-[#244030] dark:text-[#C7E995]">Tarefas</span>
            <div className="bg-[#e6efe8] dark:bg-[#00843D]/30 p-1.5 rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00602B] dark:text-[#C7E995]" />
            </div>
          </div>
          <div className="w-full">
            <h4 className="text-xl md:text-2xl font-extrabold tracking-tight text-[#14231a] dark:text-white">
              <AnimatedNumber value={pendingTasksCount} />
            </h4>
            <p className="text-xs text-[#00602B] dark:text-[#C7E995] mt-1 font-bold">
              Ver todas →
            </p>
            <div
              className="mt-2 h-1.5 w-full rounded-full bg-gray-200 dark:bg-black/35 overflow-hidden"
              title={totalTasksCount > 0 ? `${completedTasksCount} de ${totalTasksCount} tarefas concluídas (${taskCompletionPct}%)` : 'Nenhuma tarefa registrada'}
            >
              <div
                className="h-full rounded-full bg-[#00602B] dark:bg-[#C7E995]"
                style={{
                  width: barsReady ? `${taskCompletionPct}%` : '0%',
                  transition: barTransitionStyle,
                }}
              />
            </div>
          </div>
        </button>

      </div>

      {/* Main Dashboard Cards Grid: 1 col mobile, 2 cols tablet, 3 cols desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">

        {/* Column 1: Resumo das Lavouras */}
        <div className={`${cardSurfaceClass} flex flex-col justify-between min-h-[380px]`}>
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-bold text-sm uppercase tracking-wider text-gray-700 dark:text-[#FEF3DF]">Resumo das Lavouras</h4>
              <Sprout className="w-4 h-4 text-[#00843D] dark:text-[#C7E995]" />
            </div>

            {/* Simulated Donut Chart using simple SVG */}
            <div className="flex items-center justify-center py-3 relative">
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
                    return <circle cx="72" cy="72" r="54" stroke="currentColor" className="text-gray-200 dark:text-[#2D4A3E]" strokeWidth="8" fill="transparent" strokeDasharray="339 339" />;
                  }

                  return (
                    <>
                      {sojaLength > 0 && (
                        <circle
                          cx="72"
                          cy="72"
                          r="54"
                          stroke="#00843D"
                          strokeWidth="12"
                          fill="transparent"
                          strokeDasharray={barsReady ? `${sojaLength} 339` : '0 339'}
                          strokeDashoffset="0"
                          strokeLinecap="round"
                          style={{ transition: arcTransitionStyle }}
                        />
                      )}
                      {milhoLength > 0 && (
                        <circle
                          cx="72"
                          cy="72"
                          r="54"
                          stroke="#FF8C2E"
                          strokeWidth="12"
                          fill="transparent"
                          strokeDasharray={barsReady ? `${milhoLength} 339` : '0 339'}
                          strokeDashoffset={-sojaLength}
                          strokeLinecap="round"
                          style={{ transition: arcTransitionStyle }}
                        />
                      )}
                      {algodaoLength > 0 && (
                        <circle
                          cx="72"
                          cy="72"
                          r="54"
                          stroke="#C7E995"
                          strokeWidth="12"
                          fill="transparent"
                          strokeDasharray={barsReady ? `${algodaoLength} 339` : '0 339'}
                          strokeDashoffset={-(sojaLength + milhoLength)}
                          strokeLinecap="round"
                          style={{ transition: arcTransitionStyle }}
                        />
                      )}
                      {outrosLength > 0 && (
                        <circle
                          cx="72"
                          cy="72"
                          r="54"
                          stroke="currentColor"
                          className="text-[#475569] dark:text-[#FEF3DF]"
                          strokeWidth="12"
                          fill="transparent"
                          strokeDasharray={barsReady ? `${outrosLength} 339` : '0 339'}
                          strokeDashoffset={-(sojaLength + milhoLength + algodaoLength)}
                          strokeLinecap="round"
                          style={{ transition: arcTransitionStyle }}
                        />
                      )}
                    </>
                  );
                })()}
              </svg>
              {/* Total label inside center */}
              <div className="absolute text-center">
                <p className="text-2xl font-extrabold text-gray-800 dark:text-[#FEF3DF]">
                  <AnimatedNumber value={crops.reduce((sum, c) => sum + Number(c.area), 0)} />
                </p>
                <p className="text-[11px] text-gray-600 dark:text-[#C7E995] font-bold uppercase">Hectares</p>
              </div>
            </div>

            {/* Legend layout with animated percentage bars */}
            {(() => {
              const sojaArea = crops.filter(c => c.cropType === 'Soja').reduce((sum, c) => sum + Number(c.area), 0);
              const milhoArea = crops.filter(c => c.cropType === 'Milho').reduce((sum, c) => sum + Number(c.area), 0);
              const algodaoArea = crops.filter(c => c.cropType === 'Algodão').reduce((sum, c) => sum + Number(c.area), 0);
              const outrosArea = crops.filter(c => c.cropType !== 'Soja' && c.cropType !== 'Milho' && c.cropType !== 'Algodão').reduce((sum, c) => sum + Number(c.area), 0);
              const totalCropArea = crops.reduce((sum, c) => sum + Number(c.area), 0);

              const cropRows = [
                { label: 'Soja', area: sojaArea, pct: totalCropArea > 0 ? Math.round((sojaArea / totalCropArea) * 100) : 0, color: 'bg-[#00843D]', dot: 'bg-[#00843D]' },
                { label: 'Milho', area: milhoArea, pct: totalCropArea > 0 ? Math.round((milhoArea / totalCropArea) * 100) : 0, color: 'bg-[#FF8C2E]', dot: 'bg-[#FF8C2E]' },
                { label: 'Algodão', area: algodaoArea, pct: totalCropArea > 0 ? Math.round((algodaoArea / totalCropArea) * 100) : 0, color: 'bg-[#C7E995]', dot: 'bg-[#C7E995] border border-[#14231a]/20 dark:border-transparent' },
                { label: 'Outros', area: outrosArea, pct: totalCropArea > 0 ? Math.round((outrosArea / totalCropArea) * 100) : 0, color: 'bg-[#475569] dark:bg-[#FEF3DF]', dot: 'bg-[#475569] dark:bg-[#FEF3DF] border border-[#14231a]/20 dark:border-white/30' },
              ];

              return (
                <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs mt-2">
                  {cropRows.map((row) => (
                    <div key={row.label} className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${row.dot}`} />
                        <span className="text-gray-700 dark:text-[#FEF3DF] font-semibold truncate">
                          {row.label}: {row.area} ha ({row.pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-gray-200 dark:bg-black/35 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.color}`}
                          style={{
                            width: barsReady ? `${row.pct}%` : '0%',
                            transition: barTransitionStyle,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          <button 
            onClick={() => setActiveModule('crops')}
            className="min-h-[48px] w-full text-sm font-bold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1.5 hover:underline pt-2 mt-2 border-t border-gray-100 dark:border-[#00843D]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C7E995] rounded-xl"
          >
            Ver todas as lavouras <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Column 2: Atividades Recentes */}
        <div className={`${cardSurfaceClass} flex flex-col justify-between min-h-[380px]`}>
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-bold text-sm uppercase tracking-wider text-gray-700 dark:text-[#FEF3DF]">Atividades Recentes</h4>
              <Clock className="w-4 h-4 text-[#FF8C2E]" />
            </div>

            <div className="space-y-3">
              {recentActivities.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Clock className="w-8 h-8 text-gray-400 dark:text-[#C7E995]/50 mb-2" />
                  <p className="text-xs text-gray-600 dark:text-[#FEF3DF]/90 font-semibold">Nenhuma atividade recente cadastrada.</p>
                </div>
              ) : (
                recentActivities.map((task) => {
                  const isCompleted = task.completed;
                  return (
                    <div key={task.id} className="flex items-start gap-3 p-2.5 rounded-2xl bg-gray-50 dark:bg-black/20 border border-gray-100 dark:border-[#00843D]/20">
                      <div className={`p-2 rounded-xl mt-0.5 ${
                        task.category === 'Lavoura' ? 'bg-[#00843D]/20 text-[#00843D] dark:text-[#C7E995]' :
                        task.category === 'Pecuária' ? 'bg-[#FF8C2E]/20 text-[#FF8C2E]' :
                        task.category === 'Maquinário' ? 'bg-blue-100 dark:bg-blue-950/40 text-blue-500 dark:text-blue-300' :
                        task.category === 'Financeiro' ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-500 dark:text-[#C7E995]' :
                        'bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-[#FEF3DF]'
                      }`}>
                        {task.category === 'Lavoura' ? <Sprout className="w-4 h-4" /> :
                         task.category === 'Pecuária' ? <PawPrint className="w-4 h-4" /> :
                         task.category === 'Maquinário' ? <Tractor className="w-4 h-4" /> :
                         task.category === 'Financeiro' ? <DollarSign className="w-4 h-4" /> :
                         <Clock className="w-4 h-4" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs font-bold truncate text-gray-900 dark:text-[#FEF3DF] ${isCompleted ? 'line-through opacity-75' : ''}`}>{task.title}</p>
                        <p className="text-[11px] text-gray-600 dark:text-[#C7E995] font-semibold">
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
            className="min-h-[48px] w-full text-sm font-bold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1.5 hover:underline pt-2 mt-2 border-t border-gray-100 dark:border-[#00843D]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C7E995] rounded-xl"
          >
            Ver todas as tarefas <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Column 3: Saude do Rebanho */}
        <div className={`${cardSurfaceClass} flex flex-col justify-between min-h-[380px]`}>
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-bold text-sm uppercase tracking-wider text-gray-700 dark:text-[#FEF3DF]">Saúde do Rebanho</h4>
              <HeartPulse className="w-4 h-4 text-red-400" />
            </div>

            {/* Full 360° Circular Donut Chart */}
            <div className="flex items-center justify-center py-3 relative">
              <svg className="w-36 h-36 transform -rotate-90">
                {/* Background track circle */}
                <circle 
                  cx="72" 
                  cy="72" 
                  r="54" 
                  stroke="currentColor" 
                  strokeWidth="12" 
                  fill="transparent" 
                  className="text-gray-100 dark:text-[#FEF3DF]/15" 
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
                          strokeDasharray={barsReady ? `${healthyLength} 339` : '0 339'} 
                          strokeDashoffset="0" 
                          strokeLinecap="round"
                          style={{ transition: arcTransitionStyle }}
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
                          strokeDasharray={barsReady ? `${treatmentLength} 339` : '0 339'} 
                          strokeDashoffset={-healthyLength} 
                          strokeLinecap="round"
                          style={{ transition: arcTransitionStyle }}
                        />
                      )}
                    </>
                  );
                })()}
              </svg>
              {/* Internal absolute labels */}
              <div className="absolute text-center flex flex-col items-center justify-center">
                <p className="text-[11px] text-gray-600 dark:text-[#FEF3DF] font-bold uppercase">
                  {animalCount === 0 ? 'Sem Rebanho' : activeTreatmentsCount === 0 ? 'Excelente' : 'Atenção'}
                </p>
                <p className="text-2xl font-extrabold text-gray-800 dark:text-[#FEF3DF]">
                  <AnimatedNumber value={herdHealthyPct} suffix="%" />
                </p>
                <p className="text-[11px] text-[#00843D] dark:text-[#C7E995] font-bold">
                  Saúde
                </p>
              </div>
            </div>

            {/* Health detail parameters list with animated fill bars */}
            <div className="space-y-2.5 text-xs mt-2">
              {animalCount === 0 ? (
                <p className="text-center text-gray-600 dark:text-[#FEF3DF]/90 font-semibold py-4">Nenhum animal cadastrado no momento.</p>
              ) : (
                <>
                  {(() => {
                    const treatmentPct = Math.round((activeTreatmentsCount / animalCount) * 100);
                    return (
                      <>
                        <div className="space-y-1">
                          <div className="flex justify-between items-center font-semibold text-gray-800 dark:text-[#FEF3DF]">
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#00843D]" /> Saudáveis</span>
                            <span>{herdHealthyCount} cab. ({herdHealthyPct}%)</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-gray-200 dark:bg-black/35 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#00843D]"
                              style={{
                                width: barsReady ? `${herdHealthyPct}%` : '0%',
                                transition: barTransitionStyle,
                              }}
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between items-center font-semibold text-gray-700 dark:text-[#FEF3DF]">
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#FF8C2E]" /> Em tratamento</span>
                            <span>{activeTreatmentsCount} cab. ({treatmentPct}%)</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-gray-200 dark:bg-black/35 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#FF8C2E]"
                              style={{
                                width: barsReady ? `${treatmentPct}%` : '0%',
                                transition: barTransitionStyle,
                              }}
                            />
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </>
              )}
            </div>
          </div>

          <button 
            onClick={() => setActiveModule('animals')}
            className="min-h-[48px] w-full text-sm font-bold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1.5 hover:underline pt-2 mt-2 border-t border-gray-100 dark:border-[#00843D]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C7E995] rounded-xl"
          >
            Ver detalhes do rebanho <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Equipamentos em Uso */}
        <div className={`${cardSurfaceClass} flex flex-col justify-between min-h-[390px]`}>
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-bold text-sm uppercase tracking-wider text-gray-700 dark:text-[#FEF3DF]">Equipamentos em Uso</h4>
              <Tractor className="w-4 h-4 text-[#00843D] dark:text-[#C7E995]" />
            </div>

            <div className="bg-gray-50 dark:bg-black/25 rounded-2xl p-3 border border-gray-100 dark:border-[#00843D]/25 flex items-center gap-4 mb-4">
              <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#00843D]/20 to-[#C7E995]/20 flex items-center justify-center text-[#00843D] dark:text-[#C7E995] shrink-0">
                <Tractor className="w-7 h-7" />
              </div>
              <div>
                <p className="text-xs font-bold text-gray-900 dark:text-[#FEF3DF]">Patrulha Agrícola Ativa</p>
                <p className="text-[11px] text-gray-600 dark:text-[#C7E995] font-medium">Tratores operando em conformidade</p>
              </div>
            </div>

            <div className="space-y-3">
              {activeMachinery.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Tractor className="w-8 h-8 text-gray-400 dark:text-[#C7E995]/50 mb-2" />
                  <p className="text-xs text-gray-600 dark:text-[#FEF3DF]/90 font-semibold">Nenhum equipamento cadastrado.</p>
                </div>
              ) : (
                activeMachinery.slice(0, 3).map((item) => (
                  <div key={item.id} className="flex justify-between items-center text-xs p-1 border-b border-gray-100 dark:border-white/10 pb-2">
                    <div>
                      <p className="font-bold text-gray-900 dark:text-[#FEF3DF]">{item.name || item.model}</p>
                      <p className="text-[11px] text-gray-600 dark:text-[#FEF3DF]/90 font-medium">{item.status || 'Ativo'} • {item.location || 'Sede'}</p>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                      item.status === 'Disponível' || item.status === 'Em Uso' || item.status === 'Ativo'
                        ? 'bg-green-100 dark:bg-[#00843D]/35 text-green-800 dark:text-[#C7E995]'
                        : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                    }`}>{item.status || 'Ativo'}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <button 
            onClick={() => setActiveModule('machinery')}
            className="min-h-[48px] w-full text-sm font-bold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1.5 hover:underline pt-2 mt-2 border-t border-gray-100 dark:border-[#00843D]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C7E995] rounded-xl"
          >
            Ver todos equipamentos <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Alertas Importantes */}
        <div className={`${cardSurfaceClass} flex flex-col justify-between min-h-[390px]`}>
          <div>
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-bold text-sm uppercase tracking-wider text-gray-700 dark:text-[#FEF3DF]">Alertas Importantes</h4>
              <AlertTriangle className="w-4 h-4 text-[#FF8C2E]" />
            </div>

            <div className="space-y-3.5">
              {urgentTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <ShieldCheck className="w-8 h-8 text-green-500/60 dark:text-[#C7E995]/60 mb-2" />
                  <p className="text-xs text-green-700 dark:text-[#C7E995] font-semibold">Tudo sob controle! Nenhum alerta ativo.</p>
                </div>
              ) : (
                urgentTasks.slice(0, 3).map((alert) => (
                  <div key={alert.id} className="p-3 bg-amber-500/15 border border-amber-500/35 rounded-2xl flex gap-3">
                    <AlertTriangle className="text-[#FF8C2E] w-5 h-5 shrink-0 mt-0.5" />
                    <div>
                      <h5 className="text-xs font-bold text-gray-900 dark:text-[#FEF3DF]">{alert.title}</h5>
                      <span className="text-[11px] font-semibold text-gray-600 dark:text-[#FEF3DF]/90 mt-1 inline-block">{alert.time}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <button 
            onClick={() => setActiveModule('inventory')}
            className="min-h-[48px] w-full text-sm font-bold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1.5 hover:underline pt-2 mt-2 border-t border-gray-100 dark:border-[#00843D]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C7E995] rounded-xl"
          >
            Ver todos os alertas <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Financeiro do Mês */}
        <div className={`${cardSurfaceClass} flex flex-col justify-between min-h-[390px]`}>
          <div>
            <div className="flex justify-between items-center mb-3">
              <h4 className="font-bold text-sm uppercase tracking-wider text-gray-700 dark:text-[#FEF3DF]">Financeiro do Mês</h4>
              <div className="flex gap-2.5 text-[10px] font-bold uppercase">
                <span className="flex items-center gap-1 text-[#00843D] dark:text-[#C7E995]"><span className="w-2 h-2 bg-[#00843D] dark:bg-[#C7E995] rounded-full" /> Receitas</span>
                <span className="flex items-center gap-1 text-[#FF8C2E]"><span className="w-2 h-2 bg-[#FF8C2E] rounded-full" /> Despesas</span>
              </div>
            </div>

            {/* Professional Interactive Line/Area SVG chart */}
            <div className="h-36 flex flex-col justify-end py-2 relative mt-1">
              {totalRevenues === 0 && totalExpenses === 0 ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4">
                  <TrendingUp className="w-8 h-8 text-gray-400 dark:text-[#C7E995]/50 mb-2" />
                  <p className="text-xs text-gray-600 dark:text-[#FEF3DF]/90 font-semibold">Sem movimentações financeiras no período.</p>
                </div>
              ) : (
                <>
                  {/* Grid lines */}
                  <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-40">
                    <div className="border-b border-gray-100 dark:border-[#00843D]/20 w-full" />
                    <div className="border-b border-gray-100 dark:border-[#00843D]/20 w-full" />
                    <div className="border-b border-gray-100 dark:border-[#00843D]/20 w-full" />
                    <div className="border-b border-gray-100 dark:border-[#00843D]/20 w-full" />
                  </div>

                  {/* Graphic container */}
                  <svg className="w-full h-full relative z-10 overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
                    {/* Receitas Area & Line */}
                    <path d="M 0 70 Q 25 55, 50 35 T 100 20 L 100 100 L 0 100 Z" fill="url(#receitasGrad)" opacity="0.25" />
                    <path d="M 0 70 Q 25 55, 50 35 T 100 20" fill="none" stroke="#00843D" strokeWidth="2.5" strokeLinecap="round" />

                    {/* Despesas Area & Line */}
                    <path d="M 0 85 Q 25 78, 50 60 T 100 50 L 100 100 L 0 100 Z" fill="url(#despesasGrad)" opacity="0.2" />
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
              <div className="flex justify-between items-center text-[11px] font-bold text-gray-600 dark:text-[#FEF3DF]/90 mt-2 px-1">
                <span>Jan</span>
                <span>Fev</span>
                <span>Mar</span>
                <span>Abr</span>
                <span>Mai</span>
              </div>
            </div>

            {/* Compact Jan–Mai Heatmap from real monthly series */}
            <div className="mt-3 pt-3 border-t border-gray-100 dark:border-[#00843D]/20">
              <div className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] gap-1.5 items-center">
                <span className="text-[10px] font-bold uppercase text-gray-600 dark:text-[#C7E995]">Mês</span>
                {monthlyFinancials.map((m) => (
                  <span
                    key={m.month}
                    className="text-[10px] font-bold text-center text-gray-700 dark:text-[#FEF3DF]"
                  >
                    {m.month}
                  </span>
                ))}

                {/* Receitas row */}
                <span className="text-[11px] font-bold text-[#00843D] dark:text-[#C7E995]">Receitas</span>
                {monthlyFinancials.map((m) => {
                  const val = m.revenues;
                  const ratio = maxMonthlySeriesValue > 0 ? Math.min(1, val / maxMonthlySeriesValue) : 0;
                  const formattedVal = `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                  const cellStyle =
                    val > 0
                      ? {
                          backgroundColor: `rgba(0, 132, 61, ${(0.28 + ratio * 0.72).toFixed(2)})`,
                          borderColor: 'rgba(199, 233, 149, 0.45)',
                        }
                      : undefined;

                  return (
                    <div
                      key={`rec-${m.month}`}
                      title={`${m.month} • Receitas: ${formattedVal}`}
                      aria-label={`${m.month} Receitas: ${formattedVal}`}
                      style={cellStyle}
                      className={`h-5 rounded-md border transition-transform hover:scale-105 ${
                        val > 0
                          ? ''
                          : 'bg-gray-200 dark:bg-[#0D1E18] border-gray-300 dark:border-[#00843D]/25'
                      }`}
                    />
                  );
                })}

                {/* Despesas row */}
                <span className="text-[11px] font-bold text-[#FF8C2E]">Despesas</span>
                {monthlyFinancials.map((m) => {
                  const val = m.expenses;
                  const ratio = maxMonthlySeriesValue > 0 ? Math.min(1, val / maxMonthlySeriesValue) : 0;
                  const formattedVal = `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                  const cellStyle =
                    val > 0
                      ? {
                          backgroundColor: `rgba(249, 105, 36, ${(0.28 + ratio * 0.72).toFixed(2)})`,
                          borderColor: 'rgba(255, 140, 46, 0.5)',
                        }
                      : undefined;

                  return (
                    <div
                      key={`desp-${m.month}`}
                      title={`${m.month} • Despesas: ${formattedVal}`}
                      aria-label={`${m.month} Despesas: ${formattedVal}`}
                      style={cellStyle}
                      className={`h-5 rounded-md border transition-transform hover:scale-105 ${
                        val > 0
                          ? ''
                          : 'bg-gray-200 dark:bg-[#0D1E18] border-gray-300 dark:border-[#00843D]/25'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-3 mt-2 text-[10px] font-semibold text-gray-600 dark:text-[#FEF3DF]/90">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#00843D] inline-block" /> Receitas
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#F96924] inline-block" /> Despesas
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-gray-200 dark:bg-[#0D1E18] border border-gray-300 dark:border-[#00843D]/30 inline-block" /> R$ 0,00
                </span>
              </div>
            </div>

            {/* Aggregated values layout */}
            <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-gray-100 dark:border-[#00843D]/20">
              <div>
                <p className="text-[11px] text-gray-600 dark:text-[#FEF3DF]/90 uppercase font-bold">Receitas Totais</p>
                <p className="text-base font-extrabold text-green-700 dark:text-[#C7E995]">
                  <AnimatedNumber
                    value={totalRevenues}
                    prefix="R$ "
                    minimumFractionDigits={2}
                    maximumFractionDigits={2}
                  />
                </p>
                {totalRevenues > 0 && <span className="text-[11px] text-green-700 dark:text-[#C7E995] font-semibold">+8,3% vs anterior</span>}
              </div>
              <div>
                <p className="text-[11px] text-gray-600 dark:text-[#FEF3DF]/90 uppercase font-bold">Despesas Totais</p>
                <p className="text-base font-extrabold text-[#FF8C2E]">
                  <AnimatedNumber
                    value={totalExpenses}
                    prefix="R$ "
                    minimumFractionDigits={2}
                    maximumFractionDigits={2}
                  />
                </p>
                {totalExpenses > 0 && <span className="text-[11px] text-green-700 dark:text-[#C7E995] font-semibold">+5,7% vs anterior</span>}
              </div>
            </div>
          </div>

          <button 
            onClick={() => setActiveModule('finance')}
            className="min-h-[48px] w-full text-sm font-bold text-[#00843D] dark:text-[#C7E995] flex items-center gap-1.5 hover:underline pt-2 mt-2 border-t border-gray-100 dark:border-[#00843D]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C7E995] rounded-xl"
          >
            Ver relatório financeiro <ArrowRight className="w-4 h-4" />
          </button>
        </div>

      </div>

      {/* Row 3: Indicadores de Produtividade */}
      <div>
        <h4 className="text-sm font-bold uppercase text-gray-700 dark:text-[#FEF3DF] mb-4 tracking-wider">Indicadores de Produtividade</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          
          {/* Card 1 */}
          <div className="bg-white dark:bg-[#183028] border border-[#14231a]/15 dark:border-[#00843D]/35 rounded-2xl p-4 shadow-sm dark:shadow-[0_8px_24px_-8px_rgba(0,132,61,0.24),inset_0_1px_0_rgba(199,233,149,0.1)] flex items-center gap-3">
            <div className="p-3 bg-[#00843D]/15 rounded-xl text-[#00843D] dark:text-[#C7E995] shrink-0">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] text-gray-600 dark:text-[#FEF3DF]/90 font-bold uppercase leading-tight">Produtividade Soja</p>
              <h5 className="text-xl font-extrabold text-gray-900 dark:text-[#FEF3DF]">
                <AnimatedNumber value={62} suffix=" sc/ha" />
              </h5>
              <span className="text-[11px] text-green-700 dark:text-[#C7E995] font-semibold">+5,2% vs safra anterior</span>
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-white dark:bg-[#183028] border border-[#14231a]/15 dark:border-[#00843D]/35 rounded-2xl p-4 shadow-sm dark:shadow-[0_8px_24px_-8px_rgba(0,132,61,0.24),inset_0_1px_0_rgba(199,233,149,0.1)] flex items-center gap-3">
            <div className="p-3 bg-[#FF8C2E]/15 rounded-xl text-[#FF8C2E] shrink-0">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] text-gray-600 dark:text-[#FEF3DF]/90 font-bold uppercase leading-tight">Produtividade Milho</p>
              <h5 className="text-xl font-extrabold text-gray-900 dark:text-[#FEF3DF]">
                <AnimatedNumber value={118} suffix=" sc/ha" />
              </h5>
              <span className="text-[11px] text-green-700 dark:text-[#C7E995] font-semibold">+3,1% vs safra anterior</span>
            </div>
          </div>

          {/* Card 3 */}
          <div className="bg-white dark:bg-[#183028] border border-[#14231a]/15 dark:border-[#00843D]/35 rounded-2xl p-4 shadow-sm dark:shadow-[0_8px_24px_-8px_rgba(0,132,61,0.24),inset_0_1px_0_rgba(199,233,149,0.1)] flex items-center gap-3">
            <div className="p-3 bg-purple-100 dark:bg-purple-950/40 rounded-xl text-purple-600 dark:text-purple-300 shrink-0">
              <PawPrint className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] text-gray-600 dark:text-[#FEF3DF]/90 font-bold uppercase leading-tight">Taxa de Lotação</p>
              <h5 className="text-xl font-extrabold text-gray-900 dark:text-[#FEF3DF]">
                <AnimatedNumber
                  value={2.8}
                  suffix=" UA/ha"
                  minimumFractionDigits={1}
                  maximumFractionDigits={1}
                />
              </h5>
              <span className="text-[11px] text-green-700 dark:text-[#C7E995] font-semibold">+2,3% vs mês anterior</span>
            </div>
          </div>

          {/* Card 4 */}
          <div className="bg-white dark:bg-[#183028] border border-[#14231a]/15 dark:border-[#00843D]/35 rounded-2xl p-4 shadow-sm dark:shadow-[0_8px_24px_-8px_rgba(0,132,61,0.24),inset_0_1px_0_rgba(199,233,149,0.1)] flex items-center gap-3">
            <div className="p-3 bg-blue-100 dark:bg-blue-950/40 rounded-xl text-blue-500 dark:text-blue-300 shrink-0">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] text-gray-600 dark:text-[#FEF3DF]/90 font-bold uppercase leading-tight">Conversão Alimentar</p>
              <h5 className="text-xl font-extrabold text-gray-900 dark:text-[#FEF3DF]">
                <AnimatedNumber
                  value={6.2}
                  suffix=" kg/kg"
                  minimumFractionDigits={1}
                  maximumFractionDigits={1}
                />
              </h5>
              <span className="text-[11px] text-green-700 dark:text-[#C7E995] font-semibold">-1,2% vs mês anterior</span>
            </div>
          </div>

        </div>
      </div>

    </div>
  );
}
