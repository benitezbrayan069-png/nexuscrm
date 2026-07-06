#Requires -RunAsAdministrator
<#
.SYNOPSIS
    NexusCRM Bootstrap Script - Instala y configura toda la infraestructura necesaria.
.DESCRIPTION
    Instala: Node.js LTS, PostgreSQL 16, Memurai (Redis para Windows), Git, ngrok.
    Crea la base de datos 'nexuscrm' con usuario 'nexus'.
    Instala n8n globalmente.
.NOTES
    Requiere privilegios de administrador y Windows 10/11 con winget disponible.
#>

# ─────────────────────────────────────────────────────────────────────────────
# COLORES Y HELPERS (Declarados al principio para evitar problemas de parseo)
# ─────────────────────────────────────────────────────────────────────────────
function Write-Header {
    param([string]$Text)
    Write-Host ""
    Write-Host "===============================================================" -ForegroundColor Cyan
    Write-Host "  $Text" -ForegroundColor Cyan
    Write-Host "===============================================================" -ForegroundColor Cyan
}

function Write-Step {
    param([string]$Text)
    Write-Host "  -> $Text" -ForegroundColor Blue
}

function Write-Success {
    param([string]$Text)
    Write-Host "  * [OK] $Text" -ForegroundColor Green
}

function Write-Warning {
    param([string]$Text)
    Write-Host "  * [WARN] $Text" -ForegroundColor Yellow
}

function Write-Err {
    param([string]$Text)
    Write-Host "  * [ERROR] $Text" -ForegroundColor Red
}

function Write-Info {
    param([string]$Text)
    Write-Host "  * [INFO] $Text" -ForegroundColor Gray
}


# ─────────────────────────────────────────────────────────────────────────────
# VERIFICAR WINGET
# ─────────────────────────────────────────────────────────────────────────────
function Assert-Winget {
    Write-Step "Verificando winget..."
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        Write-Err "winget no está disponible. Instala 'App Installer' desde Microsoft Store."
        exit 1
    }
    Write-Success "winget disponible."
}

# ─────────────────────────────────────────────────────────────────────────────
# HELPER: INSTALAR CON WINGET
# ─────────────────────────────────────────────────────────────────────────────
function Install-WingetPackage {
    param(
        [string]$PackageId,
        [string]$DisplayName,
        [string]$TestCommand = $null
    )

    Write-Step "Verificando $DisplayName..."

    # Verificar si ya está instalado
    $alreadyInstalled = $false

    if ($TestCommand) {
        $alreadyInstalled = $null -ne (Get-Command $TestCommand -ErrorAction SilentlyContinue)
    }

    if (-not $alreadyInstalled) {
        $wingetList = winget list --id $PackageId 2>&1
        if ($LASTEXITCODE -eq 0 -and $wingetList -match $PackageId) {
            $alreadyInstalled = $true
        }
    }

    if ($alreadyInstalled) {
        Write-Warning "$DisplayName ya está instalado. Omitiendo."
        return
    }

    Write-Step "Instalando $DisplayName..."
    try {
        winget install --id $PackageId --silent --accept-package-agreements --accept-source-agreements
        if ($LASTEXITCODE -ne 0) {
            Write-Err "Falló la instalación de $DisplayName (exit code: $LASTEXITCODE)"
        } else {
            Write-Success "$DisplayName instalado correctamente."
        }
    }
    catch {
        Write-Err "Error al instalar $DisplayName`: $_"
    }
}

# ─────────────────────────────────────────────────────────────────────────────
# REFRESCAR PATH
# ─────────────────────────────────────────────────────────────────────────────
function Refresh-EnvironmentPath {
    Write-Step "Refrescando variables de entorno (PATH)..."
    $machinePath = [System.Environment]::GetEnvironmentVariable("Path", "Machine")
    $userPath    = [System.Environment]::GetEnvironmentVariable("Path", "User")
    $env:Path    = "$machinePath;$userPath"
    Write-Success "PATH actualizado en la sesión actual."
}

