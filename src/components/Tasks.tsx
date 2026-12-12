import React, { useState } from 'react';
import { CheckSquare, Square, Plus, Trash2, Calendar, User, Tag, AlertCircle, Clock, Filter } from 'lucide-react';

interface Task {
  id: string;
  title: string;
  dueDate: string;
  assignedTo: string;
  priority: 'Baixa' | 'Média' | 'Alta' | 'URGENTE';
  category: 'Lavoura' | 'Pecuária' | 'Financeiro' | 'Maquinário' | 'Geral';
  completed: boolean;
}

const INITIAL_TASKS: Task[] = [
  { id: '1', title: 'Vacinação contra Febre Aftosa - Lote Principal', dueDate: '2026-08-10', assignedTo: 'Maria Santos', priority: 'URGENTE', category: 'Pecuária', completed: false },
  { id: '2', title: 'Manutenção Preventiva Trator John Deere', dueDate: '2026-08-08', assignedTo: 'Carlos Lima', priority: 'Alta', category: 'Maquinário', completed: false },
  { id: '3', title: 'Monitoramento Umidade Solo - Lavoura 5', dueDate: '2026-08-06', assignedTo: 'João Silva', priority: 'URGENTE', category: 'Lavoura', completed: false },
  { id: '4', title: 'Fechamento de Caixa Semanal', dueDate: '2026-08-07', assignedTo: 'Bela de Souza', priority: 'Média', category: 'Financeiro', completed: false },
  { id: '5', title: 'Compra de Sementes e Fertilizantes NPK', dueDate: '2026-08-12', assignedTo: 'Bela de Souza', priority: 'Alta', category: 'Geral', completed: false },
  { id: '6', title: 'Limpeza de Cochos no Piquete Norte', dueDate: '2026-08-15', assignedTo: 'João Silva', priority: 'Baixa', category: 'Pecuária', completed: true },
  { id: '7', title: 'Ajuste de bicos de pulverização', dueDate: '2026-08-09', assignedTo: 'Carlos Lima', priority: 'Média', category: 'Maquinário', completed: true }
];

interface TasksProps {
  activeSubOverride?: string | null;
  onSubChange?: (subId: string) => void;
  actionSignal?: { action: string; seq: number } | null;
}

