// ─── NexusCRM Mock Data – Demo mode (no backend required) ────────────────────

export type LeadGrade = 'A+' | 'A' | 'B' | 'C' | 'F';
export type LeadStatus = 'NEW' | 'ENRICHED' | 'CONTACTED' | 'BOOKED' | 'CLOSED';
export type LeadSource = 'Meta' | 'WhatsApp' | 'Email' | 'Web' | 'Manual';
export type InteractionChannel = 'whatsapp' | 'email' | 'phone' | 'note' | 'meta';

export interface Lead {
  id: string;
  name: string;
  company: string;
  role: string;
  email: string;
  phone: string;
  source: LeadSource;
  status: LeadStatus;
  grade: LeadGrade;
  score: number;
  scoreHistory: { date: string; score: number }[];
  createdAt: string;
  lastActivityAt: string;
  industry: string;
  employees: string;
  techStack: string[];
  website: string;
  linkedIn: string;
  enrichedBy: string | null;
  aiRationale: string;
  priority: 'high' | 'medium' | 'low';
  tags: string[];
  apolloData?: {
    title: string;
    seniority: string;
    department: string;
    revenue: string;
  };
}

export interface Interaction {
  id: string;
  leadId: string;
  channel: InteractionChannel;
  direction: 'in' | 'out';
  content: string;
  timestamp: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  agentName?: string;
}

export interface Campaign {
  id: string;
  name: string;
  channel: 'whatsapp' | 'email';
  status: 'draft' | 'running' | 'paused' | 'completed';
  sent: number;
  opened: number;
  replied: number;
  createdAt: string;
  scheduledAt?: string;
  template: string;
  targetGrades: LeadGrade[];
  targetSources: LeadSource[];
}

