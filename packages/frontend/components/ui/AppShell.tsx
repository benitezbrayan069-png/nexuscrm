'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from './Sidebar';
import CommandPalette from './CommandPalette';

// Rutas donde el main no debe scrollear (fullscreen panels)
const FULLSCREEN_ROUTES = ['/inbox'];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [cmdOpen, setCmdOpen] = useState(false);
  const isFullscreen = FULLSCREEN_ROUTES.some(r => pathname.startsWith(r));

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCmdOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <>
      <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
        <Sidebar currentPath={pathname} />
        <main
          style={{
            flex: 1,
            minWidth: 0,
            overflowX: 'hidden',
            overflowY: isFullscreen ? 'hidden' : 'auto',
            height: '100vh',
          }}
        >
          {children}
        </main>
      </div>
      <CommandPalette isOpen={cmdOpen} onClose={() => setCmdOpen(false)} />
    </>
  );
}
