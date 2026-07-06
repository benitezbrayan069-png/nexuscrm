# ⚡ NexusCRM — Hyper-Powered Local CRM

> AI-powered, local-first CRM para generación masiva de leads y automatización omnicanal.  
> PostgreSQL · BullMQ · GPT-4o-mini · WhatsApp Business Cloud · Meta Lead Ads · Next.js 14

---

## 🚀 Quick Start (3 pasos)

### Paso 1 — Instalar prerequisitos
Ejecutar como **Administrador**:
```powershell
powershell -ExecutionPolicy Bypass -File bootstrap.ps1
```
Esto instala: Node.js LTS, PostgreSQL 16, Memurai (Redis), Git, Ngrok, n8n.

### Paso 2 — Configurar variables de entorno
```powershell
Copy-Item .env.example .env
notepad .env  # Edita con tus API keys (MOCK_MODE=true funciona sin keys)
```

### Paso 3 — Lanzar el sistema
```powershell
# Opción A: Stack completo con Docker (si tenés Docker)
docker-compose up -d

# Opción B: Local sin Docker (después de bootstrap.ps1)
npm run migrate    # Crear tablas en PostgreSQL
npm run seed       # Cargar 50 leads de demo
npm run dev        # Iniciar todo (API + Frontend + n8n)
```

**URLs:**
| Servicio | URL |
|----------|-----|
| 🖥️ Frontend | http://localhost:3000 |
| 🔌 API | http://localhost:3001 |
| ⚡ n8n | http://localhost:5678 (admin / nexus_secure_2026) |

---

## 📦 Arquitectura del Monorepo

```
nexuscrm/
├── packages/
│   ├── database/          # Schema PostgreSQL + migraciones + seed
│   │   ├── schema.sql     # 7 tablas, particionamiento, índices optimizados
│   │   ├── migrate.js     # Runner de migraciones con rollback
│   │   └── seed.js        # 50 leads de demo realistas
│   │
│   ├── api/               # Backend Express (puerto 3001)
│   │   ├── server.js      # Express + Socket.io + rate limiting
│   │   ├── routes/        # leads, analytics, webhooks, campaigns
│   │   └── middleware/    # auth JWT, queues BullMQ, realtime Socket.io
│   │
│   ├── ai-engine/         # Motor de IA
│   │   ├── enrichment.js  # Módulo A: Apollo.io → Hunter.io waterfall
│   │   ├── scoring.js     # Módulo B: GPT-4o-mini → Claude Haiku fallback
│   │   └── personalization.js  # Módulo C: Copy hiperpersonalizado
│   │
│   ├── comms/             # Comunicaciones
│   │   ├── whatsapp-bot.js    # Bot WhatsApp + Whisper + intent router
│   │   └── email-rotator.js   # Rotación de dominios Resend/Mailgun
│   │
│   └── frontend/          # UI Next.js 14 (puerto 3000)
│       ├── app/           # App Router: dashboard, pipeline, leads, analytics
│       ├── components/ui/ # Sidebar, CommandPalette, AppShell
│       └── lib/           # API client, mock-data
│
├── infra/
│   └── n8n/workflows/     # Lead ingestion, daily followup, email warmup
│
├── bootstrap.ps1          # Instalador automático (Windows)
├── docker-compose.yml     # Stack completo en Docker
└── .env.example           # Variables de entorno documentadas
```

---

## 🧠 Módulos de IA

### Módulo A — Waterfall Enrichment
1. Recibe email/dominio del lead
2. Consulta **Apollo.io** (datos empresa, cargo, tech stack)
3. Fallback a **Hunter.io** (verificación de email)
4. Guarda en tabla `enrichment` con `confidence_score`
5. Dispara scoring automático

### Módulo B — Predictive Lead Scoring
- Modelo: **GPT-4o-mini** (fallback: Claude Haiku)
- Input: perfil completo del lead + datos de enrichment
- Output: score 0-100, grado A+/A/B/C/F, rationale, señales de compra
- Actualiza `leads.priority_score` y `leads.score_grade`

