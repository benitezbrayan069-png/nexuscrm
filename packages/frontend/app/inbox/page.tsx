'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  MessageCircle, Mail, Phone, Instagram, Facebook, Clock,
  Search, Filter, CheckCircle2, User, Sparkles, Send,
  ChevronRight, Hash, Bot, UserCheck, AlertCircle,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Conversation {
  id: string;
  leadName: string;
  leadInitials: string;
  channel: 'whatsapp' | 'email' | 'instagram' | 'facebook' | 'call';
  lastMessage: string;
  time: string;
  unread: number;
  status: 'open' | 'pending' | 'closed';
  company: string;
  score: string;
  avatarColor: number;
}

interface Message {
  id: string;
  text: string;
  from: 'lead' | 'agent' | 'bot';
  time: string;
  status?: 'sent' | 'delivered' | 'read';
}

// ─── Mock Data ────────────────────────────────────────────────────────────────
const MOCK_CONVERSATIONS: Conversation[] = [
  { id: '1', leadName: 'Valentina Torres', leadInitials: 'VT', channel: 'whatsapp', lastMessage: 'Hola! quería consultar sobre el producto...', time: '2m', unread: 3, status: 'open', company: 'TechLatam SA', score: 'A+', avatarColor: 0 },
  { id: '2', leadName: 'Carlos Mendoza', leadInitials: 'CM', channel: 'email', lastMessage: 'Adjunto el brief que me solicitaste', time: '15m', unread: 1, status: 'open', company: 'Grupo Mendoza', score: 'A', avatarColor: 1 },
  { id: '3', leadName: 'Luciana Ferrari', leadInitials: 'LF', channel: 'instagram', lastMessage: 'Vi tu post y me interesó mucho', time: '1h', unread: 0, status: 'pending', company: 'Ferrari Studio', score: 'B', avatarColor: 2 },
  { id: '4', leadName: 'Marcos Álvarez', leadInitials: 'MA', channel: 'whatsapp', lastMessage: 'Perfecto, mañana a las 10 entonces', time: '2h', unread: 0, status: 'open', company: 'Álvarez & Cía', score: 'A', avatarColor: 3 },
  { id: '5', leadName: 'Sofía Ríos', leadInitials: 'SR', channel: 'facebook', lastMessage: 'Necesito información sobre precios', time: '3h', unread: 2, status: 'open', company: 'Ríos Consultora', score: 'B', avatarColor: 4 },
  { id: '6', leadName: 'Alejandro Vega', leadInitials: 'AV', channel: 'email', lastMessage: 'Gracias por la propuesta, la reviso', time: '5h', unread: 0, status: 'closed', company: 'Vega Tech', score: 'A+', avatarColor: 0 },
  { id: '7', leadName: 'Natalia Gómez', leadInitials: 'NG', channel: 'whatsapp', lastMessage: 'Cuándo me pueden dar una demo?', time: '1d', unread: 1, status: 'pending', company: 'Gómez HR', score: 'C', avatarColor: 1 },
  { id: '8', leadName: 'Roberto Solis', leadInitials: 'RS', channel: 'call', lastMessage: 'Llamada perdida – 3min', time: '1d', unread: 0, status: 'open', company: 'Solis Inmuebles', score: 'B', avatarColor: 2 },
];

