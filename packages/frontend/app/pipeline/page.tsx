'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  DndContext, DragEndEvent, DragStartEvent, DragOverlay,
  PointerSensor, useSensor, useSensors, DragOverEvent,
  useDroppable, useDraggable,
} from '@dnd-kit/core';
import { MessageCircle, Mail, Globe, Zap, Clock, Plus, Search, Filter, X } from 'lucide-react';
import Link from 'next/link';
import { getLeads, updateLeadStatus } from '@/lib/api';
import { mockLeads } from '@/lib/mock-data';

// ─── Types ────────────────────────────────────────────────────────────────────
type LeadStatus = 'new' | 'enriched' | 'contacted' | 'booked' | 'closed';

interface Lead {
  id: string; first_name: string; last_name: string; company: string;
  source: string; status: LeadStatus; score_grade: string; priority_score: number;
  last_contacted_at?: string; created_at: string;
}

// ─── Column Config ────────────────────────────────────────────────────────────
const COLUMNS: { id: LeadStatus; label: string; color: string; bg: string; icon: string }[] = [
  { id: 'new',       label: 'Nuevos',       color: '#818cf8', bg: 'rgba(129,140,248,0.08)', icon: '✨' },
  { id: 'enriched',  label: 'Enriquecidos', color: '#06b6d4', bg: 'rgba(6,182,212,0.08)',  icon: '🔍' },
  { id: 'contacted', label: 'Contactados',  color: '#f59e0b', bg: 'rgba(245,158,11,0.08)', icon: '📞' },
  { id: 'booked',    label: 'Agendados',    color: '#10b981', bg: 'rgba(16,185,129,0.08)', icon: '📅' },
  { id: 'closed',    label: 'Cerrados',     color: '#a855f7', bg: 'rgba(168,85,247,0.08)', icon: '🏆' },
];

const gradeColors: Record<string, string> = { 'A+': '#10b981', A: '#06b6d4', B: '#818cf8', C: '#f59e0b', F: '#ef4444' };
const gradeClass:  Record<string, string> = { 'A+': 'aplus',   A: 'a',       B: 'b',       C: 'c',       F: 'f'       };

function channelIcon(channel: string) {
  const icons: Record<string, { icon: React.ElementType; color: string }> = {
    whatsapp:  { icon: MessageCircle, color: '#25d366' },
    email:     { icon: Mail,          color: '#818cf8' },
    meta_form: { icon: Zap,           color: '#1877f2' },
    web:       { icon: Globe,         color: '#06b6d4' },
  };
  const { icon: Icon, color } = icons[channel] || { icon: Globe, color: '#64748b' };
  return <Icon size={12} color={color} />;
}

function relTime(iso?: string) {
  if (!iso) return '—';
  const d = (Date.now() - new Date(iso).getTime()) / 60000;
  if (d < 60) return `${Math.floor(d)}m`;
  if (d < 1440) return `${Math.floor(d / 60)}h`;
  return `${Math.floor(d / 1440)}d`;
}

const avatarGrads = ['avatar-gradient-1','avatar-gradient-2','avatar-gradient-3','avatar-gradient-4','avatar-gradient-5'];

