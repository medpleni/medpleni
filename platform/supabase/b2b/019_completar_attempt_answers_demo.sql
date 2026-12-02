-- ==============================================================================
-- MEDPLENI B2B — 019_completar_attempt_answers_demo.sql
-- Completa os itens congelados, tentativas e respostas detalhadas (attempt_answers)
-- para TODAS as provas corrigidas da instituição de demonstração (FADEP),
-- cobrindo as 3 modalidades (online, hibrida, papel).
-- Idempotente e aditivo. Reversível por 002_seed_demo_down.sql.
-- ==============================================================================

DO $$
DECLARE
  v_inst_id UUID := '11111111-1111-1111-1111-111111111111';
  v_dirigente_uid UUID := '44444444-4444-4444-4444-444444444444';

  v_class_ids UUID[] := ARRAY[
    '77777777-7777-7777-7777-777777777701'::UUID,
    '77777777-7777-7777-7777-777777777702'::UUID,
    '77777777-7777-7777-7777-777777777703'::UUID,
    '77777777-7777-7777-7777-777777777704'::UUID,
    '77777777-7777-7777-7777-777777777705'::UUID,
    '77777777-7777-7777-7777-777777777706'::UUID,
    '77777777-7777-7777-7777-777777777707'::UUID,
    '77777777-7777-7777-7777-777777777708'::UUID,
    '77777777-7777-7777-7777-777777777709'::UUID,
    '77777777-7777-7777-7777-777777777710'::UUID,
    '77777777-7777-7777-7777-777777777711'::UUID,
    '77777777-7777-7777-7777-777777777712'::UUID
  ];

  v_areas TEXT[] := ARRAY[
    'Clínica Médica',
    'Cirurgia Geral',
    'Ginecologia e Obstetrícia',
    'Pediatria',
    'Medicina de Família e Comunidade',
    'Saúde Coletiva',
    'Saúde Mental'
  ];

  v_q_idx INTEGER;
  v_s_idx INTEGER;
  v_period INTEGER;
  v_item_id UUID;
  v_student_uid UUID;
  v_att_id UUID;
  v_score_raw INTEGER;
  v_score_pct NUMERIC(5,2);
  v_area_name TEXT;
  v_is_correct BOOLEAN;
  v_letter TEXT;

  -- Loop genérico para preencher attempt_answers faltantes de qualquer prova corrigida
  rec_att RECORD;
  rec_item RECORD;
  v_target_correct INTEGER;
  v_rank INTEGER;