### Módulo C — Hyper-Personalization Engine
- Genera copy de ventas JSON estructurado adaptado al perfil
- Tono dinámico: A+ = urgente/exclusivo, A = entusiasta, B = consultivo
- Output: subject, opening_hook, value_prop, CTA, versión WhatsApp

---

## 📡 Webhooks (APIs Oficiales)

### Meta Lead Forms
```
GET/POST http://localhost:3001/webhooks/meta
```
- Verificación con `hub.verify_token`
- Firma HMAC-SHA256 con `META_APP_SECRET`

### WhatsApp Business Cloud
```
GET/POST http://localhost:3001/webhooks/whatsapp
```
- Soporta: texto, audio (Whisper), imagen, documentos
- Intent router: booking → Cal.com, frustración → human takeover + Slack alert

### Exposición pública (para Meta/WA)
```powershell
ngrok http 3001
# Usar la URL HTTPS en Meta Developers → Webhooks
```

---

## 🔄 n8n Workflows

| Workflow | Descripción |
|----------|-------------|
| `lead-ingestion.json` | Webhook → Normalize → Create Lead → Enrich → Score → Personalize → Send WA |
| `daily-followup.json` | Cron 9AM L-V → Leads dormidos → Personalizar → WA/Email → Slack report |
| `email-warmup.json` | Cron cada 30min → Enviar emails de calentamiento → actualizar reputación |

**Importar en n8n:**
1. Ir a http://localhost:5678
2. Workflows → Import from File
3. Seleccionar archivos en `infra/n8n/workflows/`

---

## 🖥️ Frontend — Design System

**Tema**: Cyberpunk-Corporate Dark

| Token | Valor |
|-------|-------|
| Background | `#0a0a0f` |
| Primary | `#6366f1 → #818cf8` |
| Accent | `#06b6d4` |
| Success | `#10b981` |
| Warning | `#f59e0b` |
| Danger | `#ef4444` |
| Font | Inter + JetBrains Mono |

**Páginas:**
- `/` — Dashboard con KPIs, charts, top leads, actividad
- `/pipeline` — Kanban drag-and-drop (5 columnas)
- `/leads` — Listado con filtros y paginación
- `/leads/:id` — Perfil completo + Omnichannel Stream + Score AI
- `/analytics` — Funnel, heatmap, performance por canal
- `/campaigns` — Gestión de campañas con template editor
- `/settings` — API keys, email rotation, webhooks

**Shortcut global:** `Ctrl/Cmd + K` → Command Palette

---

## 🔒 Seguridad

- JWT auth en todas las rutas API
- HMAC-SHA256 en webhooks Meta/WhatsApp
- Rate limiting: 100 req/min en webhooks, 500 req/min general
- AES-256 para credenciales en tabla `infrastructure`
- Helmet.js headers de seguridad
- Raw body preservation para verificación de firmas

---

## 📊 Base de Datos

Schema optimizado para millones de filas:
- `leads` — Índices en email, phone, status, score, created_at, GIN en tags/custom_fields
- `interactions` — **Particionamiento por rango de fecha** (semestral) para performance
- `enrichment` — Join eager disponible, índice GIN en tech_stack
- `ai_scores` — Historial completo de scores para análisis de tendencia
- `infrastructure` — Credenciales cifradas, rotation tracking
- `whatsapp_sessions` — State manager del bot (context_window JSONB, 15 mensajes)

---

## 🔑 Variables de entorno clave

```bash
MOCK_MODE=true          # false cuando tengas API keys reales
DATABASE_URL=...        # PostgreSQL connection string
REDIS_URL=...           # Redis/Memurai
OPENAI_API_KEY=sk-...   # GPT-4o-mini + Whisper
WHATSAPP_ACCESS_TOKEN=  # WhatsApp Business Cloud
META_APP_SECRET=        # Para verificar webhooks Meta
APOLLO_API_KEY=         # Enrichment principal
RESEND_API_KEY=         # Email rotation
```

Ver `.env.example` para lista completa con documentación.
