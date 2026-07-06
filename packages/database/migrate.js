#!/usr/bin/env node
/**
 * NexusCRM - Script de Migración de Base de Datos
 * ─────────────────────────────────────────────────
 * Ejecuta el schema.sql contra la base de datos PostgreSQL configurada en .env
 *
 * Uso:
 *   node migrate.js             → Aplica el schema completo
 *   node migrate.js --rollback  → Elimina todas las tablas (¡DESTRUCTIVO!)
 *
 * Variables de entorno requeridas:
 *   DATABASE_URL  → postgresql://usuario:password@host:puerto/database
 */

import 'dotenv/config'
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import pg from 'pg'
import chalk from 'chalk'

const { Pool } = pg
const __dirname = dirname(fileURLToPath(import.meta.url))

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS DE OUTPUT
// ─────────────────────────────────────────────────────────────────────────────
const log = {
  header: (text) => {
    console.log('')
    console.log(chalk.cyan('═'.repeat(60)))
    console.log(chalk.cyan(`  ${text}`))
    console.log(chalk.cyan('═'.repeat(60)))
  },
  step:    (text) => console.log(chalk.blue(`  ▶ ${text}`)),
  success: (text) => console.log(chalk.green(`  ✔ ${text}`)),
  warn:    (text) => console.log(chalk.yellow(`  ⚠ ${text}`)),
  error:   (text) => console.log(chalk.red(`  ✖ ${text}`)),
  info:    (text) => console.log(chalk.gray(`  ℹ ${text}`)),
  sql:     (text) => console.log(chalk.magenta(`  ⚡ ${text}`)),
}

// ─────────────────────────────────────────────────────────────────────────────
// VALIDAR CONFIGURACIÓN
// ─────────────────────────────────────────────────────────────────────────────
function validateConfig() {
  const databaseUrl = process.env.DATABASE_URL

  if (!databaseUrl) {
    log.error('DATABASE_URL no está definida en las variables de entorno.')
    log.info('Asegúrate de tener un archivo .env en la raíz del proyecto.')
    log.info('Ejemplo: DATABASE_URL=postgresql://nexus:nexus_secure_2026@localhost:5432/nexuscrm')
    process.exit(1)
  }

  // Ocultar password en los logs
  const safeUrl = databaseUrl.replace(/:([^:@]+)@/, ':****@')
  log.info(`Usando DATABASE_URL: ${chalk.cyan(safeUrl)}`)

  return databaseUrl
}

