-- ═══════════════════════════════════════════════════════════════════════════════
-- NexusCRM - Schema PostgreSQL Completo
-- ═══════════════════════════════════════════════════════════════════════════════
-- Versión:   1.0.0
-- Motor:     PostgreSQL 16
-- Encoding:  UTF-8
-- Ejecutar:  psql -U nexus -d nexuscrm -f schema.sql
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
-- EXTENSIONES
-- ─────────────────────────────────────────────────────────────────────────────
-- uuid-ossp: Generación de UUIDs estándar (uuid_generate_v4())
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
-- pg_trgm: Búsqueda por similitud de texto (fuzzy search en emails y nombres)
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
-- btree_gin: Índices GIN compuestos con tipos de datos btree (para JSONB + texto)
CREATE EXTENSION IF NOT EXISTS "btree_gin";


-- ─────────────────────────────────────────────────────────────────────────────
-- ENUMs
-- ─────────────────────────────────────────────────────────────────────────────

-- Estado del ciclo de vida de un lead
CREATE TYPE lead_status AS ENUM (
    'new',          -- Recién capturado, sin contactar
    'contacted',    -- Se inició contacto (email, WA, llamada)
    'qualified',    -- Calificado por IA o SDR como oportunidad real
    'nurturing',    -- En secuencia de nurturing automático
    'hot',          -- Alta intención de compra detectada
    'booked',       -- Demo/reunión agendada
    'closed_won',   -- Cerrado como cliente
    'closed_lost',  -- Descartado o perdido
    'unsubscribed'  -- Solicitó no ser contactado
);

-- Grado de scoring del lead (basado en el score numérico 0-100)
CREATE TYPE lead_score_grade AS ENUM (
    'A+',   -- 90-100: Compra inminente
    'A',    -- 75-89:  Alta probabilidad
    'B',    -- 55-74:  Oportunidad real a trabajar
    'C',    -- 35-54:  Requiere nurturing
    'F'     -- 0-34:   Bajo potencial o sin calificar
);

-- Canal de comunicación utilizado en una interacción
CREATE TYPE channel_type AS ENUM (
    'whatsapp',     -- Mensajería WhatsApp Business API
    'email',        -- Email transaccional o campaña
    'meta_form',    -- Formulario de Meta Lead Ads (Facebook/Instagram)
    'meta_dm',      -- Mensaje directo de Instagram o Facebook
    'phone',        -- Llamada telefónica
    'linkedin',     -- LinkedIn (manual o scraping)
    'sms',          -- SMS (vía Twilio u otro)
    'calendar',     -- Evento de Google Calendar / Cal.com
    'landing_page', -- Formulario en landing page propia
    'chat_widget',  -- Widget de chat en sitio web
    'referral',     -- Referido por otro cliente
    'n8n_workflow', -- Disparado por workflow de n8n
    'manual'        -- Entrada manual por SDR/operador
);

-- Dirección de una interacción (quién inicia el contacto)
CREATE TYPE interaction_direction AS ENUM (
    'inbound',   -- El lead contacta a la empresa
    'outbound',  -- La empresa contacta al lead
    'internal'   -- Nota interna, sin comunicación externa
);

-- Tipo de clave de infraestructura (dominios de email, números de WA, etc.)
CREATE TYPE infra_key_type AS ENUM (
    'email_domain',         -- Dominio de email para envíos (ej: mg.empresa.com)
    'email_address',        -- Dirección de email específica
    'whatsapp_number',      -- Número de WhatsApp Business
    'meta_page',            -- Página de Facebook/Instagram
    'openai_key',           -- API Key de OpenAI
    'anthropic_key',        -- API Key de Anthropic
    'apollo_key',           -- API Key de Apollo.io
    'hunter_key',           -- API Key de Hunter.io
    'resend_key',           -- API Key de Resend
    'mailgun_key',          -- API Key de Mailgun
    'google_calendar_cred', -- Credenciales OAuth2 de Google Calendar
    'twilio_credential',    -- Credenciales de Twilio para SMS/WA
    'generic'               -- Clave de tipo genérico / personalizado
);