// ─── Mock Leads ──────────────────────────────────────────────────────────────
export const MOCK_LEADS: Lead[] = [
  {
    id: '1',
    name: 'Carlos Rodríguez',
    company: 'TechCorp SA',
    role: 'CTO',
    email: 'carlos@techcorp.com',
    phone: '+54 9 11 5555-0001',
    source: 'Meta',
    status: 'BOOKED',
    grade: 'A+',
    score: 94,
    scoreHistory: [
      { date: '2024-06-01', score: 60 },
      { date: '2024-06-08', score: 72 },
      { date: '2024-06-15', score: 81 },
      { date: '2024-06-22', score: 88 },
      { date: '2024-06-29', score: 94 },
    ],
    createdAt: '2024-06-01T10:00:00Z',
    lastActivityAt: '2024-06-29T14:30:00Z',
    industry: 'Technology',
    employees: '50–200',
    techStack: ['React', 'Node.js', 'AWS', 'PostgreSQL'],
    website: 'https://techcorp.com',
    linkedIn: 'https://linkedin.com/in/carlosrodriguez',
    enrichedBy: 'Apollo',
    aiRationale: 'Lead shows high engagement: opened 4/4 emails, replied within 2h on WhatsApp, visited pricing page 3 times. Company matches ICP perfectly (50–200 employees, tech-forward, SaaS buyer). Decision maker confirmed via LinkedIn.',
    priority: 'high',
    tags: ['ICP Match', 'Hot Lead', 'Demo Booked'],
    apolloData: { title: 'Chief Technology Officer', seniority: 'C-Level', department: 'Engineering', revenue: '$5M–$10M' },
  },
  {
    id: '2',
    name: 'María González',
    company: 'Digital Solutions SRL',
    role: 'CEO',
    email: 'maria@digitalsolutions.com',
    phone: '+54 9 11 5555-0002',
    source: 'Web',
    status: 'CONTACTED',
    grade: 'A',
    score: 87,
    scoreHistory: [
      { date: '2024-06-05', score: 55 },
      { date: '2024-06-12', score: 68 },
      { date: '2024-06-19', score: 80 },
      { date: '2024-06-26', score: 87 },
    ],
    createdAt: '2024-06-05T09:15:00Z',
    lastActivityAt: '2024-06-28T11:00:00Z',
    industry: 'Marketing',
    employees: '10–50',
    techStack: ['HubSpot', 'Zapier', 'Google Ads', 'Meta Business'],
    website: 'https://digitalsolutions.com',
    linkedIn: 'https://linkedin.com/in/mariagonzalez',
    enrichedBy: 'Hunter',
    aiRationale: 'CEO is actively evaluating CRM solutions (LinkedIn activity). Requested demo via contact form. Budget signals from job postings (hiring Sales Ops). High conversion probability.',
    priority: 'high',
    tags: ['CEO', 'Budget Confirmed', 'Evaluating'],
    apolloData: { title: 'Chief Executive Officer', seniority: 'C-Level', department: 'Leadership', revenue: '$1M–$5M' },
  },
  {
    id: '3',
    name: 'Juan Martínez',
    company: 'Innovate Labs',
    role: 'Head of Sales',
    email: 'juan@innovatelabs.io',
    phone: '+54 9 11 5555-0003',
    source: 'WhatsApp',
    status: 'ENRICHED',
    grade: 'B',
    score: 72,
    scoreHistory: [
      { date: '2024-06-10', score: 45 },
      { date: '2024-06-17', score: 58 },
      { date: '2024-06-24', score: 72 },
    ],
    createdAt: '2024-06-10T14:00:00Z',
    lastActivityAt: '2024-06-27T16:00:00Z',
    industry: 'SaaS',
    employees: '10–50',
    techStack: ['Salesforce', 'Slack', 'Hubspot'],
    website: 'https://innovatelabs.io',
    linkedIn: 'https://linkedin.com/in/juanmartinez',
    enrichedBy: 'Apollo',
    aiRationale: 'Mid-level lead with growing engagement. Multiple touchpoints but no demo request yet. Company is in growth phase, might need CRM upgrade within 3-6 months.',
    priority: 'medium',
    tags: ['Follow-up', 'Growth Stage'],
  },
  {
    id: '4',
    name: 'Ana Pérez',
    company: 'Cloud Systems SA',
    role: 'VP of Operations',
    email: 'ana@cloudsystems.com',
    phone: '+54 9 11 5555-0004',
    source: 'Meta',
    status: 'BOOKED',
    grade: 'A+',
    score: 96,
    scoreHistory: [
      { date: '2024-06-03', score: 70 },
      { date: '2024-06-10', score: 83 },
      { date: '2024-06-17', score: 91 },
      { date: '2024-06-24', score: 96 },
    ],
    createdAt: '2024-06-03T08:00:00Z',
    lastActivityAt: '2024-06-30T09:00:00Z',
    industry: 'Cloud Services',
    employees: '200–500',
    techStack: ['AWS', 'Azure', 'Kubernetes', 'Terraform'],
    website: 'https://cloudsystems.com',
    linkedIn: 'https://linkedin.com/in/anaperez',
    enrichedBy: 'Apollo',
    aiRationale: 'Highest scoring lead this month. Enterprise ICP, VP-level decision influence, active contract renewal cycle detected. Very high urgency signal.',
    priority: 'high',
    tags: ['Enterprise', 'Renewal Cycle', 'Hot'],
    apolloData: { title: 'VP Operations', seniority: 'VP', department: 'Operations', revenue: '$10M+' },
  },
  {
    id: '5',
    name: 'Luis García',
    company: 'Data Corp SRL',
    role: 'Sales Manager',
    email: 'luis@datacorp.com',
    phone: '+54 9 11 5555-0005',
    source: 'Email',
    status: 'NEW',
    grade: 'C',
    score: 54,
    scoreHistory: [
      { date: '2024-06-20', score: 40 },
      { date: '2024-06-27', score: 54 },
    ],
    createdAt: '2024-06-20T11:00:00Z',
    lastActivityAt: '2024-06-27T10:00:00Z',
    industry: 'Data Analytics',
    employees: '5–10',
    techStack: ['Excel', 'Google Sheets'],
    website: 'https://datacorp.com',
    linkedIn: '',
    enrichedBy: null,
    aiRationale: 'Low engagement score. Small company, limited budget signals. Cold inbound. Requires nurturing before demo.',
    priority: 'low',
    tags: ['Cold Lead', 'Nurture'],
  },
  {
    id: '6',
    name: 'Sofía López',
    company: 'GrowthHQ',
    role: 'CMO',
    email: 'sofia@growthhq.com',
    phone: '+54 9 11 5555-0006',
    source: 'Web',
    status: 'ENRICHED',
    grade: 'A',
    score: 85,
    scoreHistory: [
      { date: '2024-06-08', score: 55 },
      { date: '2024-06-15', score: 70 },
      { date: '2024-06-22', score: 85 },
    ],
    createdAt: '2024-06-08T13:00:00Z',
    lastActivityAt: '2024-06-29T12:00:00Z',
    industry: 'Marketing Agency',
    employees: '50–200',
    techStack: ['HubSpot', 'ActiveCampaign', 'Stripe'],
    website: 'https://growthhq.com',
    linkedIn: 'https://linkedin.com/in/sofialopez',
    enrichedBy: 'Hunter',
    aiRationale: 'CMO with budget authority. Organic inbound from blog content. High intent signals, pricing page visits x5.',
    priority: 'high',
    tags: ['CMO', 'Organic', 'High Intent'],
  },
  {
    id: '7',
    name: 'Roberto Silva',
    company: 'Retail Plus SA',
    role: 'IT Director',
    email: 'roberto@retailplus.com',
    phone: '+54 9 11 5555-0007',
    source: 'Manual',
    status: 'CONTACTED',
    grade: 'B',
    score: 68,
    scoreHistory: [
      { date: '2024-06-12', score: 50 },
      { date: '2024-06-19', score: 63 },
      { date: '2024-06-26', score: 68 },
    ],
    createdAt: '2024-06-12T15:00:00Z',
    lastActivityAt: '2024-06-26T17:00:00Z',
    industry: 'Retail',
    employees: '200–500',
    techStack: ['SAP', 'Oracle', 'Legacy Systems'],
    website: 'https://retailplus.com',
    linkedIn: 'https://linkedin.com/in/robertosilva',
    enrichedBy: 'Apollo',
    aiRationale: 'IT Director in legacy environment, digitization project budgeted for Q3. Long sales cycle expected but high deal value potential.',
    priority: 'medium',
    tags: ['Legacy Migration', 'Q3 Budget'],
  },
  {
    id: '8',
    name: 'Valentina Ruiz',
    company: 'FinTech Hub',
    role: 'CEO',
    email: 'valentina@fintechhub.com',
    phone: '+54 9 11 5555-0008',
    source: 'Meta',
    status: 'CLOSED',
    grade: 'A+',
    score: 99,
    scoreHistory: [
      { date: '2024-05-15', score: 65 },
      { date: '2024-05-22', score: 80 },
      { date: '2024-05-29', score: 92 },
      { date: '2024-06-05', score: 99 },
    ],
    createdAt: '2024-05-15T09:00:00Z',
    lastActivityAt: '2024-06-20T10:00:00Z',
    industry: 'FinTech',
    employees: '50–200',
    techStack: ['Stripe', 'AWS', 'React', 'Python'],
    website: 'https://fintechhub.com',
    linkedIn: 'https://linkedin.com/in/valentinaruiz',
    enrichedBy: 'Apollo',
    aiRationale: 'CLOSED WON. Contract signed June 20. Enterprise plan, $2,400/yr ARR.',
    priority: 'high',
    tags: ['CLOSED WON', 'Enterprise', 'Champion'],
    apolloData: { title: 'CEO & Co-founder', seniority: 'C-Level', department: 'Leadership', revenue: '$5M–$10M' },
  },
  {
    id: '9',
    name: 'Diego Morales',
    company: 'EduTech Latam',
    role: 'Product Manager',
    email: 'diego@edutechlatam.com',
    phone: '+54 9 11 5555-0009',
    source: 'WhatsApp',
    status: 'NEW',
    grade: 'B',
    score: 65,
    scoreHistory: [
      { date: '2024-06-25', score: 50 },
      { date: '2024-06-30', score: 65 },
    ],
    createdAt: '2024-06-25T12:00:00Z',
    lastActivityAt: '2024-06-30T08:00:00Z',
    industry: 'EdTech',
    employees: '10–50',
    techStack: ['Moodle', 'Zoom', 'Notion'],
    website: 'https://edutechlatam.com',
    linkedIn: 'https://linkedin.com/in/diegomorales',
    enrichedBy: null,
    aiRationale: 'Recent inbound via WA ad. PM, not decision maker. Need to identify budget owner.',
    priority: 'medium',
    tags: ['WA Inbound', 'Needs Qualification'],
  },
  {
    id: '10',
    name: 'Camila Fernández',
    company: 'PropTech ARG',
    role: 'COO',
    email: 'camila@proptecharg.com',
    phone: '+54 9 11 5555-0010',
    source: 'Web',
    status: 'ENRICHED',
    grade: 'A',
    score: 82,
    scoreHistory: [
      { date: '2024-06-14', score: 55 },
      { date: '2024-06-21', score: 72 },
      { date: '2024-06-28', score: 82 },
    ],
    createdAt: '2024-06-14T10:00:00Z',
    lastActivityAt: '2024-06-28T14:00:00Z',
    industry: 'PropTech',
    employees: '50–200',
    techStack: ['Salesforce', 'DocuSign', 'Twilio'],
    website: 'https://proptecharg.com',
    linkedIn: 'https://linkedin.com/in/camilafernandez',
    enrichedBy: 'Apollo',
    aiRationale: 'COO in fast-growing PropTech. CRM migration planned for Q4. High strategic fit.',
    priority: 'high',
    tags: ['COO', 'Q4 Migration', 'PropTech'],
  },
];