# ─────────────────────────────────────────────────────────────────────────────
# CONFIGURAR POSTGRESQL
# ─────────────────────────────────────────────────────────────────────────────
function Setup-PostgreSQL {
    Write-Header "Configurando PostgreSQL"

    $DB_NAME  = "nexuscrm"
    $DB_USER  = "nexus"
    $DB_PASS  = "nexus_secure_2026"

    # Usar variable de entorno para evitar prompt interactivo
    $env:PGPASSWORD = "nexus_secure_2026"

    # Buscar psql en rutas comunes
    $psqlCandidates = @(
        "psql",
        "$env:ProgramFiles\PostgreSQL\16\bin\psql.exe",
        "$env:ProgramFiles\PostgreSQL\15\bin\psql.exe",
        "C:\Program Files\PostgreSQL\16\bin\psql.exe"
    )

    $psqlPath = $null
    foreach ($candidate in $psqlCandidates) {
        if (Get-Command $candidate -ErrorAction SilentlyContinue) {
            $psqlPath = $candidate
            break
        }
        if (Test-Path $candidate) {
            $psqlPath = $candidate
            break
        }
    }

    if (-not $psqlPath) {
        Write-Warning "psql no encontrado en PATH. Intentando agregar ruta de PostgreSQL 16..."
        $pgBin = "C:\Program Files\PostgreSQL\16\bin"
        if (Test-Path $pgBin) {
            $env:Path += ";$pgBin"
            $psqlPath = Join-Path $pgBin "psql.exe"
            Write-Success "Ruta de PostgreSQL agregada: $pgBin"
        } else {
            Write-Err "No se encontró la instalación de PostgreSQL. Por favor agrega manualmente 'C:\Program Files\PostgreSQL\16\bin' al PATH y ejecuta este script de nuevo."
            return
        }
    }

    Write-Info "Usando psql en: $psqlPath"

    # Verificar si el usuario ya existe
    Write-Step "Verificando usuario '$DB_USER'..."
    $userExists = & $psqlPath -U postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER';" 2>&1
    if ($userExists -match "1") {
        Write-Warning "Usuario '$DB_USER' ya existe. Omitiendo creación."
    } else {
        Write-Step "Creando usuario '$DB_USER'..."
        & $psqlPath -U postgres -c "CREATE USER $DB_USER WITH PASSWORD '$DB_PASS' CREATEDB;"
        if ($LASTEXITCODE -eq 0) {
            Write-Success "Usuario '$DB_USER' creado correctamente."
        } else {
            Write-Err "Error al crear el usuario '$DB_USER'."
        }
    }

    # Verificar si la base de datos ya existe
    Write-Step "Verificando base de datos '$DB_NAME'..."
    $dbExists = & $psqlPath -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME';" 2>&1
    if ($dbExists -match "1") {
        Write-Warning "Base de datos '$DB_NAME' ya existe. Omitiendo creación."
    } else {
        Write-Step "Creando base de datos '$DB_NAME'..."
        & $psqlPath -U postgres -c "CREATE DATABASE $DB_NAME OWNER $DB_USER ENCODING 'UTF8' LC_COLLATE='en_US.UTF-8' LC_CTYPE='en_US.UTF-8';"
        if ($LASTEXITCODE -eq 0) {
            Write-Success "Base de datos '$DB_NAME' creada correctamente."
        } else {
            Write-Err "Error al crear la base de datos '$DB_NAME'. Intentando sin LC_COLLATE..."
            & $psqlPath -U postgres -c "CREATE DATABASE $DB_NAME OWNER $DB_USER;"
            if ($LASTEXITCODE -eq 0) {
                Write-Success "Base de datos '$DB_NAME' creada (sin collation personalizado)."
            }
        }
    }

    # Otorgar privilegios
    Write-Step "Otorgando privilegios a '$DB_USER' en '$DB_NAME'..."
    & $psqlPath -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;"
    & $psqlPath -U postgres -d $DB_NAME -c "GRANT ALL ON SCHEMA public TO $DB_USER;"
    Write-Success "Privilegios otorgados correctamente."

    # Instalar extensiones
    Write-Step "Instalando extensiones PostgreSQL..."
    & $psqlPath -U postgres -d $DB_NAME -c "CREATE EXTENSION IF NOT EXISTS ""uuid-ossp"";"
    & $psqlPath -U postgres -d $DB_NAME -c "CREATE EXTENSION IF NOT EXISTS ""pg_trgm"";"
    & $psqlPath -U postgres -d $DB_NAME -c "CREATE EXTENSION IF NOT EXISTS ""btree_gin"";"
    Write-Success "Extensiones instaladas: uuid-ossp, pg_trgm, btree_gin."
}

# ─────────────────────────────────────────────────────────────────────────────
# INSTALAR N8N GLOBALMENTE
# ─────────────────────────────────────────────────────────────────────────────
function Install-N8N {
    Write-Header "Instalando n8n globalmente"

    if (Get-Command n8n -ErrorAction SilentlyContinue) {
        $n8nVersion = n8n --version 2>&1
        Write-Warning "n8n ya está instalado (versión: $n8nVersion). Omitiendo."
        return
    }

    Write-Step "Instalando n8n con npm (puede tardar varios minutos)..."
    npm install -g n8n
    if ($LASTEXITCODE -eq 0) {
        Write-Success "n8n instalado globalmente."
    } else {
        Write-Err "Error al instalar n8n. Verifica que npm esté disponible y vuelve a intentarlo."
    }
}

