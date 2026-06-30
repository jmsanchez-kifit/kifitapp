# Bitácora — fit-plan-logger

## 2026-06-08
- Repo clonado y configurado con stack de IA (Cline + CLAUDE.md)
- .env protegido (sacado de git)

## 2026-06-10
### Mejoras de performance y producción (Claude Code)

**React Query — configuración global**
- `staleTime: 60s` y `gcTime: 5min` en QueryClient
- `refetchOnWindowFocus: false` para evitar re-fetches innecesarios
- Retry inteligente: no reintenta en errores 401/403

**Error Boundaries**
- Nuevo componente `src/components/ErrorBoundary.tsx`
- Envuelve todo el layout protegido en App.tsx
- Muestra pantalla amigable con botón "Reintentar" e "Ir al inicio"

**Timer de descanso entre series**
- Nuevo hook `src/hooks/useRestTimer.ts`
- Nuevo componente `src/components/entrenar/RestTimer.tsx`
- Integrado en Entrenar.tsx debajo de cada botón "Registrar bloque"
- Presets: 60s, 90s, 2m, 3m · Vibración háptica al terminar · Indicador visual circular

**Rate limiting en Deno function signup-with-code**
- Máximo 5 intentos por IP por ventana de 10 minutos
- Respuesta 429 con header `Retry-After`

**GitHub Actions CI/CD**
- `.github/workflows/ci.yml` — se ejecuta en cada push/PR a main
- Pasos: checkout → Node 20 → npm ci → tsc --noEmit → ESLint → build

**Offline mode**
- Nuevo hook `src/hooks/useOfflineQueue.ts` con IndexedDB
- Cola de exercise_logs offline, sync automático al reconectarse
- Nuevo componente `src/components/OfflineBanner.tsx` integrado en AppLayout
- Muestra estado: sin conexión / pendientes de sync / conexión restaurada

**Code splitting y lazy loading**
- `vite.config.ts`: manualChunks para react, supabase, ui, charts, exports, data
- App.tsx: `React.lazy()` para 18 páginas secundarias/admin
- Resultado: bundle inicial bajó de **2.7MB → 213KB** (92% reducción)
- Páginas admin con Excel/PDF (1.5MB) solo se cargan cuando el admin las visita

**Eliminar dependencia Lovable**
- `src/integrations/lovable/index.ts` reescrito para usar Supabase OAuth directamente
- Eliminado `@lovable.dev/cloud-auth-js` de dependencies
- Eliminado `lovable-tagger` de devDependencies
- Eliminado `componentTagger` de vite.config.ts
- La app ya no depende de ningún servicio de Lovable

### Pendiente (próximos sprints)
- [ ] Eliminar dependencia @lovable.dev/cloud-auth-js
- [ ] Rotar VITE_SUPABASE_PUBLISHABLE_KEY si el .env del zip fue compartido
- [ ] Configurar Secrets en GitHub repo para CI/CD
- [ ] Chat coach-alumno (Supabase Realtime)
- [ ] Video técnica de ejercicio en tap
- [ ] Integración Apple Health / Google Fit
