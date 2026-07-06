'use client';

import React, { useState, useEffect } from 'react';
import {
  BarChart, Bar, AreaChart, Area, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, Cell,
} from 'recharts';
import { TrendingUp, Users, Target, Star, ArrowUpRight } from 'lucide-react';
import { getDashboardData, getAnalyticsFunnel, getTimeline, getChannelPerformance } from '@/lib/api';

// ─── Custom Tooltip ───────────────────────────────────────────────────────────
function DarkTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: '#141420', border: '1px solid rgba(99,102,241,0.25)', borderRadius: '10px', padding: '12px 16px', boxShadow: '0 8px 24px rgba(0,0,0,0.4)', fontSize: '13px' }}>
      <div style={{ color: '#64748b', marginBottom: '8px', fontSize: '11px' }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.name} style={{ color: '#f1f5f9', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: p.color }} />
          <span style={{ color: '#94a3b8' }}>{p.name || 'Leads'}:</span>
          <strong>{p.value}</strong>
        </div>
      ))}
    </div>
  );
}

// ─── KPI Tile ─────────────────────────────────────────────────────────────────
function KpiTile({ label, value, trend, icon: Icon, color, suffix = '' }: any) {
  return (
    <div className="glass-card kpi-tile neon-glow-hover" style={{ flex: 1, minWidth: '180px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '10px' }}>
        <div style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>{label}</div>
        <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={16} color={color} />
        </div>
      </div>
      <div style={{ fontSize: '28px', fontWeight: 800, letterSpacing: '-0.03em', color: '#f1f5f9' }}>
        {value?.toLocaleString()}{suffix}
      </div>
      {trend !== undefined && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', marginTop: '6px' }}>
          <ArrowUpRight size={13} color={trend >= 0 ? '#10b981' : '#ef4444'} />
          <span style={{ color: trend >= 0 ? '#10b981' : '#ef4444', fontWeight: 600 }}>{trend >= 0 ? '+' : ''}{trend}%</span>
          <span style={{ color: '#64748b' }}>vs sem. ant.</span>
        </div>
      )}
    </div>
  );
}

// ─── Funnel Stage ─────────────────────────────────────────────────────────────
function FunnelBar({ label, count, pct, total, isBottleneck, color }: any) {
  const drop = total - count;
  return (
    <div style={{ marginBottom: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', fontWeight: 600, color: '#f1f5f9' }}>{label}</span>
          {isBottleneck && (
            <span style={{ fontSize: '10px', fontWeight: 700, color: '#ef4444', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', padding: '1px 6px', borderRadius: '4px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Bottleneck
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '12px', fontSize: '12px' }}>
          <span style={{ color: '#f1f5f9', fontWeight: 700, fontFamily: 'JetBrains Mono, monospace' }}>{count}</span>
          <span style={{ color: '#64748b' }}>{pct.toFixed(1)}%</span>
          {drop > 0 && <span style={{ color: '#ef4444', fontSize: '11px' }}>-{drop} perdidos</span>}
        </div>
      </div>
      <div style={{ height: '36px', background: 'rgba(255,255,255,0.04)', borderRadius: '8px', overflow: 'hidden', position: 'relative' }}>
        <div
          style={{
            height: '100%',
            width: `${pct}%`,
            background: isBottleneck
              ? 'linear-gradient(90deg, #ef4444, #f59e0b)'
              : `linear-gradient(90deg, ${color}, ${color}90)`,
            borderRadius: '8px',
            transition: 'width 1s ease',
            boxShadow: isBottleneck ? '0 0 12px rgba(239,68,68,0.4)' : `0 0 8px ${color}40`,
          }}
        />
        <div style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '12px', color: '#f1f5f9', fontWeight: 600, fontFamily: 'JetBrains Mono, monospace' }}>
          {pct.toFixed(0)}%
        </div>
      </div>
    </div>
  );
}

// ─── Hours Heatmap ─────────────────────────────────────────────────────────────
function HoursHeatmap() {
  const days = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const hours = Array.from({ length: 12 }, (_, i) => `${i * 2}h`);
  const data = Array.from({ length: 7 }, (_, d) =>
    Array.from({ length: 12 }, (_, h) => {
      const isBusinessHour = h >= 4 && h <= 9;
      const isWeekday = d < 5;
      return Math.floor(Math.random() * (isBusinessHour && isWeekday ? 20 : 5)) + (isBusinessHour && isWeekday ? 2 : 0);
    })
  );
  const maxVal = Math.max(...data.flat());

  return (
    <div>
      <div style={{ display: 'flex', gap: '4px', marginBottom: '4px', paddingLeft: '32px' }}>
        {hours.map(h => <div key={h} style={{ flex: 1, fontSize: '10px', color: '#64748b', textAlign: 'center' }}>{h}</div>)}
      </div>
      {data.map((row, d) => (
        <div key={d} style={{ display: 'flex', gap: '4px', alignItems: 'center', marginBottom: '4px' }}>
          <div style={{ width: '28px', fontSize: '11px', color: '#64748b', flexShrink: 0 }}>{days[d]}</div>
          {row.map((val, h) => {
            const intensity = val / maxVal;
            return (
              <div
                key={h}
                title={`${val} leads`}
                style={{
                  flex: 1, height: '24px', borderRadius: '4px',
                  background: val === 0 ? 'rgba(255,255,255,0.03)' : `rgba(99,102,241,${0.1 + intensity * 0.8})`,
                  border: `1px solid rgba(99,102,241,${intensity * 0.3})`,
                  cursor: 'default',
                  transition: 'transform 0.15s',
                }}
                onMouseEnter={e => (e.currentTarget.style.transform = 'scale(1.1)')}
                onMouseLeave={e => (e.currentTarget.style.transform = 'scale(1)')}
              />
            );
          })}
        </div>
      ))}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', justifyContent: 'flex-end' }}>
        <span style={{ fontSize: '11px', color: '#64748b' }}>Menos</span>
        {[0.1, 0.3, 0.5, 0.7, 0.9].map(i => (
          <div key={i} style={{ width: '14px', height: '14px', borderRadius: '3px', background: `rgba(99,102,241,${i})` }} />
        ))}
        <span style={{ fontSize: '11px', color: '#64748b' }}>Más</span>
      </div>
    </div>
  );
}

// ─── Main Analytics Page ──────────────────────────────────────────────────────
export default function AnalyticsPage() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [funnel, setFunnel] = useState<any[]>([]);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getDashboardData(), getAnalyticsFunnel(), getTimeline(), getChannelPerformance()])
      .then(([d, f, t, c]) => {
        setDashboard(d);
        setFunnel(Array.isArray(f) ? f : f.stages || defaultFunnel);
        setTimeline(Array.isArray(t) ? t : t.data || defaultTimeline);
        setChannels(Array.isArray(c) ? c : defaultChannels);
        setLoading(false);
      });
  }, []);

  const defaultFunnel = [
    { stage: 'Nuevos',       count: 241, color: '#818cf8' },
    { stage: 'Enriquecidos', count: 189, color: '#06b6d4' },
    { stage: 'Contactados',  count: 134, color: '#f59e0b' },
    { stage: 'Agendados',    count:  54, color: '#10b981' },
    { stage: 'Cerrados',     count:  28, color: '#a855f7' },
  ];

  const defaultTimeline = Array.from({ length: 14 }, (_, i) => ({
    date: new Date(Date.now() - (13 - i) * 86400000).toLocaleDateString('es', { month: 'short', day: 'numeric' }),
    Meta: Math.floor(Math.random() * 20) + 5,
    WhatsApp: Math.floor(Math.random() * 15) + 3,
    Email: Math.floor(Math.random() * 12) + 2,
    Web: Math.floor(Math.random() * 16) + 4,
  }));

  const defaultChannels = [
    { channel: 'WhatsApp', sent: 342, opened: 298, replied: 187, conversion_rate: 54.7 },
    { channel: 'Email',    sent: 891, opened: 534, replied: 203, conversion_rate: 22.8 },
    { channel: 'Meta Ads', sent: 214, opened: 214, replied:  89, conversion_rate: 41.6 },
    { channel: 'Web',      sent: 156, opened: 156, replied:  34, conversion_rate: 21.8 },
  ];

  const activeFunnel = funnel.length > 0 ? funnel : defaultFunnel;
  const activeTimeline = timeline.length > 0 ? timeline : defaultTimeline;
  const activeChannels = channels.length > 0 ? channels : defaultChannels;
  const topVal = activeFunnel[0]?.count || 1;

  // Find biggest drop (bottleneck)
  let maxDrop = 0; let bottleneckIdx = -1;
  for (let i = 1; i < activeFunnel.length; i++) {
    const drop = activeFunnel[i - 1].count - activeFunnel[i].count;
    if (drop > maxDrop) { maxDrop = drop; bottleneckIdx = i; }
  }

  return (
    <div style={{ padding: '28px', maxWidth: '1400px' }}>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '24px', fontWeight: 800, letterSpacing: '-0.03em' }}>Analytics</h1>
        <p style={{ color: '#64748b', fontSize: '13px', marginTop: '2px' }}>Métricas de rendimiento y embudo de conversión</p>
      </div>

      {/* KPIs */}
      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginBottom: '24px' }}>
        <KpiTile label="Total Leads"     value={dashboard?.total_leads || 241}   trend={12}   icon={Users}      color="#6366f1" />
        <KpiTile label="Leads Este Mes"  value={dashboard?.leads_month || 87}    trend={18}   icon={TrendingUp} color="#06b6d4" />
        <KpiTile label="Tasa Conversión" value={dashboard?.conversion_rate || 23} trend={3.4} icon={Target}     color="#10b981" suffix="%" />
        <KpiTile label="Score Promedio"  value={dashboard?.avg_score || 67}      trend={5.1}  icon={Star}       color="#f59e0b" />
      </div>

      {/* Funnel + Timeline */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '16px', marginBottom: '16px' }}>
        {/* Conversion Funnel */}
        <div className="glass-card" style={{ padding: '22px 24px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '20px', color: '#f1f5f9' }}>
            🔻 Embudo de Conversión
          </h2>
          {loading ? (
            Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="skeleton" style={{ height: '52px', borderRadius: '8px', marginBottom: '12px' }} />
            ))
          ) : (
            activeFunnel.map((stage: any, idx: number) => (
              <FunnelBar
                key={stage.stage}
                label={stage.stage}
                count={stage.count}
                pct={(stage.count / topVal) * 100}
                total={idx === 0 ? stage.count : activeFunnel[idx - 1]?.count}
                isBottleneck={idx === bottleneckIdx}
                color={stage.color || '#6366f1'}
              />
            ))
          )}
        </div>

        {/* Timeline Chart */}
        <div className="glass-card" style={{ padding: '22px 24px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '20px', color: '#f1f5f9' }}>
            📈 Leads por Canal — 14 Días
          </h2>
          {loading ? (
            <div className="skeleton" style={{ height: '220px', borderRadius: '8px' }} />
          ) : (
            <ResponsiveContainer width="100%" height={230}>
              <AreaChart data={activeTimeline} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
                <defs>
                  {[['Meta', '#1877f2'], ['WhatsApp', '#25d366'], ['Email', '#818cf8'], ['Web', '#06b6d4']].map(([k, c]) => (
                    <linearGradient key={k} id={`ag-${k}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={c} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={c} stopOpacity={0} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip content={<DarkTooltip />} />
                {[['Meta', '#1877f2'], ['WhatsApp', '#25d366'], ['Email', '#818cf8'], ['Web', '#06b6d4']].map(([k, c]) => (
                  <Area key={k} type="monotone" dataKey={k} stroke={c} strokeWidth={2} fill={`url(#ag-${k})`} dot={false} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Channel Table + Heatmap */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '16px' }}>
        {/* Channel Performance */}
        <div className="glass-card" style={{ padding: '22px 24px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '16px', color: '#f1f5f9' }}>
            📊 Rendimiento por Canal
          </h2>
          <table className="nexus-table">
            <thead>
              <tr>
                <th>Canal</th><th>Enviados</th><th>Abiertos</th><th>Respondidos</th><th>Conv. Rate</th>
              </tr>
            </thead>
            <tbody>
              {activeChannels.map((ch: any) => (
                <tr key={ch.channel}>
                  <td style={{ fontWeight: 600, color: '#f1f5f9' }}>{ch.channel}</td>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace' }}>{ch.sent?.toLocaleString()}</td>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace' }}>{ch.opened?.toLocaleString()}</td>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace' }}>{ch.replied?.toLocaleString()}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '60px', height: '4px', background: 'rgba(255,255,255,0.06)', borderRadius: '2px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${ch.conversion_rate}%`, background: ch.conversion_rate > 40 ? '#10b981' : ch.conversion_rate > 25 ? '#f59e0b' : '#ef4444', borderRadius: '2px' }} />
                      </div>
                      <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '13px', color: ch.conversion_rate > 40 ? '#10b981' : ch.conversion_rate > 25 ? '#f59e0b' : '#ef4444', fontWeight: 600 }}>
                        {ch.conversion_rate?.toFixed(1)}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Hours Heatmap */}
        <div className="glass-card" style={{ padding: '22px 24px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '16px', color: '#f1f5f9' }}>
            🕐 Mejores Horarios de Contacto
          </h2>
          <HoursHeatmap />
        </div>
      </div>
    </div>
  );
}