// ─── Lead Card ────────────────────────────────────────────────────────────────
function LeadCard({ lead, isDragging = false }: { lead: Lead; isDragging?: boolean }) {
  const gradClass = avatarGrads[lead.first_name.charCodeAt(0) % 5];
  return (
    <div
      className="kanban-card"
      data-dragging={isDragging}
      style={{ opacity: isDragging ? 0.95 : 1, boxShadow: isDragging ? '0 20px 50px rgba(0,0,0,0.5), 0 0 30px rgba(99,102,241,0.3)' : undefined }}
    >
      {/* Priority indicator */}
      {lead.score_grade === 'A+' && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '2px', background: 'linear-gradient(90deg, #10b981, #06b6d4)', borderRadius: '10px 10px 0 0' }} />
      )}

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <div className={`avatar ${gradClass}`} style={{ width: '36px', height: '36px', fontSize: '13px', flexShrink: 0 }}>
          {lead.first_name[0]}{lead.last_name[0]}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '14px', fontWeight: 600, color: '#f1f5f9', marginBottom: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {lead.first_name} {lead.last_name}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {lead.company}
          </div>
        </div>
        <span className={`score-badge score-badge-${gradeClass[lead.score_grade] || 'f'}`}>
          {lead.score_grade}
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {channelIcon(lead.source)}
          <div style={{ width: '1px', height: '10px', background: 'rgba(255,255,255,0.1)' }} />
          <Clock size={11} color="#475569" />
          <span style={{ fontSize: '11px', color: '#475569', fontFamily: 'JetBrains Mono, monospace' }}>
            {relTime(lead.last_contacted_at || lead.created_at)}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <div style={{ width: '32px', height: '3px', background: 'rgba(255,255,255,0.06)', borderRadius: '2px', overflow: 'hidden' }}>
            <div style={{ width: `${lead.priority_score}%`, height: '100%', background: gradeColors[lead.score_grade] || '#64748b', transition: 'width 0.5s ease' }} />
          </div>
          <span style={{ fontSize: '10px', color: '#475569', fontFamily: 'JetBrains Mono, monospace' }}>
            {lead.priority_score}
          </span>
        </div>
      </div>

      <Link href={`/leads/${lead.id}`} onClick={e => e.stopPropagation()} style={{ textDecoration: 'none' }}>
        <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.05)', fontSize: '12px', color: '#6366f1', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '4px', opacity: 0.7, transition: 'opacity 0.2s' }}
          onMouseEnter={e => (e.currentTarget.style.opacity = '1')}
          onMouseLeave={e => (e.currentTarget.style.opacity = '0.7')}
        >
          Ver perfil completo →
        </div>
      </Link>
    </div>
  );
}

// ─── Draggable Lead Card ──────────────────────────────────────────────────────
function DraggableCard({ lead }: { lead: Lead }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id });
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} style={{ opacity: isDragging ? 0.3 : 1 }}>
      <LeadCard lead={lead} />
    </div>
  );
}

// ─── Droppable Column ─────────────────────────────────────────────────────────
function KanbanColumn({
  column, leads, onAddLead,
}: {
  column: typeof COLUMNS[0]; leads: Lead[]; onAddLead?: () => void;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: column.id });

  return (
    <div
      ref={setNodeRef}
      className="kanban-column"
      style={{
        flex: '0 0 280px',
        display: 'flex',
        flexDirection: 'column',
        background: isOver ? column.bg : 'rgba(255,255,255,0.02)',
        borderColor: isOver ? column.color + '50' : 'rgba(255,255,255,0.06)',
        transition: 'background 0.2s, border-color 0.2s',
      }}
    >
      {/* Column Header */}
      <div style={{ padding: '14px 16px', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '16px' }}>{column.icon}</span>
          <span style={{ fontSize: '13px', fontWeight: 700, color: column.color }}>{column.label}</span>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#f1f5f9', background: `${column.color}20`, border: `1px solid ${column.color}40`, borderRadius: '20px', padding: '1px 8px', fontFamily: 'JetBrains Mono, monospace' }}>
            {leads.length}
          </span>
        </div>
        {column.id === 'new' && (
          <button onClick={onAddLead} className="btn-ghost" style={{ padding: '4px', borderRadius: '6px' }}>
            <Plus size={14} />
          </button>
        )}
      </div>

      {/* Cards */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px', minHeight: '200px' }}>
        {leads.map(lead => <DraggableCard key={lead.id} lead={lead} />)}
        {leads.length === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '120px', color: '#475569', fontSize: '13px', gap: '8px' }}>
            <div style={{ fontSize: '24px', opacity: 0.4 }}>○</div>
            <span>Sin leads aquí</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Add Lead Modal ───────────────────────────────────────────────────────────
function AddLeadModal({ onClose, onAdd }: { onClose: () => void; onAdd: (d: any) => void }) {
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', phone: '', company: '', source: 'manual' });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }} onClick={onClose}>
      <div className="glass-card animate-fade-in-up" style={{ width: '480px', padding: '28px' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Nuevo Lead</h2>
          <button onClick={onClose} className="btn-ghost" style={{ padding: '4px' }}><X size={16} /></button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          {[['first_name', 'Nombre'], ['last_name', 'Apellido'], ['email', 'Email'], ['phone', 'Teléfono'], ['company', 'Empresa']].map(([k, label]) => (
            <div key={k} style={{ gridColumn: k === 'company' ? '1 / -1' : undefined }}>
              <label style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '5px', fontWeight: 500 }}>{label}</label>
              <input className="input-field" value={(form as any)[k]} onChange={set(k)} placeholder={label} />
            </div>
          ))}
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '5px', fontWeight: 500 }}>Fuente</label>
            <select className="input-field" value={form.source} onChange={set('source')}>
              <option value="manual">Manual</option>
              <option value="web">Web</option>
              <option value="meta_form">Meta Form</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="email">Email</option>
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', marginTop: '20px', justifyContent: 'flex-end' }}>
          <button onClick={onClose} className="btn-secondary">Cancelar</button>
          <button onClick={() => { onAdd(form); onClose(); }} className="btn-primary">Crear Lead</button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Kanban Page ─────────────────────────────────────────────────────────