# ─────────────────────────────────────────────────────────────────────────────
# IMPRIMIR INSTRUCCIONES FINALES
# ─────────────────────────────────────────────────────────────────────────────
function Write-FinalInstructions {
    Write-Host ""
    Write-Host "╔═══════════════════════════════════════════════════════════════╗" -ForegroundColor Magenta
    Write-Host "║          🚀 NexusCRM - Setup Completado con Éxito            ║" -ForegroundColor Magenta
    Write-Host "╚═══════════════════════════════════════════════════════════════╝" -ForegroundColor Magenta
    Write-Host ""
    Write-Host "  PRÓXIMOS PASOS:" -ForegroundColor White
    Write-Host ""
    Write-Host "  1. " -ForegroundColor Gray -NoNewline
    Write-Host "Copiar variables de entorno:" -ForegroundColor Yellow
    Write-Host "     cp .env.example .env" -ForegroundColor DarkGray
    Write-Host "     # Edita .env con tus API keys reales" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host "  2. " -ForegroundColor Gray -NoNewline
    Write-Host "Instalar dependencias del monorepo:" -ForegroundColor Yellow
    Write-Host "     npm install" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host "  3. " -ForegroundColor Gray -NoNewline
    Write-Host "Ejecutar migraciones de base de datos:" -ForegroundColor Yellow
    Write-Host "     npm run migrate" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host "  4. " -ForegroundColor Gray -NoNewline
    Write-Host "Insertar datos de demo:" -ForegroundColor Yellow
    Write-Host "     npm run seed" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host "  5. " -ForegroundColor Gray -NoNewline
    Write-Host "Iniciar el entorno de desarrollo:" -ForegroundColor Yellow
    Write-Host "     npm run dev" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host "  6. " -ForegroundColor Gray -NoNewline
    Write-Host "Iniciar n8n (workflow automation):" -ForegroundColor Yellow
    Write-Host "     npm run n8n" -ForegroundColor DarkGray
    Write-Host "     # Accede en: http://localhost:5678" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host "  CREDENCIALES DE BASE DE DATOS:" -ForegroundColor White
    Write-Host "     Host:     localhost:5432" -ForegroundColor Cyan
    Write-Host "     Database: nexuscrm" -ForegroundColor Cyan
    Write-Host "     User:     nexus" -ForegroundColor Cyan
    Write-Host "     Password: nexus_secure_2026" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "  CREDENCIALES n8n:" -ForegroundColor White
    Write-Host "     URL:      http://localhost:5678" -ForegroundColor Cyan
    Write-Host "     User:     admin" -ForegroundColor Cyan
    Write-Host "     Password: nexus_secure_2026" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "  NGROK (túnel público para webhooks):" -ForegroundColor White
    Write-Host "     ngrok http 3001" -ForegroundColor DarkGray
    Write-Host "     # Copia la URL pública y actualiza NGROK_URL en .env" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host "  MEMURAI (Redis para Windows):" -ForegroundColor White
    Write-Host "     # Memurai corre como servicio de Windows automáticamente." -ForegroundColor DarkGray
    Write-Host "     # Puerto: 6379 (compatible con Redis)" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host "  ⚡ Para usar Docker en su lugar:" -ForegroundColor Yellow
    Write-Host "     docker-compose up -d" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Magenta
}

# ─────────────────────────────────────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────────────────────────────────────
Write-Header "NexusCRM Bootstrap - Iniciando instalación"
Write-Info "Fecha: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
Write-Info "Usuario: $env:USERNAME"
Write-Info "Sistema: $([System.Environment]::OSVersion.VersionString)"

Assert-Winget

Write-Header "Instalando dependencias del sistema"

# Git
Install-WingetPackage -PackageId "Git.Git" -DisplayName "Git" -TestCommand "git"

# Node.js LTS
Install-WingetPackage -PackageId "OpenJS.NodeJS.LTS" -DisplayName "Node.js LTS" -TestCommand "node"

# PostgreSQL 16
Install-WingetPackage -PackageId "PostgreSQL.PostgreSQL.16" -DisplayName "PostgreSQL 16" -TestCommand "psql"

# Memurai (Redis para Windows)
Write-Step "Verificando Memurai (Redis para Windows)..."
$memuraiService = Get-Service -Name "Memurai" -ErrorAction SilentlyContinue
if ($memuraiService) {
    Write-Warning "Memurai ya está instalado como servicio de Windows."
} else {
    $memuraiInstalled = winget list --id "Memurai.Memurai" 2>&1
    if ($LASTEXITCODE -eq 0 -and $memuraiInstalled -match "Memurai") {
        Write-Warning "Memurai ya está instalado. Omitiendo."
    } else {
        Write-Step "Instalando Memurai (Redis para Windows)..."
        winget install --id "Memurai.Memurai" --silent --accept-package-agreements --accept-source-agreements
        if ($LASTEXITCODE -eq 0) {
            Write-Success "Memurai instalado correctamente."
        } else {
            Write-Warning "No se pudo instalar Memurai via winget. Puedes descargarlo en https://www.memurai.com/get-memurai"
        }
    }
}

# ngrok
Install-WingetPackage -PackageId "Ngrok.Ngrok" -DisplayName "ngrok" -TestCommand "ngrok"

# Refrescar PATH
Refresh-EnvironmentPath

# Configurar PostgreSQL
Setup-PostgreSQL

# Instalar n8n
Install-N8N

# Instrucciones finales
Write-FinalInstructions