BEGIN
  -- 1. Garantir itens congelados (14 questões) nas provas 1, 3 e 4 do seed 018
  -- (somente se a prova existir no banco)
  IF EXISTS (SELECT 1 FROM public.assessment_versions WHERE id = 'bbbb1111-1111-1111-1111-000000000001') THEN
    FOR v_q_idx IN 1..14 LOOP
      v_item_id := ('dddd1111-1111-1111-1111-' || LPAD(v_q_idx::TEXT, 12, '0'))::UUID;
      v_area_name := v_areas[((v_q_idx - 1) % 7) + 1];
      INSERT INTO public.assessment_items (
        id, version_id, order_index, frozen_statement, frozen_options,
        frozen_correct_letter, frozen_explanation, frozen_area, status, weight
      ) VALUES (
        v_item_id, 'bbbb1111-1111-1111-1111-000000000001', v_q_idx,
        'Questão ' || v_q_idx || ' — 1ª Etapa (Ciclo Básico / ' || v_area_name || ')',
        '[{"letter": "A", "text": "Alternativa A", "is_correct": true}, {"letter": "B", "text": "Alternativa B", "is_correct": false}, {"letter": "C", "text": "Alternativa C", "is_correct": false}, {"letter": "D", "text": "Alternativa D", "is_correct": false}]'::jsonb,
        'A', 'Comentário pedagógico da 1ª etapa.', v_area_name, 'valido', 1.0
      ) ON CONFLICT (id) DO NOTHING;
    END LOOP;

    -- Tentativas para 4º Período (P4) no Exame 1 (online)
    FOR v_s_idx IN 1..20 LOOP
      v_student_uid := ('88888888-8888-8888-0400-' || LPAD(v_s_idx::TEXT, 12, '0'))::UUID;
      v_att_id := ('eeee1111-0004-1111-1111-' || LPAD(v_s_idx::TEXT, 12, '0'))::UUID;
      v_score_raw := GREATEST(5, LEAST(13, 7 + ((v_s_idx * 3) % 5) - 1));
      v_score_pct := ROUND((v_score_raw::NUMERIC / 14.0) * 100.0, 2);
      INSERT INTO public.attempts (
        id, assessment_id, version_id, student_user_id, class_group_id,
        modality, status, score_raw, score_percentage, started_at, submitted_at
      ) VALUES (
        v_att_id, 'aaaa1111-1111-1111-1111-000000000001', 'bbbb1111-1111-1111-1111-000000000001',
        v_student_uid, v_class_ids[4], 'online', 'finalizada', v_score_raw, v_score_pct,
        '2026-04-12 08:05:00-03', '2026-04-12 11:20:00-03'
      ) ON CONFLICT (id) DO NOTHING;
    END LOOP;
  END IF;

  IF EXISTS (SELECT 1 FROM public.assessment_versions WHERE id = 'bbbb3333-3333-3333-3333-000000000003') THEN
    FOR v_q_idx IN 1..14 LOOP
      v_item_id := ('dddd3333-3333-3333-3333-' || LPAD(v_q_idx::TEXT, 12, '0'))::UUID;
      v_area_name := v_areas[((v_q_idx - 1) % 7) + 1];
      INSERT INTO public.assessment_items (
        id, version_id, order_index, frozen_statement, frozen_options,
        frozen_correct_letter, frozen_explanation, frozen_area, status, weight
      ) VALUES (
        v_item_id, 'bbbb3333-3333-3333-3333-000000000003', v_q_idx,
        'Questão ' || v_q_idx || ' — 2ª Etapa (Ciclo Clínico / ' || v_area_name || ')',
        '[{"letter": "A", "text": "Alternativa A", "is_correct": true}, {"letter": "B", "text": "Alternativa B", "is_correct": false}, {"letter": "C", "text": "Alternativa C", "is_correct": false}, {"letter": "D", "text": "Alternativa D", "is_correct": false}]'::jsonb,
        'A', 'Comentário pedagógico da 2ª etapa.', v_area_name, 'valido', 1.0
      ) ON CONFLICT (id) DO NOTHING;
    END LOOP;

    -- Tentativas para 8º Período (P8) no Exame 3 (online)
    FOR v_s_idx IN 1..20 LOOP
      v_student_uid := ('88888888-8888-8888-0800-' || LPAD(v_s_idx::TEXT, 12, '0'))::UUID;
      v_att_id := ('eeee3333-0008-3333-3333-' || LPAD(v_s_idx::TEXT, 12, '0'))::UUID;
      v_score_raw := GREATEST(6, LEAST(14, 9 + ((v_s_idx * 5) % 4) - 1));
      v_score_pct := ROUND((v_score_raw::NUMERIC / 14.0) * 100.0, 2);
      INSERT INTO public.attempts (
        id, assessment_id, version_id, student_user_id, class_group_id,
        modality, status, score_raw, score_percentage, started_at, submitted_at
      ) VALUES (
        v_att_id, 'aaaa3333-3333-3333-3333-000000000003', 'bbbb3333-3333-3333-3333-000000000003',
        v_student_uid, v_class_ids[8], 'online', 'finalizada', v_score_raw, v_score_pct,
        '2026-09-15 08:05:00-03', '2026-09-15 11:30:00-03'
      ) ON CONFLICT (id) DO NOTHING;
    END LOOP;
  END IF;

  IF EXISTS (SELECT 1 FROM public.assessment_versions WHERE id = 'bbbb4444-4444-4444-4444-000000000004') THEN
    FOR v_q_idx IN 1..14 LOOP
      v_item_id := ('dddd4444-4444-4444-4444-' || LPAD(v_q_idx::TEXT, 12, '0'))::UUID;
      v_area_name := v_areas[((v_q_idx - 1) % 7) + 1];
      INSERT INTO public.assessment_items (
        id, version_id, order_index, frozen_statement, frozen_options,
        frozen_correct_letter, frozen_explanation, frozen_area, status, weight
      ) VALUES (
        v_item_id, 'bbbb4444-4444-4444-4444-000000000004', v_q_idx,
        'Questão ' || v_q_idx || ' — Prova Presencial Impressa OMR (' || v_area_name || ')',
        '[{"letter": "A", "text": "Alternativa A", "is_correct": true}, {"letter": "B", "text": "Alternativa B", "is_correct": false}, {"letter": "C", "text": "Alternativa C", "is_correct": false}, {"letter": "D", "text": "Alternativa D", "is_correct": false}]'::jsonb,
        'A', 'Comentário da prova presencial impressa.', v_area_name, 'valido', 1.0
      ) ON CONFLICT (id) DO NOTHING;
    END LOOP;

    -- Tentativas em PAPEL (OMR) para P3 e P8 no Exame 4
    FOREACH v_period IN ARRAY ARRAY[3, 8] LOOP
      FOR v_s_idx IN 1..20 LOOP
        v_student_uid := ('88888888-8888-8888-' || LPAD(v_period::TEXT, 2, '0') || '00-' || LPAD(v_s_idx::TEXT, 12, '0'))::UUID;
        v_att_id := ('eeee4444-' || LPAD(v_period::TEXT, 4, '0') || '-4444-4444-' || LPAD(v_s_idx::TEXT, 12, '0'))::UUID;
        v_score_raw := GREATEST(6, LEAST(14, 8 + (v_period / 3) + ((v_s_idx * 3) % 4) - 1));
        v_score_pct := ROUND((v_score_raw::NUMERIC / 14.0) * 100.0, 2);
        INSERT INTO public.attempts (
          id, assessment_id, version_id, student_user_id, class_group_id,
          modality, status, score_raw, score_percentage, started_at, submitted_at
        ) VALUES (
          v_att_id, 'aaaa4444-4444-4444-4444-000000000004', 'bbbb4444-4444-4444-4444-000000000004',
          v_student_uid, v_class_ids[v_period], 'papel', 'finalizada', v_score_raw, v_score_pct,
          '2026-10-18 08:00:00-03', '2026-10-18 12:00:00-03'
        ) ON CONFLICT (id) DO NOTHING;
      END LOOP;
    END LOOP;
  END IF;

  -- 2. Para TODA tentativa finalizada de TODA prova corrigida da FADEP,
  -- garante que exista 1 linha em attempt_answers para cada assessment_item da versão.
  FOR rec_att IN
    SELECT
      att.id AS attempt_id,
      att.version_id,
      att.score_raw,
      att.modality,
      COALESCE(att.score_raw, 0)::INTEGER AS target_hits
    FROM public.attempts att
    JOIN public.assessments a ON a.id = att.assessment_id
    WHERE a.institution_id = v_inst_id
      AND a.status = 'corrigida'
      AND att.status = 'finalizada'
  LOOP
    v_rank := 0;
    FOR rec_item IN
      SELECT id, frozen_correct_letter, order_index
      FROM public.assessment_items
      WHERE version_id = rec_att.version_id
      ORDER BY order_index ASC
    LOOP
      v_rank := v_rank + 1;
      v_is_correct := (v_rank <= rec_att.target_hits);
      IF v_is_correct THEN
        v_letter := COALESCE(NULLIF(rec_item.frozen_correct_letter, ''), 'A');
      ELSE
        v_letter := CASE (v_rank % 3)
          WHEN 0 THEN 'B'
          WHEN 1 THEN 'C'
          ELSE 'D'
        END;
        IF v_letter = rec_item.frozen_correct_letter THEN
          v_letter := 'E';
        END IF;
      END IF;

      INSERT INTO public.attempt_answers (
        attempt_id,
        assessment_item_id,
        marked_form_letter,
        marked_base_letter,
        is_correct,
        origin
      ) VALUES (
        rec_att.attempt_id,
        rec_item.id,
        v_letter,
        v_letter,
        v_is_correct,
        CASE rec_att.modality
          WHEN 'papel' THEN 'folha_lida'
          WHEN 'hibrida' THEN 'digitacao'
          ELSE 'online'
        END
      )
      ON CONFLICT (attempt_id, assessment_item_id) DO NOTHING;
    END LOOP;
  END LOOP;

  RAISE NOTICE '019_completar_attempt_answers_demo: respostas por aluno e questão garantidas para todas as provas corrigidas (online, hibrida, papel).';
END $$;
