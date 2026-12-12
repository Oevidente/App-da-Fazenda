import React, { useState } from 'react';
import { CheckSquare, Square, Plus, Trash2, Edit3, Calendar, User, Tag, AlertCircle, Clock, Filter } from 'lucide-react';
import { useFirestoreCollection } from '../lib/useFirestoreCollection';
import { normalizeSearchText } from '../lib/text';
import ConfirmModal from './ConfirmModal';
import SearchInput from './SearchInput';
import PlanningSection from './PlanningSection';

interface Task {
  id: string;
  title: string;
  dueDate: string;
  assignedTo: string;
  priority: 'Baixa' | 'Média' | 'Alta' | 'URGENTE';
  category: 'Lavoura' | 'Pecuária' | 'Financeiro' | 'Maquinário' | 'Geral';
  completed: boolean;
  createdAt?: number;
}

interface TasksProps {
  actionSignal?: { action: string; seq: number } | null;
}

const getTodayISO = () => new Date().toISOString().split('T')[0];

const formatDueDate = (value: string) => {
  if (!value) return 'Sem data';
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString('pt-BR');
};

const isOverdue = (value: string, completed: boolean) => {
  if (!value || completed) return false;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T23:59:59`) : new Date(value);
  return !Number.isNaN(parsed.getTime()) && parsed < new Date();
};

export default function Tasks({ actionSignal }: TasksProps = {}) {
  const { items: tasks, add, update, remove } = useFirestoreCollection<Task>('tasks');

  const [filterCategory, setFilterCategory] = useState<string>('todos');
  const [filterPriority, setFilterPriority] = useState<string>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);

  const [newTask, setNewTask] = useState<Omit<Task, 'id' | 'completed'>>({
    title: '',
    dueDate: getTodayISO(),
    assignedTo: '',
    priority: 'Média',
    category: 'Geral'
  });

  const resetForm = () => {
    setEditingId(null);
    setNewTask({
      title: '',
      dueDate: getTodayISO(),
      assignedTo: '',
      priority: 'Média',
      category: 'Geral'
    });
  };

  React.useEffect(() => {
    if (actionSignal?.action === 'new-task') {
      resetForm();
      setShowAddModal(true);
    }
  }, [actionSignal]);

  const handleOpenCreateModal = () => {
    resetForm();
    setShowAddModal(true);
  };

  const handleEditTask = (task: Task) => {
    setEditingId(task.id);
    setNewTask({
      title: task.title || '',
      dueDate: task.dueDate || getTodayISO(),
      assignedTo: task.assignedTo || '',
      priority: task.priority || 'Média',
      category: task.category || 'Geral'
    });
    setShowAddModal(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title.trim()) return;

    const payload = {
      title: newTask.title.trim(),
      dueDate: newTask.dueDate,
      assignedTo: newTask.assignedTo.trim(),
      priority: newTask.priority,
      category: newTask.category,
    };

    if (editingId) {
      await update(editingId, payload);
    } else {
      await add({
        ...payload,
        completed: false,
      });
    }

    resetForm();
    setShowAddModal(false);
  };

  const toggleTask = async (task: Task) => {
    await update(task.id, { completed: !task.completed });
  };

  const confirmDeleteTask = async () => {
    if (!taskToDelete) return;
    await remove(taskToDelete.id);
    setTaskToDelete(null);
  };

  const normalizedSearch = normalizeSearchText(searchQuery);
  const filteredTasks = tasks.filter(t => {
    const catMatch = filterCategory === 'todos' || t.category === filterCategory;
    const priMatch = filterPriority === 'todos' || t.priority === filterPriority;
    const searchMatch =
      !normalizedSearch ||
      [t.title, t.assignedTo]
        .filter(Boolean)
        .some((field) => normalizeSearchText(String(field)).includes(normalizedSearch));
    return catMatch && priMatch && searchMatch;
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
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Concluídas</p>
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
              onChange={e => setFilterCategory(e.target.value)}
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
              onChange={e => setFilterPriority(e.target.value)}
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

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Buscar por título ou responsável..."
            className="w-full sm:w-64"
          />
          <button
            onClick={handleOpenCreateModal}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-3 sm:py-2 bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md border border-[#C7E995]/30 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Nova Tarefa
          </button>
        </div>
      </div>

      {/* Task Checklist list */}
      <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl overflow-hidden shadow-sm">
        {filteredTasks.length === 0 ? (
          normalizedSearch ? (
            <div className="p-10 text-center">
              <p className="text-sm text-gray-600 dark:text-[#FEF3DF]/75 font-medium">
                Nada encontrado pra '{searchQuery.trim()}'
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-3 px-4 py-2 rounded-xl text-xs font-semibold bg-[#00843D]/10 text-[#00843D] dark:text-[#C7E995] hover:bg-[#00843D]/20 transition-colors"
              >
                Limpar busca
              </button>
            </div>
          ) : (
            <div className="p-10 text-center text-gray-400 dark:text-gray-500">
              Nenhuma tarefa encontrada com os filtros selecionados.
            </div>
          )
        ) : (
          <div className="divide-y divide-gray-50 dark:divide-[#00843D]/10">
            {filteredTasks.map((task) => (
              <div 
                key={task.id} 
                className={`flex items-center justify-between p-4 px-5 transition-all hover:bg-emerald-50 dark:hover:bg-[#00843D]/5 ${
                  task.completed ? 'opacity-65' : ''
                }`}
              >
                <div className="flex items-center gap-4 flex-1 min-w-0">
                  <button 
                    onClick={() => toggleTask(task)}
                    className="text-gray-400 dark:text-gray-500 hover:text-[#00843D] dark:hover:text-[#C7E995] transition-colors shrink-0"
                    title={task.completed ? 'Marcar como pendente' : 'Concluir tarefa'}
                  >
                    {task.completed ? (
                      <CheckSquare className="w-6 h-6 text-[#00843D] dark:text-[#C7E995]" />
                    ) : (
                      <Square className="w-6 h-6" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold text-gray-800 dark:text-[#FEF3DF] ${task.completed ? 'line-through text-gray-400 dark:text-[#FEF3DF]/40' : ''}`}>
                      {task.title}
                    </p>
                    
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">
                      <span className={`flex items-center gap-1 ${isOverdue(task.dueDate, task.completed) ? 'text-red-500 font-semibold' : ''}`}>
                        <Calendar className="w-3.5 h-3.5" />
                        Vence: {formatDueDate(task.dueDate)}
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

                <div className="flex items-center gap-2 ml-4 shrink-0">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    task.priority === 'URGENTE' ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400' :
                    task.priority === 'Alta' ? 'bg-[#FF8C2E]/10 text-[#FF8C2E]' :
                    task.priority === 'Média' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300' :
                    'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                  }`}>
                    {task.priority}
                  </span>

                  <button
                    onClick={() => handleEditTask(task)}
                    className="p-1.5 hover:bg-emerald-100 dark:hover:bg-[#00843D]/20 text-gray-500 dark:text-[#FEF3DF]/70 hover:text-[#00843D] dark:hover:text-[#C7E995] rounded-lg transition-all"
                    title="Editar tarefa"
                    aria-label="Editar tarefa"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => setTaskToDelete(task)}
                    className="p-1.5 hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 rounded-lg transition-all"
                    title="Excluir tarefa"
                    aria-label="Excluir tarefa"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/40 rounded-3xl p-6 max-w-md w-full shadow-2xl text-gray-800 dark:text-[#FEF3DF]">
            <h3 className="text-xl font-semibold mb-4">
              {editingId ? 'Editar Tarefa Rural' : 'Nova Tarefa Rural'}
            </h3>
            <form onSubmit={handleSaveTask} className="space-y-4">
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
                    onChange={e => setNewTask({...newTask, category: e.target.value as Task['category']})}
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
                    onChange={e => setNewTask({...newTask, priority: e.target.value as Task['priority']})}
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
                  onClick={() => {
                    resetForm();
                    setShowAddModal(false);
                  }}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-100 dark:hover:bg-emerald-500/10 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md"
                >
                  {editingId ? 'Salvar Alterações' : 'Criar Tarefa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <section className="space-y-3 pt-2">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-[#FEF3DF]">Agenda</h3>
        <PlanningSection moduleName="tasks" />
      </section>

      <ConfirmModal
        isOpen={taskToDelete !== null}
        title="Excluir Tarefa"
        description={taskToDelete ? `Deseja realmente excluir a tarefa "${taskToDelete.title}"? Esta ação não pode ser desfeita.` : ''}
        onConfirm={confirmDeleteTask}
        onCancel={() => setTaskToDelete(null)}
      />
    </div>
  );
}
