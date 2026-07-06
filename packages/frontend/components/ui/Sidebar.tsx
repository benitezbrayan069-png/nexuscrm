'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard, GitMerge, Users, BarChart3, Megaphone,
  Settings, Zap, Circle, MessageSquare, Plug, Calendar,
  Bell, HelpCircle, Heart,
} from 'lucide-react';
import { getHealthStatus } from '@/lib/api';

// Íconos de canales al fondo (estilo Kommo)
const CHANNEL_ITEMS = [
  { label: 'WhatsApp', color: '#25d366', emoji: '💬' },
  { label: 'Instagram', color: '#e1306c', emoji: '📸' },
  { label: 'Facebook', color: '#1877f2', emoji: '👥' },
];

const NAV_ITEMS = [
  { href: '/',             label: 'Inicio',         icon: LayoutDashboard },
  { href: '/inbox',        label: 'Comunicaciones',  icon: MessageSquare },
  { href: '/pipeline',     label: 'Pipeline',        icon: GitMerge },
  { href: '/leads',        label: 'Leads',           icon: Users },
  { href: '/analytics',    label: 'Analytics',       icon: BarChart3 },
  { href: '/campaigns',    label: 'Campañas',        icon: Megaphone },
  { href: '/integrations', label: 'Integraciones',   icon: Plug },
  { href: '/settings',     label: 'Ajustes',         icon: Settings },
];

interface SidebarProps {
  currentPath?: string;
}

export default function Sidebar({ currentPath = '/' }: SidebarProps) {
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);

  useEffect(() => {
    const check = async () => {
      const h = await getHealthStatus();
      setApiOnline(h.online);
    };
    check();
    const interval = setInterval(check, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <aside style={{
      width: '56px',
      minHeight: '100vh',
      background: 'rgba(8, 8, 18, 0.98)',
      borderRight: '1px solid rgba(99,102,241,0.12)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      padding: '0',
      position: 'sticky',
      top: 0,
      flexShrink: 0,
      backdropFilter: 'blur(20px)',
      zIndex: 50,
    }}>
      {/* Logo */}
      <div style={{
        width: '56px',
        height: '60px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderBottom: '1px solid rgba(99,102,241,0.1)',
        flexShrink: 0,
      }}>
        <div style={{
          width: '34px', height: '34px', borderRadius: '10px',
          background: 'linear-gradient(135deg, #6366f1, #06b6d4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 0 16px rgba(99,102,241,0.45)',
        }}>
          <Zap size={16} color="white" fill="white" />
        </div>
      </div>

      {/* Nav principal */}
      <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', paddingTop: '8px', width: '100%' }}>
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive = currentPath === href || (href !== '/' && currentPath.startsWith(href));
          return (
            <Link key={href} href={href} style={{ textDecoration: 'none', width: '100%' }} title={label}>
              <div style={{
                width: '100%',
                height: '42px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                cursor: 'pointer',
                color: isActive ? '#818cf8' : '#64748b',
                background: isActive ? 'rgba(99,102,241,0.12)' : 'transparent',
                transition: 'all 0.15s ease',
              }}
              className="sidebar-icon-item"
              data-active={isActive}
              >
                {isActive && (
                  <div style={{
                    position: 'absolute',
                    left: 0, top: '6px', bottom: '6px',
                    width: '3px',
                    background: 'linear-gradient(180deg, #6366f1, #06b6d4)',
                    borderRadius: '0 2px 2px 0',
                  }} />
                )}
                <Icon size={19} strokeWidth={isActive ? 2.2 : 1.8} />
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Separador + Canales */}
      <div style={{ width: '32px', height: '1px', background: 'rgba(99,102,241,0.15)', margin: '6px 0' }} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', paddingBottom: '4px' }}>
        {CHANNEL_ITEMS.map(({ label, color, emoji }) => (
          <div
            key={label}
            title={label}
            style={{
              width: '36px', height: '36px', borderRadius: '10px',
              background: `${color}18`,
              border: `1px solid ${color}30`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer',
              fontSize: '15px',
              transition: 'all 0.15s ease',
            }}
            className="channel-icon-btn"
          >
            {emoji}
          </div>
        ))}
      </div>

      {/* Notificaciones + Ayuda */}
      <div style={{ width: '100%', borderTop: '1px solid rgba(99,102,241,0.1)', padding: '8px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
        <SideBtn icon={Bell} label="Notificaciones" />
        <SideBtn icon={HelpCircle} label="Ayuda" />
        <SideBtn icon={Heart} label="Compartir feedback" />
      </div>

      {/* User avatar + API status */}
      <div style={{
        padding: '10px 0',
        borderTop: '1px solid rgba(99,102,241,0.1)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '6px',
      }}>
        <div
          className="avatar avatar-gradient-1"
          style={{ width: '34px', height: '34px', fontSize: '12px', flexShrink: 0, cursor: 'pointer' }}
          title="Admin · Super User"
        >
          B
        </div>
        <div title={apiOnline === null ? 'Verificando...' : apiOnline ? 'API Online' : 'API Offline'}>
          <Circle
            size={7}
            fill={apiOnline === null ? '#64748b' : apiOnline ? '#10b981' : '#ef4444'}
            color={apiOnline === null ? '#64748b' : apiOnline ? '#10b981' : '#ef4444'}
          />
        </div>
      </div>
    </aside>
  );
}

function SideBtn({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div
      title={label}
      style={{
        width: '100%', height: '38px',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#475569', cursor: 'pointer',
        transition: 'color 0.15s ease',
      }}
      className="sidebar-icon-item"
    >
      <Icon size={17} strokeWidth={1.8} />
    </div>
  );
}