// ─── Mock Interactions ────────────────────────────────────────────────────────
export const MOCK_INTERACTIONS: Interaction[] = [
  {
    id: 'int-1',
    leadId: '1',
    channel: 'meta',
    direction: 'in',
    content: 'Lead ingresó por anuncio Meta "CRM para pymes" – completó formulario de captura.',
    timestamp: '2024-06-01T10:00:00Z',
    sentiment: 'neutral',
  },
  {
    id: 'int-2',
    leadId: '1',
    channel: 'email',
    direction: 'out',
    content: 'Email de bienvenida enviado con intro a NexusCRM y caso de éxito relevante.',
    timestamp: '2024-06-01T10:05:00Z',
    sentiment: 'neutral',
    agentName: 'Sistema',
  },
  {
    id: 'int-3',
    leadId: '1',
    channel: 'email',
    direction: 'in',
    content: '¡Hola! Me interesa saber más sobre las integraciones con Slack y GitHub. ¿Tienen API?',
    timestamp: '2024-06-02T09:30:00Z',
    sentiment: 'positive',
  },
  {
    id: 'int-4',
    leadId: '1',
    channel: 'whatsapp',
    direction: 'out',
    content: 'Hola Carlos! Sí, tenemos API REST completa + webhooks. Te mando doc técnica ahora.',
    timestamp: '2024-06-02T10:00:00Z',
    sentiment: 'positive',
    agentName: 'Admin',
  },
  {
    id: 'int-5',
    leadId: '1',
    channel: 'whatsapp',
    direction: 'in',
    content: 'Perfecto. ¿Cuándo podemos hacer una demo técnica? Tengo el equipo disponible esta semana.',
    timestamp: '2024-06-02T10:15:00Z',
    sentiment: 'positive',
  },
  {
    id: 'int-6',
    leadId: '1',
    channel: 'phone',
    direction: 'out',
    content: 'Demo call 45 min – mostrado pipeline, API docs, y pricing Enterprise. Muy interesado.',
    timestamp: '2024-06-10T15:00:00Z',
    sentiment: 'positive',
    agentName: 'Admin',
  },
  {
    id: 'int-7',
    leadId: '1',
    channel: 'email',
    direction: 'out',
    content: 'Propuesta comercial enviada: Plan Enterprise $1,800/año. Trial 14 días incluido.',
    timestamp: '2024-06-15T11:00:00Z',
    sentiment: 'neutral',
    agentName: 'Admin',
  },
  {
    id: 'int-8',
    leadId: '1',
    channel: 'note',
    direction: 'in',
    content: 'Nota interna: Revisando contrato con su abogado. ETA firma: 1-2 semanas.',
    timestamp: '2024-06-20T09:00:00Z',
    sentiment: 'neutral',
    agentName: 'Admin',
  },
  {
    id: 'int-9',
    leadId: '2',
    channel: 'meta',
    direction: 'in',
    content: 'Ingresó por campaña "CRM gratis 14 días" en Meta. Formulario completo.',
    timestamp: '2024-06-05T09:15:00Z',
    sentiment: 'neutral',
  },
  {
    id: 'int-10',
    leadId: '2',
    channel: 'email',
    direction: 'out',
    content: 'Secuencia de nurturing iniciada. Email 1: "Cómo cerrar más leads con IA".',
    timestamp: '2024-06-05T09:20:00Z',
    sentiment: 'neutral',
    agentName: 'Sistema',
  },
];