const MOCK_MESSAGES: Record<string, Message[]> = {
  '1': [
    { id: 'm1', text: 'Hola! Vi su publicidad en Instagram y quería consultar sobre el producto que ofrecen para gestión de leads', from: 'lead', time: '10:32' },
    { id: 'm2', text: '¡Hola Valentina! Claro, con mucho gusto. Tenemos una solución completa de CRM con automatización de WhatsApp. ¿En qué industria operan?', from: 'agent', time: '10:35', status: 'read' },
    { id: 'm3', text: 'Somos una empresa de tecnología B2B, tenemos alrededor de 500 leads mensuales que necesitamos gestionar mejor', from: 'lead', time: '10:37' },
    { id: 'm4', text: '🤖 *IA detectó intención de compra alta* — Score actualizado a A+', from: 'bot', time: '10:37' },
    { id: 'm5', text: 'Perfecto! Para 500 leads mensuales nuestro plan Pro sería ideal. ¿Te vendría bien agendar una demo de 30 minutos esta semana?', from: 'agent', time: '10:39', status: 'read' },
    { id: 'm6', text: 'Sí, me interesa. Tengo disponibilidad el jueves o viernes por la mañana', from: 'lead', time: '10:41' },
    { id: 'm7', text: 'Hola! quería consultar sobre el producto...', from: 'lead', time: '10:50' },
  ],
};

// ─── Channel Icons ─────────────────────────────────────────────────────────────
const channelConfig: Record<string, { icon: React.ElementType; color: string; label: string }> = {
  whatsapp:  { icon: MessageCircle, color: '#25d366', label: 'WhatsApp' },
  email:     { icon: Mail,          color: '#818cf8', label: 'Email' },
  instagram: { icon: Instagram,     color: '#e1306c', label: 'Instagram' },
  facebook:  { icon: Facebook,      color: '#1877f2', label: 'Facebook' },
  call:      { icon: Phone,         color: '#f59e0b', label: 'Llamada' },
};

const gradeColors: Record<string, string> = {
  'A+': '#10b981', A: '#06b6d4', B: '#818cf8', C: '#f59e0b', F: '#ef4444'
};

const avatarGrads = [
  'linear-gradient(135deg, #6366f1, #818cf8)',
  'linear-gradient(135deg, #06b6d4, #0891b2)',
  'linear-gradient(135deg, #10b981, #059669)',
  'linear-gradient(135deg, #f59e0b, #d97706)',
  'linear-gradient(135deg, #a855f7, #9333ea)',
];

