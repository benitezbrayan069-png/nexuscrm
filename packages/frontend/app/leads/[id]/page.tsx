'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Phone, Mail, Globe, MessageCircle, Zap, Calendar, ArrowLeft,
  Building, MapPin, TrendingUp, ChevronDown, ChevronUp, Send, Edit3,
  Clock, Activity, CheckCircle, AlertCircle,
} from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from 'recharts';
import { getLead, updateLead } from '@/lib/api';
import { mockLeads } from '@/lib/mock-data';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const gradeClass: Record<string, string> = { 'A+': 'aplus', A: 'a', B: 'b', C: 'c', F: 'f' };
const gradeColors: Record<string, string> = { 'A+': '#10b981', A: '#06b6d4', B: '#818cf8', C: '#f59e0b', F: '#ef4444' };

const channelConfig: Record<string, { icon: React.ElementType; color: string; label: string }> = {
  whatsapp:  { icon: MessageCircle, color: '#25d366', label: 'WhatsApp' },
  email:     { icon: Mail,          color: '#818cf8', label: 'Email' },
  meta_form: { icon: Zap,           color: '#1877f2', label: 'Meta' },
  web:       { icon: Globe,         color: '#06b6d4', label: 'Web' },
  call:      { icon: Phone,         color: '#f59e0b', label: 'Llamada' },
  internal:  { icon: Activity,      color: '#64748b', label: 'Nota interna' },
};

const sentimentColors: Record<string, string> = { positive: '#10b981', neutral: '#64748b', negative: '#ef4444' };

