-- ==============================================================================
-- MEDPLENI B2B — 020_decision_zone_config.sql
-- Configura os limites da Zona de Decisão (padrão 51% a 63%) no settings JSONB
-- das instituições, preservando o cut_score (60%) e as faixas do mapa de calor.
-- Aditivo e idempotente.
-- ==============================================================================

UPDATE public.institutions
SET settings = jsonb_set(
  jsonb_set(
    COALESCE(settings, '{}'::jsonb),
    '{decision_zone_min}',
    COALESCE(settings->'decision_zone_min', '51'::jsonb),
    true
  ),
  '{decision_zone_max}',
  COALESCE(settings->'decision_zone_max', '63'::jsonb),
  true
)
WHERE settings->'decision_zone_min' IS NULL
   OR settings->'decision_zone_max' IS NULL;