-- ─────────────────────────────────────────────────────────────────────────────
-- FUNCIÓN: update_updated_at_column
-- Trigger que actualiza automáticamente el campo updated_at en UPDATEs
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: leads
-- Entidad central del CRM. Almacena todos los contactos capturados.
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS leads (
    -- Identificación
    id                  UUID            PRIMARY KEY DEFAULT uuid_generate_v4(),
    email               VARCHAR(255)    NOT NULL,
    phone               VARCHAR(50),
    first_name          VARCHAR(100),
    last_name           VARCHAR(100),
    company             VARCHAR(255),
    website             VARCHAR(500),

    -- Origen y tracking
    source              channel_type    NOT NULL DEFAULT 'manual',
    meta_form_id        VARCHAR(100),   -- ID del formulario de Meta Lead Ads que generó el lead
    meta_ad_id          VARCHAR(100),   -- ID del anuncio de Meta que originó el lead
    campaign_id         UUID,           -- Referencia a campaigns.id (FK definida abajo)

    -- Estado y priorización
    status              lead_status     NOT NULL DEFAULT 'new',
    priority_score      SMALLINT        NOT NULL DEFAULT 0
                            CHECK (priority_score BETWEEN 0 AND 100),
    score_grade         lead_score_grade,
    tags                JSONB           NOT NULL DEFAULT '[]',
                            -- Ejemplo: ["hot", "enterprise", "inbound-demo"]

    -- Asignación
    assigned_to         VARCHAR(100),   -- Email o ID del SDR/operador asignado

    -- Notas y datos personalizados
    notes               TEXT,
    custom_fields       JSONB           NOT NULL DEFAULT '{}',
                            -- Campos adicionales definidos por el negocio

    -- Deduplicación
    is_duplicate        BOOLEAN         NOT NULL DEFAULT FALSE,
    duplicate_of        UUID            REFERENCES leads(id) ON DELETE SET NULL,

    -- Fechas clave del ciclo de vida
    last_contacted_at   TIMESTAMPTZ,
    booked_at           TIMESTAMPTZ,    -- Cuándo agendó una demo/reunión
    closed_at           TIMESTAMPTZ,    -- Cuándo se cerró (won o lost)
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- Constraint único compuesto: permite emails repetidos solo si son duplicados marcados
CREATE UNIQUE INDEX leads_email_unique_idx
    ON leads(LOWER(email))
    WHERE is_duplicate = FALSE;

-- Índices de rendimiento para leads
CREATE INDEX leads_status_idx           ON leads(status);
CREATE INDEX leads_source_idx           ON leads(source);
CREATE INDEX leads_score_grade_idx      ON leads(score_grade);
CREATE INDEX leads_priority_score_idx   ON leads(priority_score DESC);
CREATE INDEX leads_assigned_to_idx      ON leads(assigned_to) WHERE assigned_to IS NOT NULL;
CREATE INDEX leads_campaign_id_idx      ON leads(campaign_id) WHERE campaign_id IS NOT NULL;
CREATE INDEX leads_created_at_idx       ON leads(created_at DESC);
CREATE INDEX leads_last_contacted_idx   ON leads(last_contacted_at DESC) WHERE last_contacted_at IS NOT NULL;
CREATE INDEX leads_booked_at_idx        ON leads(booked_at DESC) WHERE booked_at IS NOT NULL;
CREATE INDEX leads_is_duplicate_idx     ON leads(is_duplicate) WHERE is_duplicate = TRUE;
CREATE INDEX leads_meta_form_id_idx     ON leads(meta_form_id) WHERE meta_form_id IS NOT NULL;
CREATE INDEX leads_tags_gin_idx         ON leads USING GIN (tags);
CREATE INDEX leads_custom_fields_gin    ON leads USING GIN (custom_fields);
-- Búsqueda fuzzy en nombre y empresa
CREATE INDEX leads_name_trgm_idx        ON leads USING GIN ((first_name || ' ' || last_name) gin_trgm_ops);
CREATE INDEX leads_company_trgm_idx     ON leads USING GIN (company gin_trgm_ops);
CREATE INDEX leads_email_trgm_idx       ON leads USING GIN (LOWER(email) gin_trgm_ops);

-- Trigger updated_at para leads
CREATE TRIGGER leads_updated_at
    BEFORE UPDATE ON leads
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE leads IS 'Entidad central del CRM: contactos/prospectos capturados de todos los canales.';
COMMENT ON COLUMN leads.priority_score IS 'Score numérico de prioridad 0-100 calculado por IA. 100 = máxima urgencia.';
COMMENT ON COLUMN leads.score_grade IS 'Grado alfabético derivado de priority_score: A+(90-100), A(75-89), B(55-74), C(35-54), F(0-34).';
COMMENT ON COLUMN leads.tags IS 'Array JSON de etiquetas libres. Ej: ["enterprise","inbound","demo-ready"].';
COMMENT ON COLUMN leads.custom_fields IS 'Objeto JSON para campos adicionales definidos por el negocio sin requerir migración de schema.';


-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: enrichment
-- Datos enriquecidos de cada lead (Apollo, Hunter, LinkedIn scraping, etc.)
-- Relación 1:1 con leads.
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS enrichment (
    id                  UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    lead_id             UUID        NOT NULL UNIQUE REFERENCES leads(id) ON DELETE CASCADE,

    -- Datos personales enriquecidos
    linkedin_url        VARCHAR(500),
    job_title           VARCHAR(200),
    seniority_level     VARCHAR(50),    -- Ej: C-Level, VP, Director, Manager, IC
    department          VARCHAR(100),   -- Ej: Sales, Engineering, Marketing

    -- Datos de la empresa
    company_size        VARCHAR(50),    -- Ej: "1-10", "11-50", "51-200", "201-500", "500+"
    industry            VARCHAR(100),
    company_country     VARCHAR(100),
    company_city        VARCHAR(100),
    annual_revenue      VARCHAR(50),    -- Ej: "$1M-$10M", "$10M-$50M" (string para flexibilidad)
    employee_count      INTEGER,

    -- Datos técnicos de la empresa
    tech_stack          JSONB,          -- Tecnologías detectadas. Ej: ["Salesforce","HubSpot","AWS"]

    -- Raw data de cada fuente de enriquecimiento
    apollo_data         JSONB,          -- Respuesta completa de Apollo.io
    hunter_data         JSONB,          -- Respuesta completa de Hunter.io

    -- Metadatos del enriquecimiento
    enrichment_source   VARCHAR(50),    -- Ej: "apollo", "hunter", "manual", "combined"
    confidence_score    SMALLINT        CHECK (confidence_score BETWEEN 0 AND 100),
                                        -- 0-100: cuán confiables son los datos
    enriched_at         TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX enrichment_lead_id_idx         ON enrichment(lead_id);
CREATE INDEX enrichment_seniority_idx       ON enrichment(seniority_level) WHERE seniority_level IS NOT NULL;
CREATE INDEX enrichment_industry_idx        ON enrichment(industry) WHERE industry IS NOT NULL;
CREATE INDEX enrichment_company_size_idx    ON enrichment(company_size) WHERE company_size IS NOT NULL;
CREATE INDEX enrichment_tech_stack_gin      ON enrichment USING GIN (tech_stack);
CREATE INDEX enrichment_enriched_at_idx     ON enrichment(enriched_at DESC);

COMMENT ON TABLE enrichment IS 'Datos de enriquecimiento de leads obtenidos de Apollo.io, Hunter.io y otras fuentes. Relación 1:1 con leads.';
COMMENT ON COLUMN enrichment.confidence_score IS 'Confianza en los datos enriquecidos 0-100. 100 = datos verificados de múltiples fuentes.';


-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: interactions (PARTICIONADA POR RANGO DE FECHA)
-- Historial completo de interacciones con cada lead.
-- Particionada por created_at para mantener performance con millones de filas.
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS interactions (
    id                  UUID            NOT NULL DEFAULT uuid_generate_v4(),
    lead_id             UUID            NOT NULL REFERENCES leads(id) ON DELETE CASCADE,

    -- Tipo y dirección de la interacción
    channel             channel_type    NOT NULL,
    direction           interaction_direction NOT NULL DEFAULT 'outbound',

    -- Contenido del mensaje/interacción
    subject             VARCHAR(500),           -- Asunto del email o título de la nota
    content             TEXT,                   -- Cuerpo completo del mensaje
    content_summary     TEXT,                   -- Resumen generado por IA (max ~200 chars)

    -- Metadatos específicos del canal
    metadata            JSONB           NOT NULL DEFAULT '{}',
                            -- WA: {message_id, status, delivered_at}
                            -- Email: {message_id, opens, clicks, bounce_type}
                            -- Meta: {form_id, ad_name, campaign_name}

    -- Análisis de IA
    ai_sentiment        VARCHAR(20),    -- positive | neutral | negative
    ai_intent           VARCHAR(50),    -- purchase_intent | question | objection | complaint | other
    ai_frustration_score SMALLINT       CHECK (ai_frustration_score BETWEEN 0 AND 10),
                                        -- 0 = calm, 10 = very frustrated
    is_bot_message      BOOLEAN         NOT NULL DEFAULT FALSE,

    -- Referencias externas
    external_id         VARCHAR(255),   -- ID del mensaje en el sistema externo (WA message_id, email id, etc.)
    parent_id           UUID,           -- Para respuestas: referencia al mensaje padre

    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
) PARTITION BY RANGE (created_at);

-- Partición: Segundo semestre 2025
CREATE TABLE interactions_2025_h2 PARTITION OF interactions
    FOR VALUES FROM ('2025-07-01') TO ('2026-01-01');

-- Partición: Primer semestre 2026
CREATE TABLE interactions_2026_h1 PARTITION OF interactions
    FOR VALUES FROM ('2026-01-01') TO ('2026-07-01');

-- Partición: Segundo semestre 2026
CREATE TABLE interactions_2026_h2 PARTITION OF interactions
    FOR VALUES FROM ('2026-07-01') TO ('2027-01-01');

-- Partición: Primer semestre 2027
CREATE TABLE interactions_2027_h1 PARTITION OF interactions
    FOR VALUES FROM ('2027-01-01') TO ('2027-07-01');

-- Índices sobre la tabla particionada (se heredan a todas las particiones)
CREATE INDEX interactions_lead_id_idx       ON interactions(lead_id);
CREATE INDEX interactions_channel_idx       ON interactions(channel);
CREATE INDEX interactions_direction_idx     ON interactions(direction);
CREATE INDEX interactions_created_at_idx    ON interactions(created_at DESC);
CREATE INDEX interactions_external_id_idx   ON interactions(external_id) WHERE external_id IS NOT NULL;
CREATE INDEX interactions_sentiment_idx     ON interactions(ai_sentiment) WHERE ai_sentiment IS NOT NULL;
CREATE INDEX interactions_bot_idx           ON interactions(is_bot_message) WHERE is_bot_message = TRUE;
CREATE INDEX interactions_metadata_gin      ON interactions USING GIN (metadata);

COMMENT ON TABLE interactions IS 'Historial de todas las interacciones con leads (emails, WhatsApp, formularios, llamadas). Particionada por semestre para escalar a millones de registros.';


-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: ai_scores
-- Historial de scorings de IA por lead. Permite auditar la evolución del score.
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS ai_scores (
    id                      UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    lead_id                 UUID        NOT NULL REFERENCES leads(id) ON DELETE CASCADE,

    -- El score calculado
    score_value             SMALLINT    NOT NULL CHECK (score_value BETWEEN 0 AND 100),
    score_grade             lead_score_grade NOT NULL,

    -- Señales detectadas
    buying_intent_signals   JSONB       NOT NULL DEFAULT '[]',
                                -- Ej: ["pricing_page_visit","demo_request","comparison_search"]

    -- Explicabilidad del modelo
    rationale               TEXT,       -- Explicación en lenguaje natural del score asignado
    model_used              VARCHAR(100), -- Ej: "gpt-4o-2024-11-20", "claude-3-5-sonnet-20241022"

    -- Snapshot de los datos usados para el scoring (para auditoría y re-scoring)
    input_snapshot          JSONB       NOT NULL DEFAULT '{}',
                                -- Copia de los campos del lead y enrichment al momento del score

    scored_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX ai_scores_lead_id_idx      ON ai_scores(lead_id);
CREATE INDEX ai_scores_scored_at_idx    ON ai_scores(scored_at DESC);
CREATE INDEX ai_scores_grade_idx        ON ai_scores(score_grade);
CREATE INDEX ai_scores_value_idx        ON ai_scores(score_value DESC);
CREATE INDEX ai_scores_signals_gin      ON ai_scores USING GIN (buying_intent_signals);

COMMENT ON TABLE ai_scores IS 'Historial de scorings de IA. Cada vez que se rescora un lead, se crea un nuevo registro. Permite auditar la evolución y detectar cambios de intención.';


-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: infrastructure
-- Gestión de claves de API, dominios de email y números de WA con rotación.
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS infrastructure (
    id                      UUID            PRIMARY KEY DEFAULT uuid_generate_v4(),
    key_name                VARCHAR(100)    NOT NULL UNIQUE,
                                            -- Ej: "mailgun_primary", "wa_number_01", "openai_main"
    key_type                infra_key_type  NOT NULL,
    provider                VARCHAR(100),   -- Ej: "mailgun", "resend", "twilio", "meta"

    -- Credenciales encriptadas (AES-256 con ENCRYPTION_KEY del .env)
    encrypted_credentials   TEXT            NOT NULL,

    -- Gestión de límites y rotación
    rotation_index          SMALLINT        NOT NULL DEFAULT 0,
                                            -- Índice actual de rotación (para round-robin)
    daily_send_count        INTEGER         NOT NULL DEFAULT 0,
                                            -- Contador de envíos del día actual
    daily_send_limit        INTEGER,        -- Límite diario configurado (NULL = sin límite)
    reputation_score        SMALLINT        CHECK (reputation_score BETWEEN 0 AND 100),
                                            -- 0-100: reputación del dominio/número

    -- Uso y estado
    last_used_at            TIMESTAMPTZ,
    last_reset_at           TIMESTAMPTZ,    -- Último reset del contador diario
    is_active               BOOLEAN         NOT NULL DEFAULT TRUE,

    -- Metadatos adicionales específicos del proveedor
    metadata                JSONB           NOT NULL DEFAULT '{}',
                                            -- Email: {spf: true, dkim: true, dmarc: true}
                                            -- WA: {display_name, quality_rating}

    created_at              TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX infra_key_type_idx         ON infrastructure(key_type);
CREATE INDEX infra_is_active_idx        ON infrastructure(is_active) WHERE is_active = TRUE;
CREATE INDEX infra_provider_idx         ON infrastructure(provider) WHERE provider IS NOT NULL;
CREATE INDEX infra_reputation_idx       ON infrastructure(reputation_score DESC);
CREATE INDEX infra_daily_count_idx      ON infrastructure(daily_send_count);
CREATE INDEX infra_last_used_idx        ON infrastructure(last_used_at DESC);

COMMENT ON TABLE infrastructure IS 'Inventario y rotación de infraestructura de envío: claves de API, dominios de email, números de WhatsApp. Las credenciales se almacenan encriptadas.';


-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: campaigns
-- Campañas de outreach (email, WhatsApp, etc.) con configuración completa.
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS campaigns (
    id                  UUID            PRIMARY KEY DEFAULT uuid_generate_v4(),
    name                VARCHAR(200)    NOT NULL,
    description         TEXT,

    -- Estado de la campaña
    status              VARCHAR(50)     NOT NULL DEFAULT 'draft',
                            -- draft | active | paused | completed | archived

    -- Canal principal de la campaña
    channel             channel_type    NOT NULL,

    -- Template de mensaje
    template_subject    VARCHAR(500),   -- Solo para email: asunto del mensaje
    template_body       TEXT            NOT NULL,
                            -- Cuerpo del mensaje con variables: {{first_name}}, {{company}}, etc.
    template_variables  JSONB           NOT NULL DEFAULT '[]',
                            -- Lista de variables disponibles en el template

    -- Segmentación de audiencia
    target_segments     JSONB           NOT NULL DEFAULT '{}',
                            -- Criterios de filtrado: {status: "qualified", score_grade: ["A+","A"], tags: ["enterprise"]}

    -- Configuración de programación
    schedule_config     JSONB           NOT NULL DEFAULT '{}',
                            -- {type: "immediate" | "scheduled" | "drip",
                            --  send_at: "2026-07-15T10:00:00Z",
                            --  drip_interval_hours: 48,
                            --  max_sends_per_day: 100,
                            --  send_window: {start: "09:00", end: "18:00", tz: "America/Buenos_Aires"}}

    -- Estadísticas (actualizadas en tiempo real)
    stats               JSONB           NOT NULL DEFAULT '{"sent":0,"delivered":0,"opened":0,"clicked":0,"replied":0,"unsubscribed":0,"bounced":0}',

    created_by          VARCHAR(100),   -- Email o ID del usuario que creó la campaña
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX campaigns_status_idx       ON campaigns(status);
CREATE INDEX campaigns_channel_idx      ON campaigns(channel);
CREATE INDEX campaigns_created_at_idx   ON campaigns(created_at DESC);
CREATE INDEX campaigns_created_by_idx   ON campaigns(created_by) WHERE created_by IS NOT NULL;
CREATE INDEX campaigns_segments_gin     ON campaigns USING GIN (target_segments);

-- Trigger updated_at para campaigns
CREATE TRIGGER campaigns_updated_at
    BEFORE UPDATE ON campaigns
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE campaigns IS 'Campañas de outreach multicanal. Soporta email, WhatsApp y otros canales con templates dinámicos y segmentación avanzada.';


-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLA: whatsapp_sessions
-- Estado de las conversaciones de WhatsApp por número de teléfono.
-- Mantiene el contexto para el bot conversacional con IA.
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS whatsapp_sessions (
    id                  UUID            PRIMARY KEY DEFAULT uuid_generate_v4(),
    lead_id             UUID            NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    phone_number        VARCHAR(50)     NOT NULL UNIQUE,
                                        -- Número en formato E.164: +5491112345678

    -- Estado del flujo conversacional
    state               VARCHAR(100)    NOT NULL DEFAULT 'initial',
                            -- initial | greeting | qualifying | presenting | objection_handling |
                            -- booking_flow | booked | nurturing | human_requested | closed

    -- Contexto de la conversación para la IA
    context_window      JSONB           NOT NULL DEFAULT '[]',
                            -- Array de los últimos N mensajes para contexto del LLM
                            -- [{role: "user", content: "..."}, {role: "assistant", content: "..."}]

    -- Control del bot vs. humano
    bot_active          BOOLEAN         NOT NULL DEFAULT TRUE,
    human_takeover      BOOLEAN         NOT NULL DEFAULT FALSE,
    takeover_reason     VARCHAR(200),   -- Por qué un humano tomó el control

    last_message_at     TIMESTAMPTZ,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX wa_sessions_lead_id_idx        ON whatsapp_sessions(lead_id);
CREATE INDEX wa_sessions_state_idx          ON whatsapp_sessions(state);
CREATE INDEX wa_sessions_bot_active_idx     ON whatsapp_sessions(bot_active);
CREATE INDEX wa_sessions_human_takeover_idx ON whatsapp_sessions(human_takeover) WHERE human_takeover = TRUE;
CREATE INDEX wa_sessions_last_message_idx   ON whatsapp_sessions(last_message_at DESC);

-- Trigger updated_at para whatsapp_sessions
CREATE TRIGGER whatsapp_sessions_updated_at
    BEFORE UPDATE ON whatsapp_sessions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE whatsapp_sessions IS 'Estado y contexto de las sesiones de WhatsApp. Mantiene la ventana de contexto para el bot de IA y gestiona el traspaso bot→humano.';


-- ═══════════════════════════════════════════════════════════════════════════════
-- FK DEFERIDAS: leads.campaign_id → campaigns.id
-- (campaigns se crea después de leads, por eso se agrega aquí)
-- ═══════════════════════════════════════════════════════════════════════════════
ALTER TABLE leads
    ADD CONSTRAINT leads_campaign_id_fk
    FOREIGN KEY (campaign_id)
    REFERENCES campaigns(id)
    ON DELETE SET NULL;


-- ═══════════════════════════════════════════════════════════════════════════════
-- VISTA: lead_analytics
-- Vista consolidada para dashboards y reportes, une las principales tablas.
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE VIEW lead_analytics AS
SELECT
    l.id,
    l.email,
    l.phone,
    l.first_name,
    l.last_name,
    TRIM(COALESCE(l.first_name, '') || ' ' || COALESCE(l.last_name, '')) AS full_name,
    l.company,
    l.website,
    l.source,
    l.status,
    l.priority_score,
    l.score_grade,
    l.tags,
    l.assigned_to,
    l.is_duplicate,
    l.campaign_id,
    l.meta_form_id,
    l.meta_ad_id,
    l.last_contacted_at,
    l.booked_at,
    l.closed_at,
    l.created_at,
    l.updated_at,
    -- Datos de enriquecimiento (JOIN lateral)
    e.linkedin_url,
    e.job_title,
    e.seniority_level,
    e.department,
    e.company_size,
    e.industry,
    e.company_country,
    e.company_city,
    e.annual_revenue,
    e.employee_count,
    e.tech_stack,
    e.enrichment_source,
    e.confidence_score AS enrichment_confidence,
    e.enriched_at,
    -- Último score de IA
    s.score_value       AS latest_ai_score,
    s.score_grade       AS latest_ai_grade,
    s.buying_intent_signals,
    s.rationale         AS score_rationale,
    s.scored_at         AS last_scored_at,
    -- Métricas de interacciones
    COALESCE(ic.total_interactions, 0)      AS total_interactions,
    COALESCE(ic.inbound_count, 0)           AS inbound_interactions,
    COALESCE(ic.outbound_count, 0)          AS outbound_interactions,
    ic.last_interaction_at,
    ic.first_interaction_at,
    -- Sesión de WhatsApp
    wa.state            AS wa_state,
    wa.bot_active       AS wa_bot_active,
    wa.human_takeover   AS wa_human_takeover,
    wa.last_message_at  AS wa_last_message_at
FROM
    leads l
    LEFT JOIN enrichment e ON l.id = e.lead_id
    LEFT JOIN LATERAL (
        SELECT
            score_value,
            score_grade,
            buying_intent_signals,
            rationale,
            scored_at
        FROM ai_scores
        WHERE lead_id = l.id
        ORDER BY scored_at DESC
        LIMIT 1
    ) s ON TRUE
    LEFT JOIN LATERAL (
        SELECT
            COUNT(*) AS total_interactions,
            COUNT(*) FILTER (WHERE direction = 'inbound')  AS inbound_count,
            COUNT(*) FILTER (WHERE direction = 'outbound') AS outbound_count,
            MAX(created_at) AS last_interaction_at,
            MIN(created_at) AS first_interaction_at
        FROM interactions
        WHERE lead_id = l.id
    ) ic ON TRUE
    LEFT JOIN whatsapp_sessions wa ON l.id = wa.lead_id;

COMMENT ON VIEW lead_analytics IS 'Vista consolidada de leads con datos de enriquecimiento, último score de IA, métricas de interacciones y estado de WhatsApp. Para uso en dashboards y reportes.';


-- ═══════════════════════════════════════════════════════════════════════════════
-- ÍNDICES ADICIONALES COMPUESTOS (para queries frecuentes del dashboard)
-- ═══════════════════════════════════════════════════════════════════════════════

-- Leads calientes sin contactar reciente (hot leads dashboard)
CREATE INDEX leads_hot_uncontacted_idx ON leads(priority_score DESC, last_contacted_at)
    WHERE status IN ('new', 'qualified', 'hot') AND is_duplicate = FALSE;

-- Leads asignados por operador con su estado
CREATE INDEX leads_assigned_status_idx ON leads(assigned_to, status, priority_score DESC)
    WHERE assigned_to IS NOT NULL AND is_duplicate = FALSE;

-- Búsqueda combinada por fuente + estado (para reportes de conversión por canal)
CREATE INDEX leads_source_status_idx ON leads(source, status, created_at DESC);