export default function PipelinePage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [search, setSearch] = useState('');

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  useEffect(() => {
    getLeads({ limit: 100 }).then(d => {
      setLeads((d.leads || mockLeads) as Lead[]);
      setLoading(false);
    });
  }, []);

  const activeLead = leads.find(l => l.id === activeId);

  const filteredLeads = leads.filter(l =>
    !search || `${l.first_name} ${l.last_name} ${l.company}`.toLowerCase().includes(search.toLowerCase())
  );

  const getColumnLeads = (status: LeadStatus) =>
    filteredLeads.filter(l => l.status === status);

  const handleDragStart = ({ active }: DragStartEvent) => setActiveId(active.id as string);

  const handleDragEnd = useCallback(async ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    const newStatus = over.id as LeadStatus;
    const lead = leads.find(l => l.id === active.id);
    if (!lead || lead.status === newStatus) return;
    setLeads(prev => prev.map(l => l.id === active.id ? { ...l, status: newStatus } : l));
    try { await updateLeadStatus(active.id as string, newStatus); }
    catch { setLeads(prev => prev.map(l => l.id === active.id ? { ...l, status: lead.status } : l)); }
  }, [leads]);

  const handleAddLead = useCallback((data: any) => {
    const newLead: Lead = {
      id: `mock-${Date.now()}`, status: 'new', score_grade: 'C', priority_score: 30,
      created_at: new Date().toISOString(), ...data,
    };
    setLeads(prev => [newLead, ...prev]);
  }, []);

  return (
    <div style={{ padding: '28px', height: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexShrink: 0 }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, letterSpacing: '-0.03em' }}>Pipeline</h1>
          <p style={{ color: '#64748b', fontSize: '13px', marginTop: '2px' }}>
            {leads.length} leads · Arrastrá para mover entre etapas
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} color="#64748b" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              className="input-field"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar leads..."
              style={{ paddingLeft: '32px', width: '200px', height: '36px', fontSize: '13px' }}
            />
          </div>
          <button className="btn-primary" onClick={() => setShowAddModal(true)} style={{ fontSize: '13px' }}>
            <Plus size={15} /> Nuevo Lead
          </button>
        </div>
      </div>

      {/* Board */}
      {loading ? (
        <div style={{ display: 'flex', gap: '16px', flex: 1 }}>
          {COLUMNS.map(c => (
            <div key={c.id} style={{ flex: '0 0 280px', background: 'rgba(255,255,255,0.02)', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.06)', height: '400px' }} className="skeleton" />
          ))}
        </div>
      ) : (
        <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          <div style={{ display: 'flex', gap: '16px', overflowX: 'auto', flex: 1, paddingBottom: '8px' }}>
            {COLUMNS.map(col => (
              <KanbanColumn key={col.id} column={col} leads={getColumnLeads(col.id)} onAddLead={() => setShowAddModal(true)} />
            ))}
          </div>
          <DragOverlay>
            {activeLead ? <LeadCard lead={activeLead} isDragging /> : null}
          </DragOverlay>
        </DndContext>
      )}

      {showAddModal && <AddLeadModal onClose={() => setShowAddModal(false)} onAdd={handleAddLead} />}
    </div>
  );
}