// ─── Mock Campaigns ───────────────────────────────────────────────────────────
export const MOCK_CAMPAIGNS: Campaign[] = [
  {
    id: 'camp-1',
    name: 'Re-engage Q2 Leads',
    channel: 'whatsapp',
    status: 'completed',
    sent: 142,
    opened: 118,
    replied: 34,
    createdAt: '2024-06-01T00:00:00Z',
    template: 'Hola {nombre}, ¿cómo va el proyecto en {empresa}? Tenemos una novedad que te va a interesar...',
    targetGrades: ['A+', 'A', 'B'],
    targetSources: ['Meta', 'Web'],
  },
  {
    id: 'camp-2',
    name: 'Cold Email Outreach – Tech Stack',
    channel: 'email',
    status: 'running',
    sent: 89,
    opened: 61,
    replied: 12,
    createdAt: '2024-06-15T00:00:00Z',
    scheduledAt: '2024-06-16T09:00:00Z',
    template: 'Hola {nombre}, vi que en {empresa} usan {techStack}. Somos perfectamente compatibles...',
    targetGrades: ['A+', 'A'],
    targetSources: ['Meta', 'Web', 'WhatsApp'],
  },
  {
    id: 'camp-3',
    name: 'Demo Follow-up WA',
    channel: 'whatsapp',
    status: 'paused',
    sent: 28,
    opened: 28,
    replied: 19,
    createdAt: '2024-06-20T00:00:00Z',
    template: 'Hola {nombre}! ¿Pudiste revisar la propuesta que te enviamos? Estamos disponibles para resolver cualquier duda 🚀',
    targetGrades: ['A+', 'A'],
    targetSources: ['Meta', 'Web', 'WhatsApp', 'Email'],
  },
  {
    id: 'camp-4',
    name: 'Julio – Nuevos Leads Meta',
    channel: 'email',
    status: 'draft',
    sent: 0,
    opened: 0,
    replied: 0,
    createdAt: '2024-06-30T00:00:00Z',
    template: 'Hola {nombre}, gracias por tu interés en NexusCRM. En {empresa} podrían...',
    targetGrades: ['A+', 'A', 'B'],
    targetSources: ['Meta'],
  },
];

