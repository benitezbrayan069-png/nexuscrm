/**
 * NexusCRM — API Client
 * Fetch wrapper with automatic fallback to mock data when API is unavailable.
 */

import { mockDashboardData, mockLeads, mockAnalyticsFunnel, mockTimeline } from './mock-data';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

// ─── Generic fetch with timeout + fallback ────────────────────────────────────
async function apiFetch<T>(path: string, options?: RequestInit, timeoutMs = 4000): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers || {}),
      },
    });
    clearTimeout(timeoutId);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  } catch {
    clearTimeout(timeoutId);
    throw new Error(`API unreachable: ${path}`);
  }
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
export async function getDashboardData() {
  try {
    return await apiFetch<any>('/api/analytics/dashboard');
  } catch {
    return mockDashboardData;
  }
}

// ─── Leads ────────────────────────────────────────────────────────────────────
export async function getLeads(params?: {
  status?: string; source?: string; grade?: string;
  search?: string; page?: number; limit?: number; sort?: string;
}) {
  try {
    const qs = new URLSearchParams(params as any).toString();
    return await apiFetch<any>(`/api/leads?${qs}`);
  } catch {
    const { leads } = mockDashboardData as any;
    return { leads: leads || mockLeads, total: mockLeads.length, page: 1, totalPages: 1 };
  }
}

export async function getLead(id: string) {
  try {
    return await apiFetch<any>(`/api/leads/${id}`);
  } catch {
    return mockLeads.find((l: any) => l.id === id) || mockLeads[0];
  }
}

export async function createLead(data: Record<string, any>) {
  return apiFetch<any>('/api/leads', { method: 'POST', body: JSON.stringify(data) });
}

export async function updateLeadStatus(id: string, status: string) {
  try {
    return await apiFetch<any>(`/api/leads/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  } catch {
    return { id, status };
  }
}

export async function updateLead(id: string, data: Record<string, any>) {
  try {
    return await apiFetch<any>(`/api/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  } catch {
    return { id, ...data };
  }
}

// ─── Analytics ────────────────────────────────────────────────────────────────
export async function getAnalyticsFunnel() {
  try {
    return await apiFetch<any>('/api/analytics/funnel');
  } catch {
    return mockAnalyticsFunnel;
  }
}

export async function getTimeline() {
  try {
    return await apiFetch<any>('/api/analytics/timeline');
  } catch {
    return mockTimeline;
  }
}

export async function getChannelPerformance() {
  try {
    return await apiFetch<any>('/api/analytics/channels');
  } catch {
    return [
      { channel: 'WhatsApp', sent: 342, opened: 298, replied: 187, conversion_rate: 54.7 },
      { channel: 'Email',    sent: 891, opened: 534, replied: 203, conversion_rate: 22.8 },
      { channel: 'Meta Ads', sent: 214, opened: 214, replied: 89,  conversion_rate: 41.6 },
      { channel: 'Web',      sent: 156, opened: 156, replied: 34,  conversion_rate: 21.8 },
    ];
  }
}

// ─── Campaigns ────────────────────────────────────────────────────────────────
export async function getCampaigns() {
  try {
    return await apiFetch<any>('/api/campaigns');
  } catch {
    return {
      campaigns: [
        { id: '1', name: 'Q3 SaaS Outreach', status: 'active', channel: 'email', stats: { sent: 450, opened: 312, replied: 87, booked: 23 }, created_at: '2026-06-15' },
        { id: '2', name: 'WhatsApp Re-engagement', status: 'active', channel: 'whatsapp', stats: { sent: 280, opened: 261, replied: 142, booked: 38 }, created_at: '2026-06-20' },
        { id: '3', name: 'Enterprise Cold Seq', status: 'paused', channel: 'email', stats: { sent: 120, opened: 67, replied: 21, booked: 5 }, created_at: '2026-06-28' },
      ],
    };
  }
}

export async function createCampaign(data: Record<string, any>) {
  try {
    return await apiFetch<any>('/api/campaigns', { method: 'POST', body: JSON.stringify(data) });
  } catch {
    return { id: Date.now().toString(), ...data, status: 'draft' };
  }
}

// ─── Infrastructure / Settings ────────────────────────────────────────────────
export async function getDomains() {
  try {
    return await apiFetch<any>('/api/infrastructure/domains');
  } catch {
    return {
      domains: [
        { id: '1', key_name: 'primary-resend', provider: 'Resend', reputation_score: 98, daily_send_count: 87, daily_send_limit: 500, is_active: true },
        { id: '2', key_name: 'secondary-mailgun', provider: 'Mailgun', reputation_score: 94, daily_send_count: 34, daily_send_limit: 500, is_active: true },
        { id: '3', key_name: 'warmup-domain-1', provider: 'Resend', reputation_score: 72, daily_send_count: 12, daily_send_limit: 100, is_active: true },
      ],
    };
  }
}

// ─── Health ────────────────────────────────────────────────────────────────────
export async function getHealthStatus() {
  try {
    const data = await apiFetch<any>('/health', undefined, 2000);
    return { online: true, ...data };
  } catch {
    return { online: false, db: false, queue: false };
  }
}
