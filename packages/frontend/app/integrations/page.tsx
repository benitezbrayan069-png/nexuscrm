'use client';

import React, { useState } from 'react';
import {
  CheckCircle2, Plus, ExternalLink, Settings, Zap, AlertTriangle, Clock,
  MessageCircle, Instagram, Facebook, Mail, Phone, Calendar,
  Video, ShoppingBag, BarChart3, Bot, Send, Globe, Rss,
} from 'lucide-react';

// ─── Integration Data ─────────────────────────────────────────────────────────
const INTEGRATIONS = [
  // Mensajería
  { id: 'whatsapp',    name: 'WhatsApp Business', cat: 'messaging', icon: MessageCircle, color: '#25d366', installed: true,  desc: 'Conecta tu número de WhatsApp Business para recibir y responder mensajes.' },
  { id: 'instagram',   name: 'Instagram',         cat: 'messaging', icon: Instagram,    color: '#e1306c', installed: true,  desc: 'Gestiona DMs y comentarios de Instagram directamente desde el CRM.' },
  { id: 'facebook',    name: 'Facebook',          cat: 'messaging', icon: Facebook,     color: '#1877f2', installed: true,  desc: 'Recibe leads de Facebook Lead Ads y responde mensajes de Messenger.' },
  { id: 'telegram',    name: 'Telegram',          cat: 'messaging', icon: Send,         color: '#229ed9', installed: false, desc: 'Conecta un bot de Telegram para atención automática.' },
  { id: 'email',       name: 'Email / Gmail',     cat: 'messaging', icon: Mail,         color: '#818cf8', installed: false, desc: 'Sincroniza tu bandeja y envía campañas de email marketing.' },
  { id: 'sms',         name: 'SMS / Twilio',      cat: 'messaging', icon: Phone,        color: '#f59e0b', installed: false, desc: 'Envía SMS masivos y notificaciones a tus leads.' },
  // Fuentes de Leads
  { id: 'meta_ads',    name: 'Meta Lead Ads',     cat: 'leads',     icon: Zap,          color: '#1877f2', installed: true,  desc: 'Captura leads de tus campañas de Facebook e Instagram automáticamente.' },
  { id: 'tiktok',      name: 'TikTok',            cat: 'leads',     icon: Globe,        color: '#000000', installed: false, desc: 'Importa leads de anuncios de TikTok en tiempo real.' },
  { id: 'google_ads',  name: 'Google Ads',        cat: 'leads',     icon: BarChart3,    color: '#ea4335', installed: false, desc: 'Conecta formularios de Google Ads para captura de leads.' },
  { id: 'web_forms',   name: 'Formularios Web',   cat: 'leads',     icon: Rss,          color: '#06b6d4', installed: false, desc: 'Webhook universal para recibir leads de cualquier formulario web.' },
  // Agenda / Reuniones
  { id: 'calcom',      name: 'Cal.com',           cat: 'meetings',  icon: Calendar,     color: '#6366f1', installed: false, desc: 'Sincroniza reuniones y agendamientos automáticos con tus leads.' },
  { id: 'google_cal',  name: 'Google Calendar',   cat: 'meetings',  icon: Calendar,     color: '#4285f4', installed: false, desc: 'Sincroniza tu agenda de Google con eventos de leads.' },
  { id: 'zoom',        name: 'Zoom',              cat: 'meetings',  icon: Video,        color: '#2d8cff', installed: false, desc: 'Genera links de reunión de Zoom automáticamente al agendar.' },
  // IA y Automatización
  { id: 'openai',      name: 'OpenAI GPT-4',      cat: 'ai',        icon: Bot,          color: '#10b981', installed: false, desc: 'Motor de scoring y redacción de mensajes con GPT-4.' },
  { id: 'n8n',         name: 'n8n Workflows',     cat: 'ai',        icon: Zap,          color: '#ea580c', installed: false, desc: 'Orquesta automatizaciones complejas con flujos n8n.' },
  // E-commerce
  { id: 'shopify',     name: 'Shopify',           cat: 'ecommerce', icon: ShoppingBag,  color: '#96bf48', installed: false, desc: 'Sincroniza pedidos y clientes de tu tienda Shopify.' },
];

const CATEGORIES = [
  { id: 'all',      label: 'Todo' },
  { id: 'messaging',label: 'Mensajería' },
  { id: 'leads',    label: 'Fuentes de Leads' },
  { id: 'meetings', label: 'Reuniones' },
  { id: 'ai',       label: 'IA / Automatización' },
  { id: 'ecommerce',label: 'E-commerce' },
];

