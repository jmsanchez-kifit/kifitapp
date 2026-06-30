
# Sistema de Reservas de Clases

## Resumen
Los alumnos podrán inscribirse a clases desde la app. El admin crea horarios y ajusta cupos. Hay reglas estrictas de tiempo, cupo del plan, cancelación tardía y lista de espera FIFO con promoción automática.

## Reglas de negocio
- **Cupo por clase**: por defecto 12, editable por el admin por cada clase puntual.
- **Ventana de inscripción**: solo desde 24 h antes del inicio de la clase y hasta la hora de inicio.
- **Cancelación**:
  - Con ≥ 1 h de aviso: libera cupo, no consume plan.
  - Con < 1 h de aviso: marca la reserva como `cancelada_tardia`, **consume cupo del plan de la semana**, pero **NO** se registra como entrenamiento (no toca `exercise_logs` ni `training_sessions`).
- **Cupo del plan**: cantidad de clases que el alumno puede reservar por semana (lunes a domingo, zona horaria Chile). Las reservas activas + asistidas + canceladas tardías cuentan; las canceladas a tiempo no.
- **Lista de espera**: orden FIFO. Cuando se libera un cupo, el primero en espera se promueve automáticamente a inscrito y recibe notificación push. Si la promoción ocurre con <1h y el alumno no quiere ir, las reglas normales de cancelación tardía aplican.

## Modelo de datos (nuevas tablas)

### `class_schedules` (plantilla recurrente)
- `group_id`, `nombre`, `dia_semana` (0-6), `hora_inicio` (time), `duracion_min`, `cupo_default` (int, default 12), `coach_id`, `activo` (bool).

### `class_sessions` (instancia puntual de clase)
- `schedule_id` (nullable, si vino de plantilla), `group_id`, `fecha` (date), `hora_inicio` (time), `duracion_min`, `cupo` (int, editable por admin), `coach_id`, `estado` (`activa`, `cancelada`), `notas`.
- Único: `(group_id, fecha, hora_inicio)`.

### `class_bookings`
- `session_id`, `user_id`, `estado` (`reservada`, `cancelada`, `cancelada_tardia`, `asistida`, `no_show`), `created_at`, `cancelled_at`, `cancelled_by`.
- Único parcial: `(session_id, user_id)` donde `estado IN ('reservada','asistida','cancelada_tardia')`.

### `class_waitlist`
- `session_id`, `user_id`, `position` (int), `created_at`, `promoted_at` (nullable).
- Único: `(session_id, user_id)` mientras `promoted_at IS NULL`.

### `student_plan_limits` (cupo semanal del alumno)
- `user_id` (único), `clases_por_semana` (int), `updated_by`, `updated_at`.

## Lógica server-side (funciones SECURITY DEFINER)

1. **`book_class(_session_id)`** — valida ventana ≥0 y ≤24 h, cupo disponible, cupo semanal del plan. Si no hay cupo de la clase → inserta en `class_waitlist` con la próxima `position`. Si lo hay → crea booking `reservada`.
2. **`cancel_booking(_booking_id)`** — calcula horas restantes. Si ≥1 h marca `cancelada` y libera cupo → llama a `promote_waitlist`. Si <1 h marca `cancelada_tardia` (sigue consumiendo plan) y libera cupo → `promote_waitlist`.
3. **`promote_waitlist(_session_id)`** — toma el primero por `position`, lo convierte en booking `reservada`, marca `promoted_at`, dispara notificación push (vía `send-notification` edge function).
4. **`get_user_weekly_usage(_user_id, _monday)`** — devuelve cantidad consumida en la semana.
5. **`generate_sessions_from_schedule(_schedule_id, _hasta_fecha)`** — el admin genera las próximas N semanas de sesiones desde una plantilla.

## RLS
- `class_schedules`, `class_sessions`: lectura para `authenticated` miembros del grupo; escritura solo `admin`/`coach` del grupo.
- `class_bookings`, `class_waitlist`: el alumno ve/gestiona las propias; coach/admin ven las de sus alumnos.
- `student_plan_limits`: alumno lee la propia; solo admin escribe.
- Toda mutación de booking/cancel pasa por las funciones, no por DML directo.

## UI

### Alumno — nueva ruta `/clases`
- Calendario de la semana (lun-sáb, navegación temporal global).
- Tarjeta por clase: hora, nombre, coach, `cupos: 8/12`, lista de espera si aplica.
- Botones contextuales:
  - **Reservar** (si dentro de ventana y cupo disponible).
  - **Unirme a lista de espera** (si lleno).
  - **Cancelar** (si ya reservado) — confirma con aviso visual si quedan <1 h.
- Header con `Reservas usadas esta semana: X / Y`.

### Admin/Coach — nueva sección en `/grupos` o nueva página `/clases-admin`
- Tab **Horarios**: CRUD de `class_schedules` (día, hora, duración, cupo default, coach).
- Botón "Generar sesiones próximas 4 semanas".
- Tab **Sesiones**: lista de `class_sessions` próximas, editar cupo puntual, cancelar clase entera, ver inscritos y lista de espera.
- En `/usuarios` (admin): campo "Clases por semana" por alumno (`student_plan_limits`).

### Notificaciones
- Reutilizar `send-notification` para:
  - Promoción desde lista de espera.
  - Recordatorio cancelable (opcional, no incluido en este plan).

## Detalles técnicos
- Zona horaria Chile (UTC-4/-3) para todos los cálculos de "24 h" y "<1 h" — calcular en SQL con `(fecha + hora_inicio) AT TIME ZONE 'America/Santiago'`.
- Triggers `update_updated_at_column` en todas las tablas nuevas.
- GRANTs estándar a `authenticated` y `service_role` en cada tabla.
- Tipos regenerados después de la migración.

## Fuera de alcance (no se construye ahora)
- Pago/cobro por clase.
- Asistencia real (check-in con QR) — se asume reservada = asistida salvo cancelación.
- Recordatorios automáticos por cron.
- Reportes históricos de adherencia a clases (puede sumarse luego al dashboard del coach).