// ─── Mock Dashboard Analytics ─────────────────────────────────────────────────
export const MOCK_DASHBOARD = {
  kpis: {
    totalLeads: 847,
    leadsToday: 23,
    conversionRate: 18.4,
    avgScore: 71.2,
    totalLeadsDelta: 12.3,
    leadsTodayDelta: 4,
    conversionRateDelta: 2.1,
    avgScoreDelta: 3.8,
  },
  leadsLast30Days: [
    { date: '2024-06-01', Meta: 12, Web: 5, WhatsApp: 8, Manual: 2 },
    { date: '2024-06-02', Meta: 18, Web: 7, WhatsApp: 6, Manual: 1 },
    { date: '2024-06-03', Meta: 9, Web: 4, WhatsApp: 11, Manual: 3 },
    { date: '2024-06-04', Meta: 22, Web: 9, WhatsApp: 7, Manual: 0 },
    { date: '2024-06-05', Meta: 15, Web: 12, WhatsApp: 9, Manual: 2 },
    { date: '2024-06-06', Meta: 8, Web: 3, WhatsApp: 5, Manual: 1 },
    { date: '2024-06-07', Meta: 11, Web: 6, WhatsApp: 8, Manual: 0 },
    { date: '2024-06-08', Meta: 25, Web: 11, WhatsApp: 14, Manual: 3 },
    { date: '2024-06-09', Meta: 19, Web: 8, WhatsApp: 10, Manual: 2 },
    { date: '2024-06-10', Meta: 31, Web: 15, WhatsApp: 12, Manual: 1 },
    { date: '2024-06-11', Meta: 20, Web: 9, WhatsApp: 8, Manual: 4 },
    { date: '2024-06-12', Meta: 17, Web: 7, WhatsApp: 9, Manual: 2 },
    { date: '2024-06-13', Meta: 14, Web: 6, WhatsApp: 7, Manual: 1 },
    { date: '2024-06-14', Meta: 28, Web: 13, WhatsApp: 15, Manual: 0 },
    { date: '2024-06-15', Meta: 35, Web: 18, WhatsApp: 11, Manual: 3 },
    { date: '2024-06-16', Meta: 21, Web: 10, WhatsApp: 13, Manual: 2 },
    { date: '2024-06-17', Meta: 16, Web: 8, WhatsApp: 10, Manual: 1 },
    { date: '2024-06-18', Meta: 24, Web: 11, WhatsApp: 9, Manual: 2 },
    { date: '2024-06-19', Meta: 29, Web: 14, WhatsApp: 16, Manual: 1 },
    { date: '2024-06-20', Meta: 33, Web: 16, WhatsApp: 12, Manual: 3 },
    { date: '2024-06-21', Meta: 18, Web: 7, WhatsApp: 8, Manual: 2 },
    { date: '2024-06-22', Meta: 22, Web: 10, WhatsApp: 11, Manual: 1 },
    { date: '2024-06-23', Meta: 27, Web: 12, WhatsApp: 14, Manual: 4 },
    { date: '2024-06-24', Meta: 40, Web: 20, WhatsApp: 18, Manual: 2 },
    { date: '2024-06-25', Meta: 38, Web: 17, WhatsApp: 15, Manual: 3 },
    { date: '2024-06-26', Meta: 25, Web: 11, WhatsApp: 10, Manual: 1 },
    { date: '2024-06-27', Meta: 30, Web: 14, WhatsApp: 13, Manual: 2 },
    { date: '2024-06-28', Meta: 45, Web: 22, WhatsApp: 20, Manual: 5 },
    { date: '2024-06-29', Meta: 28, Web: 13, WhatsApp: 11, Manual: 2 },
    { date: '2024-06-30', Meta: 23, Web: 10, WhatsApp: 9, Manual: 1 },
  ],
  pipelineOverview: [
    { stage: 'NEW', count: 284, color: '#6366f1' },
    { stage: 'ENRICHED', count: 198, color: '#06b6d4' },
    { stage: 'CONTACTED', count: 156, color: '#f59e0b' },
    { stage: 'BOOKED', count: 89, color: '#10b981' },
    { stage: 'CLOSED', count: 120, color: '#8b5cf6' },
  ],
  recentActivity: [
    { id: 'a1', leadName: 'Carlos Rodríguez', company: 'TechCorp SA', channel: 'whatsapp', action: 'Respondió al mensaje de seguimiento', timestamp: '2024-06-30T14:30:00Z' },
    { id: 'a2', leadName: 'Ana Pérez', company: 'Cloud Systems SA', channel: 'email', action: 'Abrió propuesta comercial (x3)', timestamp: '2024-06-30T13:00:00Z' },
    { id: 'a3', leadName: 'Sofía López', company: 'GrowthHQ', channel: 'meta', action: 'Nuevo lead ingresó por campaña Meta', timestamp: '2024-06-30T12:15:00Z' },
    { id: 'a4', leadName: 'Diego Morales', company: 'EduTech Latam', channel: 'whatsapp', action: 'Escribió por primera vez vía WhatsApp', timestamp: '2024-06-30T11:00:00Z' },
    { id: 'a5', leadName: 'María González', company: 'Digital Solutions SRL', channel: 'email', action: 'Solicitó demo técnica para el jueves', timestamp: '2024-06-30T10:30:00Z' },
    { id: 'a6', leadName: 'Valentina Ruiz', company: 'FinTech Hub', channel: 'note', action: 'Nota: Contrato firmado – CLOSED WON 🎉', timestamp: '2024-06-30T09:45:00Z' },
    { id: 'a7', leadName: 'Luis García', company: 'Data Corp SRL', channel: 'email', action: 'Email de nurturing enviado automáticamente', timestamp: '2024-06-30T09:00:00Z' },
    { id: 'a8', leadName: 'Roberto Silva', company: 'Retail Plus SA', channel: 'phone', action: 'Llamada de calificación completada (20min)', timestamp: '2024-06-29T17:00:00Z' },
    { id: 'a9', leadName: 'Juan Martínez', company: 'Innovate Labs', channel: 'whatsapp', action: 'Leyó mensaje pero no respondió', timestamp: '2024-06-29T16:00:00Z' },
    { id: 'a10', leadName: 'Camila Fernández', company: 'PropTech ARG', channel: 'email', action: 'Completó formulario de enriquecimiento', timestamp: '2024-06-29T15:30:00Z' },
  ],
};

