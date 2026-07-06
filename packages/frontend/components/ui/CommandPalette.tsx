'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Search, LayoutDashboard, GitMerge, BarChart3, Megaphone, Settings, ArrowRight, Command, MessageSquare, Plug, Users } from 'lucide-react';
import { getLeads } from '@/lib/api';

const COMMANDS = [
  { id: 'nav-dashboard',     label: 'Ir al Dashboard',       icon: LayoutDashboard, action: 'nav', href: '/',             group: 'Navegación' },
  { id: 'nav-inbox',         label: 'Comunicaciones / Inbox', icon: MessageSquare,   action: 'nav', href: '/inbox',        group: 'Navegación' },
  { id: 'nav-pipeline',      label: 'Ver Pipeline Kanban',    icon: GitMerge,        action: 'nav', href: '/pipeline',     group: 'Navegación' },
  { id: 'nav-leads',         label: 'Lista de Leads',         icon: Users,           action: 'nav', href: '/leads',        group: 'Navegación' },
  { id: 'nav-analytics',     label: 'Ver Analytics',          icon: BarChart3,       action: 'nav', href: '/analytics',    group: 'Navegación' },
  { id: 'nav-campaigns',     label: 'Ver Campañas',           icon: Megaphone,       action: 'nav', href: '/campaigns',    group: 'Navegación' },
  { id: 'nav-integrations',  label: 'Centro de Integraciones',icon: Plug,            action: 'nav', href: '/integrations', group: 'Navegación' },
  { id: 'nav-settings',      label: 'Configuración',          icon: Settings,        action: 'nav', href: '/settings',     group: 'Navegación' },
];

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setSelectedIdx(0);
    }
  }, [isOpen]);

  // Search leads when query changes
  useEffect(() => {
    if (!query || query.length < 2) { setLeads([]); return; }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const data = await getLeads({ search: query, limit: 5 });
        setLeads(data.leads || []);
      } catch { setLeads([]); }
      finally { setLoading(false); }
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  const filteredCommands = COMMANDS.filter(c =>
    !query || c.label.toLowerCase().includes(query.toLowerCase())
  );

  const allResults = [
    ...leads.map((l: any) => ({
      id: `lead-${l.id}`,
      label: `${l.first_name} ${l.last_name}`,
      subtitle: l.company,
      action: 'nav',
      href: `/leads/${l.id}`,
      group: 'Leads',
      grade: l.score_grade,
    })),
    ...filteredCommands,
  ];

  const handleSelect = useCallback((item: any) => {
    if (item.action === 'nav' && item.href) {
      router.push(item.href);
      onClose();
    }
  }, [router, onClose]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIdx(i => Math.min(i + 1, allResults.length - 1)); }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setSelectedIdx(i => Math.max(i - 1, 0)); }
    if (e.key === 'Enter' && allResults[selectedIdx]) { handleSelect(allResults[selectedIdx]); }
  };

  if (!isOpen) return null;

  const gradeColors: Record<string, string> = { 'A+': '#10b981', A: '#06b6d4', B: '#818cf8', C: '#f59e0b', F: '#ef4444' };

  return (
    <div className="command-palette-overlay" onClick={onClose}>
      <div
        className="command-palette-container animate-fade-in-up"
        onClick={e => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 20px', borderBottom: '1px solid rgba(99,102,241,0.15)' }}>
          <Search size={18} color="#64748b" style={{ flexShrink: 0 }} />
          <input
            ref={inputRef}
            value={query}
            onChange={e => { setQuery(e.target.value); setSelectedIdx(0); }}
            placeholder="Buscar leads, navegar, comandos..."
            style={{
              flex: 1, background: 'transparent', border: 'none', outline: 'none',
              color: '#f1f5f9', fontSize: '16px', fontFamily: 'Inter, sans-serif',
            }}
          />
          <kbd style={{
            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '5px', padding: '2px 7px', fontSize: '12px', color: '#64748b',
            fontFamily: 'JetBrains Mono, monospace',
          }}>ESC</kbd>
        </div>

        {/* Results */}
        <div style={{ maxHeight: '420px', overflowY: 'auto', padding: '8px' }}>
          {loading && (
            <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>Buscando...</div>
          )}

          {!loading && allResults.length === 0 && (
            <div style={{ padding: '32px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
              No se encontraron resultados para "{query}"
            </div>
          )}

          {!loading && allResults.length > 0 && (() => {
            const groups = Array.from(new Set(allResults.map(r => r.group)));
            let globalIdx = 0;
            return groups.map(group => {
              const items = allResults.filter(r => r.group === group);
              return (
                <div key={group} style={{ marginBottom: '4px' }}>
                  <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', padding: '6px 10px 4px' }}>
                    {group}
                  </div>
                  {items.map(item => {
                    const idx = globalIdx++;
                    const isSelected = idx === selectedIdx;
                    return (
                      <div
                        key={item.id}
                        onClick={() => handleSelect(item)}
                        onMouseEnter={() => setSelectedIdx(idx)}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '12px',
                          padding: '10px 12px', borderRadius: '8px', cursor: 'pointer',
                          background: isSelected ? 'rgba(99,102,241,0.12)' : 'transparent',
                          border: isSelected ? '1px solid rgba(99,102,241,0.25)' : '1px solid transparent',
                          transition: 'all 0.1s ease',
                        }}
                      >
                        {item.icon && (
                          <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(99,102,241,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <item.icon size={15} color="#818cf8" />
                          </div>
                        )}
                        {!item.icon && (
                          <div className="avatar avatar-gradient-1" style={{ width: '32px', height: '32px', fontSize: '11px', flexShrink: 0 }}>
                            {(item.label[0] || '?').toUpperCase()}
                          </div>
                        )}
                        <div style={{ flex: 1, overflow: 'hidden' }}>
                          <div style={{ fontSize: '14px', color: '#f1f5f9', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.label}
                          </div>
                          {item.subtitle && (
                            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '1px' }}>{item.subtitle}</div>
                          )}
                        </div>
                        {item.grade && (
                          <div className={`score-badge score-badge-${item.grade.toLowerCase().replace('+', 'plus')}`}>
                            {item.grade}
                          </div>
                        )}
                        {isSelected && <ArrowRight size={14} color="#818cf8" />}
                      </div>
                    );
                  })}
                </div>
              );
            });
          })()}
        </div>

        {/* Footer */}
        <div style={{ padding: '10px 16px', borderTop: '1px solid rgba(99,102,241,0.1)', display: 'flex', gap: '16px', alignItems: 'center' }}>
          {[['↑↓', 'Navegar'], ['↵', 'Seleccionar'], ['ESC', 'Cerrar']].map(([key, label]) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#64748b' }}>
              <kbd style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px', padding: '1px 5px', fontFamily: 'JetBrains Mono, monospace', fontSize: '10px' }}>
                {key}
              </kbd>
              {label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
