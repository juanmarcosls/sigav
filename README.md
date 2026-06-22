# SIGAV / AgroVoice IA
> Sistema Integrado de Gestión Agropecuaria por Voz

## Stack tecnológico

| Capa | Tecnología |
|------|-----------|
| Backend API | Node.js + TypeScript + Fastify |
| ORM | Prisma |
| Base de datos | PostgreSQL |
| Cache / Cola | Redis (BullMQ) |
| IA — Voz + extracción | Google Gemini (multimodal, free tier) |
| Frontend | React + Vite + Recharts |
| Storage | Cloudflare R2 (audios, PDFs) |
| Deploy MVP | Railway |

## Estructura del repositorio

```
sigav/
├── backend/
│   ├── src/
│   │   ├── modules/
│   │   │   ├── whatsapp/     # Webhook receptor + bot de respuesta
│   │   │   ├── ia/           # Gemini (transcribe + extrae en 1 llamada)
│   │   │   ├── lotes/        # CRUD lotes y campos
│   │   │   ├── stock/        # Motor de inventario
│   │   │   └── costos/       # Motor de costos y reportes
│   │   ├── middlewares/      # Auth JWT, rate limit
│   │   ├── utils/            # Logger, helpers
│   │   └── config/           # Variables de entorno tipadas
│   ├── prisma/
│   │   └── schema.prisma     # Schema de base de datos
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   └── src/
├── .github/
│   └── workflows/            # CI/CD con GitHub Actions
└── README.md
```

## Setup local

```bash
# 1. Clonar y entrar
git clone https://github.com/tu-usuario/sigav.git
cd sigav/backend

# 2. Instalar dependencias
npm install

# 3. Copiar variables de entorno
cp .env.example .env
# → Completar con tus keys

# 4. Levantar DB y Redis con Docker
docker compose up -d

# 5. Correr migraciones
npx prisma migrate dev

# 6. Arrancar servidor
npm run dev
```

## Variables de entorno requeridas (.env)

```
DATABASE_URL=postgresql://user:pass@localhost:5432/sigav
REDIS_URL=redis://localhost:6379
GEMINI_API_KEY=...
WHATSAPP_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_VERIFY_TOKEN=sigav_webhook_secret
JWT_SECRET=...
R2_BUCKET=...
R2_ACCESS_KEY=...
R2_SECRET_KEY=...
```
