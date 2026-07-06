'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Users, TrendingUp, Target, Star, Zap, MessageCircle,
  Mail, Globe, ArrowUpRight, Activity, Clock, ChevronRight,
  Command,
} from 'lucide-react';
import {
  LineChart, Line, AreaChart, Area, XAxis, YAxis,
  Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from 'recharts';
import { getDashboardData } from '@/lib/api';

// ─── Score Badge ──────────────────────────────────────────────────────────────
function ScoreBadge({ grade }: { grade: string }) {
  const cls: Record<string, string> = { 'A+': 'aplus', A: 'a', B: 'b', C: 'c', F: 'f' };
  return <span className={`score-badge score-badge-${cls[grade] || 'f'}`}>{grade}</span>;
}

// ─── Channel Icon ─────────────────────────────────────────────────────────────
function ChannelIcon({ channel }: { channel: string }) {
  const map: Record<string, { icon: React.ElementType; color: string }> = {
    whatsapp:   { icon: MessageCircle, color: '#25d366' },
    email:      { icon: Mail,          color: '#818cf8' },
    meta_form:  { icon: Zap,           color: '#1877f2' },
    web:        { icon: Globe,         color: '#06b6d4' },
  };
  const { icon: Icon, color } = map[channel] || { icon: Activity, color: '#64748b' };
  return <Icon size={14} color={color} />;
}

// ─── KPI Tile ─────────────────────────────────────────────────────────────────
function KpiTile({ label, value, trend, icon: Icon, color, prefix = '', suffix = '' }: any) {
  const [displayed, setDisplayed] = useState(0);
  useEffect(() => {
    let start = 0;
    const end = Number(value) || 0;
    if (end === 0) { setDisplayed(0); return; }
    const step = Math.ceil(end / 40);
    const t = setInterval(() => {
      start += step;
      if (start >= end) { setDisplayed(end); clearInterval(t); }
      else setDisplayed(start);
    }, 20);
    return () => clearInterval(t);
  }, [value]);

  return (
    <div className="glass-card kpi-tile neon-glow-hover" style={{ flex: 1, minWidth: '200px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '16px' }}>
        <div>
          <div style={{ fontSize: '12px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600, marginBottom: '6px' }}>
            {label}
          </div>
          <div style={{ fontSize: '32px', fontWeight: 800, letterSpacing: '-0.03em', color: '#f1f5f9' }}>
            {prefix}{displayed.toLocaleString()}{suffix}
          </div>
        </div>
        <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: `${color}18`, border: `1px solid ${color}30`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={20} color={color} />
        </div>
      </div>
      {trend !== undefined && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '13px' }}>
          <ArrowUpRight size={14} color={trend >= 0 ? '#10b981' : '#ef4444'} />
          <span style={{ color: trend >= 0 ? '#10b981' : '#ef4444', fontWeight: 600 }}>
            {trend >= 0 ? '+' : ''}{trend}%
          </span>
          <span style={{ color: '#64748b' }}>vs. last week</span>
        </div>
      )}
    </div>
  );
}

// ─── Custom Tooltip for charts ────────────────────────────────────────────────
function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: '#141420', border: '1px solid rgba(99,102,241,0.25)', borderRadius: '10px', padding: '12px 16px', boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
      <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '8px' }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', marginBottom: '4px' }}>
          <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: p.color }} />
          <span style={{ color: '#94a3b8' }}>{p.name}:</span>
          <span style={{ color: '#f1f5f9', fontWeight: 600 }}>{p.value}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