// ─────────────────────────────────────────────────────────────────────────────
// CREAR POOL DE CONEXIÓN
// ─────────────────────────────────────────────────────────────────────────────
function createPool(databaseUrl) {
  const isCloud = databaseUrl.includes('sslmode=require') || 
                  databaseUrl.includes('neon.tech') || 
                  databaseUrl.includes('supabase.co');
  return new Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    max: 3,
    ssl: isCloud ? { rejectUnauthorized: false } : false,
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// PROBAR CONEXIÓN
// ─────────────────────────────────────────────────────────────────────────────
async function testConnection(pool) {
  log.step('Probando conexión a PostgreSQL...')
  const client = await pool.connect()
  try {
    const result = await client.query('SELECT version(), current_database(), current_user, NOW() AS server_time')
    const row = result.rows[0]
    log.success('Conexión establecida correctamente.')
    log.info(`PostgreSQL: ${row.version.split(' ').slice(0, 2).join(' ')}`)
    log.info(`Database:   ${chalk.cyan(row.current_database)}`)
    log.info(`User:       ${chalk.cyan(row.current_user)}`)
    log.info(`Server Time: ${new Date(row.server_time).toLocaleString('es-AR')}`)
  } finally {
    client.release()
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// EJECUTAR MIGRACIÓN (APPLY)
// ─────────────────────────────────────────────────────────────────────────────
async function runMigration(pool) {
  log.header('Aplicando Schema NexusCRM')

  const schemaPath = join(__dirname, 'schema.sql')
  log.step(`Leyendo schema: ${chalk.cyan(schemaPath)}`)

  let schemaSql
  try {
    schemaSql = readFileSync(schemaPath, 'utf-8')
  } catch (err) {
    log.error(`No se pudo leer el archivo schema.sql: ${err.message}`)
    log.info(`Ruta buscada: ${schemaPath}`)
    process.exit(1)
  }

  log.info(`Schema leído: ${(schemaSql.length / 1024).toFixed(1)} KB, ${schemaSql.split('\n').length} líneas`)

  const client = await pool.connect()
  try {
    log.step('Iniciando transacción...')
    await client.query('BEGIN')

    // Verificar extensiones disponibles
    log.step('Verificando extensiones PostgreSQL requeridas...')
    const extensions = ['uuid-ossp', 'pg_trgm', 'btree_gin']
    for (const ext of extensions) {
      try {
        await client.query(`CREATE EXTENSION IF NOT EXISTS "${ext}"`)
        log.success(`Extensión "${ext}" verificada.`)
      } catch (extErr) {
        log.warn(`No se pudo crear la extensión "${ext}": ${extErr.message}`)
        log.info('Continuando sin esta extensión. Puede afectar búsquedas fuzzy o GIN índices.')
      }
    }

    // Ejecutar el schema completo
    log.step('Ejecutando schema SQL...')
    const startTime = Date.now()
    await client.query(schemaSql)
    const elapsed = Date.now() - startTime

    await client.query('COMMIT')
    log.success(`Schema aplicado correctamente en ${elapsed}ms.`)

    // Verificar objetos creados
    log.step('Verificando objetos creados...')

    const tablesResult = await client.query(`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `)
    const tables = tablesResult.rows.map(r => r.tablename)
    log.success(`Tablas creadas (${tables.length}): ${chalk.cyan(tables.join(', '))}`)

    const enumsResult = await client.query(`
      SELECT typname
      FROM pg_type
      WHERE typtype = 'e' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
      ORDER BY typname
    `)
    const enums = enumsResult.rows.map(r => r.typname)
    log.success(`ENUMs creados (${enums.length}): ${chalk.cyan(enums.join(', '))}`)

    const viewsResult = await client.query(`
      SELECT viewname
      FROM pg_views
      WHERE schemaname = 'public'
      ORDER BY viewname
    `)
    const views = viewsResult.rows.map(r => r.viewname)
    if (views.length > 0) {
      log.success(`Vistas creadas (${views.length}): ${chalk.cyan(views.join(', '))}`)
    }

    const indexesResult = await client.query(`
      SELECT COUNT(*) AS count
      FROM pg_indexes
      WHERE schemaname = 'public'
    `)
    log.success(`Índices totales: ${chalk.cyan(indexesResult.rows[0].count)}`)

    const triggersResult = await client.query(`
      SELECT trigger_name, event_object_table
      FROM information_schema.triggers
      WHERE trigger_schema = 'public'
      ORDER BY event_object_table, trigger_name
    `)
    if (triggersResult.rows.length > 0) {
      const triggerList = triggersResult.rows.map(r => `${r.trigger_name}@${r.event_object_table}`)
      log.success(`Triggers (${triggerList.length}): ${chalk.cyan(triggerList.join(', '))}`)
    }

  } catch (err) {
    await client.query('ROLLBACK')
    log.error('Error durante la migración. Se hizo ROLLBACK de todos los cambios.')
    log.error(`Detalle: ${err.message}`)
    if (err.detail) log.error(`Detalle adicional: ${err.detail}`)
    if (err.hint) log.info(`Sugerencia: ${err.hint}`)
    if (err.position) log.info(`Posición en SQL: ${err.position}`)
    throw err
  } finally {
    client.release()
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ROLLBACK: Eliminar todas las tablas y tipos
// ─────────────────────────────────────────────────────────────────────────────
async function runRollback(pool) {
  log.header('⚠️  ROLLBACK: Eliminando Schema NexusCRM')
  log.warn('¡ATENCIÓN! Esta operación eliminará TODAS las tablas y datos.')
  log.warn('Esta acción es IRREVERSIBLE.')

  // Pausa de 3 segundos para cancelar con Ctrl+C
  log.info('Comenzando en 3 segundos... (Ctrl+C para cancelar)')
  await new Promise(resolve => setTimeout(resolve, 3000))

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    // Eliminar vistas primero
    log.step('Eliminando vistas...')
    await client.query('DROP VIEW IF EXISTS lead_analytics CASCADE')
    log.success('Vista lead_analytics eliminada.')

    // Eliminar tablas en orden correcto (respetando FKs)
    const tablesToDrop = [
      'whatsapp_sessions',
      'ai_scores',
      'interactions_2027_h1',
      'interactions_2026_h2',
      'interactions_2026_h1',
      'interactions_2025_h2',
      'interactions',
      'enrichment',
      'leads',
      'campaigns',
      'infrastructure',
    ]

    log.step('Eliminando tablas...')
    for (const table of tablesToDrop) {
      await client.query(`DROP TABLE IF EXISTS ${table} CASCADE`)
      log.success(`Tabla '${table}' eliminada.`)
    }

    // Eliminar ENUMs
    log.step('Eliminando tipos ENUM...')
    const enumsToDrop = [
      'lead_status',
      'lead_score_grade',
      'channel_type',
      'interaction_direction',
      'infra_key_type',
    ]
    for (const enumType of enumsToDrop) {
      await client.query(`DROP TYPE IF EXISTS ${enumType} CASCADE`)
      log.success(`ENUM '${enumType}' eliminado.`)
    }

    // Eliminar funciones
    log.step('Eliminando funciones...')
    await client.query('DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE')
    log.success('Función update_updated_at_column eliminada.')

    await client.query('COMMIT')
    log.success('Rollback completado. Todas las tablas, tipos y funciones han sido eliminados.')
    log.info('Para reconstruir el schema, ejecuta: node migrate.js')

  } catch (err) {
    await client.query('ROLLBACK')
    log.error(`Error durante el rollback: ${err.message}`)
    throw err
  } finally {
    client.release()
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  const isRollback = process.argv.includes('--rollback')

  log.header(
    isRollback
      ? 'NexusCRM Database Migration - ROLLBACK'
      : 'NexusCRM Database Migration - APPLY'
  )
  log.info(`Modo: ${isRollback ? chalk.red('ROLLBACK (destructivo)') : chalk.green('APPLY (migración normal)')}`)
  log.info(`Fecha: ${new Date().toLocaleString('es-AR')}`)
  log.info(`Node.js: ${process.version}`)

  // Cargar y validar .env desde la raíz del monorepo (2 niveles arriba)
  const { default: dotenv } = await import('dotenv')
  dotenv.config({ path: join(__dirname, '../../.env') })

  const databaseUrl = validateConfig()
  const pool = createPool(databaseUrl)

  try {
    await testConnection(pool)

    if (isRollback) {
      await runRollback(pool)
    } else {
      await runMigration(pool)
    }

    // Resumen final
    console.log('')
    console.log(chalk.magenta('╔' + '═'.repeat(58) + '╗'))
    if (isRollback) {
      console.log(chalk.magenta('║') + chalk.yellow('  ⚠  Rollback completado. Base de datos limpia.          ') + chalk.magenta('║'))
    } else {
      console.log(chalk.magenta('║') + chalk.green('  ✔  Migración completada exitosamente.                   ') + chalk.magenta('║'))
      console.log(chalk.magenta('║') + chalk.gray('     Próximo paso: node packages/database/seed.js         ') + chalk.magenta('║'))
    }
    console.log(chalk.magenta('╚' + '═'.repeat(58) + '╝'))

  } catch (err) {
    console.log('')
    log.error(`La migración falló con errores: ${err.message}`)
    console.error(err)
    process.exit(1)
  } finally {
    await pool.end()
  }
}

main()
