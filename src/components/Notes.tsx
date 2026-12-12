import React, { useState, useEffect, useRef } from 'react';
import { 
  Plus, 
  Search, 
  Tag, 
  Network, 
  Sparkles, 
  Trash2, 
  Edit3, 
  BookOpen, 
  ArrowLeft, 
  ChevronRight, 
  Compass, 
  HelpCircle,
  FileText,
  Clock,
  Link as LinkIcon,
  RefreshCw,
  Eye,
  Check
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { Note, ModuleType } from '../types';
import * as d3 from 'd3';
import ConfirmModal from './ConfirmModal';

interface NotesProps {
  activeSubOverride?: string | null;
  onSubChange?: (subId: string) => void;
  actionSignal?: { action: string; seq: number } | null;
}

export default function Notes({ activeSubOverride, onSubChange, actionSignal }: NotesProps = {}) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  
  // Active UI States
  const [activeTab, setActiveTab] = useState<'list' | 'graph'>('list');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [loadingAI, setLoadingAI] = useState(false);

  // Delete confirm modal state
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [noteToDeleteId, setNoteToDeleteId] = useState<string | null>(null);

  // Form States
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formCategory, setFormCategory] = useState('geral');
  const [tagInput, setTagInput] = useState('');
  const [formTags, setFormTags] = useState<string[]>([]);
  const [useAI, setUseAI] = useState(true);

  // Graph Dimensions
  const svgRef = useRef<SVGSVGElement | null>(null);
  const graphContainerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(800);

  // Categories list
  const categories = [
    { id: 'geral', label: 'Geral', color: '#10b981', bg: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' },
    { id: 'animals', label: 'Animais', color: '#3b82f6', bg: 'bg-blue-500/10 border-blue-500/20 text-blue-400' },
    { id: 'sales', label: 'Vendas & Safra', color: '#f59e0b', bg: 'bg-amber-500/10 border-amber-500/20 text-amber-400' },
    { id: 'machinery', label: 'Máquinas', color: '#8b5cf6', bg: 'bg-violet-500/10 border-violet-500/20 text-violet-400' },
    { id: 'finance', label: 'Financeiro', color: '#ef4444', bg: 'bg-red-500/10 border-red-500/20 text-red-400' },
    { id: 'logistics', label: 'Logística', color: '#06b6d4', bg: 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400' },
  ];

  // Helper to get color of a category
  const getCategoryColor = (catId: string) => {
    return categories.find(c => c.id === catId)?.color || '#94a3b8';
  };

  const getCategoryLabel = (catId: string) => {
    return categories.find(c => c.id === catId)?.label || 'Geral';
  };

  const getCategoryStyles = (catId: string) => {
    return categories.find(c => c.id === catId)?.bg || 'bg-slate-500/10 border-slate-500/20 text-slate-400';
  };

  // 1. Fetch Notes from Firestore in Real-Time
  useEffect(() => {
    const notesCollection = collection(db, 'notes');
    const unsubscribe = onSnapshot(
      notesCollection,
      (snapshot) => {
        const fetchedNotes: Note[] = [];
        snapshot.forEach((doc) => {
          const data = doc.data();
          fetchedNotes.push({
            id: doc.id,
            title: data.title || '',
            content: data.content || '',
            category: data.category || 'geral',
            tags: data.tags || [],
            autoTags: data.autoTags || [],
            links: data.links || [],
            createdAt: data.createdAt || Date.now(),
          });
        });
        // Sort by creation date descending
        fetchedNotes.sort((a, b) => b.createdAt - a.createdAt);
        setNotes(fetchedNotes);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'notes');
      }
    );

    return () => unsubscribe();
  }, []);

  // Update container size for D3 Graph on window resize
  useEffect(() => {
    if (graphContainerRef.current) {
      setContainerWidth(graphContainerRef.current.clientWidth);
    }
    const handleResize = () => {
      if (graphContainerRef.current) {
        setContainerWidth(graphContainerRef.current.clientWidth);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [activeTab]);

  // Extract all unique tags
  const allUniqueTags = Array.from(
    new Set(notes.flatMap(n => [...(n.tags || []), ...(n.autoTags || [])]))
  ).sort();

  // Filter notes based on filters
  const filteredNotes = notes.filter((note) => {
    const matchesSearch = 
      note.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      note.content.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesCategory = selectedCategory === 'all' || note.category === selectedCategory;
    
    const noteAllTags = [...(note.tags || []), ...(note.autoTags || [])];
    const matchesTag = selectedTag === 'all' || noteAllTags.includes(selectedTag);

    return matchesSearch && matchesCategory && matchesTag;
  });

  const selectedNote = notes.find(n => n.id === selectedNoteId);

  // Reset form
  const resetForm = () => {
    setFormTitle('');
    setFormContent('');
    setFormCategory('geral');
    setFormTags([]);
    setTagInput('');
    setUseAI(true);
  };

  // Add tag to form
  const handleAddTag = () => {
    const trimmed = tagInput.trim().toLowerCase();
    if (trimmed && !formTags.includes(trimmed)) {
      setFormTags([...formTags, trimmed]);
    }
    setTagInput('');
  };

  const handleRemoveTag = (indexToRemove: number) => {
    setFormTags(formTags.filter((_, idx) => idx !== indexToRemove));
  };

  // Save Note (Create or Update)
  const handleSaveNote = async () => {
    if (!formTitle.trim() || !formContent.trim()) return;

    setLoadingAI(true);
    // Simulate a brief local processing delay for high quality UI feel (300ms)
    await new Promise(resolve => setTimeout(resolve, 300));

    try {
      let finalTags = [...formTags];
      let suggestedTags: string[] = [];
      let linkedNoteIds: string[] = [];

      // Check explicit wiki-links in the markdown [[Title]]
      const wikiLinkRegex = /\[\[(.*?)\]\]/g;
      let match;
      const detectedWikiLinks: string[] = [];
      while ((match = wikiLinkRegex.exec(formContent)) !== null) {
        const linkedTitle = match[1].trim();
        // Find if any note has this exact title (case insensitive)
        const targetNote = notes.find(n => n.title.toLowerCase() === linkedTitle.toLowerCase());
        if (targetNote && !detectedWikiLinks.includes(targetNote.id)) {
          detectedWikiLinks.push(targetNote.id);
        }
      }

      // 2. Local Tag Extraction & Connection Algorithm (100% Free, Instant, No Cost!)
      if (useAI) {
        const textToAnalyze = `${formTitle} ${formContent}`.toLowerCase();
        
        // Dictionary of agricultural and general farm terms
        const dictionary: Record<string, string[]> = {
          'gado': ['vaca', 'boi', 'bezerro', 'touro', 'mimosa', 'estrela', 'rebanho', 'pasto', 'lote', 'veterinário', 'gado', 'novilha', 'leite', 'ordenha', 'leiteira', 'bovino', 'bovina'],
          'vacina': ['vacina', 'aftosa', 'dosagem', 'remédio', 'doença', 'febre', 'médico', 'tratamento', 'aplicação', 'veterinario'],
          'safra': ['safra', 'milho', 'soja', 'colheita', 'silo', 'adubo', 'fertilizante', 'plantio', 'semente', 'saca', 'sacas', 'cultivo', 'grão'],
          'financeiro': ['venda', 'compra', 'lucro', 'gasto', 'pagamento', 'reais', 'custo', 'nota', 'fiscal', 'despesa', 'faturamento', 'caixa', 'banco', 'preço'],
          'maquinario': ['trator', 'colheitadeira', 'implemento', 'diesel', 'peças', 'motor', 'manutenção', 'arado', 'oficina', 'combustível'],
          'logistica': ['frete', 'caminhão', 'transporte', 'armazém', 'galpão', 'entrega', 'carga', 'estoque', 'saco']
        };

        // Extract auto tags based on keywords
        for (const [tag, keywords] of Object.entries(dictionary)) {
          if (keywords.some(kw => textToAnalyze.includes(kw))) {
            suggestedTags.push(tag);
          }
        }

        // Find implicit semantic connections with other existing notes
        notes.forEach(otherNote => {
          if (otherNote.id === selectedNoteId) return;
          
          const otherText = `${otherNote.title} ${otherNote.content}`.toLowerCase();
          
          // Connect if another note's title is mentioned anywhere in our text
          if (otherNote.title.trim().length > 3 && textToAnalyze.includes(otherNote.title.toLowerCase().trim())) {
            linkedNoteIds.push(otherNote.id);
          }
          
          // Connect if current note's title is mentioned in the other note's text
          if (formTitle.trim().length > 3 && otherText.includes(formTitle.toLowerCase().trim())) {
            linkedNoteIds.push(otherNote.id);
          }
        });
      }

      // Merge explicit wiki-links and semantic automatic links
      const mergedLinks = Array.from(new Set([...detectedWikiLinks, ...linkedNoteIds]));

      const noteData = {
        title: formTitle,
        content: formContent,
        category: formCategory,
        tags: finalTags,
        autoTags: suggestedTags,
        links: mergedLinks,
        createdAt: selectedNote ? selectedNote.createdAt : Date.now(),
      };

      if (isEditing && selectedNoteId) {
        await updateDoc(doc(db, 'notes', selectedNoteId), noteData);
        
        // Create bidirectional links on linked notes too!
        for (const linkedId of mergedLinks) {
          const partnerNote = notes.find(n => n.id === linkedId);
          if (partnerNote && !partnerNote.links.includes(selectedNoteId)) {
            await updateDoc(doc(db, 'notes', linkedId), {
              links: Array.from(new Set([...partnerNote.links, selectedNoteId]))
            });
          }
        }
      } else {
        const docRef = await addDoc(collection(db, 'notes'), noteData);
        
        // Update partner notes for bidirectionality
        for (const linkedId of mergedLinks) {
          const partnerNote = notes.find(n => n.id === linkedId);
          if (partnerNote && !partnerNote.links.includes(docRef.id)) {
            await updateDoc(doc(db, 'notes', linkedId), {
              links: Array.from(new Set([...partnerNote.links, docRef.id]))
            });
          }
        }
        setSelectedNoteId(docRef.id);
      }

      setIsEditing(false);
      setIsCreating(false);
      resetForm();
    } catch (error) {
      handleFirestoreError(error, isEditing ? OperationType.UPDATE : OperationType.CREATE, 'notes');
    } finally {
      setLoadingAI(false);
    }
  };

  const confirmDeleteNote = (id: string) => {
    setNoteToDeleteId(id);
    setDeleteConfirmOpen(true);
  };

  const handleDeleteNote = async () => {
    if (!noteToDeleteId) return;
    try {
      await deleteDoc(doc(db, 'notes', noteToDeleteId));
      if (selectedNoteId === noteToDeleteId) {
        setSelectedNoteId(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `notes/${noteToDeleteId}`);
    } finally {
      setDeleteConfirmOpen(false);
      setNoteToDeleteId(null);
    }
  };

  const startEdit = (note: Note) => {
    setFormTitle(note.title);
    setFormContent(note.content);
    setFormCategory(note.category);
    setFormTags(note.tags);
    setIsEditing(true);
    setIsCreating(false);
  };

  const startCreate = () => {
    resetForm();
    setIsCreating(true);
    setIsEditing(false);
  };

  useEffect(() => {
    if (!activeSubOverride) return;
    if (activeSubOverride === 'list') {
      setActiveTab('list');
      setSelectedCategory('all');
    } else if (activeSubOverride === 'graph') {
      setActiveTab('graph');
    } else if (activeSubOverride.startsWith('cat:')) {
      setActiveTab('list');
      setSelectedCategory(activeSubOverride.slice(4));
    }
  }, [activeSubOverride]);

  useEffect(() => {
    if (actionSignal?.action === 'new-note') {
      startCreate();
    }
  }, [actionSignal]);

  // 3. Parser for wiki-links [[Title]] inside Markdown text
  const renderFormattedContent = (content: string) => {
    if (!content) return null;
    
    // Split content by wiki-links: [[Title]]
    const parts = content.split(/(\[\[.*?\]\])/g);
    
    return (
      <p className="whitespace-pre-line text-slate-300 leading-relaxed text-sm md:text-base">
        {parts.map((part, index) => {
          if (part.startsWith('[[') && part.endsWith(']]')) {
            const targetTitle = part.substring(2, part.length - 2).trim();
            const targetNote = notes.find(n => n.title.toLowerCase() === targetTitle.toLowerCase());
            
            if (targetNote) {
              return (
                <button
                  key={index}
                  onClick={() => setSelectedNoteId(targetNote.id)}
                  className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 hover:underline bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20 transition-all font-medium my-0.5"
                >
                  <LinkIcon className="w-3 h-3" />
                  {targetTitle}
                </button>
              );
            } else {
              return (
                <span key={index} className="text-slate-500 line-through cursor-not-allowed select-none bg-slate-500/5 px-2 py-0.5 rounded border border-slate-500/10">
                  {targetTitle} (vazio)
                </span>
              );
            }
          }
          return part;
        })}
      </p>
    );
  };

  // 4. D3 Force-Directed Graph Engine
  useEffect(() => {
    if (!svgRef.current || notes.length === 0) return;

    // Build unique nodes from active notes (or filtered notes if preferred. 
    // Usually, in Obsidian, we show the whole vault graph, and highlight search. We will show the unfiltered network for maximum immersion!)
    const nodes = notes.map(note => ({
      id: note.id,
      title: note.title,
      category: note.category,
      tags: [...(note.tags || []), ...(note.autoTags || [])]
    }));

    // Build links (edges)
    const links: { source: string; target: string; type: 'wiki' | 'semantic' }[] = [];
    const addedPairs = new Set<string>();

    notes.forEach(note => {
      // Direct explicit or AI detected links
      if (Array.isArray(note.links)) {
        note.links.forEach(linkedId => {
          // Verify that target exists
          const exists = notes.some(n => n.id === linkedId);
          if (exists) {
            const pair1 = `${note.id}-${linkedId}`;
            const pair2 = `${linkedId}-${note.id}`;
            if (!addedPairs.has(pair1) && !addedPairs.has(pair2)) {
              links.push({ source: note.id, target: linkedId, type: 'wiki' });
              addedPairs.add(pair1);
            }
          }
        });
      }

      // Implicit affinity links based on shared tags (Obsidian dynamic bonds!)
      notes.forEach(otherNote => {
        if (note.id === otherNote.id) return;
        const noteAllTags = [...(note.tags || []), ...(note.autoTags || [])];
        const otherAllTags = [...(otherNote.tags || []), ...(otherNote.autoTags || [])];
        
        // Find intersection of tags
        const commonTags = noteAllTags.filter(t => otherAllTags.includes(t));
        if (commonTags.length > 0) {
          const pair1 = `${note.id}-${otherNote.id}`;
          const pair2 = `${otherNote.id}-${note.id}`;
          if (!addedPairs.has(pair1) && !addedPairs.has(pair2)) {
            links.push({ source: note.id, target: otherNote.id, type: 'semantic' });
            addedPairs.add(pair1);
          }
        }
      });
    });

    const width = containerWidth;
    const height = 480;

    // Clear SVG
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    svg
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', `0 0 ${width} ${height}`);

    const g = svg.append('g');

    // Zoom behavior
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      });

    svg.call(zoom);

    // Initial centering and scaling zoom
    svg.call(zoom.transform, d3.zoomIdentity.translate(0, 0).scale(1));

    // Simulation Setup
    const simulation = d3.forceSimulation<any>(nodes)
      .force('link', d3.forceLink<any, any>(links).id(d => d.id).distance(120))
      .force('charge', d3.forceManyBody().strength(-200))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(35));

    // Draw Links
    const link = g.append('g')
      .selectAll('line')
      .data(links)
      .join('line')
      .attr('stroke', d => d.type === 'wiki' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(255, 255, 255, 0.15)')
      .attr('stroke-dasharray', d => d.type === 'semantic' ? '4,4' : 'none')
      .attr('stroke-width', d => d.type === 'wiki' ? 2 : 1);

    // Draw Node Groups
    const node = g.append('g')
      .selectAll('g')
      .data(nodes)
      .join('g')
      .style('cursor', 'pointer')
      .call(drag(simulation));

    // Glow effect for active note
    node.append('circle')
      .attr('r', d => d.id === selectedNoteId ? 14 : 0)
      .attr('fill', 'none')
      .attr('stroke', d => getCategoryColor(d.category))
      .attr('stroke-width', 2)
      .attr('stroke-opacity', 0.5)
      .style('animation', 'pulse 2s infinite');

    // Outer Circle (Colored by Category)
    node.append('circle')
      .attr('r', d => d.id === selectedNoteId ? 10 : 7)
      .attr('fill', d => getCategoryColor(d.category))
      .attr('stroke', '#1e293b')
      .attr('stroke-width', 2);

    // Text labels
    node.append('text')
      .text(d => d.title.length > 18 ? d.title.substring(0, 15) + '...' : d.title)
      .attr('x', 14)
      .attr('y', 4)
      .attr('fill', d => d.id === selectedNoteId ? '#f43f5e' : '#cbd5e1')
      .style('font-weight', d => d.id === selectedNoteId ? 'bold' : 'normal')
      .style('font-size', '11px')
      .style('font-family', 'ui-sans-serif, system-ui, sans-serif')
      .style('text-shadow', '0 2px 4px rgba(0,0,0,0.8)')
      .style('pointer-events', 'none');

    // Hover tooltip or title enrichment
    node.append('title')
      .text(d => `Nota: ${d.title}\nCategoria: ${getCategoryLabel(d.category)}\nTags: ${d.tags.join(', ')}`);

    // Click behavior to open note
    node.on('click', (event, d: any) => {
      setSelectedNoteId(d.id);
      setActiveTab('list'); // Switch back to see full details
    });

    // Update positions on Tick
    simulation.on('tick', () => {
      link
        .attr('x1', d => (d.source as any).x)
        .attr('y1', d => (d.source as any).y)
        .attr('x2', d => (d.target as any).x)
        .attr('y2', d => (d.target as any).y);

      node
        .attr('transform', (d: any) => `translate(${d.x}, ${d.y})`);
    });

    // Drag helper for D3
    function drag(simulation: d3.Simulation<any, undefined>) {
      function dragstarted(event: any, d: any) {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      }
      
      function dragged(event: any, d: any) {
        d.fx = event.x;
        d.fy = event.y;
      }
      
      function dragended(event: any, d: any) {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      }
      
      return d3.drag<any, any>()
        .on('start', dragstarted)
        .on('drag', dragged)
        .on('end', dragended);
    }

    return () => {
      simulation.stop();
    };
  }, [notes, activeTab, containerWidth, selectedNoteId]);

  return (
    <div className="flex flex-col gap-6" id="notes-module">
      
      {/* Intro section */}
      <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-gray-200 dark:border-white/10 shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 opacity-10">
          <Network className="w-32 h-32 text-emerald-400" />
        </div>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="bg-emerald-500/20 text-emerald-300 text-xs px-3 py-1 rounded-full border border-emerald-500/30 font-semibold uppercase tracking-wider">
                Mapeamento Inteligente
              </span>
              <span className="bg-teal-500/20 text-teal-300 text-xs px-3 py-1 rounded-full border border-teal-500/30 font-semibold uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Análise Local (100% Grátis)
              </span>
            </div>
            <h3 className="text-2xl font-semibold text-gray-800 dark:text-white mb-2">Cérebro da Fazenda (Obsidian Style)</h3>
            <p className="text-slate-300 text-sm max-w-2xl leading-relaxed">
              Crie anotações ricas sobre o dia a dia da fazenda. Use <code className="bg-gray-100 dark:bg-white/10 px-1.5 py-0.5 rounded text-emerald-300">[[Título da Nota]]</code> para criar ligações explícitas. Se preferir, nosso algoritmo local conectará seus pensamentos e gerará tags automaticamente baseada em assuntos em comum!
            </p>
          </div>
          
          <button 
            onClick={startCreate}
            className="self-start md:self-auto bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-gray-800 dark:text-white font-semibold px-5 py-3 rounded-xl border border-emerald-400/30 shadow-md flex items-center gap-2 transform active:scale-95 transition-all"
          >
            <Plus className="w-5 h-5" />
            Nova Nota
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex gap-1 mt-6 border-b border-gray-200 dark:border-white/10 pb-0">
          <button
            onClick={() => {
              setActiveTab('list');
              onSubChange?.(selectedCategory === 'all' ? 'list' : `cat:${selectedCategory}`);
            }}
            className={`px-5 py-2.5 rounded-t-xl font-medium text-sm transition-all flex items-center gap-2 border-t border-x ${
              activeTab === 'list' 
                ? 'bg-gray-100 dark:bg-white/10 border-gray-200 dark:border-white/10 text-emerald-400 font-semibold' 
                : 'border-transparent text-gray-500 dark:text-white/50 hover:text-gray-700 dark:text-white/80 hover:bg-emerald-50 dark:bg-white/5'
            }`}
          >
            <FileText className="w-4 h-4" />
            Minhas Notas ({notes.length})
          </button>
          <button
            onClick={() => {
              setActiveTab('graph');
              onSubChange?.('graph');
            }}
            className={`px-5 py-2.5 rounded-t-xl font-medium text-sm transition-all flex items-center gap-2 border-t border-x ${
              activeTab === 'graph' 
                ? 'bg-gray-100 dark:bg-white/10 border-gray-200 dark:border-white/10 text-emerald-400 font-semibold' 
                : 'border-transparent text-gray-500 dark:text-white/50 hover:text-gray-700 dark:text-white/80 hover:bg-emerald-50 dark:bg-white/5'
            }`}
          >
            <Network className="w-4 h-4" />
            Mapa de Ligações (Graph)
          </button>
        </div>
      </div>

      {activeTab === 'list' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Notes Sidebar and Filters */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            
            {/* Search and Filters box */}
            <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-md rounded-2xl p-4 border border-gray-200 dark:border-white/10 shadow-md flex flex-col gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                <input 
                  type="text" 
                  placeholder="Buscar notas ou conteúdos..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-xl py-2.5 pl-10 pr-4 text-sm text-gray-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>

              {/* Category Filter */}
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block mb-1.5">Categoria</label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => {
                      setSelectedCategory('all');
                      onSubChange?.('list');
                    }}
                    className={`text-xs px-2.5 py-1.5 rounded-lg border transition-all ${
                      selectedCategory === 'all'
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-semibold'
                        : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 text-slate-400 hover:bg-emerald-100 dark:bg-white/10 hover:text-gray-800 dark:text-white'
                    }`}
                  >
                    Todas
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        onSubChange?.(`cat:${cat.id}`);
                      }}
                      className={`text-xs px-2.5 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${
                        selectedCategory === cat.id
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-semibold'
                          : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 text-slate-400 hover:bg-emerald-100 dark:bg-white/10 hover:text-gray-800 dark:text-white'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: cat.color }} />
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tag Filter */}
              {allUniqueTags.length > 0 && (
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block mb-1.5">Tags</label>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                    <button
                      onClick={() => setSelectedTag('all')}
                      className={`text-xs px-2 py-1 rounded-md border transition-all ${
                        selectedTag === 'all'
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-semibold'
                          : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 text-slate-400 hover:bg-emerald-100 dark:bg-white/10 hover:text-gray-800 dark:text-white'
                      }`}
                    >
                      Todas ({allUniqueTags.length})
                    </button>
                    {allUniqueTags.map((tag) => (
                      <button
                        key={tag}
                        onClick={() => setSelectedTag(tag)}
                        className={`text-xs px-2 py-1 rounded-md border transition-all flex items-center gap-1 ${
                          selectedTag === tag
                            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-semibold'
                            : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 text-slate-400 hover:bg-emerald-100 dark:bg-white/10 hover:text-gray-800 dark:text-white'
                        }`}
                      >
                        <Tag className="w-2.5 h-2.5 text-emerald-400" />
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Notes List */}
            <div className="flex flex-col gap-3 max-h-[500px] overflow-y-auto pr-2">
              {filteredNotes.length === 0 ? (
                <div className="bg-gray-50 dark:bg-white/5 rounded-2xl p-8 text-center border border-dashed border-gray-200 dark:border-white/10">
                  <FileText className="w-10 h-10 text-slate-500 mx-auto mb-2" />
                  <p className="text-slate-400 text-sm">Nenhuma nota encontrada com os filtros atuais.</p>
                </div>
              ) : (
                filteredNotes.map((note) => {
                  const noteAllTags = [...(note.tags || []), ...(note.autoTags || [])];
                  const hasWikiLinks = note.content.includes('[[');

                  return (
                    <div
                      key={note.id}
                      onClick={() => {
                        setSelectedNoteId(note.id);
                        setIsEditing(false);
                        setIsCreating(false);
                      }}
                      className={`group p-4 rounded-xl border transition-all cursor-pointer flex flex-col gap-2 relative ${
                        selectedNoteId === note.id
                          ? 'bg-white/15 border-emerald-500/40 shadow-md shadow-emerald-950/25'
                          : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 hover:bg-emerald-100 dark:bg-white/10'
                      }`}
                    >
                      {/* Active indicator */}
                      {selectedNoteId === note.id && (
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-10 bg-emerald-400 rounded-r-full" />
                      )}

                      <div className="flex justify-between items-start gap-2">
                        <h4 className="font-semibold text-gray-800 dark:text-white group-hover:text-emerald-300 transition-colors text-sm md:text-base line-clamp-1">
                          {note.title}
                        </h4>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border shrink-0 uppercase font-semibold tracking-wider ${getCategoryStyles(note.category)}`}>
                          {getCategoryLabel(note.category)}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                        {note.content.replace(/\[\[(.*?)\]\]/g, '$1')}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 mt-1 pt-2 border-t border-gray-200 dark:border-white/5 text-[10px] text-slate-500">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3 h-3" />
                          {new Date(note.createdAt).toLocaleDateString('pt-BR')}
                          {hasWikiLinks && (
                            <span className="flex items-center gap-0.5 text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/15">
                              <LinkIcon className="w-2.5 h-2.5" /> Wiki
                            </span>
                          )}
                          {note.autoTags && note.autoTags.length > 0 && (
                            <span className="flex items-center gap-0.5 text-teal-400 bg-teal-500/10 px-1.5 py-0.5 rounded border border-teal-500/15">
                              <Sparkles className="w-2.5 h-2.5" /> Auto
                            </span>
                          )}
                        </div>

                        {noteAllTags.length > 0 && (
                          <div className="flex gap-1 overflow-hidden max-w-[150px]">
                            {noteAllTags.slice(0, 2).map((t, i) => (
                              <span key={i} className="bg-slate-800 text-slate-300 px-1 rounded truncate max-w-[60px]">
                                #{t}
                              </span>
                            ))}
                            {noteAllTags.length > 2 && (
                              <span className="text-slate-500">+{noteAllTags.length - 2}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Note Editor / Note Detail Area */}
          <div className="lg:col-span-7">
            
            {isCreating || isEditing ? (
              
              /* Editor Form */
              <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-gray-200 dark:border-white/10 shadow-lg flex flex-col gap-4 animate-in fade-in duration-300">
                <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-white/10">
                  <h4 className="text-lg font-semibold text-gray-800 dark:text-white flex items-center gap-2">
                    <Edit3 className="w-5 h-5 text-emerald-400" />
                    {isEditing ? 'Editar Anotação' : 'Criar Nova Anotação'}
                  </h4>
                  <button
                    onClick={() => {
                      setIsCreating(false);
                      setIsEditing(false);
                    }}
                    className="text-slate-400 hover:text-gray-800 dark:text-white bg-gray-50 dark:bg-white/5 hover:bg-emerald-100 dark:bg-white/10 p-1.5 rounded-lg transition-colors"
                  >
                    Cancelar
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs text-slate-300 font-semibold">Título da Nota</label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Ex: Vacinação do Lote Mimosa, Venda de Milho, etc."
                    className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-gray-800 dark:text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
                  />
                  <p className="text-[10px] text-slate-400 mt-0.5">Dica: Use títulos diretos. Outras notas podem referenciar esta usando <code className="bg-gray-100 dark:bg-white/10 px-1 py-0.2 rounded font-mono">[[{formTitle || 'Este Título'}]]</code>.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-300 font-semibold">Categoria Principal</label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                      className="w-full bg-black/25 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500 transition-colors"
                    >
                      {categories.map(c => (
                        <option key={c.id} value={c.id} className="bg-slate-900 text-slate-100">{c.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-300 font-semibold">Tags Manuais (Opcional)</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTag();
                          }
                        }}
                        placeholder="Ex: bezerro, vacina, adubo"
                        className="flex-1 bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-2.5 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={handleAddTag}
                        className="bg-gray-100 dark:bg-white/10 hover:bg-emerald-500/20 px-3 rounded-xl border border-gray-200 dark:border-white/10 text-gray-800 dark:text-white font-medium text-xs transition-colors"
                      >
                        Add
                      </button>
                    </div>
                    {formTags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {formTags.map((t, i) => (
                          <span key={i} className="bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-xs px-2.5 py-1 rounded-lg flex items-center gap-1 font-medium">
                            #{t}
                            <button type="button" onClick={() => handleRemoveTag(i)} className="hover:text-red-400 font-semibold ml-1">×</button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between items-center">
                    <label className="text-xs text-slate-300 font-semibold">Conteúdo da Anotação</label>
                    <span className="text-[10px] text-emerald-400 font-medium">Suporta Wiki-Links</span>
                  </div>
                  <textarea
                    value={formContent}
                    onChange={(e) => setFormContent(e.target.value)}
                    placeholder="Digite suas notas aqui...&#10;Dica: Use [[Nome de Outra Nota]] para criar uma ligação imediata!&#10;Exemplo: Vacinamos os filhotes da vaca [[Estrela]] hoje com a ajuda do [[Veterinário João]]."
                    rows={8}
                    className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-xl p-4 text-gray-800 dark:text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors font-mono text-sm leading-relaxed"
                  />
                </div>

                {/* AI Option Toggle */}
                <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-500/30 dark:border-emerald-500/20 rounded-xl p-4 flex items-center justify-between gap-4">
                  <div className="flex gap-3 items-start">
                    <div className="bg-emerald-500/20 p-2 rounded-lg text-[#00602B] dark:text-emerald-400 border border-emerald-500/30 shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <h5 className="text-sm font-semibold text-emerald-950 dark:text-emerald-200">Enriquecimento e Vínculos Automáticos</h5>
                      <p className="text-xs text-emerald-900 dark:text-emerald-300/80 mt-0.5 leading-relaxed">
                        Se ativado, nosso algoritmo local e gratuito extrairá tags adicionais e sugerirá conexões com outras notas de forma instantânea baseando-se em palavras-chave do agro.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUseAI(!useAI)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      useAI ? 'bg-emerald-500' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        useAI ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleSaveNote}
                  disabled={loadingAI || !formTitle.trim() || !formContent.trim()}
                  className="w-full bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-gray-800 dark:text-white font-semibold py-3.5 rounded-xl border border-emerald-400/20 flex items-center justify-center gap-2 shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {loadingAI ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      Analisando e Conectando com IA...
                    </>
                  ) : (
                    <>
                      <Check className="w-5 h-5" />
                      Salvar Anotação e Atualizar Vínculos
                    </>
                  )}
                </button>
              </div>
            ) : selectedNote ? (
              
              /* Note Detail Viewer */
              <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-gray-200 dark:border-white/10 shadow-lg flex flex-col gap-6 animate-in fade-in duration-300">
                
                {/* Header info */}
                <div className="flex flex-col gap-3 pb-4 border-b border-gray-200 dark:border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className={`text-xs px-3 py-1 rounded-full border uppercase font-semibold tracking-wider ${getCategoryStyles(selectedNote.category)}`}>
                      {getCategoryLabel(selectedNote.category)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => startEdit(selectedNote)}
                        className="bg-gray-50 dark:bg-white/5 hover:bg-emerald-100 dark:bg-white/10 text-slate-300 hover:text-gray-800 dark:text-white p-2 rounded-xl border border-gray-200 dark:border-white/10 transition-all flex items-center gap-1.5 text-xs font-semibold"
                      >
                        <Edit3 className="w-4 h-4" /> Editar
                      </button>
                      <button
                        onClick={() => confirmDeleteNote(selectedNote.id)}
                        className="bg-red-500/10 hover:bg-red-500/20 text-red-400 p-2 rounded-xl border border-red-500/20 transition-all flex items-center gap-1.5 text-xs font-semibold"
                      >
                        <Trash2 className="w-4 h-4" /> Apagar
                      </button>
                    </div>
                  </div>

                  <h3 className="text-2xl font-semibold text-gray-800 dark:text-white leading-snug">{selectedNote.title}</h3>

                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Clock className="w-4 h-4" />
                    <span>Criado em {new Date(selectedNote.createdAt).toLocaleString('pt-BR')}</span>
                  </div>
                </div>

                {/* Formatting Content (Wiki-Links clickable) */}
                <div className="bg-black/10 rounded-xl p-4 border border-gray-200 dark:border-white/5 min-h-[160px]">
                  {renderFormattedContent(selectedNote.content)}
                </div>

                {/* Tags lists */}
                <div className="flex flex-col gap-3">
                  {/* Manual tags */}
                  {selectedNote.tags && selectedNote.tags.length > 0 && (
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block mb-1">Tags de Isabela</span>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedNote.tags.map((t, i) => (
                          <span key={i} className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs px-3 py-1 rounded-lg font-medium">
                            #{t}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* AI Generated tags */}
                  {selectedNote.autoTags && selectedNote.autoTags.length > 0 && (
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-teal-400 font-semibold flex items-center gap-1 mb-1">
                        <Sparkles className="w-3 h-3 animate-pulse" /> Tags Inteligentes (Auto-geradas)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedNote.autoTags.map((t, i) => (
                          <span key={i} className="bg-teal-500/10 border border-teal-500/20 text-teal-300 text-xs px-3 py-1 rounded-lg font-medium flex items-center gap-1">
                            <Sparkles className="w-2.5 h-2.5 text-teal-400" /> #{t}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Links list */}
                <div className="pt-4 border-t border-gray-200 dark:border-white/10">
                  <span className="text-xs uppercase tracking-wider text-gray-700 dark:text-slate-400 font-semibold flex items-center gap-1 mb-3">
                    <Network className="w-4 h-4 text-[#00602B] dark:text-emerald-400" /> Notas Conectadas (Vínculos)
                  </span>

                  {selectedNote.links && selectedNote.links.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedNote.links.map((linkId) => {
                        const target = notes.find(n => n.id === linkId);
                        if (!target) return null;
                        return (
                          <div
                            key={linkId}
                            onClick={() => setSelectedNoteId(linkId)}
                            className="bg-gray-50 dark:bg-white/5 hover:bg-emerald-100 dark:hover:bg-white/10 border border-gray-200 dark:border-white/5 rounded-xl p-3 cursor-pointer transition-all flex items-center justify-between group"
                          >
                            <div className="flex flex-col gap-0.5 max-w-[80%]">
                              <span className="font-semibold text-gray-900 dark:text-slate-200 text-sm group-hover:text-[#00602B] dark:group-hover:text-emerald-400 truncate transition-colors">
                                {target.title}
                              </span>
                              <span className="text-[10px] text-gray-600 dark:text-slate-400">
                                Categoria: {getCategoryLabel(target.category)}
                              </span>
                            </div>
                            <ChevronRight className="w-4 h-4 text-gray-600 dark:text-slate-500 group-hover:text-[#00602B] dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all" />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bg-gray-50 dark:bg-white/5 rounded-xl p-4 text-center border border-dashed border-gray-200 dark:border-white/5">
                      <HelpCircle className="w-8 h-8 text-gray-500 dark:text-slate-600 mx-auto mb-1.5" />
                      <p className="text-gray-600 dark:text-slate-400 text-xs">Ainda sem vínculos ativos. Experimente citar esta nota ou usar a IA!</p>
                    </div>
                  )}
                </div>

              </div>
            ) : (
              
              /* Welcome Scratchpad */
              <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-md rounded-2xl p-10 text-center border border-gray-200 dark:border-white/10 shadow-lg flex flex-col items-center justify-center min-h-[400px]">
                <div className="bg-emerald-500/15 p-4 rounded-full border border-emerald-500/25 mb-4 text-emerald-400">
                  <Compass className="w-12 h-12" />
                </div>
                <h4 className="text-xl font-semibold text-gray-800 dark:text-white mb-2">Painel de Notas da Fazenda</h4>
                <p className="text-slate-400 text-sm max-w-sm leading-relaxed mb-6">
                  Selecione uma nota existente na barra lateral esquerda para visualizá-la ou crie uma anotação do zero para mapear as atividades rurais.
                </p>
                <button
                  onClick={startCreate}
                  className="bg-emerald-500 hover:bg-emerald-400 text-gray-800 dark:text-white font-semibold px-6 py-3 rounded-xl border border-emerald-400/20 transition-all flex items-center gap-2 active:scale-95 transform shadow-md"
                >
                  <Plus className="w-5 h-5" />
                  Escrever Minha Primeira Nota
                </button>
              </div>
            )}

          </div>

        </div>
      ) : (
        
        /* FULL OBSIDIAN GRAPH VIEW TAB */
        <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-gray-200 dark:border-white/10 shadow-lg flex flex-col gap-4 animate-in fade-in duration-300">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 dark:border-white/10 pb-4">
            <div>
              <h4 className="text-lg font-semibold text-gray-800 dark:text-white flex items-center gap-2">
                <Network className="w-5 h-5 text-emerald-400 animate-pulse" />
                Mapa de Ligações Semânticas (Interactive Vault Graph)
              </h4>
              <p className="text-slate-400 text-xs mt-1">
                Representação viva do conhecimento da fazenda. Clique em qualquer nota no mapa para abrir seus detalhes ou arraste para reorganizar o espaço.
              </p>
            </div>

            {/* Quick legend */}
            <div className="flex flex-wrap gap-x-4 gap-y-1 bg-black/25 p-3 rounded-xl border border-gray-200 dark:border-white/10">
              <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider flex items-center gap-1.5">
                Legenda:
              </span>
              {categories.map(c => (
                <span key={c.id} className="text-[10px] text-slate-300 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
                  {c.label}
                </span>
              ))}
              <span className="text-[10px] text-slate-300 flex items-center gap-1">
                <span className="w-3 border-t-2 border-dashed border-emerald-400/40" />
                Assunto Comum (IA)
              </span>
              <span className="text-[10px] text-slate-300 flex items-center gap-1">
                <span className="w-3 border-t-2 border-emerald-400/40" />
                Link Direto ([[Link]])
              </span>
            </div>
          </div>

          {/* D3 Graph Area */}
          <div 
            ref={graphContainerRef} 
            className="w-full bg-gray-50 dark:bg-black/40 rounded-2xl border border-gray-200 dark:border-white/10 relative overflow-hidden"
            style={{ height: '480px' }}
          >
            {notes.length === 0 ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6">
                <HelpCircle className="w-12 h-12 text-slate-600 mb-2" />
                <p className="text-slate-400 text-sm">Nenhuma nota cadastrada ainda para criar o mapa de ligações.</p>
              </div>
            ) : (
              <svg 
                ref={svgRef} 
                className="w-full h-full select-none"
              />
            )}

            {/* Graph controls tooltip */}
            <div className="absolute bottom-4 left-4 bg-slate-900/80 backdrop-blur-md px-3 py-2 rounded-xl border border-gray-200 dark:border-white/10 text-[10px] text-slate-400 flex flex-col gap-1 pointer-events-none">
              <span className="font-semibold text-slate-300">Dica de Navegação:</span>
              <span>• Roda do mouse: Zoom In/Out</span>
              <span>• Arrastar fundo: Mover visualização</span>
              <span>• Arrastar nó: Esticar conexões</span>
              <span>• Clique no nó: Abrir nota</span>
            </div>
          </div>

        </div>
      )}

      <ConfirmModal
        isOpen={deleteConfirmOpen}
        title="Apagar Anotação"
        description="Deseja realmente apagar esta anotação? Isso removerá seus vínculos."
        confirmText="Excluir"
        cancelText="Cancelar"
        onConfirm={handleDeleteNote}
        onCancel={() => {
          setDeleteConfirmOpen(false);
          setNoteToDeleteId(null);
        }}
        isDanger={true}
      />
    </div>
  );
}
