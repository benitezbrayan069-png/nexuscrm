'use client';

import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, Copy, Check, Settings, Key, Globe, Users, Mail, ToggleLeft, ToggleRight, AlertTriangle } from 'lucide-react';
import { getDomains } from '@/lib/api';

// ─── Tab ─────────────────────────────────────────────────────────────────────
function Tab({ label, icon: Icon, active, onClick }: any) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: '7px', padding: '10px 16px',
        borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: 500,
        background: active ? 'rgba(99,102,241,0.12)' : 'transparent',
        border: `1px solid ${active ? 'rgba(99,102,241,0.3)' : 'transparent'}`,
        color: active ? '#818cf8' : '#64748b',
        transition: 'all 0.2s',
      }}
    >
      <Icon size={15} /> {label}
    </button>
  );
}

// ─── API Key Row ──────────────────────────────────────────────────────────────
function ApiKeyRow({ label, envKey, description, configured }: { label: string; envKey: string; description: string; configured: boolean }) {
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const maskedValue = configured ? '••••••••••••••••••••••••••••••••' : '';
  const placeholder = `Ingresá tu ${label} aquí...`;

  const copyEnvKey = () => {
    navigator.clipboard.writeText(envKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div style={{ padding: '16px', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '10px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '3px' }}>
            <span style={{ fontSize: '14px', fontWeight: 600, color: '#f1f5f9' }}>{label}</span>
            <span style={{
              fontSize: '10px', fontWeight: 700, padding: '1px 7px', borderRadius: '12px', textTransform: 'uppercase', letterSpacing: '0.06em',
              color: configured ? '#10b981' : '#f59e0b',
              background: configured ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
              border: `1px solid ${configured ? 'rgba(16,185,129,0.3)' : 'rgba(245,158,11,0.3)'}`,
            }}>
              {configured ? '✓ Configurada' : '⏳ Pendiente'}
            </span>
          </div>
          <div style={{ fontSize: '12px', color: '#64748b' }}>{description}</div>
        </div>
        <button onClick={copyEnvKey} className="btn-ghost" style={{ padding: '4px 8px', fontSize: '11px', gap: '4px' }}>
          {copied ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
          <code style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '11px' }}>{envKey}</code>
        </button>
      </div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <input
          type={visible ? 'text' : 'password'}
          className="input-field"
          value={maskedValue}
          placeholder={placeholder}
          readOnly={configured}
          style={{ flex: 1, fontSize: '13px', fontFamily: configured ? 'JetBrains Mono, monospace' : 'inherit' }}
        />
        <button onClick={() => setVisible(!visible)} className="btn-ghost" style={{ padding: '8px', flexShrink: 0 }}>
          {visible ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
      {!configured && (
        <div style={{ fontSize: '12px', color: '#f59e0b', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
          <AlertTriangle size={12} /> Agrega esta key en el archivo <code style={{ fontFamily: 'JetBrains Mono, monospace', background: 'rgba(255,255,255,0.06)', padding: '0 4px', borderRadius: '3px' }}>.env</code>
        </div>
      )}
    </div>
  );
}

// ─── Domain Row ───────────────────────────────────────────────────────────────
function DomainRow({ domain }: { domain: any }) {
  const [active, setActive] = useState(domain.is_active);
  const repColor = domain.reputation_score > 90 ? '#10b981' : domain.reputation_score > 70 ? '#f59e0b' : '#ef4444';
  const usage = Math.round((domain.daily_send_count / domain.daily_send_limit) * 100);

  return (
    <div style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', gap: '16px' }}>
      <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: active ? '#10b981' : '#ef4444', flexShrink: 0, boxShadow: `0 0 8px ${active ? '#10b981' : '#ef4444'}60` }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: '#f1f5f9', marginBottom: '2px' }}>{domain.key_name}</div>
        <div style={{ fontSize: '12px', color: '#64748b' }}>{domain.provider}</div>
      </div>
      {/* Reputation */}
      <div style={{ textAlign: 'center', minWidth: '80px' }}>
        <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '3px' }}>Reputación</div>
        <div style={{ fontSize: '18px', fontWeight: 700, color: repColor, fontFamily: 'JetBrains Mono, monospace' }}>{domain.reputation_score}</div>
        <div style={{ width: '60px', height: '3px', background: 'rgba(255,255,255,0.06)', borderRadius: '2px', margin: '4px auto 0', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${domain.reputation_score}%`, background: repColor, borderRadius: '2px' }} />
        </div>
      </div>
      {/* Usage */}
      <div style={{ textAlign: 'center', minWidth: '100px' }}>
        <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '3px' }}>Hoy</div>
        <div style={{ fontSize: '13px', fontFamily: 'JetBrains Mono, monospace', color: '#94a3b8' }}>
          {domain.daily_send_count} / {domain.daily_send_limit}
        </div>
        <div style={{ width: '80px', height: '3px', background: 'rgba(255,255,255,0.06)', borderRadius: '2px', margin: '4px auto 0', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${usage}%`, background: usage > 80 ? '#ef4444' : '#6366f1', borderRadius: '2px' }} />
        </div>
      </div>
      {/* Toggle */}
      <button onClick={() => setActive(!active)} className="btn-ghost" style={{ padding: '6px', color: active ? '#10b981' : '#64748b' }}>
        {active ? <ToggleRight size={24} /> : <ToggleLeft size={24} />}
      </button>
    </div>
  );
}