function relTime(iso: string) {
  const d = (Date.now() - new Date(iso).getTime());
  const m = Math.floor(d / 60000);
  if (m < 60) return `hace ${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `hace ${h}h`;
  return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function LeadProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [lead, setLead] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [rationaleExpanded, setRationaleExpanded] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    getLead(id).then(d => { setLead(d); setLoading(false); })
      .catch(() => { setLead(mockLeads[0]); setLoading(false); });
  }, [id]);

  const handleSendNote = async () => {
    if (!noteText.trim()) return;
    setSending(true);
    try {
      await updateLead(id, { notes: noteText });
      setNoteText('');
    } finally { setSending(false); }
  };

  if (loading) {
    return (
      <div style={{ padding: '28px' }}>
        <div className="skeleton" style={{ height: '200px', borderRadius: '16px', marginBottom: '16px' }} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          <div className="skeleton" style={{ height: '400px', borderRadius: '16px' }} />
          <div className="skeleton" style={{ height: '400px', borderRadius: '16px' }} />
        </div>
      </div>
    );
  }

  if (!lead) return (
    <div style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>Lead no encontrado</div>
  );

  const initials = `${lead.first_name?.[0] || ''}${lead.last_name?.[0] || ''}`;
  const gradClass = ['avatar-gradient-1','avatar-gradient-2','avatar-gradient-3'][lead.first_name?.charCodeAt(0) % 3] || 'avatar-gradient-1';
  const interactions = lead.interactions || [];
  const enrichment = lead.enrichment || {};
  const lastScore = lead.ai_score || lead.last_ai_score;
  const scoreHistory = lead.score_history || Array.from({ length: 6 }, (_, i) => ({
    date: new Date(Date.now() - (5 - i) * 7 * 86400000).toLocaleDateString('es', { month: 'short', day: 'numeric' }),
    score: Math.max(0, (lastScore?.score_value || 65) - (5 - i) * 4 + Math.floor(Math.random() * 8)),
  }));
  const techStack: string[] = enrichment.tech_stack || ['React', 'Node.js', 'AWS', 'PostgreSQL'];

  return (
    <div style={{ padding: '28px', maxWidth: '1400px' }}>
      {/* ── Back button ── */}
      <button onClick={() => router.back()} className="btn-ghost" style={{ marginBottom: '20px', fontSize: '13px' }}>
        <ArrowLeft size={15} /> Volver
      </button>

      {/* ── Profile Header ── */}
      <div className="glass-card" style={{ padding: '28px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '20px', flexWrap: 'wrap' }}>
          {/* Avatar */}
          <div className={`avatar ${gradClass}`} style={{ width: '72px', height: '72px', fontSize: '24px', flexShrink: 0, boxShadow: `0 0 30px ${gradeColors[lead.score_grade] || '#6366f1'}40` }}>
            {initials}
          </div>

          {/* Info */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '4px' }}>
              <h1 style={{ fontSize: '26px', fontWeight: 800, letterSpacing: '-0.03em' }}>
                {lead.first_name} {lead.last_name}
              </h1>
              <span className={`score-badge score-badge-${gradeClass[lead.score_grade] || 'f'}`} style={{ fontSize: '14px', padding: '4px 12px' }}>
                {lead.score_grade}
              </span>
              <span className={`status-badge status-${lead.status}`}>{lead.status}</span>
            </div>
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '8px' }}>
              {enrichment.job_title && (
                <span style={{ fontSize: '14px', color: '#94a3b8' }}>{enrichment.job_title}</span>
              )}
              {lead.company && (
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '14px', color: '#94a3b8' }}>
                  <Building size={13} /> {lead.company}
                </span>
              )}
              {enrichment.company_city && (
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '14px', color: '#64748b' }}>
                  <MapPin size={13} /> {enrichment.company_city}, {enrichment.company_country}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {techStack.slice(0, 6).map((t: string) => (
                <span key={t} className="tech-pill">{t}</span>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {lead.phone && (
              <a href={`https://wa.me/${lead.phone.replace(/\D/g, '')}`} target="_blank" rel="noopener" style={{ textDecoration: 'none' }}>
                <button className="btn-secondary" style={{ fontSize: '13px', borderColor: 'rgba(37,211,102,0.3)', color: '#25d366' }}>
                  <MessageCircle size={14} /> WhatsApp
                </button>
              </a>
            )}
            {lead.email && (
              <a href={`mailto:${lead.email}`} style={{ textDecoration: 'none' }}>
                <button className="btn-secondary" style={{ fontSize: '13px' }}>
                  <Mail size={14} /> Email
                </button>
              </a>
            )}
            <button className="btn-primary" style={{ fontSize: '13px' }}>
              <Calendar size={14} /> Agendar
            </button>
          </div>
        </div>
      </div>

      {/* ── Body Grid ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '16px' }}>
        {/* LEFT: Info + Score */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Contact Info */}
          <div className="glass-card" style={{ padding: '20px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '14px', color: '#f1f5f9' }}>Datos de Contacto</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {[
                { icon: Mail,     label: 'Email',    value: lead.email     },
                { icon: Phone,    label: 'Teléfono', value: lead.phone     },
                { icon: Globe,    label: 'Web',      value: lead.website   },
                { icon: Building, label: 'Empresa',  value: lead.company   },
              ].filter(r => r.value).map(({ icon: Icon, label, value }) => (
                <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Icon size={14} color="#6366f1" />
                  <span style={{ fontSize: '12px', color: '#64748b', width: '65px', flexShrink: 0 }}>{label}</span>
                  <span style={{ fontSize: '13px', color: '#f1f5f9', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Enrichment */}
          {Object.keys(enrichment).length > 0 && (
            <div className="glass-card" style={{ padding: '20px' }}>
              <h3 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '14px', color: '#f1f5f9' }}>Datos de Empresa</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {[
                  ['Industria',    enrichment.industry],
                  ['Tamaño',       enrichment.company_size],
                  ['Empleados',    enrichment.employee_count],
                  ['Revenue',      enrichment.annual_revenue],
                  ['Seniority',    enrichment.seniority_level],
                  ['Departamento', enrichment.department],
                ].filter(([, v]) => v).map(([label, value]) => (
                  <div key={label as string} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>{label}</span>
                    <span style={{ fontSize: '13px', color: '#94a3b8', fontWeight: 500 }}>{value}</span>
                  </div>
                ))}
              </div>
              {enrichment.linkedin_url && (
                <a href={enrichment.linkedin_url} target="_blank" rel="noopener" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#818cf8', marginTop: '12px', textDecoration: 'none' }}>
                  Ver LinkedIn →
                </a>
              )}
            </div>
          )}

          {/* AI Score */}
          {lastScore && (
            <div className="glass-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#f1f5f9' }}>Score AI</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: `conic-gradient(${gradeColors[lastScore.score_grade] || '#6366f1'} ${lastScore.score_value * 3.6}deg, rgba(255,255,255,0.05) 0deg)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', fontWeight: 700, color: gradeColors[lastScore.score_grade] }}>
                    {lastScore.score_value}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setRationaleExpanded(!rationaleExpanded)}
                className="btn-ghost"
                style={{ width: '100%', justifyContent: 'space-between', fontSize: '12px', marginBottom: rationaleExpanded ? '10px' : 0 }}
              >
                Ver análisis AI {rationaleExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
              {rationaleExpanded && (
                <div style={{ fontSize: '13px', color: '#94a3b8', lineHeight: 1.6, padding: '10px', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                  {lastScore.rationale || 'Lead con alto potencial de conversión. Empresa en etapa de crecimiento activo, perfil de tomador de decisiones senior y señales de intención de compra detectadas.'}
                </div>
              )}
              {/* Score History Chart */}
              <div style={{ marginTop: '14px' }}>
                <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '6px' }}>Evolución del score</div>
                <ResponsiveContainer width="100%" height={70}>
                  <LineChart data={scoreHistory} margin={{ top: 5, right: 5, bottom: 0, left: -30 }}>
                    <Line type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={2} dot={false} />
                    <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 9 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: '#141420', border: '1px solid rgba(99,102,241,0.2)', borderRadius: '8px', fontSize: '12px' }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Note Input */}
          <div className="glass-card" style={{ padding: '20px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '12px', color: '#f1f5f9' }}>Agregar Nota</h3>
            <textarea
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              placeholder="Escribe una nota sobre este lead..."
              className="input-field"
              rows={3}
              style={{ resize: 'vertical' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
              <button onClick={handleSendNote} disabled={!noteText.trim() || sending} className="btn-primary" style={{ fontSize: '13px' }}>
                <Send size={13} /> {sending ? 'Guardando...' : 'Guardar Nota'}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT: Omnichannel Stream */}
        <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#f1f5f9' }}>📡 Stream Omnicanal</h3>
            <span style={{ fontSize: '12px', color: '#64748b' }}>{interactions.length} interacciones</span>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', maxHeight: '600px' }}>
            {interactions.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#64748b', fontSize: '14px', padding: '40px 0' }}>
                Sin interacciones registradas aún.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {interactions.map((interaction: any, idx: number) => {
                  const ch = channelConfig[interaction.channel] || channelConfig.internal;
                  const Icon = ch.icon;
                  const isOut = interaction.direction === 'outbound';
                  return (
                    <div key={interaction.id || idx} className="timeline-item" style={{ paddingLeft: '4px' }}>
                      <div className={`timeline-icon timeline-icon-${interaction.channel}`} style={{ background: `${ch.color}18`, borderColor: `${ch.color}40` }}>
                        <Icon size={14} color={ch.color} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '12px', fontWeight: 600, color: ch.color }}>{ch.label}</span>
                          <span style={{ fontSize: '11px', color: isOut ? '#6366f1' : '#10b981', background: isOut ? 'rgba(99,102,241,0.1)' : 'rgba(16,185,129,0.1)', padding: '1px 6px', borderRadius: '4px' }}>
                            {isOut ? '↑ Saliente' : '↓ Entrante'}
                          </span>
                          {interaction.ai_sentiment && (
                            <span style={{ fontSize: '11px', color: sentimentColors[interaction.ai_sentiment] || '#64748b' }}>
                              {interaction.ai_sentiment === 'positive' ? '😊' : interaction.ai_sentiment === 'negative' ? '😟' : '😐'}
                            </span>
                          )}
                        </div>
                        {interaction.subject && (
                          <div style={{ fontSize: '13px', fontWeight: 500, color: '#f1f5f9', marginBottom: '4px' }}>{interaction.subject}</div>
                        )}
                        {interaction.content && (
                          <div style={{ fontSize: '13px', color: '#94a3b8', lineHeight: 1.5 }} className="truncate-2">
                            {interaction.content_summary || interaction.content}
                          </div>
                        )}
                        <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px', fontFamily: 'JetBrains Mono, monospace' }}>
                          {relTime(interaction.created_at)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
