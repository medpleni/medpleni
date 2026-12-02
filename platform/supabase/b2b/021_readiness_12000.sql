-- ==============================================================================
-- MEDPLENI B2B — 021_readiness_12000.sql
-- Atualiza a referência inicial de volume de questões na Prontidão de 10.000
-- para 12.000 questões no ano (quando ainda estiver no valor antigo 10000).
-- Aditivo e idempotente.
-- ==============================================================================

UPDATE public.institutions
SET settings = jsonb_set(
  settings,
  '{readiness,minQuestionsYear}',
  '12000'::jsonb,
  true
)
WHERE (settings->'readiness'->>'minQuestionsYear')::INTEGER = 10000;