// ─── Mock Analytics ───────────────────────────────────────────────────────────
export const MOCK_ANALYTICS = {
  funnel: [
    { stage: 'Leads Captados', count: 847, pct: 100, bottleneck: false },
    { stage: 'Enriquecidos', count: 612, pct: 72.3, bottleneck: false },
    { stage: 'Contactados', count: 398, pct: 47.0, bottleneck: true },
    { stage: 'Demo/Reunión', count: 234, pct: 27.6, bottleneck: false },
    { stage: 'Propuesta', count: 156, pct: 18.4, bottleneck: false },
    { stage: 'Cerrado', count: 120, pct: 14.2, bottleneck: false },
  ],
  channelPerformance: [
    { channel: 'Meta', leads: 412, conversion: 21.3, avgScore: 74, replyRate: 38.5 },
    { channel: 'Web', leads: 198, conversion: 19.7, avgScore: 79, replyRate: 42.1 },
    { channel: 'WhatsApp', leads: 176, conversion: 15.9, avgScore: 68, replyRate: 55.7 },
    { channel: 'Email', leads: 42, conversion: 11.4, avgScore: 63, replyRate: 28.9 },
    { channel: 'Manual', leads: 19, conversion: 36.8, avgScore: 82, replyRate: 63.2 },
  ],
  // 7 days x 24h heatmap – value = lead count per hour
  heatmap: Array.from({ length: 7 }, (_, day) =>
    Array.from({ length: 24 }, (_, hour) => {
      const weekday = day < 5;
      const businessHour = hour >= 9 && hour <= 18;
      const peakHour = hour >= 10 && hour <= 12;
      const base = weekday ? (businessHour ? (peakHour ? 12 : 6) : 1) : (businessHour ? 3 : 0);
      return Math.max(0, base + Math.floor(Math.random() * 4) - 1);
    })
  ),
};