// ─── Main Component ───────────────────────────────────────────────────────────
export default function IntegrationsPage() {
  const [category, setCategory] = useState('all');
  const [modal, setModal] = useState<typeof INTEGRATIONS[0] | null>(null);

  const filtered = INTEGRATIONS.filter(i => category === 'all' || i.cat === category);
  const installed = INTEGRATIONS.filter(i => i.installed).length;

  return (
    <div style={{ padding: '32px', maxWidth: '1100px', margin: '0 auto' }}>

      {/* Header */}
      <div style={{ marginBottom: '32px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 800, color: '#f1f5f9', margin: '0 0 8px', letterSpacing: '-0.03em' }}>
          Centro de Integraciones
        </h1>
        <p style={{ color: '#64748b', fontSize: '14px', margin: 0 }}>
          Conecta NexusCRM con tus canales favoritos · {installed} de {INTEGRATIONS.length} instaladas
        </p>
      </div>

      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '28px' }}>
        {[
          { label: 'Instaladas',      value: installed,               color: '#10b981', icon: CheckCircle2 },
          { label: 'Disponibles',     value: INTEGRATIONS.length - installed, color: '#818cf8', icon: Plus },
          { label: 'Leads hoy',       value: '47',                    color: '#06b6d4', icon: Zap },
          { label: 'Mensajes activos',value: '12',                    color: '#f59e0b', icon: MessageCircle },
        ].map(s => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="glass-card" style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: `${s.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={18} color={s.color} />
              </div>
              <div>
                <div style={{ fontSize: '20px', fontWeight: 800, color: '#f1f5f9' }}>{s.value}</div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>{s.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Category tabs */}
      <div style={{ display: 'flex', gap: '6px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {CATEGORIES.map(c => (
          <button
            key={c.id}
            onClick={() => setCategory(c.id)}
            style={{
              padding: '7px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer',
              fontSize: '12px', fontWeight: 600,
              background: category === c.id ? 'rgba(99,102,241,0.2)' : 'rgba(255,255,255,0.04)',
              color: category === c.id ? '#818cf8' : '#64748b',
              transition: 'all 0.15s',
            }}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '14px' }}>
        {filtered.map(integration => {
          const Icon = integration.icon;
          return (
            <div
              key={integration.id}
              className="glass-card"
              style={{
                padding: '20px',
                cursor: 'pointer',
                transition: 'all 0.2s',
                position: 'relative',
                overflow: 'hidden',
              }}
              onClick={() => setModal(integration)}
            >
              {/* Installed badge */}
              {integration.installed && (
                <div style={{
                  position: 'absolute', top: '10px', right: '10px',
                  display: 'flex', alignItems: 'center', gap: '4px',
                  fontSize: '10px', fontWeight: 600, color: '#10b981',
                  background: 'rgba(16,185,129,0.12)', padding: '2px 8px', borderRadius: '10px',
                }}>
                  <CheckCircle2 size={10} />
                  Instalado
                </div>
              )}

              {/* Glow background */}
              <div style={{
                position: 'absolute', top: 0, left: 0, right: 0, height: '2px',
                background: integration.installed ? `linear-gradient(90deg, ${integration.color}, transparent)` : 'transparent',
              }} />

              {/* Icon */}
              <div style={{
                width: '48px', height: '48px', borderRadius: '14px',
                background: `${integration.color}18`,
                border: `1px solid ${integration.color}30`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                marginBottom: '14px',
              }}>
                <Icon size={22} color={integration.color} />
              </div>

              <div style={{ fontSize: '14px', fontWeight: 700, color: '#f1f5f9', marginBottom: '6px' }}>
                {integration.name}
              </div>
              <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.5, marginBottom: '16px' }}>
                {integration.desc}
              </div>

              <button
                style={{
                  width: '100%', padding: '8px', borderRadius: '8px', border: 'none', cursor: 'pointer',
                  fontSize: '12px', fontWeight: 600,
                  background: integration.installed ? 'rgba(99,102,241,0.12)' : 'rgba(16,185,129,0.12)',
                  color: integration.installed ? '#818cf8' : '#10b981',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                  transition: 'all 0.15s',
                }}
              >
                {integration.installed ? (
                  <><Settings size={12} /> Configurar</>
                ) : (
                  <><Plus size={12} /> Instalar</>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Modal */}
      {modal && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 1000, backdropFilter: 'blur(8px)',
          }}
          onClick={() => setModal(null)}
        >
          <div
            className="glass-card"
            style={{ width: '420px', padding: '32px', position: 'relative' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Modal header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '16px', background: `${modal.color}18`, border: `1px solid ${modal.color}30`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <modal.icon size={28} color={modal.color} />
              </div>
              <div>
                <h2 style={{ margin: '0 0 4px', fontSize: '20px', fontWeight: 800, color: '#f1f5f9' }}>{modal.name}</h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {modal.installed ? (
                    <span style={{ fontSize: '12px', color: '#10b981', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <CheckCircle2 size={12} /> Instalado y activo
                    </span>
                  ) : (
                    <span style={{ fontSize: '12px', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <AlertTriangle size={12} /> No instalado
                    </span>
                  )}
                </div>
              </div>
            </div>

            <p style={{ color: '#94a3b8', fontSize: '14px', lineHeight: 1.6, marginBottom: '24px' }}>
              {modal.desc}
            </p>

            {/* Config fields placeholder */}
            {!modal.installed && (
              <div style={{ marginBottom: '20px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '10px' }}>
                  Credenciales API
                </div>
                <input
                  placeholder={`${modal.name} API Key...`}
                  style={{
                    width: '100%', padding: '10px 14px', marginBottom: '8px',
                    background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(99,102,241,0.2)',
                    borderRadius: '8px', color: '#f1f5f9', fontSize: '13px', outline: 'none',
                  }}
                />
                <input
                  placeholder="Webhook URL (opcional)..."
                  style={{
                    width: '100%', padding: '10px 14px',
                    background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(99,102,241,0.2)',
                    borderRadius: '8px', color: '#f1f5f9', fontSize: '13px', outline: 'none',
                  }}
                />
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => setModal(null)}
                style={{ flex: 1, padding: '10px', borderRadius: '8px', border: '1px solid rgba(99,102,241,0.2)', background: 'transparent', color: '#64748b', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}
              >
                Cancelar
              </button>
              <button
                style={{
                  flex: 1, padding: '10px', borderRadius: '8px', border: 'none', cursor: 'pointer',
                  background: `linear-gradient(135deg, ${modal.color}, ${modal.color}aa)`,
                  color: 'white', fontSize: '13px', fontWeight: 700,
                  boxShadow: `0 4px 16px ${modal.color}40`,
                }}
              >
                {modal.installed ? 'Guardar cambios' : `Instalar ${modal.name}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
