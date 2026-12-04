-- RutaU versión 2: mejoras que salieron de la validación del MVP (Tabla 19 del documento)

-- Verificación del correo electrónico (mejora 6)
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS correo_verificado_en TIMESTAMPTZ;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS verificacion_hash VARCHAR(64);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS verificacion_expira TIMESTAMPTZ;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS verificacion_enviada_en TIMESTAMPTZ;

-- Sincronización del calendario del aula virtual por enlace (mejora 3)
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS ics_url VARCHAR(600);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS ics_sincronizado_en TIMESTAMPTZ;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS ics_error VARCHAR(300);

-- Tutorial de primer uso (mejora 1)
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS tutorial_visto_en TIMESTAMPTZ;

-- Horas ajustadas por el estudiante (mejora 5): se distingue del valor por defecto del esfuerzo
ALTER TABLE entregas ADD COLUMN IF NOT EXISTS horas_ajustadas BOOLEAN NOT NULL DEFAULT FALSE;

-- Notificaciones en el celular con Web Push (mejora 4)
CREATE TABLE IF NOT EXISTS push_suscripciones (
  id          SERIAL PRIMARY KEY,
  usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  endpoint    TEXT NOT NULL UNIQUE,
  p256dh      VARCHAR(200) NOT NULL,
  auth        VARCHAR(100) NOT NULL,
  dispositivo VARCHAR(160),
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_push_usuario ON push_suscripciones(usuario_id);

-- Configuración del servidor que debe sobrevivir a los reinicios (claves VAPID de Web Push)
CREATE TABLE IF NOT EXISTS configuracion (
  clave       VARCHAR(60) PRIMARY KEY,
  valor       TEXT NOT NULL,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