// ─── Mock Settings ────────────────────────────────────────────────────────────
export const MOCK_SETTINGS = {
  apiKeys: [
    { name: 'Meta Business API', key: 'EAAxxxxxxxxxxxxx...', configured: true },
    { name: 'OpenAI API', key: 'sk-proj-xxxx...', configured: true },
    { name: 'Apollo.io', key: '', configured: false },
    { name: 'Hunter.io', key: '', configured: false },
    { name: 'Twilio / WhatsApp', key: 'ACxxxxxxxx...', configured: true },
    { name: 'SendGrid', key: 'SG.xxxxxxx...', configured: true },
  ],
  emailDomains: [
    { domain: 'nexuscrm.io', reputation: 98, dailySent: 240, dailyLimit: 300, active: true },
    { domain: 'mail.nexuscrm.io', reputation: 94, dailySent: 180, dailyLimit: 300, active: true },
    { domain: 'outreach.nexuscrm.io', reputation: 87, dailySent: 95, dailyLimit: 200, active: true },
    { domain: 'warm1.nexuscrm.io', reputation: 72, dailySent: 30, dailyLimit: 100, active: false },
  ],
  webhooks: {
    meta: 'https://api.nexuscrm.io/webhooks/meta/lead-gen?token=wh_meta_xxxxx',
    whatsapp: 'https://api.nexuscrm.io/webhooks/whatsapp?token=wh_wa_xxxxx',
    typeform: 'https://api.nexuscrm.io/webhooks/typeform?token=wh_tf_xxxxx',
  },
  team: [
    { id: 'u1', name: 'Admin User', email: 'admin@nexuscrm.io', role: 'Super Admin', lastLogin: '2024-06-30T14:00:00Z', active: true },
    { id: 'u2', name: 'Sales Rep 1', email: 'rep1@nexuscrm.io', role: 'Sales Rep', lastLogin: '2024-06-30T09:30:00Z', active: true },
    { id: 'u3', name: 'Sales Rep 2', email: 'rep2@nexuscrm.io', role: 'Sales Rep', lastLogin: '2024-06-29T16:00:00Z', active: true },
    { id: 'u4', name: 'Data Analyst', email: 'analyst@nexuscrm.io', role: 'Analyst', lastLogin: '2024-06-28T11:00:00Z', active: false },
  ],
};