// ─── Webhook URL Row ──────────────────────────────────────────────────────────
function WebhookRow({ label, url, description }: { label: string; url: string; description: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => { navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  return (
    <div style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)' }}>
      <div style={{ fontSize: '13px', fontWeight: 600, color: '#f1f5f9', marginBottom: '4px' }}>{label}</div>
      <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '10px' }}>{description}</div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <code style={{ flex: 1, fontSize: '12px', fontFamily: 'JetBrains Mono, monospace', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: '7px', padding: '8px 12px', color: '#818cf8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
          {url}
        </code>
        <button onClick={copy} className="btn-secondary" style={{ fontSize: '12px', flexShrink: 0 }}>
          {copied ? <><Check size={13} color="#10b981" /> Copiado</> : <><Copy size={13} /> Copiar</>}
        </button>
      </div>
    </div>
  );
}

// ─── Main Settings Page ───────────────────────────────────────────────────────
export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('api-keys');
  const [domains, setDomains] = useState<any[]>([]);

  useEffect(() => {
    if (activeTab === 'email') {
      getDomains().then(d => setDomains(d.domains || []));
    }
  }, [activeTab]);

  const API_KEYS = [
    { label: 'OpenAI API Key',          envKey: 'OPENAI_API_KEY',           description: 'Para GPT-4o-mini (scoring, personalización) y Whisper (transcripción de audio WA)', configured: false },
    { label: 'Anthropic API Key',       envKey: 'ANTHROPIC_API_KEY',        description: 'Fallback LLM — Claude Haiku cuando OpenAI no está disponible',                        configured: false },
    { label: 'Meta App Secret',         envKey: 'META_APP_SECRET',          description: 'Verificación HMAC de webhooks de Meta Lead Ads',                                       configured: false },
    { label: 'WhatsApp Access Token',   envKey: 'WHATSAPP_ACCESS_TOKEN',    description: 'Token de la WhatsApp Business Cloud API para enviar y recibir mensajes',               configured: false },
    { label: 'Apollo.io API Key',       envKey: 'APOLLO_API_KEY',           description: 'Enriquecimiento de leads — datos de empresa, cargo, tecnologías',                      configured: false },
    { label: 'Hunter.io API Key',       envKey: 'HUNTER_API_KEY',           description: 'Verificación y búsqueda de emails corporativos',                                        configured: false },
    { label: 'Resend API Key',          envKey: 'RESEND_API_KEY',           description: 'Proveedor de email principal para rotación de dominios',                                configured: false },
    { label: 'Mailgun API Key',         envKey: 'MAILGUN_API_KEY',          description: 'Fallback de Resend para rotación de emails',                                            configured: false },
    { label: 'Ngrok Auth Token',        envKey: 'NGROK_AUTHTOKEN',          description: 'Túnel seguro para exponer webhooks locales a internet',                                 configured: false },
    { label: 'Slack Webhook URL',       envKey: 'SLACK_WEBHOOK_URL',        description: 'Alertas cuando un bot es desactivado o un lead prioridad alta necesita atención',       configured: false },
  ];

  const BASE = typeof window !== 'undefined' ? 'http://localhost:3001' : 'http://localhost:3001';

  const WEBHOOKS = [
    { label: 'Meta Lead Forms Webhook',    url: `${BASE}/webhooks/meta`,      description: 'Configurar en Meta Developers → Webhooks → leads_field_values' },
    { label: 'WhatsApp Messages Webhook',  url: `${BASE}/webhooks/whatsapp`,  description: 'Configurar en Meta Developers → WhatsApp → Configuration → Webhook' },
    { label: 'Custom Lead Ingestion',      url: `${BASE}/webhooks/custom`,     description: 'Endpoint genérico para cualquier fuente externa (POST JSON)' },
    { label: 'n8n Lead Pipeline',          url: 'http://localhost:5678/webhook/nexuscrm/ingest', description: 'Workflow n8n para procesamiento completo end-to-end' },
  ];

  return (
    <div style={{ padding: '28px', maxWidth: '900px' }}>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '24px', fontWeight: 800, letterSpacing: '-0.03em' }}>Configuración</h1>
        <p style={{ color: '#64748b', fontSize: '13px', marginTop: '2px' }}>API keys, dominios de email, webhooks y más</p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '6px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <Tab label="API Keys"       icon={Key}      active={activeTab === 'api-keys'} onClick={() => setActiveTab('api-keys')} />
        <Tab label="Email Rotation" icon={Mail}     active={activeTab === 'email'}    onClick={() => setActiveTab('email')} />
        <Tab label="Webhooks"       icon={Globe}    active={activeTab === 'webhooks'} onClick={() => setActiveTab('webhooks')} />
        <Tab label="Equipo"         icon={Users}    active={activeTab === 'team'}     onClick={() => setActiveTab('team')} />
        <Tab label="Sistema"        icon={Settings} active={activeTab === 'system'}   onClick={() => setActiveTab('system')} />
      </div>

      {/* ── API Keys Tab ── */}
      {activeTab === 'api-keys' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="glass-card" style={{ padding: '16px 20px', background: 'rgba(245,158,11,0.06)', borderColor: 'rgba(245,158,11,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#f59e0b' }}>
              <AlertTriangle size={15} />
              <strong>Modo Demo activo.</strong> Agrega las API keys en el archivo <code style={{ fontFamily: 'JetBrains Mono, monospace', background: 'rgba(255,255,255,0.08)', padding: '0 4px', borderRadius: '3px' }}>.env</code> para activar integraciones reales.
            </div>
          </div>
          {API_KEYS.map(k => <ApiKeyRow key={k.envKey} {...k} />)}
        </div>
      )}

      {/* ── Email Rotation Tab ── */}
      {activeTab === 'email' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: 700, color: '#f1f5f9' }}>Dominios de Envío</h2>
              <p style={{ fontSize: '13px', color: '#64748b', marginTop: '3px' }}>El rotador elige automáticamente el dominio con mejor reputación y menor uso</p>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {domains.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#64748b', fontSize: '14px' }}>
                Sin dominios configurados. Agrega <code style={{ fontFamily: 'JetBrains Mono, monospace' }}>RESEND_API_KEY</code> o <code style={{ fontFamily: 'JetBrains Mono, monospace' }}>MAILGUN_API_KEY</code> en .env.
              </div>
            ) : (
              domains.map(d => <DomainRow key={d.id} domain={d} />)
            )}
          </div>
        </div>
      )}

      {/* ── Webhooks Tab ── */}
      {activeTab === 'webhooks' && (
        <div>
          <div style={{ marginBottom: '16px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: 700, color: '#f1f5f9' }}>URLs de Webhooks</h2>
            <p style={{ fontSize: '13px', color: '#64748b', marginTop: '3px' }}>Para exponer a internet: ejecutá <code style={{ fontFamily: 'JetBrains Mono, monospace', color: '#818cf8' }}>ngrok http 3001</code> y reemplazá localhost con tu URL de ngrok.</p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {WEBHOOKS.map(w => <WebhookRow key={w.label} {...w} />)}
          </div>
        </div>
      )}

      {/* ── Team Tab ── */}
      {activeTab === 'team' && (
        <div className="glass-card" style={{ padding: '20px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>Miembros del Equipo</h2>
          <table className="nexus-table">
            <thead><tr><th>Usuario</th><th>Rol</th><th>Último acceso</th><th>Estado</th></tr></thead>
            <tbody>
              {[{ name: 'Admin', role: 'Super Admin', last: 'Ahora', online: true }].map(u => (
                <tr key={u.name}>
                  <td><div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}><div className="avatar avatar-gradient-1" style={{ width: '30px', height: '30px', fontSize: '11px' }}>A</div><span style={{ color: '#f1f5f9', fontWeight: 500 }}>{u.name}</span></div></td>
                  <td><span style={{ fontSize: '12px', color: '#818cf8', background: 'rgba(129,140,248,0.1)', padding: '2px 8px', borderRadius: '4px' }}>{u.role}</span></td>
                  <td style={{ fontSize: '13px' }}>{u.last}</td>
                  <td><span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: '#10b981' }}><span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />Online</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── System Tab ── */}
      {activeTab === 'system' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {[
            { label: 'API Server', url: 'http://localhost:3001/health',   desc: 'Backend Express + Socket.io' },
            { label: 'n8n Automation', url: 'http://localhost:5678',      desc: 'Workflow engine (admin/nexus_secure_2026)' },
            { label: 'Frontend',   url: 'http://localhost:3000',          desc: 'Next.js 14 App Router' },
          ].map(({ label, url, desc }) => (
            <div key={label} style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#f1f5f9', marginBottom: '2px' }}>{label}</div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>{desc}</div>
              </div>
              <a href={url} target="_blank" rel="noopener" style={{ textDecoration: 'none' }}>
                <button className="btn-secondary" style={{ fontSize: '12px' }}>Abrir ↗</button>
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