// ─── Status Badge ─────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const cfg: Record<string, { label: string; color: string; bg: string }> = {
    open:    { label: 'Abierto',   color: '#10b981', bg: 'rgba(16,185,129,0.15)' },
    pending: { label: 'Pendiente', color: '#f59e0b', bg: 'rgba(245,158,11,0.15)' },
    closed:  { label: 'Cerrado',   color: '#64748b', bg: 'rgba(100,116,139,0.15)' },
  };
  const c = cfg[status] || cfg.open;
  return (
    <span style={{ fontSize: '10px', fontWeight: 600, color: c.color, background: c.bg, borderRadius: '4px', padding: '2px 6px' }}>
      {c.label}
    </span>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function InboxPage() {
  const [selected, setSelected] = useState<Conversation | null>(MOCK_CONVERSATIONS[0]);
  const [messages, setMessages] = useState<Message[]>(MOCK_MESSAGES['1'] || []);
  const [input, setInput] = useState('');
  const [filter, setFilter] = useState<'all' | 'open' | 'pending' | 'closed'>('all');
  const [search, setSearch] = useState('');
  const [botActive, setBotActive] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const conversations = MOCK_CONVERSATIONS.filter(c => {
    const matchFilter = filter === 'all' || c.status === filter;
    const matchSearch = !search || c.leadName.toLowerCase().includes(search.toLowerCase()) || c.company.toLowerCase().includes(search.toLowerCase());
    return matchFilter && matchSearch;
  });

  function selectConversation(conv: Conversation) {
    setSelected(conv);
    setMessages(MOCK_MESSAGES[conv.id] || [
      { id: 'demo1', text: conv.lastMessage, from: 'lead', time: conv.time }
    ]);
  }

  function sendMessage() {
    if (!input.trim()) return;
    const newMsg: Message = {
      id: `m${Date.now()}`,
      text: input,
      from: 'agent',
      time: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
      status: 'sent',
    };
    setMessages(prev => [...prev, newMsg]);
    setInput('');
  }

  return (
    <div style={{ display: 'flex', height: '100vh', background: '#0a0a0f', overflow: 'hidden' }}>

      {/* ── Panel Izquierdo: Lista de Conversaciones ── */}
      <div style={{
        width: '320px',
        flexShrink: 0,
        borderRight: '1px solid rgba(99,102,241,0.12)',
        display: 'flex',
        flexDirection: 'column',
        background: 'rgba(10,10,20,0.95)',
      }}>
        {/* Header */}
        <div style={{ padding: '20px 16px 12px', borderBottom: '1px solid rgba(99,102,241,0.1)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <h1 style={{ fontSize: '18px', fontWeight: 700, color: '#f1f5f9', margin: 0 }}>Comunicaciones</h1>
            <span style={{ fontSize: '11px', color: '#64748b', background: 'rgba(99,102,241,0.1)', padding: '3px 8px', borderRadius: '10px' }}>
              {conversations.filter(c => c.unread > 0).length} sin leer
            </span>
          </div>
          {/* Search */}
          <div style={{ position: 'relative', marginBottom: '10px' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar conversación..."
              style={{
                width: '100%', padding: '8px 10px 8px 32px',
                background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(99,102,241,0.15)',
                borderRadius: '8px', color: '#f1f5f9', fontSize: '13px',
                outline: 'none',
              }}
            />
          </div>
          {/* Filter tabs */}
          <div style={{ display: 'flex', gap: '4px' }}>
            {(['all', 'open', 'pending', 'closed'] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                style={{
                  padding: '4px 10px', borderRadius: '6px', border: 'none', cursor: 'pointer',
                  fontSize: '11px', fontWeight: 600,
                  background: filter === f ? 'rgba(99,102,241,0.2)' : 'transparent',
                  color: filter === f ? '#818cf8' : '#64748b',
                  transition: 'all 0.15s',
                }}
              >
                {f === 'all' ? 'Todos' : f === 'open' ? 'Abiertos' : f === 'pending' ? 'Pendientes' : 'Cerrados'}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation List */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {conversations.map(conv => {
            const ch = channelConfig[conv.channel];
            const ChIcon = ch.icon;
            const isActive = selected?.id === conv.id;
            return (
              <div
                key={conv.id}
                onClick={() => selectConversation(conv)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '10px',
                  padding: '12px 14px',
                  cursor: 'pointer',
                  background: isActive ? 'rgba(99,102,241,0.08)' : 'transparent',
                  borderLeft: isActive ? '2px solid #6366f1' : '2px solid transparent',
                  transition: 'all 0.15s',
                }}
              >
                {/* Avatar */}
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <div style={{
                    width: '42px', height: '42px', borderRadius: '12px',
                    background: avatarGrads[conv.avatarColor],
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '14px', fontWeight: 700, color: 'white',
                  }}>
                    {conv.leadInitials}
                  </div>
                  {/* Channel indicator */}
                  <div style={{
                    position: 'absolute', bottom: '-2px', right: '-2px',
                    width: '16px', height: '16px', borderRadius: '50%',
                    background: ch.color, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: '1.5px solid #0a0a0f',
                  }}>
                    <ChIcon size={9} color="white" />
                  </div>
                </div>

                {/* Content */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '3px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: '#f1f5f9', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }}>
                      {conv.leadName}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <span style={{ fontSize: '10px', color: '#475569' }}>{conv.time}</span>
                      {conv.unread > 0 && (
                        <span style={{ width: '18px', height: '18px', borderRadius: '50%', background: '#6366f1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: 700, color: 'white' }}>
                          {conv.unread}
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ fontSize: '11px', color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: '4px' }}>
                    {conv.lastMessage}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '10px', color: '#475569' }}>{conv.company}</span>
                    <span style={{ fontSize: '10px', fontWeight: 700, color: gradeColors[conv.score] || '#64748b' }}>
                      {conv.score}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Panel Central: Conversación ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {selected ? (
          <>
            {/* Chat Header */}
            <div style={{
              padding: '14px 20px', borderBottom: '1px solid rgba(99,102,241,0.12)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: 'rgba(10,10,20,0.6)', backdropFilter: 'blur(10px)',
              flexShrink: 0,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '40px', height: '40px', borderRadius: '11px',
                  background: avatarGrads[selected.avatarColor],
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '14px', fontWeight: 700, color: 'white',
                }}>
                  {selected.leadInitials}
                </div>
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: '#f1f5f9' }}>{selected.leadName}</div>
                  <div style={{ fontSize: '12px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ color: channelConfig[selected.channel].color }}>
                      {channelConfig[selected.channel].label}
                    </span>
                    · {selected.company}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <StatusBadge status={selected.status} />
                <button
                  onClick={() => setBotActive(!botActive)}
                  title={botActive ? 'Bot activo' : 'Bot inactivo'}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px',
                    borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 600,
                    background: botActive ? 'rgba(99,102,241,0.2)' : 'rgba(255,255,255,0.04)',
                    color: botActive ? '#818cf8' : '#64748b',
                    transition: 'all 0.15s',
                  }}
                >
                  <Bot size={14} />
                  Bot {botActive ? 'ON' : 'OFF'}
                </button>
                <button style={{ padding: '6px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 600, background: 'rgba(16,185,129,0.15)', color: '#10b981' }}>
                  <CheckCircle2 size={14} style={{ display: 'inline', marginRight: '4px' }} />
                  Cerrar
                </button>
              </div>
            </div>

            {/* Messages */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {messages.map(msg => (
                <div key={msg.id} style={{
                  display: 'flex',
                  justifyContent: msg.from === 'lead' ? 'flex-start' : msg.from === 'bot' ? 'center' : 'flex-end',
                  alignItems: 'flex-end',
                  gap: '8px',
                }}>
                  {msg.from === 'lead' && (
                    <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: avatarGrads[selected.avatarColor], display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 700, color: 'white', flexShrink: 0 }}>
                      {selected.leadInitials[0]}
                    </div>
                  )}
                  {msg.from === 'bot' ? (
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      padding: '8px 14px', borderRadius: '8px',
                      background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)',
                      fontSize: '12px', color: '#818cf8',
                    }}>
                      <Sparkles size={13} />
                      {msg.text}
                    </div>
                  ) : (
                    <div style={{
                      maxWidth: '68%', padding: '10px 14px', borderRadius: msg.from === 'lead' ? '4px 14px 14px 14px' : '14px 4px 14px 14px',
                      background: msg.from === 'lead' ? 'rgba(255,255,255,0.06)' : 'rgba(99,102,241,0.25)',
                      border: `1px solid ${msg.from === 'lead' ? 'rgba(255,255,255,0.08)' : 'rgba(99,102,241,0.3)'}`,
                      fontSize: '13px', color: '#f1f5f9', lineHeight: 1.5,
                    }}>
                      {msg.text}
                      <div style={{ fontSize: '10px', color: '#475569', marginTop: '4px', textAlign: msg.from === 'agent' ? 'right' : 'left' }}>
                        {msg.time}
                        {msg.status === 'read' && ' ✓✓'}
                      </div>
                    </div>
                  )}
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div style={{
              padding: '14px 20px', borderTop: '1px solid rgba(99,102,241,0.12)',
              background: 'rgba(10,10,20,0.8)', flexShrink: 0,
            }}>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <input
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                  placeholder={`Responder por ${channelConfig[selected.channel].label}...`}
                  style={{
                    flex: 1, padding: '10px 16px',
                    background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(99,102,241,0.2)',
                    borderRadius: '10px', color: '#f1f5f9', fontSize: '13px', outline: 'none',
                  }}
                />
                <button
                  onClick={sendMessage}
                  style={{
                    padding: '10px 20px', borderRadius: '10px', border: 'none', cursor: 'pointer',
                    background: 'linear-gradient(135deg, #6366f1, #06b6d4)',
                    color: 'white', fontWeight: 700, fontSize: '13px',
                    display: 'flex', alignItems: 'center', gap: '6px',
                    boxShadow: '0 4px 16px rgba(99,102,241,0.3)',
                  }}
                >
                  <Send size={14} />
                  Enviar
                </button>
              </div>
            </div>
          </>
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
            <div style={{ textAlign: 'center' }}>
              <MessageCircle size={48} style={{ marginBottom: '12px', opacity: 0.3 }} />
              <p>Seleccioná una conversación</p>
            </div>
          </div>
        )}
      </div>

      {/* ── Panel Derecho: Ficha del Lead ── */}
      {selected && (
        <div style={{
          width: '280px', flexShrink: 0,
          borderLeft: '1px solid rgba(99,102,241,0.12)',
          background: 'rgba(10,10,20,0.95)',
          overflowY: 'auto',
          padding: '20px 16px',
          display: 'flex', flexDirection: 'column', gap: '16px',
        }}>
          {/* Lead header */}
          <div style={{ textAlign: 'center', paddingBottom: '16px', borderBottom: '1px solid rgba(99,102,241,0.1)' }}>
            <div style={{
              width: '60px', height: '60px', borderRadius: '16px',
              background: avatarGrads[selected.avatarColor],
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '20px', fontWeight: 700, color: 'white', margin: '0 auto 10px',
            }}>
              {selected.leadInitials}
            </div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: '#f1f5f9' }}>{selected.leadName}</div>
            <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '8px' }}>{selected.company}</div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
              <StatusBadge status={selected.status} />
              <span style={{ fontSize: '11px', fontWeight: 700, color: gradeColors[selected.score] || '#64748b', background: `${gradeColors[selected.score]}20`, padding: '2px 8px', borderRadius: '4px' }}>
                Score {selected.score}
              </span>
            </div>
          </div>

          {/* Info */}
          <InfoSection title="Información">
            <InfoRow icon={Hash} label="Canal" value={channelConfig[selected.channel].label} />
            <InfoRow icon={Clock} label="Primer contacto" value="hace 3 días" />
            <InfoRow icon={UserCheck} label="Asignado a" value="Braian Benítez" />
            <InfoRow icon={AlertCircle} label="Prioridad" value="Alta" />
          </InfoSection>

          {/* Acciones rápidas */}
          <InfoSection title="Acciones rápidas">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <ActionBtn label="Agendar reunión" color="#6366f1" />
              <ActionBtn label="Mover en pipeline" color="#06b6d4" />
              <ActionBtn label="Enviar propuesta" color="#10b981" />
            </div>
          </InfoSection>

          {/* Notas */}
          <InfoSection title="Notas">
            <textarea
              placeholder="Agregar nota..."
              style={{
                width: '100%', minHeight: '80px', padding: '8px',
                background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(99,102,241,0.15)',
                borderRadius: '8px', color: '#94a3b8', fontSize: '12px', resize: 'vertical', outline: 'none',
              }}
            />
          </InfoSection>
        </div>
      )}
    </div>
  );
}

function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: '10px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '10px' }}>
        {title}
      </div>
      {children}
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontSize: '11px' }}>
        <Icon size={12} />
        {label}
      </div>
      <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 500 }}>{value}</span>
    </div>
  );
}

function ActionBtn({ label, color }: { label: string; color: string }) {
  return (
    <button style={{
      width: '100%', padding: '8px 12px', borderRadius: '8px', border: `1px solid ${color}30`,
      background: `${color}12`, color, fontSize: '12px', fontWeight: 600,
      cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      transition: 'all 0.15s',
    }}>
      {label}
      <ChevronRight size={12} />
    </button>
  );
}