export default function Tasks({ activeSubOverride, onSubChange, actionSignal }: TasksProps = {}) {
  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = localStorage.getItem('agro_tasks');
    return saved ? JSON.parse(saved) : INITIAL_TASKS;
  });

  const [filterCategory, setFilterCategory] = useState<string>('todos');
  const [filterPriority, setFilterPriority] = useState<string>('todos');
  const [showAddModal, setShowAddModal] = useState(false);

  React.useEffect(() => {
    if (!activeSubOverride) return;
    if (activeSubOverride === 'all') {
      setFilterCategory('todos');
      setFilterPriority('todos');
    } else if (activeSubOverride === 'urgent') {
      setFilterCategory('todos');
      setFilterPriority('URGENTE');
    } else if (activeSubOverride.startsWith('cat:')) {
      setFilterCategory(activeSubOverride.slice(4));
      setFilterPriority('todos');
    }
  }, [activeSubOverride]);

  React.useEffect(() => {
    if (actionSignal?.action === 'new-task') {
      setShowAddModal(true);
    }
  }, [actionSignal]);

  const [newTask, setNewTask] = useState<Omit<Task, 'id' | 'completed'>>({
    title: '',
    dueDate: new Date().toISOString().split('T')[0],
    assignedTo: '',
    priority: 'Média',
    category: 'Geral'
  });

  const saveTasks = (updated: Task[]) => {
    setTasks(updated);
    localStorage.setItem('agro_tasks', JSON.stringify(updated));
    // Trigger window event so other widgets can update without re-fetching
    window.dispatchEvent(new Event('agro_tasks_changed'));
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title.trim()) return;
    const item: Task = {
      id: Date.now().toString(),
      ...newTask,
      completed: false
    };
    const updated = [item, ...tasks];
    saveTasks(updated);
    setNewTask({
      title: '',
      dueDate: new Date().toISOString().split('T')[0],
      assignedTo: '',
      priority: 'Média',
      category: 'Geral'
    });
    setShowAddModal(false);
  };

  const toggleTask = (id: string) => {
    const updated = tasks.map(t => t.id === id ? { ...t, completed: !t.completed } : t);
    saveTasks(updated);
  };

  const deleteTask = (id: string) => {
    const updated = tasks.filter(t => t.id !== id);
    saveTasks(updated);
  };

  const filteredTasks = tasks.filter(t => {
    const catMatch = filterCategory === 'todos' || t.category === filterCategory;
    const priMatch = filterPriority === 'todos' || t.priority === filterPriority;
    return catMatch && priMatch;
  });

  const pendingCount = tasks.filter(t => !t.completed).length;

  return (
    <div className="space-y-6">
      {/* Mini top metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-[#FF8C2E]/10 rounded-xl">
            <Clock className="w-6 h-6 text-[#FF8C2E]" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Tarefas Pendentes</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">{pendingCount}</h4>
          </div>
        </div>

        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-red-100 dark:bg-red-950/20 rounded-xl">
            <AlertCircle className="w-6 h-6 text-red-500" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Urgentes / Alta Prioridade</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">
              {tasks.filter(t => !t.completed && (t.priority === 'URGENTE' || t.priority === 'Alta')).length}
            </h4>
          </div>
        </div>

        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-[#00843D]/10 rounded-xl">
            <CheckSquare className="w-6 h-6 text-[#00843D] dark:text-[#C7E995]" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Concluídas hoje</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">
              {tasks.filter(t => t.completed).length}
            </h4>
          </div>
        </div>
      </div>

      {/* Toolbar & Filter */}
      <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 p-4 rounded-3xl shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-[#FEF3DF]/70 font-semibold uppercase">
            <Filter className="w-4 h-4 text-gray-400 dark:text-gray-500" /> Filtrar:
          </div>
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <select
              value={filterCategory}
              onChange={e => {
                const val = e.target.value;
                setFilterCategory(val);
                if (val === 'todos') {
                  onSubChange?.(filterPriority === 'URGENTE' ? 'urgent' : 'all');
                } else {
                  onSubChange?.(`cat:${val}`);
                }
              }}
              className="w-full sm:w-auto bg-gray-50 dark:bg-[#183028]/60 border border-gray-200 dark:border-[#00843D]/30 text-xs px-3 py-2 sm:py-1.5 rounded-xl text-gray-700 dark:text-[#FEF3DF]"
            >
              <option value="todos">Todas Categorias</option>
              <option value="Lavoura">Lavouras</option>
              <option value="Pecuária">Pecuária</option>
              <option value="Financeiro">Financeiro</option>
              <option value="Maquinário">Maquinário</option>
              <option value="Geral">Geral</option>
            </select>

            <select
              value={filterPriority}
              onChange={e => {
                const val = e.target.value;
                setFilterPriority(val);
                if (val === 'URGENTE' && filterCategory === 'todos') {
                  onSubChange?.('urgent');
                } else if (filterCategory === 'todos') {
                  onSubChange?.('all');
                }
              }}
              className="w-full sm:w-auto bg-gray-50 dark:bg-[#183028]/60 border border-gray-200 dark:border-[#00843D]/30 text-xs px-3 py-2 sm:py-1.5 rounded-xl text-gray-700 dark:text-[#FEF3DF]"
            >
              <option value="todos">Todas Prioridades</option>
              <option value="Baixa">Prioridade Baixa</option>
              <option value="Média">Prioridade Média</option>
              <option value="Alta">Prioridade Alta</option>
              <option value="URGENTE">Prioridade URGENTE</option>
            </select>
          </div>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="w-full lg:w-auto flex items-center justify-center gap-2 px-4 py-3 sm:py-2 bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md border border-[#C7E995]/30"
        >
          <Plus className="w-4 h-4" /> Nova Tarefa
        </button>
      </div>

      {/* Task Checklist list */}
      <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl overflow-hidden shadow-sm">
        {filteredTasks.length === 0 ? (
          <div className="p-10 text-center text-gray-400 dark:text-gray-500">
            Nenhuma tarefa pendente com os filtros selecionados.
          </div>
        ) : (
          <div className="divide-y divide-gray-50 dark:divide-[#00843D]/10">
            {filteredTasks.map((task) => (
              <div 
                key={task.id} 
                className={`flex items-center justify-between p-4 px-5 transition-all hover:bg-emerald-50 dark:hover:bg-[#00843D]/5 ${
                  task.completed ? 'opacity-65' : ''
                }`}
              >
                <div className="flex items-center gap-4 flex-1">
                  <button 
                    onClick={() => toggleTask(task.id)}
                    className="text-gray-400 dark:text-gray-500 hover:text-[#00843D] dark:hover:text-[#C7E995] transition-colors"
                  >
                    {task.completed ? (
                      <CheckSquare className="w-6 h-6 text-[#00843D] dark:text-[#C7E995]" />
                    ) : (
                      <Square className="w-6 h-6" />
                    )}
                  </button>

                  <div className="flex-1">
                    <p className={`text-sm font-semibold text-gray-800 dark:text-[#FEF3DF] ${task.completed ? 'line-through text-gray-400 dark:text-[#FEF3DF]/40' : ''}`}>
                      {task.title}
                    </p>
                    
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">
                      <span className={`flex items-center gap-1 ${new Date(task.dueDate) < new Date() && !task.completed ? 'text-red-500 font-semibold' : ''}`}>
                        <Calendar className="w-3.5 h-3.5" />
                        Vence: {new Date(task.dueDate).toLocaleDateString('pt-BR')}
                      </span>
                      {task.assignedTo && (
                        <span className="flex items-center gap-1 text-gray-600 dark:text-[#FEF3DF]/80">
                          <User className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500" />
                          {task.assignedTo}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Tag className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500" />
                        {task.category}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 ml-4">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    task.priority === 'URGENTE' ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400' :
                    task.priority === 'Alta' ? 'bg-[#FF8C2E]/10 text-[#FF8C2E]' :
                    task.priority === 'Média' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300' :
                    'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                  }`}>
                    {task.priority}
                  </span>

                  <button
                    onClick={() => deleteTask(task.id)}
                    className="p-1.5 hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 rounded-lg transition-all"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/40 rounded-3xl p-6 max-w-md w-full shadow-2xl text-gray-800 dark:text-[#FEF3DF]">
            <h3 className="text-xl font-semibold mb-4">Nova Tarefa Rural</h3>
            <form onSubmit={handleAddTask} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Título da Tarefa *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Monitoramento de pragas talhão 3"
                  value={newTask.title}
                  onChange={e => setNewTask({...newTask, title: e.target.value})}
                  className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Categoria *</label>
                  <select
                    value={newTask.category}
                    onChange={e => setNewTask({...newTask, category: e.target.value as any})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  >
                    <option value="Geral">Geral</option>
                    <option value="Lavoura">Lavouras</option>
                    <option value="Pecuária">Pecuária</option>
                    <option value="Financeiro">Financeiro</option>
                    <option value="Maquinário">Maquinário</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Prioridade *</label>
                  <select
                    value={newTask.priority}
                    onChange={e => setNewTask({...newTask, priority: e.target.value as any})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  >
                    <option value="Baixa">Baixa</option>
                    <option value="Média">Média</option>
                    <option value="Alta">Alta</option>
                    <option value="URGENTE">URGENTE</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Atribuir para</label>
                  <input
                    type="text"
                    placeholder="Ex: João Silva"
                    value={newTask.assignedTo}
                    onChange={e => setNewTask({...newTask, assignedTo: e.target.value})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Data Limite *</label>
                  <input
                    type="date"
                    required
                    value={newTask.dueDate}
                    onChange={e => setNewTask({...newTask, dueDate: e.target.value})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-100 dark:hover:bg-emerald-500/10 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md"
                >
                  Criar Tarefa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
