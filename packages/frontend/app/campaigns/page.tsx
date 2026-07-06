'use client';

import React, { useState, useEffect } from 'react';
import {
  Megaphone, Plus, X, Mail, MessageCircle, Play, Pause,
  BarChart2, Send, Eye, Reply, Calendar, ChevronDown,
} from 'lucide-react';
import { getCampaigns, createCampaign } from '@/lib/api';

const CHANNEL_ICONS: Record<string, { icon: React.ElementType; color: string }> = {
  email:     { icon: Mail,          color: '#818cf8' },
  whatsapp:  { icon: MessageCircle, color: '#25d366' },
};

const STATUS_COLORS: Record<string, string> = {
  active: '#10b981', paused: '#f59e0b', draft: '#64748b', completed: '#6366f1',
};

function StatCell({ label, value, icon: Icon, color }: any) {
  return (
    <div style={{ textAlign: 'center', padding: '10px 14px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px' }}>
      <div style={{ fontSize: '18px', fontWeight: 700, color: color || '#f1f5f9', fontFamily: 'JetBrains Mono, monospace' }}>{value?.toLocaleString() ?? '—'}</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
        {Icon && <Icon size={11} color={color} />} {label}
      </div>
    </div>
  );
}

function CampaignCard({ campaign, onToggle }: { campaign: any; onToggle: (id: string, status: string) => void }) {
  const ch = CHANNEL_ICONS[campaign.channel] || CHANNEL_ICONS.email;
  const Icon = ch.icon;
  const statusColor = STATUS_COLORS[campaign.status] || '#64748b';
  const openRate = campaign.stats.sent > 0 ? ((campaign.stats.opened / campaign.stats.sent) * 100).toFixed(1) : '0.0';
  const replyRate = campaign.stats.sent > 0 ? ((campaign.stats.replied / campaign.stats.sent) * 100).toFixed(1) : '0.0';

  return (
    <div className="glass-card neon-glow-hover" style={{ padding: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: `${ch.color}18`, border: `1px solid ${ch.color}30`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={18} color={ch.color} />
          </div>
          <div>
            <div style={{ fontSize: '15px', fontWeight: 700, color: '#f1f5f9', marginBottom: '3px' }}>{campaign.name}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: statusColor, background: `${statusColor}15`, padding: '1px 8px', borderRadius: '12px', border: `1px solid ${statusColor}30`, textTransform: 'capitalize' }}>
                ● {campaign.status}
              </span>
              <span style={{ fontSize: '11px', color: '#64748b' }}>
                {new Date(campaign.created_at || Date.now()).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
              </span>
            </div>
          </div>
        </div>
        <button
          onClick={() => onToggle(campaign.id, campaign.status)}
          className="btn-ghost"
          style={{ padding: '6px', fontSize: '12px', color: campaign.status === 'active' ? '#f59e0b' : '#10b981' }}
        >
          {campaign.status === 'active' ? <Pause size={15} /> : <Play size={15} />}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
        <StatCell label="Enviados"     value={campaign.stats.sent}    icon={Send}  color="#6366f1" />
        <StatCell label="Abiertos"     value={campaign.stats.opened}  icon={Eye}   color="#06b6d4" />
        <StatCell label="Respondidos"  value={campaign.stats.replied} icon={Reply} color="#10b981" />
        <StatCell label="Agendados"    value={campaign.stats.booked}  icon={Calendar} color="#f59e0b" />
      </div>

      <div style={{ display: 'flex', gap: '12px', marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
        <div style={{ fontSize: '12px', color: '#94a3b8' }}>
          Apertura: <strong style={{ color: parseFloat(openRate) > 30 ? '#10b981' : '#f59e0b' }}>{openRate}%</strong>
        </div>
        <div style={{ width: '1px', background: 'rgba(255,255,255,0.08)' }} />
        <div style={{ fontSize: '12px', color: '#94a3b8' }}>
          Respuesta: <strong style={{ color: parseFloat(replyRate) > 20 ? '#10b981' : '#f59e0b' }}>{replyRate}%</strong>
        </div>
      </div>
    </div>
  );
}

function NewCampaignPanel({ onClose, onCreated }: { onClose: () => void; onCreated: (c: any) => void }) {
  const [form, setForm] = useState({
    name: '', channel: 'email', template_subject: '', template_body: '',
    target_segments: { grades: ['A+', 'A'], sources: [] as string[] },
  });
  const [creating, setCreating] = useState(false);
  const set = (k: string) => (e: any) => setForm(f => ({ ...f, [k]: e.target.value }));

  const handleCreate = async () => {
    if (!form.name) return;
    setCreating(true);
    const newCampaign = await createCampaign({
      ...form,
      stats: { sent: 0, opened: 0, replied: 0, booked: 0 },
      status: 'draft',
    });
    onCreated(newCampaign);
    onClose();
    setCreating(false);
  };

  return (
    <div className="animate-slide-in-right" style={{ position: 'fixed', right: 0, top: 0, bottom: 0, width: '480px', background: '#0f0f1a', borderLeft: '1px solid rgba(99,102,241,0.2)', boxShadow: '-20px 0 60px rgba(0,0,0,0.5)', zIndex: 9998, display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '24px', borderBottom: '1px solid rgba(99,102,241,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Nueva Campaña</h2>
        <button onClick={onClose} className="btn-ghost" style={{ padding: '6px' }}><X size={16} /></button>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Name */}
        <div>
          <label style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '5px', fontWeight: 500 }}>Nombre de la campaña *</label>
          <input className="input-field" value={form.name} onChange={set('name')} placeholder="Ej: Outreach SaaS Q3 2026" />
        </div>

        {/* Channel */}
        <div>
          <label style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '5px', fontWeight: 500 }}>Canal</label>
          <div style={{ display: 'flex', gap: '8px' }}>
            {[['email', '📧 Email'], ['whatsapp', '💬 WhatsApp']].map(([val, label]) => (
              <button
                key={val}
                onClick={() => setForm(f => ({ ...f, channel: val }))}
                style={{
                  flex: 1, padding: '10px', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: 500,
                  background: form.channel === val ? 'rgba(99,102,241,0.15)' : 'rgba(255,255,255,0.04)',
                  border: `1px solid ${form.channel === val ? 'rgba(99,102,241,0.5)' : 'rgba(255,255,255,0.08)'}`,
                  color: form.channel === val ? '#818cf8' : '#94a3b8',
                  transition: 'all 0.2s',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Subject (email only) */}
        {form.channel === 'email' && (
          <div>
            <label style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '5px', fontWeight: 500 }}>Asunto del email</label>
            <input className="input-field" value={form.template_subject} onChange={set('template_subject')} placeholder="Hola {nombre}, tengo algo para vos..." />
          </div>
        )}

        {/* Template Body */}
        <div>
          <label style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '5px', fontWeight: 500 }}>
            Template {form.channel === 'whatsapp' ? '(texto corto WhatsApp)' : '(cuerpo del email)'}
          </label>
          <textarea
            className="input-field"
            value={form.template_body}
            onChange={set('template_body')}
            rows={5}
            placeholder={form.channel === 'email'
              ? 'Hola {nombre},\n\nVi que {empresa} está en pleno crecimiento...\n\nVars disponibles: {nombre}, {empresa}, {cargo}, {industria}'
              : 'Hola {nombre} 👋 Vi que {empresa} está creciendo rápido. ¿Tenés 15 min esta semana?'}
            style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', resize: 'vertical' }}
          />
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
            Variables: <code style={{ color: '#818cf8' }}>{'{nombre}'}</code> <code style={{ color: '#818cf8' }}>{'{empresa}'}</code> <code style={{ color: '#818cf8' }}>{'{cargo}'}</code>
          </div>
        </div>

        {/* Target Segments */}
        <div>
          <label style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '8px', fontWeight: 500 }}>Segmento objetivo</label>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {['A+', 'A', 'B', 'C', 'F'].map(grade => {
              const selected = form.target_segments.grades.includes(grade);
              const colors: Record<string, string> = { 'A+': '#10b981', A: '#06b6d4', B: '#818cf8', C: '#f59e0b', F: '#ef4444' };
              return (
                <button
                  key={grade}
                  onClick={() => setForm(f => ({ ...f, target_segments: { ...f.target_segments, grades: selected ? f.target_segments.grades.filter(g => g !== grade) : [...f.target_segments.grades, grade] } }))}
                  style={{
                    padding: '4px 12px', borderRadius: '20px', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                    background: selected ? `${colors[grade]}20` : 'rgba(255,255,255,0.04)',
                    border: `1px solid ${selected ? colors[grade] + '50' : 'rgba(255,255,255,0.08)'}`,
                    color: selected ? colors[grade] : '#64748b',
                  }}
                >
                  Grade {grade}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div style={{ padding: '16px 24px', borderTop: '1px solid rgba(99,102,241,0.1)', display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
        <button onClick={onClose} className="btn-secondary">Cancelar</button>
        <button onClick={handleCreate} disabled={!form.name || creating} className="btn-primary">
          {creating ? 'Creando...' : '✨ Crear Campaña'}
        </button>
      </div>
    </div>
  );
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);

  useEffect(() => {
    getCampaigns().then(d => { setCampaigns(d.campaigns || []); setLoading(false); });
  }, []);

  const handleToggle = (id: string, status: string) => {
    setCampaigns(prev => prev.map(c => c.id === id ? { ...c, status: status === 'active' ? 'paused' : 'active' } : c));
  };

  const handleCreated = (campaign: any) => {
    setCampaigns(prev => [campaign, ...prev]);
  };

  const totalSent    = campaigns.reduce((s, c) => s + (c.stats?.sent || 0), 0);
  const totalReplied = campaigns.reduce((s, c) => s + (c.stats?.replied || 0), 0);
  const totalBooked  = campaigns.reduce((s, c) => s + (c.stats?.booked || 0), 0);

  return (
    <div style={{ padding: '28px', maxWidth: '1200px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, letterSpacing: '-0.03em' }}>Campañas</h1>
          <p style={{ color: '#64748b', fontSize: '13px', marginTop: '2px' }}>{campaigns.length} campañas activas</p>
        </div>
        <button className="btn-primary" onClick={() => setShowNew(true)} style={{ fontSize: '13px' }}>
          <Plus size={15} /> Nueva Campaña
        </button>
      </div>

      {/* Summary stats */}
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '24px' }}>
        {[
          { label: 'Total Enviados',  value: totalSent,    icon: Send,    color: '#6366f1' },
          { label: 'Total Respondidos', value: totalReplied, icon: Reply,  color: '#10b981' },
          { label: 'Total Agendados',  value: totalBooked,  icon: Calendar, color: '#f59e0b' },
          { label: 'Conv. Rate',       value: totalSent > 0 ? `${((totalBooked / totalSent) * 100).toFixed(1)}%` : '—', icon: BarChart2, color: '#06b6d4' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="glass-card" style={{ flex: 1, minWidth: '150px', padding: '16px 18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Icon size={14} color={color} />
              <span style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>{label}</span>
            </div>
            <div style={{ fontSize: '22px', fontWeight: 800, color, fontFamily: 'JetBrains Mono, monospace' }}>{value?.toLocaleString?.() ?? value}</div>
          </div>
        ))}
      </div>

      {/* Campaigns Grid */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))', gap: '16px' }}>
          {[1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: '200px', borderRadius: '16px' }} />)}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))', gap: '16px' }}>
          {campaigns.map(c => <CampaignCard key={c.id} campaign={c} onToggle={handleToggle} />)}
        </div>
      )}

      {/* New Campaign Panel */}
      {showNew && (
        <>
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 9997 }} onClick={() => setShowNew(false)} />
          <NewCampaignPanel onClose={() => setShowNew(false)} onCreated={handleCreated} />
        </>
      )}
    </div>
  );
}
