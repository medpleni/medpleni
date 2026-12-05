"use client";

import React, { useState, useTransition, useMemo } from "react";
import type {
  ReadinessConfig,
  StudentReadinessEvaluation,
  ClassReadinessDistribution,
} from "@/lib/b2b/readiness";
import { READINESS_DISCLAIMER_TEXT } from "@/lib/b2b/readiness";
import {
  saveReadinessConfigAction,
  recordReadinessSnapshotAction,
} from "@/lib/b2b/readiness-actions";

interface ProntidaoClientProps {
  institutionName: string;
  config: ReadinessConfig;
  classes: Array<{ id: string; label: string; period: number }>;
  distributions: ClassReadinessDistribution[];
  allStudents: StudentReadinessEvaluation[];
  userRole: string;
}

export default function ProntidaoClient({
  institutionName,
  config: initialConfig,
  classes,
  distributions,
  allStudents,
  userRole,
}: ProntidaoClientProps) {
  const isAuthorized = userRole === "dirigente" || userRole === "coordenador";
  const [config, setConfig] = useState<ReadinessConfig>(initialConfig);
  const [selectedClassId, setSelectedClassId] = useState<string>("todas");
  const [selectedLevel, setSelectedLevel] = useState<string>("todos");
  const [searchStudent, setSearchStudent] = useState<string>("");

  // Estados para edição de parâmetros
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [tempConfig, setTempConfig] = useState<ReadinessConfig>(initialConfig);
  const [isPendingConfig, startConfigTransition] = useTransition();

  // Estado para salvar snapshot histórico
  const [snapshotFeedback, setSnapshotFeedback] = useState<string | null>(null);
  const [isPendingSnapshot, startSnapshotTransition] = useTransition();

  // Aluno selecionado para modal de detalhe
  const [detailStudent, setDetailStudent] = useState<StudentReadinessEvaluation | null>(null);

  // Turma atual selecionada
  const activeDistribution = useMemo(() => {
    if (selectedClassId === "todas") {
      const high = allStudents.filter((s) => s.level === "alto").length;
      const medium = allStudents.filter((s) => s.level === "medio").length;
      const low = allStudents.filter((s) => s.level === "baixo").length;
      const total = allStudents.length;

      return {
        classGroupId: "todas",
        classGroupLabel: "Todas as Turmas",
        isConfigured: config.volumeRuleEnabled || config.consistencyRuleEnabled,
        totalStudents: total,
        highCount: high,
        mediumCount: medium,
        lowCount: low,
        highPercent: total > 0 ? Math.round((high / total) * 1000) / 10 : 0,
        mediumPercent: total > 0 ? Math.round((medium / total) * 1000) / 10 : 0,
        lowPercent: total > 0 ? Math.round((low / total) * 1000) / 10 : 0,
        students: allStudents,
      };
    }
    return (
      distributions.find((d) => d.classGroupId === selectedClassId) || {
        classGroupId: selectedClassId,
        classGroupLabel: "Turma",
        isConfigured: config.volumeRuleEnabled || config.consistencyRuleEnabled,
        totalStudents: 0,
        highCount: 0,
        mediumCount: 0,
        lowCount: 0,
        highPercent: 0,
        mediumPercent: 0,
        lowPercent: 0,
        students: [],
      }
    );
  }, [selectedClassId, distributions, allStudents, config]);

  // Lista de estudantes filtrada
  const filteredStudents = useMemo(() => {
    return activeDistribution.students.filter((st) => {
      if (selectedLevel !== "todos" && st.level !== selectedLevel) {
        return false;
      }
      if (
        searchStudent.trim() &&
        !st.studentName.toLowerCase().includes(searchStudent.toLowerCase()) &&
        !st.registration.includes(searchStudent)
      ) {
        return false;
      }
      return true;
    });
  }, [activeDistribution, selectedLevel, searchStudent]);

  const handleSaveConfig = () => {
    startConfigTransition(async () => {
      const res = await saveReadinessConfigAction(tempConfig);
      if (res.success) {
        setConfig(tempConfig);
        setIsConfigModalOpen(false);
      }
    });
  };

  const handleCreateSnapshot = () => {
    startSnapshotTransition(async () => {
      const res = await recordReadinessSnapshotAction(allStudents, 2026);
      if (res.success) {
        setSnapshotFeedback(`Snapshot histórico registrado com sucesso (${res.count} estudantes gravados).`);
        setTimeout(() => setSnapshotFeedback(null), 4000);
      }
    });
  };

  const isConfigured = Boolean(
    (config.volumeRuleEnabled && config.minQuestionsYear && config.minQuestionsYear > 0) ||
      (config.consistencyRuleEnabled &&
        config.minScorePercent &&
        config.minScorePercent > 0 &&
        config.minExamsCount &&
        config.minExamsCount > 0)
  );

  return (
    <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "8px 0 40px" }} className="space-y-6">
      {/* ── 1. CABEÇALHO DO MÓDULO ── */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: "16px",
          paddingBottom: "16px",
          borderBottom: "1px solid var(--card-border)",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <h1 style={{ fontSize: "22px", fontWeight: 700, margin: 0, color: "var(--heading-color)" }}>
              Indicador de Prontidão Acadêmica
            </h1>
            <span
              style={{
                fontSize: "10px",
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: "9999px",
                background: "var(--pulso-dim)",
                color: "var(--pulso)",
                textTransform: "uppercase",
              }}
            >
              Metodologia por Regras (Dr. Filipe)
            </span>
          </div>
          <p style={{ margin: 0, fontSize: "13px", color: "var(--chumbo)" }}>
            {institutionName} · Critérios transparentes de esforço e desempenho acordados pela instituição.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {isAuthorized && (
            <button
              onClick={() => {
                setTempConfig(config);
                setIsConfigModalOpen(true);
              }}
              style={{
                padding: "8px 14px",
                fontSize: "12px",
                fontWeight: 600,
                borderRadius: "8px",
                border: "1px solid var(--card-border)",
                background: "var(--card-bg)",
                color: "var(--heading-color)",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                boxShadow: "var(--card-shadow)",
              }}
            >
              <span>⚙️</span> Configurar Regras e Metas
            </button>
          )}
          {isAuthorized && isConfigured && (
            <button
              onClick={handleCreateSnapshot}
              disabled={isPendingSnapshot}
              style={{
                padding: "8px 16px",
                fontSize: "12px",
                fontWeight: 600,
                borderRadius: "8px",
                border: "none",
                background: "var(--pulso)",
                color: "#FFFFFF",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                boxShadow: "0 2px 4px rgba(0, 194, 168, 0.25)",
                opacity: isPendingSnapshot ? 0.6 : 1,
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                <polyline points="17 21 17 13 7 13 7 21" />
                <polyline points="7 3 7 8 15 8" />
              </svg>
              {isPendingSnapshot ? "Gravando..." : "Gravar Snapshot para Calibração"}
            </button>
          )}
        </div>
      </div>

      {snapshotFeedback && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-semibold animate-fadeIn">
          ✓ {snapshotFeedback}
        </div>
      )}

      {/* ── 2. AVISO METODOLÓGICO OBRIGATÓRIO (TEXTO FIXO) ── */}
      <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/20 shadow-sm flex items-start gap-3">
        <div className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 flex items-center justify-center shrink-0 font-bold text-xs">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
        </div>
        <p className="text-xs text-blue-900 dark:text-blue-200/90 leading-relaxed font-medium">
          {READINESS_DISCLAIMER_TEXT}
        </p>
      </div>

      {/* ── 3. SE OS PARÂMETROS ESTIVEREM EM BRANCO: NÃO EXIBE O INDICADOR ── */}
      {!isConfigured ? (
        <div className="p-12 text-center rounded-xl border-2 border-dashed border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-sm space-y-3">
          <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto text-muted-foreground">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M2 12h20" />
              <path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6" />
              <path d="M6 12V7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5" />
            </svg>
          </div>
          <h2 className="text-base font-bold text-gray-900 dark:text-white">
            Indicador de Prontidão Não Configurado
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xl mx-auto leading-relaxed">
            Nenhum parâmetro de esforço ou consistência foi definido para a instituição. Conforme a
            especificação, os dados não são exibidos com valores fictícios para evitar falsa precisão.
            Defina a meta de questões e/ou a quantidade de simulados planejados nas configurações para
            ativar o painel.
          </p>
          {isAuthorized && (
            <button
              onClick={() => {
                setTempConfig(config);
                setIsConfigModalOpen(true);
              }}
              className="mt-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs shadow-sm transition-colors"
            >
              Definir Parâmetros de Prontidão Agora
            </button>
          )}
        </div>
      ) : (
        <>
          {/* ── 4. REGRAS ATIVAS ESCRITAS NA TELA (TRANSPARÊNCIA TOTAL) ── */}
          <div
            style={{
              padding: "18px 20px",
              borderRadius: "14px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              boxShadow: "var(--card-shadow)",
              fontSize: "12px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <span style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "13px" }}>
              Regras Definidas pela Instituição para o Ciclo Atual:
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: "12px" }}>
              {config.volumeRuleEnabled && config.minQuestionsYear ? (
                <div
                  style={{
                    padding: "14px 16px",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    border: "1px solid var(--card-border)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <div style={{ fontWeight: 700, color: "var(--pulso)" }}>
                    1. Meta de Volume de Treino (Ativa)
                  </div>
                  <div style={{ color: "var(--chumbo)", lineHeight: 1.5 }}>
                    Aluno deve responder pelo menos{" "}
                    <strong style={{ color: "var(--heading-color)" }}>
                      {config.minQuestionsYear.toLocaleString("pt-BR")} questões
                    </strong>{" "}
                    no ano letivo (plataforma B2C + simulados B2B).
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    padding: "14px 16px",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    border: "1px dashed var(--card-border)",
                    color: "var(--chumbo)",
                    fontStyle: "italic",
                  }}
                >
                  1. Regra de Volume: Desligada ou sem meta definida
                </div>
              )}

              {config.consistencyRuleEnabled &&
              config.minScorePercent &&
              config.minExamsCount ? (
                <div
                  style={{
                    padding: "14px 16px",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    border: "1px solid var(--card-border)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <div style={{ fontWeight: 700, color: "var(--pulso)" }}>
                    2. Meta de Consistência em Simulados (Ativa)
                  </div>
                  <div style={{ color: "var(--chumbo)", lineHeight: 1.5 }}>
                    Aluno deve manter pelo menos{" "}
                    <strong style={{ color: "var(--heading-color)" }}>
                      {config.minScorePercent}% de acerto
                    </strong>{" "}
                    em pelo menos{" "}
                    <strong style={{ color: "var(--heading-color)" }}>
                      {config.minExamsCount} simulados
                    </strong>{" "}
                    aplicados no ano.
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    padding: "14px 16px",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    border: "1px dashed var(--card-border)",
                    color: "var(--chumbo)",
                    fontStyle: "italic",
                  }}
                >
                  2. Regra de Consistência: Desligada (em branco até a faculdade definir o cronograma)
                </div>
              )}
            </div>
            <div style={{ fontSize: "11px", color: "var(--chumbo)" }}>
              Visibilidade para os estudantes:{" "}
              <strong style={{ color: "var(--heading-color)" }}>
                {config.showToStudents ? "Habilitada (visível no portal do aluno)" : "Oculta (apenas gestão e docentes)"}
              </strong>
            </div>
          </div>

          {/* ── 5. DISTRIBUIÇÃO DA TURMA NOS 3 NÍVEIS ── */}
          <div
            style={{
              marginTop: "18px",
              padding: "20px 24px",
              borderRadius: "16px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              boxShadow: "var(--card-shadow)",
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                borderBottom: "1px solid var(--card-border)",
                paddingBottom: "14px",
              }}
            >
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                  Distribuição de Prontidão: {activeDistribution.classGroupLabel}
                </h2>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                  Total de {activeDistribution.totalStudents} alunos avaliados no ciclo
                </p>
              </div>

              {/* Seletor de Turma */}
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <label style={{ fontSize: "12px", color: "var(--chumbo)", fontWeight: 500 }}>Filtrar Turma:</label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  style={{
                    fontSize: "12px",
                    padding: "7px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    color: "var(--heading-color)",
                    fontWeight: 600,
                  }}
                >
                  <option value="todas">Todas as Turmas ({allStudents.length})</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} ({c.period}º P)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 3 CARDS DE NÍVEIS NEUTROS */}
            {activeDistribution.totalStudents === 0 ? (
              <div
                style={{
                  padding: "32px 16px",
                  borderRadius: "12px",
                  border: "1px dashed var(--card-border)",
                  background: "var(--input-bg)",
                  textAlign: "center",
                  fontSize: "13px",
                  color: "var(--chumbo)",
                }}
              >
                Sem dados de alunos ou avaliações registradas para calcular a prontidão neste filtro.
              </div>
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3" style={{ gap: "14px" }}>
              {/* Nível Alto */}
              <div
                style={{
                  padding: "16px",
                  borderRadius: "12px",
                  border: "1px solid rgba(16, 185, 129, 0.3)",
                  background: "rgba(16, 185, 129, 0.06)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#047857", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    {config.levelLabels.high || "No caminho"}
                  </span>
                  <span style={{ fontSize: "12px", fontWeight: 700, color: "#059669" }}>
                    {activeDistribution.highPercent}%
                  </span>
                </div>
                <div style={{ fontSize: "24px", fontWeight: 800, color: "#065F46" }}>
                  {activeDistribution.highCount} alunos
                </div>
                <p style={{ fontSize: "11px", color: "#047857", margin: 0 }}>
                  Cumpre integralmente as regras ativas de prontidão.
                </p>
              </div>

              {/* Nível Médio */}
              <div
                style={{
                  padding: "16px",
                  borderRadius: "12px",
                  border: "1px solid rgba(245, 158, 11, 0.35)",
                  background: "rgba(245, 158, 11, 0.08)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#B45309", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    {config.levelLabels.medium || "Em atenção"}
                  </span>
                  <span style={{ fontSize: "12px", fontWeight: 700, color: "#D97706" }}>
                    {activeDistribution.mediumPercent}%
                  </span>
                </div>
                <div style={{ fontSize: "24px", fontWeight: 800, color: "#92400E" }}>
                  {activeDistribution.mediumCount} alunos
                </div>
                <p style={{ fontSize: "11px", color: "#B45309", margin: 0 }}>
                  Cumpre parcialmente (volume atingido ou simulados parciais).
                </p>
              </div>

              {/* Nível Baixo */}
              <div
                style={{
                  padding: "16px",
                  borderRadius: "12px",
                  border: "1px solid rgba(244, 63, 94, 0.3)",
                  background: "rgba(244, 63, 94, 0.06)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#BE123C", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    {config.levelLabels.low || "Distante"}
                  </span>
                  <span style={{ fontSize: "12px", fontWeight: 700, color: "#E11D48" }}>
                    {activeDistribution.lowPercent}%
                  </span>
                </div>
                <div style={{ fontSize: "24px", fontWeight: 800, color: "#9F1239" }}>
                  {activeDistribution.lowCount} alunos
                </div>
                <p style={{ fontSize: "11px", color: "#BE123C", margin: 0 }}>
                  Abaixo das metas de esforço e consistência acordadas.
                </p>
              </div>
            </div>
            )}

            {/* BARRA TRICOLOR DE DISTRIBUIÇÃO */}
            <div style={{ paddingTop: "4px" }}>
              <div
                style={{
                  width: "100%",
                  height: "12px",
                  borderRadius: "9999px",
                  background: "var(--input-bg)",
                  border: "1px solid var(--card-border)",
                  display: "flex",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{ width: `${activeDistribution.highPercent}%`, background: "#059669" }}
                  title={`${config.levelLabels.high}: ${activeDistribution.highPercent}%`}
                />
                <div
                  style={{ width: `${activeDistribution.mediumPercent}%`, background: "#F59E0B" }}
                  title={`${config.levelLabels.medium}: ${activeDistribution.mediumPercent}%`}
                />
                <div
                  style={{ width: `${activeDistribution.lowPercent}%`, background: "#F43F5E" }}
                  title={`${config.levelLabels.low}: ${activeDistribution.lowPercent}%`}
                />
              </div>
            </div>
          </div>

          {/* ── 6. LISTA INDIVIDUAL DE ESTUDANTES E METAS ABERTAS ── */}
          <div
            style={{
              marginTop: "18px",
              borderRadius: "16px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              boxShadow: "var(--card-shadow)",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              padding: "20px 24px",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
                {/* Filtro de Nível */}
                <select
                  value={selectedLevel}
                  onChange={(e) => setSelectedLevel(e.target.value)}
                  style={{
                    fontSize: "12px",
                    padding: "8px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    color: "var(--heading-color)",
                    fontWeight: 600,
                  }}
                >
                  <option value="todos">Todos os Níveis ({activeDistribution.students.length})</option>
                  <option value="alto">{config.levelLabels.high} ({activeDistribution.highCount})</option>
                  <option value="medio">{config.levelLabels.medium} ({activeDistribution.mediumCount})</option>
                  <option value="baixo">{config.levelLabels.low} ({activeDistribution.lowCount})</option>
                </select>

                {/* Busca Aluno */}
                <input
                  type="text"
                  placeholder="Buscar estudante ou RA..."
                  value={searchStudent}
                  onChange={(e) => setSearchStudent(e.target.value)}
                  style={{
                    fontSize: "12px",
                    padding: "8px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    color: "var(--heading-color)",
                    width: "240px",
                    maxWidth: "100%",
                  }}
                />
              </div>

              <div style={{ fontSize: "12px", color: "var(--chumbo)" }}>
                Mostrando <strong style={{ color: "var(--heading-color)" }}>{filteredStudents.length}</strong> de{" "}
                {activeDistribution.students.length} estudantes
              </div>
            </div>

            <div style={{ overflowX: "auto", border: "1px solid var(--card-border)", borderRadius: "12px" }}>
              <table style={{ width: "100%", textAlign: "left", borderCollapse: "collapse", fontSize: "12px" }}>
                <thead>
                  <tr
                    style={{
                      background: "var(--table-header-bg, var(--input-bg))",
                      borderBottom: "1px solid var(--card-border)",
                      color: "var(--chumbo)",
                      fontWeight: 700,
                    }}
                  >
                    <th style={{ padding: "12px 14px" }}>Estudante</th>
                    <th style={{ padding: "12px 10px" }}>Turma</th>
                    <th style={{ padding: "12px 12px", textAlign: "center" }}>Nível Atual</th>
                    <th style={{ padding: "12px 12px", textAlign: "center" }}>Volume no Ano</th>
                    <th style={{ padding: "12px 12px", textAlign: "center" }}>Simulados Qualificados</th>
                    <th style={{ padding: "12px 14px" }}>O que Cumpre &amp; Quanto Falta</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: "32px 16px", textAlign: "center", color: "var(--chumbo)" }}>
                        Nenhum estudante encontrado para os filtros selecionados (sem dados).
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((st, idx) => {
                      const badgeBg =
                        st.level === "alto"
                          ? "rgba(16, 185, 129, 0.14)"
                          : st.level === "medio"
                          ? "rgba(245, 158, 11, 0.16)"
                          : "rgba(244, 63, 94, 0.14)";
                      const badgeColor =
                        st.level === "alto"
                          ? "#059669"
                          : st.level === "medio"
                          ? "#B45309"
                          : "#BE123C";

                      return (
                        <tr
                          key={st.studentUserId}
                          style={{ borderTop: idx > 0 ? "1px solid var(--card-border)" : "none" }}
                        >
                          <td style={{ padding: "12px 14px", fontWeight: 600, color: "var(--heading-color)" }}>
                            <button
                              onClick={() => setDetailStudent(st)}
                              style={{
                                background: "transparent",
                                border: "none",
                                padding: 0,
                                fontWeight: 700,
                                color: "var(--heading-color)",
                                textAlign: "left",
                                cursor: "pointer",
                                fontSize: "12px",
                              }}
                            >
                              {st.studentName}
                            </button>
                            <div style={{ fontSize: "10px", color: "var(--chumbo)", fontWeight: 400 }}>
                              RA: {st.registration}
                            </div>
                          </td>
                          <td style={{ padding: "12px 10px", color: "var(--chumbo)", whiteSpace: "nowrap" }}>
                            {st.classGroupLabel}
                          </td>
                          <td style={{ padding: "12px 12px", textAlign: "center", whiteSpace: "nowrap" }}>
                            <span
                              style={{
                                padding: "4px 10px",
                                borderRadius: "9999px",
                                fontSize: "11px",
                                fontWeight: 700,
                                background: badgeBg,
                                color: badgeColor,
                              }}
                            >
                              {st.levelLabel}
                            </span>
                          </td>
                          <td style={{ padding: "12px 12px", textAlign: "center" }}>
                            {st.volumeRuleActive && st.volumeTarget ? (
                              <div>
                                <span style={{ fontWeight: 700, color: "var(--heading-color)" }}>
                                  {st.questionsAnswered.toLocaleString("pt-BR")}
                                </span>
                                <span style={{ fontSize: "10px", color: "var(--chumbo)", display: "block" }}>
                                  Meta: {st.volumeTarget.toLocaleString("pt-BR")} ({st.volumeProgressPercent}%)
                                </span>
                              </div>
                            ) : (
                              <span style={{ color: "var(--chumbo)" }}>—</span>
                            )}
                          </td>
                          <td style={{ padding: "12px 12px", textAlign: "center" }}>
                            {st.consistencyRuleActive && st.consistencyTargetExams ? (
                              <div>
                                <span style={{ fontWeight: 700, color: "var(--heading-color)" }}>
                                  {st.qualifyingExamsCount} de {st.consistencyTargetExams}
                                </span>
                                <span style={{ fontSize: "10px", color: "var(--chumbo)", display: "block" }}>
                                  com nota ≥ {st.consistencyTargetScore}%
                                </span>
                              </div>
                            ) : (
                              <span style={{ color: "var(--chumbo)" }}>—</span>
                            )}
                          </td>
                          <td style={{ padding: "12px 14px" }}>
                            <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--heading-color)" }}>
                              {st.rulesFulfilledSummary}
                            </div>
                            <div style={{ fontSize: "10px", color: "var(--pulso)", paddingTop: "2px", fontWeight: 500 }}>
                              {st.missingRequirementsText}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ── 7. MODAL DE DETALHE INDIVIDUAL DO ALUNO ── */}
      {detailStudent && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            background: "rgba(10, 14, 24, 0.65)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              maxWidth: "540px",
              width: "100%",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "16px 22px",
                borderBottom: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div>
                <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                  Prontidão Acadêmica: {detailStudent.studentName}
                </h3>
                <p style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                  {detailStudent.classGroupLabel} · RA: {detailStudent.registration}
                </p>
              </div>
              <button
                onClick={() => setDetailStudent(null)}
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "8px",
                  border: "1px solid var(--card-border)",
                  background: "var(--card-bg)",
                  color: "var(--chumbo)",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: "20px 22px", display: "flex", flexDirection: "column", gap: "14px", fontSize: "12px" }}>
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: "12px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                }}
              >
                <div>
                  <span style={{ color: "var(--chumbo)", fontSize: "10px", display: "block", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700 }}>
                    Classificação Atual
                  </span>
                  <span style={{ fontSize: "16px", fontWeight: 800, color: "var(--heading-color)", display: "block", marginTop: "2px" }}>
                    {detailStudent.levelLabel}
                  </span>
                </div>
                <span style={{ fontSize: "12px", color: "var(--pulso)", fontWeight: 600 }}>
                  {detailStudent.rulesFulfilledSummary}
                </span>
              </div>

              {/* Critério 1: Volume */}
              {detailStudent.volumeRuleActive && (
                <div
                  style={{
                    padding: "14px 16px",
                    borderRadius: "12px",
                    border: "1px solid var(--card-border)",
                    background: "var(--card-bg)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span style={{ fontWeight: 700, color: "var(--heading-color)" }}>
                      1. Critério de Volume de Treino
                    </span>
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        padding: "3px 9px",
                        borderRadius: "9999px",
                        background: detailStudent.volumeFulfilled ? "rgba(16, 185, 129, 0.14)" : "rgba(245, 158, 11, 0.16)",
                        color: detailStudent.volumeFulfilled ? "#059669" : "#B45309",
                      }}
                    >
                      {detailStudent.volumeFulfilled ? "Cumprido" : "Pendente"}
                    </span>
                  </div>
                  <div style={{ color: "var(--chumbo)" }}>
                    {detailStudent.questionsAnswered.toLocaleString("pt-BR")} de{" "}
                    {detailStudent.volumeTarget?.toLocaleString("pt-BR")} questões respondidas (
                    {detailStudent.volumeProgressPercent}%)
                  </div>
                  {!detailStudent.volumeFulfilled && (
                    <div style={{ fontSize: "11px", color: "#B45309", fontWeight: 600 }}>
                      Faltam {detailStudent.volumeRemaining.toLocaleString("pt-BR")} questões para a meta anual.
                    </div>
                  )}
                </div>
              )}

              {/* Critério 2: Consistência em Simulados */}
              {detailStudent.consistencyRuleActive && (
                <div
                  style={{
                    padding: "14px 16px",
                    borderRadius: "12px",
                    border: "1px solid var(--card-border)",
                    background: "var(--card-bg)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span style={{ fontWeight: 700, color: "var(--heading-color)" }}>
                      2. Critério de Consistência em Simulados
                    </span>
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        padding: "3px 9px",
                        borderRadius: "9999px",
                        background: detailStudent.consistencyFulfilled ? "rgba(16, 185, 129, 0.14)" : "rgba(245, 158, 11, 0.16)",
                        color: detailStudent.consistencyFulfilled ? "#059669" : "#B45309",
                      }}
                    >
                      {detailStudent.consistencyFulfilled ? "Cumprido" : "Pendente"}
                    </span>
                  </div>
                  <div style={{ color: "var(--chumbo)" }}>
                    {detailStudent.qualifyingExamsCount} simulado(s) com nota ≥{" "}
                    {detailStudent.consistencyTargetScore}% (Meta:{" "}
                    {detailStudent.consistencyTargetExams} simulados).
                  </div>
                  {!detailStudent.consistencyFulfilled && (
                    <div style={{ fontSize: "11px", color: "#B45309", fontWeight: 600 }}>
                      Falta(m) {detailStudent.consistencyRemaining} simulado(s) com aproveitamento mínimo.
                    </div>
                  )}
                </div>
              )}

              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "10px",
                  background: "rgba(37, 99, 235, 0.08)",
                  border: "1px solid rgba(37, 99, 235, 0.22)",
                  color: "var(--heading-color)",
                  fontSize: "11px",
                  lineHeight: 1.55,
                }}
              >
                {READINESS_DISCLAIMER_TEXT}
              </div>
            </div>

            <div
              style={{
                padding: "14px 22px",
                borderTop: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                display: "flex",
                justifyContent: "flex-end",
              }}
            >
              <button
                onClick={() => setDetailStudent(null)}
                style={{
                  padding: "8px 16px",
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  fontWeight: 600,
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 8. MODAL DE CONFIGURAÇÃO DE REGRAS E METAS ── */}
      {isConfigModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            background: "rgba(10, 14, 24, 0.65)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              maxWidth: "560px",
              width: "100%",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                padding: "18px 22px",
                borderBottom: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                Configurar Parâmetros de Prontidão
              </h3>
              <button
                onClick={() => setIsConfigModalOpen(false)}
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "8px",
                  border: "1px solid var(--card-border)",
                  background: "var(--card-bg)",
                  color: "var(--chumbo)",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: "20px 22px", display: "flex", flexDirection: "column", gap: "14px", fontSize: "12px", maxHeight: "75vh", overflowY: "auto" }}>
              {/* Regra 1: Volume */}
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: "12px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <label style={{ fontWeight: 700, color: "var(--heading-color)", display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={tempConfig.volumeRuleEnabled}
                    onChange={(e) =>
                      setTempConfig({
                        ...tempConfig,
                        volumeRuleEnabled: e.target.checked,
                      })
                    }
                  />
                  <span>Habilitar Regra de Volume (Questões no Ano)</span>
                </label>

                {tempConfig.volumeRuleEnabled && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px", paddingLeft: "22px" }}>
                    <label style={{ fontSize: "11px", color: "var(--chumbo)" }}>
                      N · Meta de Questões Respondidas no Ano Letivo:
                    </label>
                    <input
                      type="number"
                      step="500"
                      value={tempConfig.minQuestionsYear || ""}
                      placeholder="Ex: 12000"
                      onChange={(e) =>
                        setTempConfig({
                          ...tempConfig,
                          minQuestionsYear: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        border: "1px solid var(--card-border)",
                        borderRadius: "10px",
                        background: "var(--card-bg)",
                        color: "var(--heading-color)",
                        fontWeight: 600,
                        fontSize: "12px",
                      }}
                    />
                    <span style={{ fontSize: "10px", color: "var(--chumbo)" }}>
                      Referência proposta pelo Dr. Filipe: 12.000 questões
                    </span>
                  </div>
                )}
              </div>

              {/* Regra 2: Consistência */}
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: "12px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <label style={{ fontWeight: 700, color: "var(--heading-color)", display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={tempConfig.consistencyRuleEnabled}
                    onChange={(e) =>
                      setTempConfig({
                        ...tempConfig,
                        consistencyRuleEnabled: e.target.checked,
                      })
                    }
                  />
                  <span>Habilitar Regra de Consistência em Simulados</span>
                </label>

                {tempConfig.consistencyRuleEnabled && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px", paddingLeft: "22px" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <label style={{ fontSize: "11px", color: "var(--chumbo)" }}>X · Nota Mínima (%):</label>
                      <input
                        type="number"
                        step="0.5"
                        value={tempConfig.minScorePercent || ""}
                        placeholder="Ex: 60"
                        onChange={(e) =>
                          setTempConfig({
                            ...tempConfig,
                            minScorePercent: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        style={{
                          width: "100%",
                          padding: "8px 12px",
                          border: "1px solid var(--card-border)",
                          borderRadius: "10px",
                          background: "var(--card-bg)",
                          color: "var(--heading-color)",
                          fontWeight: 600,
                          fontSize: "12px",
                        }}
                      />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <label style={{ fontSize: "11px", color: "var(--chumbo)" }}>Y · Qtd de Simulados:</label>
                      <input
                        type="number"
                        min="1"
                        value={tempConfig.minExamsCount || ""}
                        placeholder="Ex: 3"
                        onChange={(e) =>
                          setTempConfig({
                            ...tempConfig,
                            minExamsCount: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        style={{
                          width: "100%",
                          padding: "8px 12px",
                          border: "1px solid var(--card-border)",
                          borderRadius: "10px",
                          background: "var(--card-bg)",
                          color: "var(--heading-color)",
                          fontWeight: 600,
                          fontSize: "12px",
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Rótulos dos 3 Níveis Neutros */}
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: "12px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <span style={{ fontWeight: 700, color: "var(--heading-color)", display: "block" }}>
                  Rótulos Neutros dos 3 Níveis (Escolha Médica)
                </span>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "8px" }}>
                  <div>
                    <label style={{ fontSize: "10px", color: "#059669", fontWeight: 700, display: "block", marginBottom: "4px" }}>Nível Alto:</label>
                    <input
                      type="text"
                      value={tempConfig.levelLabels.high}
                      onChange={(e) =>
                        setTempConfig({
                          ...tempConfig,
                          levelLabels: { ...tempConfig.levelLabels, high: e.target.value },
                        })
                      }
                      style={{
                        width: "100%",
                        padding: "7px 10px",
                        border: "1px solid var(--card-border)",
                        borderRadius: "8px",
                        background: "var(--card-bg)",
                        color: "var(--heading-color)",
                        fontSize: "12px",
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "10px", color: "#D97706", fontWeight: 700, display: "block", marginBottom: "4px" }}>Nível Médio:</label>
                    <input
                      type="text"
                      value={tempConfig.levelLabels.medium}
                      onChange={(e) =>
                        setTempConfig({
                          ...tempConfig,
                          levelLabels: { ...tempConfig.levelLabels, medium: e.target.value },
                        })
                      }
                      style={{
                        width: "100%",
                        padding: "7px 10px",
                        border: "1px solid var(--card-border)",
                        borderRadius: "8px",
                        background: "var(--card-bg)",
                        color: "var(--heading-color)",
                        fontSize: "12px",
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "10px", color: "#E11D48", fontWeight: 700, display: "block", marginBottom: "4px" }}>Nível Baixo:</label>
                    <input
                      type="text"
                      value={tempConfig.levelLabels.low}
                      onChange={(e) =>
                        setTempConfig({
                          ...tempConfig,
                          levelLabels: { ...tempConfig.levelLabels, low: e.target.value },
                        })
                      }
                      style={{
                        width: "100%",
                        padding: "7px 10px",
                        border: "1px solid var(--card-border)",
                        borderRadius: "8px",
                        background: "var(--card-bg)",
                        color: "var(--heading-color)",
                        fontSize: "12px",
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Opção de Exibir para o Aluno */}
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: "12px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                }}
              >
                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontWeight: 600, color: "var(--heading-color)" }}>
                  <input
                    type="checkbox"
                    checked={tempConfig.showToStudents}
                    onChange={(e) =>
                      setTempConfig({
                        ...tempConfig,
                        showToStudents: e.target.checked,
                      })
                    }
                  />
                  <span>Exibir Indicador de Prontidão no Portal do Estudante</span>
                </label>
                <p style={{ fontSize: "10px", color: "var(--chumbo)", paddingLeft: "22px", marginTop: "4px", marginBottom: 0 }}>
                  Se desmarcado, apenas a Direção, Coordenação e Docentes visualizam a prontidão.
                </p>
              </div>
            </div>

            <div
              style={{
                padding: "14px 22px",
                borderTop: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                display: "flex",
                justifyContent: "flex-end",
                gap: "8px",
              }}
            >
              <button
                onClick={() => setIsConfigModalOpen(false)}
                style={{
                  padding: "8px 14px",
                  borderRadius: "10px",
                  border: "1px solid var(--card-border)",
                  background: "var(--card-bg)",
                  color: "var(--heading-color)",
                  fontWeight: 500,
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveConfig}
                disabled={isPendingConfig}
                style={{
                  padding: "8px 16px",
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  fontWeight: 600,
                  fontSize: "12px",
                  cursor: isPendingConfig ? "not-allowed" : "pointer",
                  opacity: isPendingConfig ? 0.6 : 1,
                }}
              >
                {isPendingConfig ? "Salvando..." : "Salvar e Recalcular"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 9. RODAPÉ PADRONIZADO BASE / PERÍODO / FONTE ── */}
      <div
        style={{
          marginTop: "18px",
          padding: "14px 18px",
          borderRadius: "12px",
          border: "1px solid var(--card-border)",
          background: "var(--card-bg)",
          boxShadow: "var(--card-shadow)",
          fontSize: "11px",
          color: "var(--chumbo)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
        }}
      >
        <div>
          <strong>Base:</strong> Histórico de treino e simulados institucionais ·{" "}
          <strong>Período:</strong> Ciclo letivo 2026 ·{" "}
          <strong>Fonte:</strong> MedPleni Prontidão Pedagógica (Voto Dr. Filipe)
        </div>
        <div>
          Calibração com dados reais do ENAMED no encerramento do ciclo
        </div>
      </div>
    </div>
  );
}