export default function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDashboardData().then(d => { setData(d); setLoading(false); });
  }, []);

  const timelineData = data?.timeline_data || Array.from({ length: 14 }, (_, i) => ({
    date: new Date(Date.now() - (13 - i) * 86400000).toLocaleDateString('es', { month: 'short', day: 'numeric' }),
    Meta: Math.floor(Math.random() * 25) + 5,
    WhatsApp: Math.floor(Math.random() * 20) + 3,
    Email: Math.floor(Math.random() * 15) + 2,
    Web: Math.floor(Math.random() * 18) + 4,
  }));

  const pipelineStages = [
    { label: 'Nuevos',     key: 'new',        color: '#818cf8', count: data?.leads_by_status?.new       || 47 },
    { label: 'Enriquecidos', key: 'enriched', color: '#06b6d4', count: data?.leads_by_status?.enriched  || 89 },
    { label: 'Contactados', key: 'contacted', color: '#f59e0b', count: data?.leads_by_status?.contacted || 63 },
    { label: 'Agendados',  key: 'booked',     color: '#10b981', count: data?.leads_by_status?.booked    || 24 },
    { label: 'Cerrados',   key: 'closed',     color: '#a855f7', count: data?.leads_by_status?.closed    || 18 },
  ];

  const topLeads = data?.top_leads || [
    { id: '1', first_name: 'Carlos', last_name: 'Mendes',  company: 'TechFlow SA',     score_grade: 'A+', priority_score: 94, source: 'meta_form', last_contacted_at: new Date(Date.now() - 3600000).toISOString() },
    { id: '2', first_name: 'Laura',  last_name: 'Giménez', company: 'Innovar Corp',    score_grade: 'A',  priority_score: 88, source: 'whatsapp',  last_contacted_at: new Date(Date.now() - 7200000).toISOString() },
    { id: '3', first_name: 'Diego',  last_name: 'Rodríguez', company: 'DataSync SRL', score_grade: 'A',  priority_score: 82, source: 'web',       last_contacted_at: new Date(Date.now() - 10800000).toISOString() },
    { id: '4', first_name: 'Ana',    last_name: 'Torres',  company: 'CloudBase',       score_grade: 'B',  priority_score: 74, source: 'email',     last_contacted_at: new Date(Date.now() - 14400000).toISOString() },
    { id: '5', first_name: 'Martín', last_name: 'López',   company: 'ScaleUp Labs',    score_grade: 'B',  priority_score: 71, source: 'meta_form', last_contacted_at: new Date(Date.now() - 18000000).toISOString() },
  ];

  const recentActivity = data?.recent_activity || [
    { id: '1', channel: 'whatsapp', content: 'Nuevo mensaje recibido de Carlos Mendes', lead_name: 'Carlos Mendes', created_at: new Date(Date.now() - 900000).toISOString() },
    { id: '2', channel: 'email',    content: 'Email abierto: "Propuesta Q3 2026"',      lead_name: 'Laura Giménez', created_at: new Date(Date.now() - 1800000).toISOString() },
    { id: '3', channel: 'meta_form', content: 'Nuevo lead desde Meta Lead Ad "SaaS B2B"', lead_name: 'Roberto Pérez', created_at: new Date(Date.now() - 3600000).toISOString() },
    { id: '4', channel: 'web',      content: 'Visita a página de pricing (3 veces)',    lead_name: 'Sofia Martínez', created_at: new Date(Date.now() - 5400000).toISOString() },
    { id: '5', channel: 'whatsapp', content: 'Reunión agendada para el jueves',         lead_name: 'Diego Rodríguez', created_at: new Date(Date.now() - 7200000).toISOString() },
  ];

  function relativeTime(iso: string) {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 60) return `${m}m`;
    if (m < 1440) return `${Math.floor(m / 60)}h`;
    return `${Math.floor(m / 1440)}d`;
  }

  return (
    <div style={{ padding: '28px', maxWidth: '1600px' }}>
      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '28px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, letterSpacing: '-0.03em', color: '#f1f5f9', lineHeight: 1.1 }}>
            Command Center
          </h1>
          <p style={{ color: '#64748b', fontSize: '14px', marginTop: '4px' }}>
            {new Date().toLocaleDateString('es', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            className="btn-secondary"
            style={{ fontSize: '13px' }}
            onClick={() => (document as any).dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))}
          >
            <Command size={14} />
            Búsqueda
            <kbd style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px', padding: '0 5px', fontSize: '11px', fontFamily: 'JetBrains Mono, monospace' }}>⌘K</kbd>
          </button>
          <Link href="/pipeline">
            <button className="btn-primary" style={{ fontSize: '13px' }}>
              Ver Pipeline <ArrowUpRight size={14} />
            </button>
          </Link>
        </div>
      </div>

      {/* ── KPI Tiles ── */}
      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '24px' }}>
        <KpiTile label="Total Leads"     value={data?.total_leads || 241}   trend={12}   icon={Users}       color="#6366f1" />
        <KpiTile label="Leads Hoy"       value={data?.leads_today || 18}    trend={8}    icon={TrendingUp}  color="#06b6d4" />
        <KpiTile label="Conversion Rate" value={data?.conversion_rate || 23} trend={3.4} icon={Target}      color="#10b981" suffix="%" />
        <KpiTile label="Score Promedio"  value={data?.avg_score || 67}      trend={5.1}  icon={Star}        color="#f59e0b" />
      </div>

      {/* ── Charts Row ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '16px', marginBottom: '24px' }}>
        {/* Timeline Chart */}
        <div className="glass-card" style={{ padding: '22px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
            <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#f1f5f9' }}>Leads — Últimos 14 Días</h2>
            <div style={{ display: 'flex', gap: '8px' }}>
              {['Meta', 'WhatsApp', 'Email', 'Web'].map((s, i) => (
                <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#94a3b8' }}>
                  <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: ['#1877f2', '#25d366', '#818cf8', '#06b6d4'][i] }} />
                  {s}
                </div>
              ))}
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={timelineData} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
              <defs>
                {[['Meta', '#1877f2'], ['WhatsApp', '#25d366'], ['Email', '#818cf8'], ['Web', '#06b6d4']].map(([k, c]) => (
                  <linearGradient key={k} id={`grad-${k}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={c} stopOpacity={0.25} />
                    <stop offset="95%" stopColor={c} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              {[['Meta', '#1877f2'], ['WhatsApp', '#25d366'], ['Email', '#818cf8'], ['Web', '#06b6d4']].map(([k, c]) => (
                <Area key={k} type="monotone" dataKey={k} stroke={c} strokeWidth={2} fill={`url(#grad-${k})`} dot={false} />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Pipeline Overview */}
        <div className="glass-card" style={{ padding: '22px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
            <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#f1f5f9' }}>Pipeline Overview</h2>
            <Link href="/pipeline" style={{ textDecoration: 'none' }}>
              <button className="btn-ghost" style={{ fontSize: '12px' }}>Ver todo <ChevronRight size={13} /></button>
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {pipelineStages.map(stage => {
              const total = pipelineStages.reduce((s, x) => s + x.count, 0);
              const pct = Math.round((stage.count / total) * 100);
              return (
                <div key={stage.key}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ fontSize: '13px', color: '#94a3b8', fontWeight: 500 }}>{stage.label}</span>
                    <span style={{ fontSize: '13px', color: '#f1f5f9', fontWeight: 700, fontFamily: 'JetBrains Mono, monospace' }}>
                      {stage.count}
                    </span>
                  </div>
                  <div style={{ height: '6px', background: 'rgba(255,255,255,0.06)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: stage.color, borderRadius: '3px', boxShadow: `0 0 8px ${stage.color}60`, transition: 'width 1s ease' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Bottom Row: Top Leads + Recent Activity ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: '16px' }}>
        {/* Top Leads Table */}
        <div className="glass-card" style={{ padding: '22px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#f1f5f9' }}>🏆 Top Leads por Score</h2>
            <Link href="/leads" style={{ textDecoration: 'none' }}>
              <button className="btn-ghost" style={{ fontSize: '12px' }}>Ver todos <ChevronRight size={13} /></button>
            </Link>
          </div>
          <table className="nexus-table">
            <thead>
              <tr>
                <th>Lead</th><th>Empresa</th><th>Score</th><th>Canal</th><th>Actividad</th><th></th>
              </tr>
            </thead>
            <tbody>
              {topLeads.map((lead: any, i: number) => {
                const avatarClass = ['avatar-gradient-1','avatar-gradient-2','avatar-gradient-3','avatar-gradient-4','avatar-gradient-5'][i % 5];
                return (
                  <tr key={lead.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div className={`avatar ${avatarClass}`} style={{ width: '32px', height: '32px', fontSize: '12px' }}>
                          {lead.first_name?.[0]}{lead.last_name?.[0]}
                        </div>
                        <span style={{ color: '#f1f5f9', fontWeight: 500 }}>{lead.first_name} {lead.last_name}</span>
                      </div>
                    </td>
                    <td>{lead.company}</td>
                    <td><ScoreBadge grade={lead.score_grade} /></td>
                    <td><ChannelIcon channel={lead.source} /></td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12px' }}>
                      <Clock size={11} style={{ display: 'inline', marginRight: '4px' }} />
                      {relativeTime(lead.last_contacted_at || lead.created_at)}
                    </td>
                    <td>
                      <Link href={`/leads/${lead.id}`}>
                        <button className="btn-ghost" style={{ padding: '4px 8px', fontSize: '12px' }}>
                          Ver <ArrowUpRight size={12} />
                        </button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Recent Activity Feed */}
        <div className="glass-card" style={{ padding: '22px 24px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#f1f5f9', marginBottom: '16px' }}>⚡ Actividad Reciente</h2>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {recentActivity.map((item: any) => (
              <div key={item.id} className="timeline-item">
                <div className={`timeline-icon timeline-icon-${item.channel}`}>
                  <ChannelIcon channel={item.channel} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '13px', color: '#f1f5f9', fontWeight: 500, marginBottom: '2px', lineHeight: 1.4 }}>
                    {item.lead_name}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.content}
                  </div>
                </div>
                <div style={{ fontSize: '11px', color: '#475569', fontFamily: 'JetBrains Mono, monospace', flexShrink: 0 }}>
                  {relativeTime(item.created_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
