'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Search, Filter, Download, MessageCircle, Mail, Globe, Zap, Activity, ChevronLeft, ChevronRight, ArrowUpRight, Clock } from 'lucide-react';
import { getLeads } from '@/lib/api';

const gradeClass:  Record<string, string> = { 'A+': 'aplus', A: 'a', B: 'b', C: 'c', F: 'f' };
const gradeColors: Record<string, string> = { 'A+': '#10b981', A: '#06b6d4', B: '#818cf8', C: '#f59e0b', F: '#ef4444' };
const channelIcons: Record<string, { icon: React.ElementType; color: string; label: string }> = {
  whatsapp:  { icon: MessageCircle, color: '#25d366', label: 'WhatsApp' },
  email:     { icon: Mail,          color: '#818cf8', label: 'Email' },
  meta_form: { icon: Zap,           color: '#1877f2', label: 'Meta' },
  web:       { icon: Globe,         color: '#06b6d4', label: 'Web' },
};
const statusColors: Record<string, string> = { new: '#818cf8', enriched: '#06b6d4', contacted: '#f59e0b', booked: '#10b981', closed: '#a855f7', lost: '#ef4444' };

function relTime(iso?: string) {
  if (!iso) return '—';
  const m = (Date.now() - new Date(iso).getTime()) / 60000;
  if (m < 60) return `${Math.floor(m)}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h`;
  return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

const avatarGrads = ['avatar-gradient-1','avatar-gradient-2','avatar-gradient-3','avatar-gradient-4','avatar-gradient-5'];

export default function LeadsPage() {
  const [leads, setLeads] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterGrade, setFilterGrade] = useState('');
  const [sort, setSort] = useState('created_at_desc');

  const fetchLeads = useCallback(() => {
    setLoading(true);
    const params: any = { page, limit: 25, sort };
    if (search) params.search = search;
    if (filterStatus) params.status = filterStatus;
    if (filterGrade) params.grade = filterGrade;
    getLeads(params).then(d => {
      setLeads(d.leads || []);
      setTotal(d.total || 0);
      setTotalPages(d.totalPages || 1);
      setLoading(false);
    });
  }, [page, search, filterStatus, filterGrade, sort]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  // Debounce search
  const [searchInput, setSearchInput] = useState('');
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  return (
    <div style={{ padding: '28px', maxWidth: '1400px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, letterSpacing: '-0.03em' }}>Leads</h1>
          <p style={{ color: '#64748b', fontSize: '13px', marginTop: '2px' }}>
            {total.toLocaleString()} leads en total
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="btn-secondary" style={{ fontSize: '13px' }}>
            <Download size={14} /> Exportar CSV
          </button>
          <Link href="/pipeline" style={{ textDecoration: 'none' }}>
            <button className="btn-primary" style={{ fontSize: '13px' }}>
              Ver Pipeline <ArrowUpRight size={14} />
            </button>
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card" style={{ padding: '14px 16px', marginBottom: '16px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
          <Search size={14} color="#64748b" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            className="input-field"
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            placeholder="Buscar por nombre, email, empresa..."
            style={{ paddingLeft: '32px', height: '36px', fontSize: '13px' }}
          />
        </div>

        <select
          className="input-field"
          value={filterStatus}
          onChange={e => { setFilterStatus(e.target.value); setPage(1); }}
          style={{ width: 'auto', height: '36px', fontSize: '13px' }}
        >
          <option value="">Todos los estados</option>
          {['new','enriched','contacted','booked','closed','lost'].map(s => (
            <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
          ))}
        </select>

        <select
          className="input-field"
          value={filterGrade}
          onChange={e => { setFilterGrade(e.target.value); setPage(1); }}
          style={{ width: 'auto', height: '36px', fontSize: '13px' }}
        >
          <option value="">Todos los grades</option>
          {['A+','A','B','C','F'].map(g => <option key={g} value={g}>Grade {g}</option>)}
        </select>

        <select
          className="input-field"
          value={sort}
          onChange={e => { setSort(e.target.value); setPage(1); }}
          style={{ width: 'auto', height: '36px', fontSize: '13px' }}
        >
          <option value="created_at_desc">Más recientes</option>
          <option value="priority_score_desc">Mayor score</option>
          <option value="last_contacted_at_desc">Último contacto</option>
        </select>
      </div>

      {/* Table */}
      <div className="glass-card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '40px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="skeleton" style={{ height: '52px', borderRadius: '8px' }} />
            ))}
          </div>
        ) : (
          <table className="nexus-table" style={{ minWidth: '900px' }}>
            <thead>
              <tr>
                <th>Lead</th><th>Empresa</th><th>Score</th><th>Estado</th><th>Canal</th><th>Actividad</th><th></th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead: any, i: number) => {
                const ch = channelIcons[lead.source] || { icon: Activity, color: '#64748b', label: '—' };
                const ChIcon = ch.icon;
                const gradClass = avatarGrads[i % 5];
                return (
                  <tr key={lead.id} style={{ cursor: 'pointer' }}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div className={`avatar ${gradClass}`} style={{ width: '34px', height: '34px', fontSize: '12px', flexShrink: 0 }}>
                          {lead.first_name?.[0]}{lead.last_name?.[0]}
                        </div>
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: 600, color: '#f1f5f9' }}>{lead.first_name} {lead.last_name}</div>
                          <div style={{ fontSize: '12px', color: '#64748b' }}>{lead.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '14px', color: '#94a3b8' }}>{lead.company || '—'}</div>
                      {lead.enrichment?.industry && <div style={{ fontSize: '11px', color: '#64748b' }}>{lead.enrichment.industry}</div>}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {lead.score_grade ? (
                          <span className={`score-badge score-badge-${gradeClass[lead.score_grade] || 'f'}`}>{lead.score_grade}</span>
                        ) : <span style={{ color: '#64748b', fontSize: '13px' }}>—</span>}
                        {lead.priority_score > 0 && (
                          <span style={{ fontSize: '12px', color: '#64748b', fontFamily: 'JetBrains Mono, monospace' }}>{lead.priority_score}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className={`status-badge status-${lead.status}`}>{lead.status}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <ChIcon size={13} color={ch.color} />
                        <span style={{ fontSize: '12px', color: '#64748b' }}>{ch.label}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: '#64748b', fontFamily: 'JetBrains Mono, monospace' }}>
                        <Clock size={11} />
                        {relTime(lead.last_contacted_at || lead.created_at)}
                      </div>
                    </td>
                    <td>
                      <Link href={`/leads/${lead.id}`} style={{ textDecoration: 'none' }}>
                        <button className="btn-ghost" style={{ padding: '5px 10px', fontSize: '12px' }}>
                          Ver <ArrowUpRight size={12} />
                        </button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {leads.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>Sin leads encontrados</td></tr>
              )}
            </tbody>
          </table>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            <span style={{ fontSize: '13px', color: '#64748b' }}>
              Página {page} de {totalPages} · {total} leads
            </span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="btn-ghost" style={{ padding: '6px 10px' }}>
                <ChevronLeft size={15} />
              </button>
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="btn-ghost" style={{ padding: '6px 10px' }}>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
