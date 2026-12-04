"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  generateExportCSV,
  generateExportXLSX,
  generateDataDictionary,
  calculateScoreDistribution,
  calculateExamSummaryStats,
  type AssessmentSummaryStats,
  type ScoreDistributionBucket,
  type AxisPerformanceResult,
  type ClassGroupResultItem,
  type StudentResultRow,
  type ExportStudentItemDetail,
} from "@/lib/b2b/results";
import {
  calculateExamPsychometrics,
  type ExamItemInput,
  type StudentExamAttemptInput,
  type ItemPsychometricsResult,
} from "@/lib/b2b/psychometrics";
import {
  annulAssessmentItemAction,
  changeItemCorrectOptionAction,
  markAbsentStudentsAction,
  closeAssessmentCorrectionAction,
  logStudentIndividualAccessAction,
} from "@/lib/b2b/results-actions";
import type { OptionLetter } from "@/lib/b2b/assessments";
import ScoreDistributionChart from "@/components/b2b/ScoreDistributionChart";

interface ItemData {
  id: string;
  orderIndex: number;
  questionId?: string | null;
  statement: string;
  clinicalContext?: string | null;
  correctLetter: string;
  explanation?: string | null;
  status: string;
  weight: number;
  area: string;
  cenario?: string | null;
  tema?: string | null;
  competencia?: string | null;
  options: Array<{ letter: string; text: string; is_correct: boolean }>;
}

interface AdjustmentLog {
  id: string;
  itemId: string;
  actionType: string;
  previousLetter?: string | null;
  newLetter?: string | null;
  reason: string;
  createdAt: string;
  performedByName: string;
}

interface ResultadoClientProps {
  assessment: {
    id: string;
    title: string;
    type: string;
    modality: string;
    status: string;
    answersReleasedAt?: string | null;
    cutScore: number;
  };
  items: ItemData[];
  rawAttempts?: Array<{
    id: string;
    studentUserId: string;
    status: string;
    classGroupId?: string | null;
    period?: number | null;
  }>;
  rawAnswers?: Array<{
    attemptId: string;
    assessmentItemId: string;
    markedBaseLetter: string | null;
    isCorrect: boolean;
  }>;
  summaryStats: AssessmentSummaryStats;
  scoreDistribution: ScoreDistributionBucket[];
  axesPerformance: AxisPerformanceResult[];
  classGroups: Array<{ id: string; name: string; period: number }>;
  classGroupsPerformance: ClassGroupResultItem[];
  studentRows: StudentResultRow[];
  adjustments: AdjustmentLog[];
  exportRecords: ExportStudentItemDetail[];
}

export default function ResultadoClient({
  assessment,
  items,
  rawAttempts = [],
  rawAnswers = [],
  summaryStats: initialSummary,
  scoreDistribution: initialDistribution,
  axesPerformance,
  classGroups,
  classGroupsPerformance,
  studentRows,
  adjustments,
  exportRecords,
}: ResultadoClientProps) {
  // Aba principal: 'geral' (Visão Geral da Prova) ou 'questoes' (Análise das Questões PR-09 / QB-12)
  const [mainTab, setMainTab] = useState<"geral" | "questoes">("geral");

  // Filtro de turma para a curva de distribuição e estatísticas
  const [selectedClassGroupId, setSelectedClassGroupId] = useState<string>("all");
  const [kr20ScopeFilter, setKr20ScopeFilter] = useState<string>("all");

  // Abas de eixos e detalhamento
  const [activeAxisTab, setActiveAxisTab] = useState<string>(
    axesPerformance.length > 0 ? axesPerformance[0].axisType : "area"
  );
  const [detailSubTab, setDetailSubTab] = useState<"turmas" | "alunos">("turmas");

  // Filtros da aba de análise das questões
  const [filterOnlySignals, setFilterOnlySignals] = useState(false);
  const [selectedPsychItem, setSelectedPsychItem] = useState<ItemPsychometricsResult | null>(null);
  const [isFormulasModalOpen, setIsFormulasModalOpen] = useState(false);
  const [selectedFormulaTopic, setSelectedFormulaTopic] = useState<"geral" | "p" | "d" | "r" | "kr20">("geral");

  // Filtros da tabela de alunos
  const [studentSearch, setStudentSearch] = useState("");
  const [studentBandFilter, setStudentBandFilter] = useState<string>("all");

  // Modais de ação docente
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string>(items[0]?.id || "");
  const [adjustActionType, setAdjustActionType] = useState<"anular" | "trocar_gabarito">("anular");
  const [newCorrectLetter, setNewCorrectLetter] = useState<OptionLetter>("A");
  const [adjustReason, setAdjustReason] = useState("");
  const [isSubmittingAdjust, setIsSubmittingAdjust] = useState(false);
  const [adjustFeedback, setAdjustFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  // Modal LGPD de visualização de aluno
  const [lgpdModalStudent, setLgpdModalStudent] = useState<StudentResultRow | null>(null);
  const [isLoggingLgpd, setIsLoggingLgpd] = useState(false);

  // Modal Dicionário de Dados
  const [isDictModalOpen, setIsDictModalOpen] = useState(false);

  // Estado de ações rápidas
  const [isMarkingAbsent, setIsMarkingAbsent] = useState(false);
  const [isClosingCorrection, setIsClosingCorrection] = useState(false);
  const [generalFeedback, setGeneralFeedback] = useState<string | null>(null);

  // ─── ANÁLISE PSICOMÉTRICA PURA (PR-09 / QB-12) ─────────────────────────────
  const distinctPeriods = useMemo(() => {
    const periods = new Set<number>();
    rawAttempts.forEach((att) => {
      if (att.status === "finalizada" && att.period !== null && att.period !== undefined) {
        periods.add(att.period);
      }
    });
    return Array.from(periods).sort((a, b) => a - b);
  }, [rawAttempts]);

  const scopedPsychAttempts = useMemo(() => {
    if (kr20ScopeFilter === "all") return rawAttempts;
    if (kr20ScopeFilter.startsWith("period:")) {
      const p = Number(kr20ScopeFilter.replace("period:", ""));
      return rawAttempts.filter((a) => a.period === p);
    }
    if (kr20ScopeFilter.startsWith("class:")) {
      const cgId = kr20ScopeFilter.replace("class:", "");
      return rawAttempts.filter((a) => a.classGroupId === cgId);
    }
    return rawAttempts;
  }, [rawAttempts, kr20ScopeFilter]);

  const activePsychPeriods = useMemo(() => {
    const periods = new Set<number>();
    scopedPsychAttempts.forEach((att) => {
      if (att.status === "finalizada" && att.period !== null && att.period !== undefined) {
        periods.add(att.period);
      }
    });
    return Array.from(periods).sort((a, b) => a - b);
  }, [scopedPsychAttempts]);

  const examPsychometrics = useMemo(() => {
    const answersByAttempt = new Map<string, Map<string, string | null>>();
    rawAnswers.forEach((ans) => {
      const map = answersByAttempt.get(ans.attemptId) || new Map<string, string | null>();
      map.set(ans.assessmentItemId, ans.markedBaseLetter);
      answersByAttempt.set(ans.attemptId, map);
    });

    const attemptsInput: StudentExamAttemptInput[] = scopedPsychAttempts.map((att) => ({
      studentUserId: att.studentUserId,
      status: att.status,
      answers: answersByAttempt.get(att.id) || new Map(),
    }));

    const itemsInput: ExamItemInput[] = items.map((it) => ({
      id: it.id,
      orderIndex: it.orderIndex,
      questionId: it.questionId,
      statement: it.statement,
      clinicalContext: it.clinicalContext,
      correctLetter: it.correctLetter,
      explanation: it.explanation,
      status: it.status,
      area: it.area,
      cenario: it.cenario,
      tema: it.tema,
      competencia: it.competencia,
      options: it.options,
    }));

    return calculateExamPsychometrics({
      items: itemsInput,
      attempts: attemptsInput,
    });
  }, [items, scopedPsychAttempts, rawAnswers]);

  // Itens psicométricos filtrados por "Só as com sinal"
  const displayedPsychItems = useMemo(() => {
    if (!filterOnlySignals) return examPsychometrics.items;
    return examPsychometrics.items.filter((item) => item.hasSignal);
  }, [examPsychometrics, filterOnlySignals]);

  // ─── CÁLCULOS FILTRADOS POR TURMA ──────────────────────────────────────────
  const filteredStudents = useMemo(() => {
    if (selectedClassGroupId === "all") return studentRows;
    return studentRows.filter((s) => s.classGroupId === selectedClassGroupId);
  }, [studentRows, selectedClassGroupId]);

  const currentSummary = useMemo(() => {
    if (selectedClassGroupId === "all") return initialSummary;

    const presentScores = filteredStudents
      .filter((s) => s.status === "presente")
      .map((s) => s.scorePercentage);

    const absentCount = filteredStudents.filter((s) => s.status === "ausente").length;
    const cgName = classGroups.find((c) => c.id === selectedClassGroupId)?.name || "Turma";

    return calculateExamSummaryStats({
      presentScores,
      totalEnrolled: filteredStudents.length,
      totalAbsent: absentCount,
      cutScore: assessment.cutScore,
      academicTermLabel: "2027.1",
      assessmentTitle: `${assessment.title} (${cgName})`,
    });
  }, [selectedClassGroupId, filteredStudents, initialSummary, classGroups, assessment]);

  const currentDistribution = useMemo(() => {
    if (selectedClassGroupId === "all") return initialDistribution;
    const presentScores = filteredStudents
      .filter((s) => s.status === "presente")
      .map((s) => s.scorePercentage);

    return calculateScoreDistribution(
      presentScores,
      assessment.cutScore,
      currentSummary.medianScore
    );
  }, [selectedClassGroupId, filteredStudents, initialDistribution, assessment.cutScore, currentSummary]);

  // Alunos filtrados por busca e faixa
  const searchedStudents = useMemo(() => {
    return filteredStudents.filter((st) => {
      const matchSearch =
        st.studentName.toLowerCase().includes(studentSearch.toLowerCase()) ||
        st.studentRa.toLowerCase().includes(studentSearch.toLowerCase());
      const matchBand =
        studentBandFilter === "all" || st.performanceBand === studentBandFilter;
      return matchSearch && matchBand;
    });
  }, [filteredStudents, studentSearch, studentBandFilter]);

  // ─── HANDLERS DE AÇÕES DOCENTES ───────────────────────────────────────────

  const handleApplyAdjustment = async () => {
    if (!adjustReason || adjustReason.trim().length < 5) {
      setAdjustFeedback({ type: "error", msg: "A justificativa formal é obrigatória (mínimo 5 caracteres)." });
      return;
    }

    setIsSubmittingAdjust(true);
    setAdjustFeedback(null);

    let res;
    if (adjustActionType === "anular") {
      res = await annulAssessmentItemAction({
        assessmentId: assessment.id,
        itemId: selectedItemId,
        reason: adjustReason,
      });
    } else {
      res = await changeItemCorrectOptionAction({
        assessmentId: assessment.id,
        itemId: selectedItemId,
        newLetter: newCorrectLetter,
        reason: adjustReason,
      });
    }

    setIsSubmittingAdjust(false);

    if (res.success) {
      setAdjustFeedback({
        type: "success",
        msg: `Ajuste aplicado com sucesso! ${res.recalculatedAttemptsCount || 0} tentativas recalculadas.`,
      });
      setAdjustReason("");
      setTimeout(() => {
        setIsAdjustModalOpen(false);
        setAdjustFeedback(null);
        window.location.reload();
      }, 1200);
    } else {
      setAdjustFeedback({ type: "error", msg: res.error || "Erro ao processar ajuste." });
    }
  };

  const handleMarkAbsent = async () => {
    if (!confirm("Deseja marcar como ausentes todos os alunos convocados que não entregaram a avaliação?")) {
      return;
    }
    setIsMarkingAbsent(true);
    const res = await markAbsentStudentsAction(assessment.id);
    setIsMarkingAbsent(false);
    if (res.success) {
      setGeneralFeedback(`${res.markedAbsentCount} aluno(s) marcado(s) como ausente(s).`);
      setTimeout(() => window.location.reload(), 1000);
    } else {
      alert(res.error || "Erro ao marcar ausentes.");
    }
  };

  const handleCloseCorrection = async () => {
    if (!confirm("Deseja concluir o período de correção desta avaliação? O status mudará para 'Corrigida'.")) {
      return;
    }
    setIsClosingCorrection(true);
    const res = await closeAssessmentCorrectionAction(assessment.id);
    setIsClosingCorrection(false);
    if (res.success) {
      setGeneralFeedback("Correção da avaliação concluída formalmente!");
      setTimeout(() => window.location.reload(), 1000);
    } else {
      alert(res.error || "Erro ao concluir correção.");
    }
  };

  const handleDownloadCSV = () => {
    const csvData = generateExportCSV(exportRecords);
    const blob = new Blob([csvData], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `medpleni_respostas_${assessment.id.slice(0, 8)}_aluno_questao.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadXLSX = () => {
    const xlsxBytes = generateExportXLSX(exportRecords);
    const blob = new Blob([xlsxBytes as unknown as BlobPart], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `medpleni_respostas_${assessment.id.slice(0, 8)}_aluno_questao.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmLgpdView = async () => {
    if (!lgpdModalStudent) return;
    setIsLoggingLgpd(true);
    await logStudentIndividualAccessAction({
      studentUserId: lgpdModalStudent.studentUserId,
      reason: `Consulta de devolutiva individual da prova ${assessment.title}`,
      metadata: { assessmentId: assessment.id, scorePercentage: lgpdModalStudent.scorePercentage },
    });
    setIsLoggingLgpd(false);
    const studentId = lgpdModalStudent.studentUserId;
    setLgpdModalStudent(null);
    window.location.href = `/instituicao/aluno/prova/${assessment.id}/resultado?studentId=${studentId}`;
  };

  // Eixo selecionado
  const activeAxisData = axesPerformance.find((ax) => ax.axisType === activeAxisTab);

  return (
    <div
      style={{
        maxWidth: "1280px",
        margin: "0 auto",
        padding: "8px 0 48px",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
      }}
    >
      {/* ─── BLOCO 1: CABEÇALHO EXECUTIVO, STATUS E AÇÕES ─── */}
      <div
        style={{
          background: "var(--card-bg)",
          border: "1px solid var(--card-border)",
          borderRadius: "12px",
          padding: "20px 24px",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "16px",
          }}
        >
          <div>
            <div style={{ marginBottom: "8px" }}>
              <Link
                href="/instituicao/provas"
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "var(--pulso)",
                  textDecoration: "none",
                }}
              >
                ← Voltar para Provas
              </Link>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px", flexWrap: "wrap" }}>
              <span
                style={{
                  fontSize: "10.5px",
                  fontWeight: 700,
                  padding: "3px 9px",
                  borderRadius: "9999px",
                  background: "var(--input-bg)",
                  border: "1px solid var(--card-border)",
                  color: "var(--chumbo)",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                }}
              >
                {assessment.type.replace(/_/g, " ")}
              </span>
              <span
                style={{
                  fontSize: "10.5px",
                  fontWeight: 700,
                  padding: "3px 9px",
                  borderRadius: "9999px",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  background:
                    assessment.status === "corrigida"
                      ? "rgba(22, 163, 74, 0.12)"
                      : "rgba(2, 132, 199, 0.12)",
                  color: assessment.status === "corrigida" ? "#16A34A" : "#0284C7",
                }}
              >
                Status: {assessment.status}
              </span>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "var(--chumbo)",
                  textTransform: "capitalize",
                }}
              >
                Modalidade: {assessment.modality}
              </span>
            </div>
            <h1
              style={{
                fontSize: "22px",
                fontWeight: 800,
                color: "var(--heading-color)",
                margin: "0 0 4px",
                letterSpacing: "-0.01em",
              }}
            >
              {assessment.title}
            </h1>
            <p style={{ fontSize: "12.5px", color: "var(--chumbo)", margin: 0 }}>
              Resultado consolidado da prova institucional com análise psicométrica, curvas de distribuição e conformidade LGPD.
            </p>
          </div>

          {/* Barra de Ações Rápidas */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <button
              onClick={() => setIsAdjustModalOpen(true)}
              style={{
                padding: "7px 12px",
                fontSize: "12px",
                fontWeight: 600,
                borderRadius: "8px",
                border: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                color: "var(--heading-color)",
                cursor: "pointer",
              }}
            >
              Ajustar / Anular Item
            </button>
            <button
              onClick={handleMarkAbsent}
              disabled={isMarkingAbsent}
              style={{
                padding: "7px 12px",
                fontSize: "12px",
                fontWeight: 600,
                borderRadius: "8px",
                border: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                color: "var(--heading-color)",
                cursor: "pointer",
                opacity: isMarkingAbsent ? 0.5 : 1,
              }}
            >
              {isMarkingAbsent ? "Marcando..." : "Marcar Ausentes"}
            </button>
            {assessment.status !== "corrigida" && (
              <button
                onClick={handleCloseCorrection}
                disabled={isClosingCorrection}
                style={{
                  padding: "7px 12px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "8px",
                  border: "none",
                  background: "#16A34A",
                  color: "#FFFFFF",
                  cursor: "pointer",
                  opacity: isClosingCorrection ? 0.5 : 1,
                }}
              >
                {isClosingCorrection ? "Concluindo..." : "Concluir Correção"}
              </button>
            )}
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                borderRadius: "8px",
                background: "var(--pulso)",
                padding: "5px 10px",
                color: "#FFFFFF",
                boxShadow: "0 2px 6px rgba(0, 143, 124, 0.25)",
              }}
            >
              <span style={{ fontSize: "12px", fontWeight: 600 }}>
                Baixar respostas por aluno e questão
              </span>
              <button
                onClick={handleDownloadCSV}
                style={{
                  padding: "3px 8px",
                  fontSize: "11px",
                  fontWeight: 700,
                  borderRadius: "5px",
                  border: "none",
                  background: "rgba(255, 255, 255, 0.22)",
                  color: "#FFFFFF",
                  cursor: "pointer",
                }}
                title="Baixar arquivo CSV (separado por ponto e vírgula)"
              >
                CSV
              </button>
              <button
                onClick={handleDownloadXLSX}
                style={{
                  padding: "3px 8px",
                  fontSize: "11px",
                  fontWeight: 700,
                  borderRadius: "5px",
                  border: "none",
                  background: "rgba(255, 255, 255, 0.22)",
                  color: "#FFFFFF",
                  cursor: "pointer",
                }}
                title="Baixar planilha Excel (.xlsx)"
              >
                XLSX
              </button>
            </div>
            <button
              onClick={() => setIsDictModalOpen(true)}
              style={{
                padding: "7px 10px",
                fontSize: "12px",
                fontWeight: 600,
                borderRadius: "8px",
                border: "none",
                background: "transparent",
                color: "var(--chumbo)",
                cursor: "pointer",
              }}
              title="Ver Dicionário de Dados da Exportação"
            >
              Dicionário
            </button>
          </div>
        </div>

        {generalFeedback && (
          <div
            style={{
              marginTop: "12px",
              padding: "10px 14px",
              borderRadius: "8px",
              background: "rgba(22, 163, 74, 0.1)",
              border: "1px solid rgba(22, 163, 74, 0.3)",
              color: "#15803D",
              fontSize: "12px",
              fontWeight: 600,
            }}
          >
            {generalFeedback}
          </div>
        )}
      </div>

      {/* ─── NAVEGAÇÃO PRINCIPAL: VISÃO GERAL VS ANÁLISE DAS QUESTÕES ─── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          borderBottom: "1px solid var(--card-border)",
          paddingBottom: "10px",
          flexWrap: "wrap",
        }}
      >
        <button
          onClick={() => setMainTab("geral")}
          style={{
            padding: "8px 16px",
            fontSize: "12.5px",
            fontWeight: 700,
            borderRadius: "8px",
            border: mainTab === "geral" ? "none" : "1px solid var(--card-border)",
            background: mainTab === "geral" ? "var(--pulso)" : "var(--card-bg)",
            color: mainTab === "geral" ? "#FFFFFF" : "var(--chumbo)",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <span>Visão Geral &amp; Distribuição</span>
        </button>

        <button
          onClick={() => setMainTab("questoes")}
          style={{
            padding: "8px 16px",
            fontSize: "12.5px",
            fontWeight: 700,
            borderRadius: "8px",
            border: mainTab === "questoes" ? "none" : "1px solid var(--card-border)",
            background: mainTab === "questoes" ? "var(--pulso)" : "var(--card-bg)",
            color: mainTab === "questoes" ? "#FFFFFF" : "var(--chumbo)",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <span>Análise das Questões (KR-20 &amp; Psicometria)</span>
          {examPsychometrics.itemsWithSignalsCount > 0 && (
            <span
              style={{
                padding: "2px 8px",
                borderRadius: "9999px",
                fontSize: "10.5px",
                fontWeight: 700,
                background: mainTab === "questoes" ? "rgba(255, 255, 255, 0.25)" : "rgba(245, 158, 11, 0.16)",
                color: mainTab === "questoes" ? "#FFFFFF" : "#B45309",
              }}
            >
              {examPsychometrics.itemsWithSignalsCount} com sinal
            </span>
          )}
        </button>
      </div>

      {mainTab === "geral" ? (
        <>
      {/* ─── BLOCO 2: RESUMO ESTATÍSTICO COM RODAPÉ BASE/PERÍODO/FONTE ─── */}
      <div
        style={{
          background: "var(--card-bg)",
          border: "1px solid var(--card-border)",
          borderRadius: "12px",
          padding: "20px",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "16px",
            flexWrap: "wrap",
            gap: "10px",
          }}
        >
          <h2
            style={{
              fontSize: "14px",
              fontWeight: 700,
              color: "var(--heading-color)",
              textTransform: "uppercase",
              letterSpacing: "0.04em",
              margin: 0,
            }}
          >
            Resumo Estatístico da Avaliação
          </h2>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--chumbo)" }}>
              Filtrar por Turma:
            </label>
            <select
              value={selectedClassGroupId}
              onChange={(e) => setSelectedClassGroupId(e.target.value)}
              style={{
                fontSize: "12px",
                borderRadius: "8px",
                border: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                padding: "6px 10px",
                color: "var(--heading-color)",
              }}
            >
              <option value="all">Todas as turmas convocadas ({studentRows.length} alunos)</option>
              {classGroups.map((cg) => (
                <option key={cg.id} value={cg.id}>
                  {cg.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: "14px",
          }}
        >
          {/* Card 1: Presentes */}
          <div
            style={{
              background: "var(--input-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "10px",
              padding: "14px 16px",
            }}
          >
            <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Presentes / Ausentes
            </div>
            <div style={{ fontSize: "24px", fontWeight: 800, color: "var(--heading-color)", marginTop: "4px", fontFamily: "'IBM Plex Mono', monospace" }}>
              {currentSummary.totalPresent}{" "}
              <span style={{ fontSize: "12px", fontWeight: 500, color: "var(--chumbo)" }}>
                de {currentSummary.totalEnrolled}
              </span>
            </div>
            <div style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "4px" }}>
              {currentSummary.totalAbsent} ausente(s) registrado(s)
            </div>
          </div>

          {/* Card 2: Média */}
          <div
            style={{
              background: "var(--input-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "10px",
              padding: "14px 16px",
            }}
          >
            <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Média das Notas
            </div>
            <div style={{ fontSize: "24px", fontWeight: 800, color: "var(--heading-color)", marginTop: "4px", fontFamily: "'IBM Plex Mono', monospace" }}>
              {currentSummary.meanScore}%
            </div>
            <div style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "4px" }}>
              Escala de acerto 0 a 100%
            </div>
          </div>

          {/* Card 3: Mediana */}
          <div
            style={{
              background: "var(--input-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "10px",
              padding: "14px 16px",
            }}
          >
            <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Mediana (P50)
            </div>
            <div style={{ fontSize: "24px", fontWeight: 800, color: "var(--heading-color)", marginTop: "4px", fontFamily: "'IBM Plex Mono', monospace" }}>
              {currentSummary.medianScore}%
            </div>
            <div style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "4px" }}>
              50% dos alunos acima/abaixo
            </div>
          </div>

          {/* Card 4: Intervalo Interquartil P25 - P75 */}
          <div
            style={{
              background: "var(--input-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "10px",
              padding: "14px 16px",
            }}
          >
            <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Faixa Central (P25–P75)
            </div>
            <div style={{ fontSize: "22px", fontWeight: 800, color: "var(--heading-color)", marginTop: "6px", fontFamily: "'IBM Plex Mono', monospace" }}>
              {currentSummary.p25}% – {currentSummary.p75}%
            </div>
            <div style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "4px" }}>
              Intervalo interquartil
            </div>
          </div>

          {/* Card 5: Abaixo do Corte (60%) */}
          <div
            style={{
              background:
                currentSummary.belowCutScorePercentage > 30
                  ? "rgba(225, 29, 72, 0.06)"
                  : "var(--input-bg)",
              border:
                currentSummary.belowCutScorePercentage > 30
                  ? "1px solid rgba(225, 29, 72, 0.25)"
                  : "1px solid var(--card-border)",
              borderRadius: "10px",
              padding: "14px 16px",
            }}
          >
            <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Abaixo do Corte (&lt; {currentSummary.cutScore}%)
            </div>
            <div
              style={{
                fontSize: "24px",
                fontWeight: 800,
                marginTop: "4px",
                fontFamily: "'IBM Plex Mono', monospace",
                color: currentSummary.belowCutScorePercentage > 30 ? "#E11D48" : "var(--heading-color)",
              }}
            >
              {currentSummary.belowCutScorePercentage}%
            </div>
            <div style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "4px" }}>
              {currentSummary.belowCutScoreCount} aluno(s) na zona de atenção
            </div>
          </div>
        </div>

        {/* Rodapé Base / Período / Fonte conforme ESPEC */}
        <div
          style={{
            marginTop: "16px",
            paddingTop: "12px",
            borderTop: "1px solid var(--card-border)",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: "11px",
            color: "var(--chumbo)",
            gap: "8px",
          }}
        >
          <span>{currentSummary.footer.base}</span>
          <span>{currentSummary.footer.period}</span>
          <span>{currentSummary.footer.source}</span>
        </div>
      </div>

      {/* ─── BLOCO 3: CURVA DE DISTRIBUIÇÃO EM FAIXAS DE 5 PONTOS ─── */}
      <ScoreDistributionChart
        distribution={currentDistribution}
        cutScore={assessment.cutScore}
        medianScore={currentSummary.medianScore}
        minScore={currentSummary.minScore}
        maxScore={currentSummary.maxScore}
        p10={currentSummary.p10}
        p25={currentSummary.p25}
        p75={currentSummary.p75}
        p90={currentSummary.p90}
        totalPresent={currentSummary.totalPresent}
      />

      {/* ─── BLOCO 4: RENDIMENTO POR EIXO COM TOTAL GERAL AO LADO (PR-08 / TC-07) ─── */}
      <div
        style={{
          background: "var(--card-bg)",
          border: "1px solid var(--card-border)",
          borderRadius: "12px",
          padding: "20px",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            marginBottom: "16px",
          }}
        >
          <div>
            <h2
              style={{
                fontSize: "14px",
                fontWeight: 700,
                color: "var(--heading-color)",
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                margin: 0,
              }}
            >
              Rendimento por Eixo Taxonômico (PR-08)
            </h2>
            <p style={{ fontSize: "12px", color: "var(--chumbo)", margin: "4px 0 0" }}>
              Desempenho por categoria. Conforme ajuste TC-07, o rendimento total geral da avaliação é exibido ao lado para comparação.
            </p>
          </div>

          {/* Abas dos Eixos Existentes na Prova */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              background: "var(--input-bg)",
              border: "1px solid var(--card-border)",
              padding: "4px",
              borderRadius: "8px",
            }}
          >
            {axesPerformance.map((ax) => (
              <button
                key={ax.axisType}
                onClick={() => setActiveAxisTab(ax.axisType)}
                style={{
                  padding: "6px 12px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "6px",
                  border: "none",
                  cursor: "pointer",
                  background: activeAxisTab === ax.axisType ? "var(--card-bg)" : "transparent",
                  color: activeAxisTab === ax.axisType ? "var(--heading-color)" : "var(--chumbo)",
                  boxShadow: activeAxisTab === ax.axisType ? "var(--card-shadow)" : "none",
                }}
              >
                {ax.axisLabel}
              </button>
            ))}
          </div>
        </div>

        {activeAxisData ? (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            {/* Tabela de categorias do eixo (3 colunas na grade) */}
            <div
              className="lg:col-span-3"
              style={{
                border: "1px solid var(--card-border)",
                borderRadius: "10px",
                overflow: "hidden",
              }}
            >
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
                <thead>
                  <tr
                    style={{
                      background: "var(--table-header-bg, #F8FAFC)",
                      borderBottom: "1px solid var(--card-border)",
                      color: "var(--chumbo)",
                    }}
                  >
                    <th style={{ padding: "10px 14px", fontWeight: 600 }}>{activeAxisData.axisLabel}</th>
                    <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>Nº Questões</th>
                    <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "right" }}>Acerto Médio</th>
                    <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>Status Amostral</th>
                  </tr>
                </thead>
                <tbody>
                  {activeAxisData.items.map((cat) => (
                    <tr key={cat.id} style={{ borderBottom: "1px solid var(--card-border)" }}>
                      <td style={{ padding: "10px 14px", fontWeight: 600, color: "var(--heading-color)" }}>
                        {cat.name}
                      </td>
                      <td
                        style={{
                          padding: "10px 14px",
                          textAlign: "center",
                          fontFamily: "'IBM Plex Mono', monospace",
                          color: "var(--chumbo)",
                        }}
                      >
                        {cat.totalValidQuestions}
                      </td>
                      <td
                        style={{
                          padding: "10px 14px",
                          textAlign: "right",
                          fontWeight: 700,
                          fontFamily: "'IBM Plex Mono', monospace",
                          color: "var(--heading-color)",
                        }}
                      >
                        {cat.averageScorePercentage}%
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "center" }}>
                        {cat.hasLowQuestionCountWarning ? (
                          <span
                            style={{
                              display: "inline-block",
                              padding: "2px 8px",
                              borderRadius: "6px",
                              fontSize: "10.5px",
                              fontWeight: 700,
                              background: "rgba(245, 158, 11, 0.12)",
                              color: "#B45309",
                              border: "1px solid rgba(245, 158, 11, 0.35)",
                            }}
                            title={cat.warningText}
                          >
                            Amostra &lt; 5 itens
                          </span>
                        ) : (
                          <span style={{ fontSize: "11px", fontWeight: 600, color: "#16A34A" }}>
                            Representativa
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Card Fixo: Rendimento Total Geral da Prova (Ajuste TC-07) */}
            <div
              style={{
                border: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                borderRadius: "10px",
                padding: "16px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: "10px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--pulso)",
                  }}
                >
                  Ajuste TC-07 · Referência
                </span>
                <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--heading-color)", margin: "6px 0 4px" }}>
                  Total Geral da Prova
                </h3>
                <p style={{ fontSize: "11.5px", color: "var(--chumbo)", margin: 0, lineHeight: 1.5 }}>
                  Média consolidada de todas as áreas e itens válidos da avaliação para contraste com as categorias ao lado.
                </p>

                <div style={{ marginTop: "16px", paddingTop: "12px", borderTop: "1px solid var(--card-border)" }}>
                  <div
                    style={{
                      fontSize: "26px",
                      fontWeight: 800,
                      color: "var(--heading-color)",
                      fontFamily: "'IBM Plex Mono', monospace",
                    }}
                  >
                    {activeAxisData.overallExamAverage}%
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "2px" }}>
                    Média de todos os alunos presentes
                  </div>
                </div>
              </div>

              <div
                style={{
                  marginTop: "16px",
                  paddingTop: "12px",
                  borderTop: "1px solid var(--card-border)",
                  fontSize: "10.5px",
                  color: "var(--chumbo)",
                }}
              >
                Regra: Áreas com menos de 5 questões sofrem oscilação estatística acentuada.
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{
              padding: "28px",
              textAlign: "center",
              fontSize: "12px",
              color: "var(--chumbo)",
              border: "1px dashed var(--card-border)",
              borderRadius: "10px",
              background: "var(--input-bg)",
            }}
          >
            Nenhuma questão da avaliação foi categorizada com este eixo.
          </div>
        )}
      </div>

      {/* ─── BLOCO 5: TABELAS DETALHADAS (TURMAS × RESULTADO & ALUNOS COM VARIAÇÃO) ─── */}
      <div
        style={{
          background: "var(--card-bg)",
          border: "1px solid var(--card-border)",
          borderRadius: "12px",
          padding: "20px",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            marginBottom: "16px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <button
              onClick={() => setDetailSubTab("turmas")}
              style={{
                padding: "7px 14px",
                fontSize: "12px",
                fontWeight: 700,
                borderRadius: "8px",
                border: detailSubTab === "turmas" ? "none" : "1px solid var(--card-border)",
                background: detailSubTab === "turmas" ? "var(--pulso)" : "var(--input-bg)",
                color: detailSubTab === "turmas" ? "#FFFFFF" : "var(--chumbo)",
                cursor: "pointer",
              }}
            >
              Tabela Turmas × Resultado ({classGroupsPerformance.length})
            </button>
            <button
              onClick={() => setDetailSubTab("alunos")}
              style={{
                padding: "7px 14px",
                fontSize: "12px",
                fontWeight: 700,
                borderRadius: "8px",
                border: detailSubTab === "alunos" ? "none" : "1px solid var(--card-border)",
                background: detailSubTab === "alunos" ? "var(--pulso)" : "var(--input-bg)",
                color: detailSubTab === "alunos" ? "#FFFFFF" : "var(--chumbo)",
                cursor: "pointer",
              }}
            >
              Tabela de Alunos Convocados ({searchedStudents.length})
            </button>
          </div>

          {detailSubTab === "alunos" && (
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <input
                type="text"
                placeholder="Buscar por nome ou RA..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                style={{
                  fontSize: "12px",
                  borderRadius: "8px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  padding: "6px 12px",
                  color: "var(--heading-color)",
                  width: "190px",
                }}
              />
              <select
                value={studentBandFilter}
                onChange={(e) => setStudentBandFilter(e.target.value)}
                style={{
                  fontSize: "12px",
                  borderRadius: "8px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  padding: "6px 10px",
                  color: "var(--heading-color)",
                }}
              >
                <option value="all">Todas as faixas</option>
                <option value="ate_50">Até 50% (Crítico)</option>
                <option value="faixa_51_60">51–60% (Atenção)</option>
                <option value="faixa_61_70">61–70% (Proficiente)</option>
                <option value="faixa_71_mais">71%+ (Excelente)</option>
              </select>
            </div>
          )}
        </div>

        {/* SUB-ABA 1: TURMAS × RESULTADO */}
        {detailSubTab === "turmas" && (
          <div style={{ border: "1px solid var(--card-border)", borderRadius: "10px", overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
              <thead>
                <tr
                  style={{
                    background: "var(--table-header-bg, #F8FAFC)",
                    borderBottom: "1px solid var(--card-border)",
                    color: "var(--chumbo)",
                  }}
                >
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Turma Convocada</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>Convocados</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>Presentes</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>Ausentes</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "right" }}>Média Turma</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "right" }}>Mediana</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "right" }}>% &lt; 60%</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "right" }}>Δ vs Média Geral</th>
                </tr>
              </thead>
              <tbody>
                {classGroupsPerformance.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: "24px", textAlign: "center", color: "var(--chumbo)" }}>
                      Nenhuma turma registrada para esta avaliação.
                    </td>
                  </tr>
                ) : (
                  classGroupsPerformance.map((cg) => (
                    <tr key={cg.classGroupId} style={{ borderBottom: "1px solid var(--card-border)" }}>
                      <td style={{ padding: "10px 14px", fontWeight: 600, color: "var(--heading-color)" }}>
                        {cg.classGroupName}
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace", color: "var(--chumbo)" }}>
                        {cg.totalEnrolled}
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace", color: "#16A34A", fontWeight: 700 }}>
                        {cg.totalPresent}
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace", color: "#E11D48" }}>
                        {cg.totalAbsent}
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 700, fontFamily: "'IBM Plex Mono', monospace", color: "var(--heading-color)" }}>
                        {cg.meanScore}%
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "'IBM Plex Mono', monospace", color: "var(--chumbo)" }}>
                        {cg.medianScore}%
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "'IBM Plex Mono', monospace", color: "var(--chumbo)" }}>
                        {cg.belowCutScorePercentage}%
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 700, fontFamily: "'IBM Plex Mono', monospace" }}>
                        <span style={{ color: cg.deltaFromExamAverage >= 0 ? "#16A34A" : "#E11D48" }}>
                          {cg.deltaFromExamAverage >= 0 ? "+" : ""}
                          {cg.deltaFromExamAverage}%
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* SUB-ABA 2: ALUNOS CONVOCADOS COM VARIAÇÃO HISTÓRICA & LGPD */}
        {detailSubTab === "alunos" && (
          <div style={{ border: "1px solid var(--card-border)", borderRadius: "10px", overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
              <thead>
                <tr
                  style={{
                    background: "var(--table-header-bg, #F8FAFC)",
                    borderBottom: "1px solid var(--card-border)",
                    color: "var(--chumbo)",
                  }}
                >
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Estudante</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>RA</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Turma</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>Caderno</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "right" }}>Nota Bruta</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "right" }}>Nota (%)</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>Faixa Desempenho</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>Variação vs Prova Anterior</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>Acesso Individual</th>
                </tr>
              </thead>
              <tbody>
                {searchedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: "24px", textAlign: "center", color: "var(--chumbo)" }}>
                      Nenhum estudante encontrado para os filtros aplicados.
                    </td>
                  </tr>
                ) : (
                  searchedStudents.map((st) => (
                    <tr key={st.studentUserId} style={{ borderBottom: "1px solid var(--card-border)" }}>
                      <td style={{ padding: "10px 14px", fontWeight: 600, color: "var(--heading-color)" }}>
                        {st.studentName}
                      </td>
                      <td style={{ padding: "10px 14px", fontFamily: "'IBM Plex Mono', monospace", color: "var(--chumbo)" }}>
                        {st.studentRa}
                      </td>
                      <td style={{ padding: "10px 14px", color: "var(--chumbo)" }}>{st.classGroupName}</td>
                      <td style={{ padding: "10px 14px", textAlign: "center", fontWeight: 700, color: "var(--heading-color)" }}>
                        {st.formCode}
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "'IBM Plex Mono', monospace", color: "var(--chumbo)" }}>
                        {st.status === "presente" ? st.scoreRaw : "-"}
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 800, fontFamily: "'IBM Plex Mono', monospace", color: "var(--heading-color)" }}>
                        {st.status === "presente" ? `${st.scorePercentage}%` : "Ausente"}
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "center" }}>
                        {st.status === "presente" ? (
                          <span
                            className={st.bandColor}
                            style={{
                              display: "inline-block",
                              padding: "2px 8px",
                              borderRadius: "6px",
                              fontSize: "10.5px",
                              fontWeight: 700,
                              borderWidth: "1px",
                            }}
                          >
                            {st.bandLabel}
                          </span>
                        ) : (
                          <span style={{ fontSize: "11px", color: "var(--chumbo)" }}>Ausente</span>
                        )}
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "center" }}>
                        {st.previousScoreDelta !== null && st.previousScoreDelta !== undefined ? (
                          <div
                            style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 700, cursor: "help" }}
                            title={st.previousExamComparisonNotice}
                          >
                            <span style={{ color: st.previousScoreDelta >= 0 ? "#16A34A" : "#E11D48" }}>
                              {st.previousScoreDelta >= 0 ? "+" : ""}
                              {st.previousScoreDelta}%
                            </span>
                            <span style={{ fontSize: "10px", color: "var(--chumbo)" }}>i</span>
                          </div>
                        ) : (
                          <span style={{ fontSize: "11px", color: "var(--chumbo)", fontStyle: "italic" }}>
                            1ª Prova
                          </span>
                        )}
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "center" }}>
                        <button
                          onClick={() => setLgpdModalStudent(st)}
                          style={{
                            padding: "5px 10px",
                            fontSize: "11px",
                            fontWeight: 600,
                            borderRadius: "6px",
                            border: "1px solid var(--card-border)",
                            background: "var(--input-bg)",
                            color: "var(--heading-color)",
                            cursor: "pointer",
                          }}
                        >
                          Ver Devolutiva
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </>
      ) : (
        /* ─── ABA ANÁLISE DAS QUESTÕES (PR-09 / QB-12) ─── */
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* BLOCO 1: CONFIABILIDADE DA PROVA (KR-20) E AVISOS DE AMOSTRA */}
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "12px",
              padding: "20px",
              boxShadow: "var(--card-shadow)",
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "16px",
                borderBottom: "1px solid var(--card-border)",
                paddingBottom: "16px",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                  <span
                    style={{
                      fontSize: "10.5px",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      color: "var(--pulso)",
                    }}
                  >
                    Consistência Interna &amp; Confiabilidade (PR-09)
                  </span>
                  {examPsychometrics.kr20 !== null && (
                    <span
                      style={{
                        fontSize: "10.5px",
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: "9999px",
                        background:
                          examPsychometrics.kr20 >= 0.8
                            ? "rgba(22, 163, 74, 0.12)"
                            : examPsychometrics.kr20 >= 0.7
                            ? "rgba(2, 132, 199, 0.12)"
                            : examPsychometrics.kr20 >= 0.6
                            ? "rgba(245, 158, 11, 0.14)"
                            : "rgba(225, 29, 72, 0.12)",
                        color:
                          examPsychometrics.kr20 >= 0.8
                            ? "#16A34A"
                            : examPsychometrics.kr20 >= 0.7
                            ? "#0284C7"
                            : examPsychometrics.kr20 >= 0.6
                            ? "#B45309"
                            : "#E11D48",
                      }}
                    >
                      {examPsychometrics.kr20 >= 0.8
                        ? "Excelente"
                        : examPsychometrics.kr20 >= 0.7
                        ? "Boa"
                        : examPsychometrics.kr20 >= 0.6
                        ? "Moderada"
                        : "Baixa"}
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "baseline", gap: "12px", flexWrap: "wrap" }}>
                  <h2
                    style={{
                      fontSize: "26px",
                      fontWeight: 800,
                      color: "var(--heading-color)",
                      margin: 0,
                      fontFamily: "'IBM Plex Mono', monospace",
                    }}
                  >
                    KR-20 = {examPsychometrics.kr20 !== null ? examPsychometrics.kr20.toFixed(2) : "—"}
                  </h2>
                  <span style={{ fontSize: "12px", color: "var(--chumbo)", fontFamily: "'IBM Plex Mono', monospace" }}>
                    (k = {examPsychometrics.validItemsCount} válidas • n = {examPsychometrics.sampleSize} alunos)
                  </span>
                </div>
                <p style={{ fontSize: "12.5px", color: "var(--chumbo)", margin: "6px 0 0", maxWidth: "680px", lineHeight: 1.5 }}>
                  {examPsychometrics.kr20Interpretation}
                </p>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                {classGroups.length > 1 && (
                  <select
                    value={kr20ScopeFilter}
                    onChange={(e) => setKr20ScopeFilter(e.target.value)}
                    aria-label="Escopo de cálculo do KR-20"
                    style={{
                      padding: "7px 10px",
                      fontSize: "12px",
                      fontWeight: 600,
                      borderRadius: "8px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      color: "var(--heading-color)",
                    }}
                  >
                    <option value="all">Todas as turmas / períodos</option>
                    {distinctPeriods.map((p) => (
                      <option key={`p-${p}`} value={`period:${p}`}>
                        Apenas {p}º Período
                      </option>
                    ))}
                    {classGroups.map((cg) => (
                      <option key={`c-${cg.id}`} value={`class:${cg.id}`}>
                        Turma: {cg.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  onClick={() => {
                    setSelectedFormulaTopic("kr20");
                    setIsFormulasModalOpen(true);
                  }}
                  style={{
                    padding: "7px 12px",
                    fontSize: "12px",
                    fontWeight: 600,
                    borderRadius: "8px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    color: "var(--heading-color)",
                    cursor: "pointer",
                  }}
                >
                  Como o KR-20 é calculado?
                </button>
                <button
                  onClick={() => {
                    setSelectedFormulaTopic("geral");
                    setIsFormulasModalOpen(true);
                  }}
                  style={{
                    padding: "7px 12px",
                    fontSize: "12px",
                    fontWeight: 600,
                    borderRadius: "8px",
                    border: "none",
                    background: "var(--pulso)",
                    color: "#FFFFFF",
                    cursor: "pointer",
                  }}
                >
                  Guia de Fórmulas &amp; Sinais
                </button>
              </div>
            </div>

            {/* Aviso quando o cálculo junta períodos distintos */}
            {activePsychPeriods.length > 1 && (
              <div
                style={{
                  marginTop: "14px",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  background: "rgba(245, 158, 11, 0.1)",
                  border: "1px solid rgba(245, 158, 11, 0.35)",
                  color: "#B45309",
                  fontSize: "12px",
                }}
              >
                <strong>Aviso de múltiplos períodos:</strong> este cálculo de KR-20 está juntando {activePsychPeriods.length} períodos distintos ({activePsychPeriods.map((p) => `${p}ºP`).join(", ")}). Recomendamos selecionar uma turma ou período específico acima para evitar distorção na consistência interna.
              </div>
            )}

            {/* Aviso de Amostra Pequena / Abaixo do Mínimo */}
            {examPsychometrics.sampleWarningMessage && (
              <div
                style={{
                  marginTop: "14px",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  fontSize: "12px",
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  background: examPsychometrics.isSampleBelowMinimum
                    ? "rgba(225, 29, 72, 0.08)"
                    : "rgba(245, 158, 11, 0.1)",
                  border: examPsychometrics.isSampleBelowMinimum
                    ? "1px solid rgba(225, 29, 72, 0.3)"
                    : "1px solid rgba(245, 158, 11, 0.35)",
                  color: examPsychometrics.isSampleBelowMinimum ? "#E11D48" : "#B45309",
                }}
              >
                <span style={{ fontSize: "10.5px", fontWeight: 700, textTransform: "uppercase" }}>
                  {examPsychometrics.isSampleBelowMinimum ? "Amostra Insuficiente:" : "Atenção:"}
                </span>
                <span style={{ fontWeight: 500 }}>{examPsychometrics.sampleWarningMessage}</span>
              </div>
            )}

            {/* Grid com métricas da prova */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: "12px",
                marginTop: "16px",
                paddingTop: "16px",
                borderTop: "1px solid var(--card-border)",
              }}
            >
              <div style={{ padding: "12px 14px", borderRadius: "10px", background: "var(--input-bg)", border: "1px solid var(--card-border)" }}>
                <div style={{ fontSize: "10.5px", color: "var(--chumbo)", fontWeight: 600 }}>Média de Acertos Válidos</div>
                <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--heading-color)", marginTop: "4px", fontFamily: "'IBM Plex Mono', monospace" }}>
                  {examPsychometrics.meanScore} de {examPsychometrics.validItemsCount}
                </div>
              </div>
              <div style={{ padding: "12px 14px", borderRadius: "10px", background: "var(--input-bg)", border: "1px solid var(--card-border)" }}>
                <div style={{ fontSize: "10.5px", color: "var(--chumbo)", fontWeight: 600 }}>Variância Populacional (σ²)</div>
                <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--heading-color)", marginTop: "4px", fontFamily: "'IBM Plex Mono', monospace" }}>
                  {examPsychometrics.scoreVariance.toFixed(2)}
                </div>
              </div>
              <div style={{ padding: "12px 14px", borderRadius: "10px", background: "var(--input-bg)", border: "1px solid var(--card-border)" }}>
                <div style={{ fontSize: "10.5px", color: "var(--chumbo)", fontWeight: 600 }}>Itens com Sinal Psicométrico</div>
                <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--heading-color)", marginTop: "4px", fontFamily: "'IBM Plex Mono', monospace" }}>
                  {examPsychometrics.itemsWithSignalsCount} de {examPsychometrics.totalItems} (
                  {examPsychometrics.totalItems > 0
                    ? ((examPsychometrics.itemsWithSignalsCount / examPsychometrics.totalItems) * 100).toFixed(0)
                    : 0}
                  %)
                </div>
              </div>
              <div style={{ padding: "12px 14px", borderRadius: "10px", background: "var(--input-bg)", border: "1px solid var(--card-border)" }}>
                <div style={{ fontSize: "10.5px", color: "var(--chumbo)", fontWeight: 600 }}>Itens Anulados / Válidos</div>
                <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--heading-color)", marginTop: "4px", fontFamily: "'IBM Plex Mono', monospace" }}>
                  {examPsychometrics.annulledItemsCount} anulado(s) · {examPsychometrics.validItemsCount} válido(s)
                </div>
              </div>
            </div>
          </div>

          {/* BLOCO 2: TABELA DE QUESTÕES COM FILTRO E SINAIS */}
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "12px",
              padding: "20px",
              boxShadow: "var(--card-shadow)",
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "16px",
              }}
            >
              <div>
                <h3
                  style={{
                    fontSize: "14px",
                    fontWeight: 700,
                    color: "var(--heading-color)",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    margin: 0,
                  }}
                >
                  Tabela Psicométrica por Questão
                </h3>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", margin: "4px 0 0" }}>
                  Clique em qualquer questão para abrir o enunciado completo, alternativas, gabarito e análise clínica.
                </p>
              </div>

              {/* Controles de Filtro */}
              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    cursor: "pointer",
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "var(--heading-color)",
                    padding: "6px 12px",
                    borderRadius: "8px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={filterOnlySignals}
                    onChange={(e) => setFilterOnlySignals(e.target.checked)}
                  />
                  <span>Só as com sinal ({examPsychometrics.itemsWithSignalsCount})</span>
                </label>

                <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>
                  Exibindo {displayedPsychItems.length} de {examPsychometrics.totalItems} questões
                </span>
              </div>
            </div>

            {/* Tabela de Itens */}
            <div style={{ border: "1px solid var(--card-border)", borderRadius: "10px", overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
                <thead>
                  <tr
                    style={{
                      background: "var(--table-header-bg, #F8FAFC)",
                      borderBottom: "1px solid var(--card-border)",
                      color: "var(--chumbo)",
                    }}
                  >
                    <th style={{ padding: "10px 14px", fontWeight: 600 }}>Questão</th>
                    <th style={{ padding: "10px 14px", fontWeight: 600 }}>Classificação</th>
                    <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>
                      <button
                        onClick={() => {
                          setSelectedFormulaTopic("p");
                          setIsFormulasModalOpen(true);
                        }}
                        style={{ background: "none", border: "none", color: "inherit", fontWeight: 600, cursor: "pointer" }}
                        title="Ver fórmula do Índice de Facilidade"
                      >
                        Facilidade (p)
                      </button>
                    </th>
                    <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>
                      <button
                        onClick={() => {
                          setSelectedFormulaTopic("d");
                          setIsFormulasModalOpen(true);
                        }}
                        style={{ background: "none", border: "none", color: "inherit", fontWeight: 600, cursor: "pointer" }}
                        title="Ver fórmula do Índice de Discriminação"
                      >
                        Discriminação (D)
                      </button>
                    </th>
                    <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center" }}>
                      <button
                        onClick={() => {
                          setSelectedFormulaTopic("r");
                          setIsFormulasModalOpen(true);
                        }}
                        style={{ background: "none", border: "none", color: "inherit", fontWeight: 600, cursor: "pointer" }}
                        title="Ver fórmula da Ponto-Bisserial Corrigida"
                      >
                        Ponto-Bisserial (r)
                      </button>
                    </th>
                    <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center", minWidth: "160px" }}>
                      Distribuição (A–E)
                    </th>
                    <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "center", minWidth: "140px" }}>
                      Sinais Psicométricos
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {displayedPsychItems.map((item) => (
                    <tr
                      key={item.itemId}
                      onClick={() => setSelectedPsychItem(item)}
                      style={{ borderBottom: "1px solid var(--card-border)", cursor: "pointer" }}
                    >
                      {/* Questão */}
                      <td style={{ padding: "10px 14px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <span style={{ fontWeight: 700, color: "var(--heading-color)" }}>
                            Q{item.orderIndex < 10 ? `0${item.orderIndex}` : item.orderIndex}
                          </span>
                          {item.isAnulado && (
                            <span
                              style={{
                                padding: "1px 6px",
                                borderRadius: "4px",
                                fontSize: "10px",
                                fontWeight: 700,
                                background: "rgba(225, 29, 72, 0.12)",
                                color: "#E11D48",
                              }}
                            >
                              Anulada
                            </span>
                          )}
                        </div>
                        <p
                          style={{
                            fontSize: "11px",
                            color: "var(--chumbo)",
                            margin: "2px 0 0",
                            maxWidth: "210px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                          title={item.statement}
                        >
                          {item.statement}
                        </p>
                      </td>

                      {/* Classificação */}
                      <td style={{ padding: "10px 14px" }}>
                        <span style={{ fontWeight: 600, color: "var(--heading-color)", display: "block" }}>
                          {item.area}
                        </span>
                        {item.tema && (
                          <span style={{ fontSize: "10.5px", color: "var(--chumbo)", display: "block" }}>
                            {item.tema}
                          </span>
                        )}
                      </td>

                      {/* Facilidade (p) */}
                      <td style={{ padding: "10px 14px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace" }}>
                        {item.facilityIndex !== null ? (
                          <div>
                            <span
                              style={{
                                fontWeight: 700,
                                display: "block",
                                color:
                                  item.facilityIndex > 0.9
                                    ? "#0284C7"
                                    : item.facilityIndex < 0.2
                                    ? "#D97706"
                                    : "var(--heading-color)",
                              }}
                            >
                              {(item.facilityIndex * 100).toFixed(1)}%
                            </span>
                            <span style={{ fontSize: "10px", color: "var(--chumbo)" }}>
                              p = {item.facilityIndex.toFixed(2)}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: "var(--chumbo)" }}>—</span>
                        )}
                      </td>

                      {/* Discriminação (D) */}
                      <td style={{ padding: "10px 14px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace" }}>
                        {item.discriminationIndex !== null ? (
                          <span
                            style={{
                              fontWeight: 700,
                              color:
                                item.discriminationIndex >= 0.4
                                  ? "#16A34A"
                                  : item.discriminationIndex >= 0.2
                                  ? "var(--heading-color)"
                                  : item.discriminationIndex >= 0
                                  ? "#D97706"
                                  : "#E11D48",
                            }}
                          >
                            {item.discriminationIndex > 0 ? "+" : ""}
                            {item.discriminationIndex.toFixed(2)}
                          </span>
                        ) : (
                          <span style={{ color: "var(--chumbo)" }} title="Amostra < 10 ou item anulado">
                            —
                          </span>
                        )}
                      </td>

                      {/* Ponto-Bisserial Corrigida (r) */}
                      <td style={{ padding: "10px 14px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace" }}>
                        {item.correctedPointBiserial !== null ? (
                          <span
                            style={{
                              fontWeight: 700,
                              color:
                                item.correctedPointBiserial >= 0.3
                                  ? "#16A34A"
                                  : item.correctedPointBiserial >= 0.2
                                  ? "var(--heading-color)"
                                  : item.correctedPointBiserial >= 0
                                  ? "#D97706"
                                  : "#E11D48",
                            }}
                          >
                            {item.correctedPointBiserial > 0 ? "+" : ""}
                            {item.correctedPointBiserial.toFixed(2)}
                          </span>
                        ) : (
                          <span style={{ color: "var(--chumbo)" }} title="Variância zero ou amostra < 10">
                            —
                          </span>
                        )}
                      </td>

                      {/* Barras de Alternativas (A–E) */}
                      <td style={{ padding: "10px 14px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "4px", justifyContent: "center" }}>
                          {item.optionFrequencies.map((opt) => (
                            <div
                              key={opt.letter}
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                padding: "3px 6px",
                                borderRadius: "6px",
                                minWidth: "28px",
                                fontSize: "10px",
                                fontFamily: "'IBM Plex Mono', monospace",
                                fontWeight: opt.isCorrect || opt.letter === item.dominantDistractorLetter ? 700 : 500,
                                background: opt.isCorrect
                                  ? "rgba(22, 163, 74, 0.14)"
                                  : opt.letter === item.dominantDistractorLetter
                                  ? "rgba(147, 51, 234, 0.14)"
                                  : "var(--input-bg)",
                                border: opt.isCorrect
                                  ? "1px solid rgba(22, 163, 74, 0.4)"
                                  : opt.letter === item.dominantDistractorLetter
                                  ? "1px solid rgba(147, 51, 234, 0.4)"
                                  : "1px solid var(--card-border)",
                                color: opt.isCorrect
                                  ? "#16A34A"
                                  : opt.letter === item.dominantDistractorLetter
                                  ? "#7E22CE"
                                  : "var(--chumbo)",
                              }}
                              title={`${opt.letter}: ${opt.count} aluno(s) (${opt.percentage}%) ${
                                opt.isCorrect ? "— GABARITO OFICIAL" : ""
                              }`}
                            >
                              <span>{opt.letter}</span>
                              <span style={{ fontSize: "9px" }}>{opt.percentage.toFixed(0)}%</span>
                            </div>
                          ))}
                        </div>
                      </td>

                      {/* Sinais */}
                      <td style={{ padding: "10px 14px", textAlign: "center" }}>
                        {item.flags.length > 0 ? (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", justifyContent: "center" }}>
                            {item.flags.map((flag) => (
                              <span
                                key={flag.type}
                                className={flag.badgeClass}
                                style={{
                                  display: "inline-block",
                                  padding: "2px 6px",
                                  borderRadius: "6px",
                                  fontSize: "10px",
                                  fontWeight: 700,
                                  borderWidth: "1px",
                                }}
                                title={flag.description}
                              >
                                {flag.shortLabel}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: "11px", fontWeight: 600, color: "#16A34A" }}>
                            Equilibrado
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 1: AJUSTAR QUESTÃO (ANULAR / TROCAR GABARITO) ─── */}
      {isAdjustModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            background: "rgba(10, 14, 24, 0.65)",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.25)",
              padding: "24px",
              width: "100%",
              maxWidth: "520px",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--card-border)",
                paddingBottom: "14px",
              }}
            >
              <h3 style={{ fontWeight: 700, fontSize: "15px", color: "var(--heading-color)" }}>
                Ajuste e Recálculo de Questão da Prova
              </h3>
              <button
                onClick={() => setIsAdjustModalOpen(false)}
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "8px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  color: "var(--chumbo)",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--chumbo)", display: "block" }}>
                  Selecione a Questão:
                </label>
                <select
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                  style={{
                    width: "100%",
                    fontSize: "12px",
                    borderRadius: "10px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    color: "var(--heading-color)",
                    padding: "8px 12px",
                    marginTop: "6px",
                  }}
                >
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      Questão {it.orderIndex} — Gabarito Atual: {it.correctLetter} ({it.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--chumbo)", display: "block" }}>
                  Ação Desejada:
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: "16px", marginTop: "8px", flexWrap: "wrap" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--heading-color)", cursor: "pointer" }}>
                    <input
                      type="radio"
                      name="adjustType"
                      checked={adjustActionType === "anular"}
                      onChange={() => setAdjustActionType("anular")}
                    />
                    Anular Questão (exclui do cálculo sem penalizar alunos)
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--heading-color)", cursor: "pointer" }}>
                    <input
                      type="radio"
                      name="adjustType"
                      checked={adjustActionType === "trocar_gabarito"}
                      onChange={() => setAdjustActionType("trocar_gabarito")}
                    />
                    Trocar Gabarito
                  </label>
                </div>
              </div>

              {adjustActionType === "trocar_gabarito" && (
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--chumbo)", display: "block" }}>
                    Nova Alternativa Correta:
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "8px" }}>
                    {(["A", "B", "C", "D", "E"] as OptionLetter[]).map((letter) => (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => setNewCorrectLetter(letter)}
                        style={{
                          width: "36px",
                          height: "36px",
                          borderRadius: "10px",
                          fontWeight: 700,
                          fontSize: "12px",
                          cursor: "pointer",
                          border: newCorrectLetter === letter ? "1px solid var(--pulso)" : "1px solid var(--card-border)",
                          background: newCorrectLetter === letter ? "var(--pulso)" : "var(--input-bg)",
                          color: newCorrectLetter === letter ? "#FFFFFF" : "var(--heading-color)",
                        }}
                      >
                        {letter}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--chumbo)", display: "block" }}>
                  Justificativa Pedagógica Formal (obrigatória para auditoria):
                </label>
                <textarea
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Ex: Item anulado por duplicidade de gabarito técnico entre as alternativas B e C..."
                  rows={3}
                  style={{
                    width: "100%",
                    fontSize: "12px",
                    borderRadius: "10px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    color: "var(--heading-color)",
                    padding: "10px 12px",
                    marginTop: "6px",
                    resize: "vertical",
                  }}
                />
              </div>

              {adjustFeedback && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    fontSize: "12px",
                    fontWeight: 500,
                    background: adjustFeedback.type === "success" ? "rgba(16, 185, 129, 0.1)" : "rgba(244, 63, 94, 0.1)",
                    color: adjustFeedback.type === "success" ? "#047857" : "#BE123C",
                    border: adjustFeedback.type === "success" ? "1px solid rgba(16, 185, 129, 0.3)" : "1px solid rgba(244, 63, 94, 0.3)",
                  }}
                >
                  {adjustFeedback.msg}
                </div>
              )}

              {/* Histórico de Auditoria de Ajustes Anteriores */}
              {adjustments && adjustments.length > 0 && (
                <div style={{ paddingTop: "10px", borderTop: "1px solid var(--card-border)" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--heading-color)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "8px" }}>
                    Histórico de Auditoria ({adjustments.length} registro(s))
                  </span>
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "120px", overflowY: "auto", paddingRight: "4px" }}>
                    {adjustments.map((adj) => (
                      <div
                        key={adj.id}
                        style={{
                          padding: "8px 10px",
                          borderRadius: "8px",
                          background: "var(--input-bg)",
                          border: "1px solid var(--card-border)",
                          fontSize: "11px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontWeight: 600, color: "var(--heading-color)" }}>
                          <span>
                            {adj.actionType === "anular" ? "Anulação de Item" : `Gabarito Retificado: ${adj.previousLetter} ➔ ${adj.newLetter}`}
                          </span>
                          <span style={{ color: "var(--chumbo)", fontSize: "10px" }}>
                            {new Date(adj.createdAt).toLocaleDateString("pt-BR")}
                          </span>
                        </div>
                        <p style={{ color: "var(--chumbo)", fontSize: "10px", marginTop: "3px" }}>&ldquo;{adj.reason}&rdquo;</p>
                        <div style={{ fontSize: "9px", color: "var(--chumbo)", marginTop: "2px" }}>Por: {adj.performedByName}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: "8px",
                borderTop: "1px solid var(--card-border)",
                paddingTop: "14px",
              }}
            >
              <button
                onClick={() => setIsAdjustModalOpen(false)}
                style={{
                  padding: "8px 14px",
                  fontSize: "12px",
                  fontWeight: 500,
                  borderRadius: "10px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  color: "var(--heading-color)",
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>
              <button
                onClick={handleApplyAdjustment}
                disabled={isSubmittingAdjust}
                style={{
                  padding: "8px 16px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  cursor: isSubmittingAdjust ? "not-allowed" : "pointer",
                  opacity: isSubmittingAdjust ? 0.6 : 1,
                }}
              >
                {isSubmittingAdjust ? "Processando e recalculando..." : "Confirmar e Recalcular Notas"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 2: AVISO E REGISTRO LGPD PARA VISUALIZAÇÃO DE ALUNO ─── */}
      {lgpdModalStudent && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            background: "rgba(10, 14, 24, 0.65)",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.25)",
              padding: "24px",
              width: "100%",
              maxWidth: "460px",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#D97706", fontWeight: 700, fontSize: "15px" }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <h3>Aviso de Conformidade e Auditoria LGPD</h3>
            </div>

            <p style={{ fontSize: "13px", color: "var(--chumbo)", lineHeight: 1.55 }}>
              Você está prestes a acessar os dados individuais e a devolutiva detalhada do estudante{" "}
              <strong style={{ color: "var(--heading-color)" }}>{lgpdModalStudent.studentName}</strong> (
              {lgpdModalStudent.studentRa}).
            </p>
            <p
              style={{
                fontSize: "12px",
                color: "var(--chumbo)",
                background: "var(--input-bg)",
                padding: "12px",
                borderRadius: "10px",
                border: "1px solid var(--card-border)",
                lineHeight: 1.5,
              }}
            >
              Conforme as diretrizes institucionais e a legislação de proteção de dados (LGPD), este acesso será
              formalmente registrado em log de auditoria com seu usuário, data e finalidade pedagógica.
            </p>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: "8px",
                borderTop: "1px solid var(--card-border)",
                paddingTop: "14px",
                marginTop: "4px",
              }}
            >
              <button
                onClick={() => setLgpdModalStudent(null)}
                style={{
                  padding: "8px 14px",
                  fontSize: "12px",
                  fontWeight: 500,
                  borderRadius: "10px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  color: "var(--heading-color)",
                  cursor: "pointer",
                }}
              >
                Voltar
              </button>
              <button
                onClick={handleConfirmLgpdView}
                disabled={isLoggingLgpd}
                style={{
                  padding: "8px 16px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  cursor: isLoggingLgpd ? "not-allowed" : "pointer",
                  opacity: isLoggingLgpd ? 0.6 : 1,
                }}
              >
                {isLoggingLgpd ? "Registrando log..." : "Confirmar Acesso e Abrir Devolutiva"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: DICIONÁRIO DE DADOS DA EXPORTAÇÃO (PR-10) ─── */}
      {isDictModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            background: "rgba(10, 14, 24, 0.65)",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.25)",
              padding: "24px",
              width: "100%",
              maxWidth: "680px",
              maxHeight: "85vh",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--card-border)",
                paddingBottom: "14px",
              }}
            >
              <div>
                <h3 style={{ fontWeight: 700, fontSize: "15px", color: "var(--heading-color)" }}>
                  Dicionário de Dados — Exportação Aluno × Item × Alternativa
                </h3>
                <p style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "2px" }}>
                  Referência técnica das colunas contidas no arquivo CSV/XLSX exportado (PR-10).
                </p>
              </div>
              <button
                onClick={() => setIsDictModalOpen(false)}
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "8px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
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

            <div style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px", paddingRight: "4px", flex: 1 }}>
              {Object.entries(generateDataDictionary()).map(([col, meta]) => (
                <div
                  key={col}
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    fontSize: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "4px" }}>
                    <span style={{ fontFamily: "monospace", fontWeight: 700, color: "var(--heading-color)", fontSize: "12px" }}>{col}</span>
                    <span
                      style={{
                        fontSize: "10px",
                        padding: "2px 8px",
                        borderRadius: "6px",
                        background: "var(--card-bg)",
                        border: "1px solid var(--card-border)",
                        color: "var(--chumbo)",
                        fontFamily: "monospace",
                      }}
                    >
                      {meta.tipo}
                    </span>
                  </div>
                  <p style={{ color: "var(--chumbo)", fontSize: "11px", lineHeight: 1.45 }}>{meta.descricao}</p>
                  <p style={{ fontSize: "10px", color: "var(--pulso)", marginTop: "4px", fontWeight: 600 }}>Regra: {meta.regra}</p>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", borderTop: "1px solid var(--card-border)", paddingTop: "14px" }}>
              <button
                onClick={() => setIsDictModalOpen(false)}
                style={{
                  padding: "8px 16px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  cursor: "pointer",
                }}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 4: DETALHES DA QUESTÃO E DEVOLUTIVA PSICOMÉTRICA (PR-09 / QB-12) ─── */}
      {selectedPsychItem && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            background: "rgba(10, 14, 24, 0.65)",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.25)",
              padding: "24px",
              width: "100%",
              maxWidth: "780px",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            {/* Cabeçalho */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--card-border)",
                paddingBottom: "14px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <span style={{ fontWeight: 700, fontSize: "15px", color: "var(--heading-color)" }}>
                  Questão {selectedPsychItem.orderIndex < 10 ? `0${selectedPsychItem.orderIndex}` : selectedPsychItem.orderIndex}
                </span>
                <span
                  style={{
                    padding: "3px 9px",
                    borderRadius: "6px",
                    fontSize: "11px",
                    fontWeight: 600,
                    background: "var(--input-bg)",
                    border: "1px solid var(--card-border)",
                    color: "var(--heading-color)",
                  }}
                >
                  {selectedPsychItem.area}
                </span>
                {selectedPsychItem.tema && (
                  <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>• {selectedPsychItem.tema}</span>
                )}
                {selectedPsychItem.isAnulado && (
                  <span
                    style={{
                      padding: "3px 8px",
                      borderRadius: "6px",
                      fontSize: "11px",
                      fontWeight: 700,
                      background: "rgba(244, 63, 94, 0.12)",
                      color: "#BE123C",
                      border: "1px solid rgba(244, 63, 94, 0.3)",
                    }}
                  >
                    Item Anulado
                  </span>
                )}
              </div>
              <button
                onClick={() => setSelectedPsychItem(null)}
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "8px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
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

            {/* Corpo rolável */}
            <div style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: "14px", paddingRight: "4px", flex: 1, fontSize: "12px" }}>
              {/* Contexto Clínico se houver */}
              {selectedPsychItem.clinicalContext && (
                <div
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    border: "1px solid var(--card-border)",
                    fontStyle: "italic",
                    color: "var(--chumbo)",
                    lineHeight: 1.55,
                  }}
                >
                  {selectedPsychItem.clinicalContext}
                </div>
              )}

              {/* Enunciado */}
              <div
                style={{
                  padding: "14px",
                  borderRadius: "10px",
                  border: "1px solid var(--card-border)",
                  background: "var(--card-bg)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <div style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--chumbo)" }}>
                  Enunciado:
                </div>
                <p style={{ color: "var(--heading-color)", fontSize: "12px", lineHeight: 1.6, whiteSpace: "pre-line", fontWeight: 500 }}>
                  {selectedPsychItem.statement}
                </p>
              </div>

              {/* Alternativas e Frequências */}
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <div style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--chumbo)" }}>
                  Alternativas &amp; Distribuição de Escolhas dos Alunos:
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  {items
                    .find((it) => it.id === selectedPsychItem.itemId)
                    ?.options.map((opt) => {
                      const freq = selectedPsychItem.optionFrequencies.find(
                        (f) => f.letter.toUpperCase() === opt.letter.toUpperCase()
                      );
                      const isCorrect = opt.letter.toUpperCase() === selectedPsychItem.correctLetter.toUpperCase();
                      const isDominant = opt.letter === selectedPsychItem.dominantDistractorLetter;

                      return (
                        <div
                          key={opt.letter}
                          style={{
                            padding: "10px 12px",
                            borderRadius: "10px",
                            border: isCorrect
                              ? "1px solid rgba(16, 185, 129, 0.45)"
                              : isDominant
                              ? "1px solid rgba(147, 51, 234, 0.45)"
                              : "1px solid var(--card-border)",
                            background: isCorrect
                              ? "rgba(16, 185, 129, 0.08)"
                              : isDominant
                              ? "rgba(147, 51, 234, 0.08)"
                              : "var(--input-bg)",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px" }}>
                            <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
                              <span
                                style={{
                                  fontFamily: "monospace",
                                  fontWeight: 700,
                                  padding: "2px 7px",
                                  borderRadius: "6px",
                                  fontSize: "11px",
                                  background: isCorrect
                                    ? "#059669"
                                    : isDominant
                                    ? "#7E22CE"
                                    : "var(--card-bg)",
                                  color: isCorrect || isDominant ? "#FFFFFF" : "var(--chumbo)",
                                  border: isCorrect || isDominant ? "none" : "1px solid var(--card-border)",
                                }}
                              >
                                {opt.letter}
                              </span>
                              <span style={{ color: "var(--heading-color)", lineHeight: 1.45 }}>{opt.text}</span>
                            </div>

                            <div style={{ textAlign: "right", flexShrink: 0 }}>
                              <span style={{ fontWeight: 700, color: "var(--heading-color)", display: "block" }}>
                                {freq ? `${freq.percentage}%` : "0%"}
                              </span>
                              <span style={{ fontSize: "10px", color: "var(--chumbo)", display: "block" }}>
                                {freq ? `${freq.count} aluno(s)` : "0"}
                              </span>
                            </div>
                          </div>

                          {(isCorrect || isDominant) && (
                            <div style={{ marginTop: "6px", display: "flex", alignItems: "center", gap: "10px" }}>
                              {isCorrect && (
                                <span style={{ fontSize: "10px", fontWeight: 700, color: "#059669" }}>
                                  ✓ GABARITO OFICIAL
                                </span>
                              )}
                              {isDominant && (
                                <span style={{ fontSize: "10px", fontWeight: 700, color: "#7E22CE" }}>
                                  ⚠ DISTRATOR DOMINANTE (mais assinalado que o gabarito)
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Devolutiva / Comentário */}
              {selectedPsychItem.explanation && (
                <div
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    background: "rgba(14, 165, 233, 0.08)",
                    border: "1px solid rgba(14, 165, 233, 0.28)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <div style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "#0369A1" }}>
                    Comentário Pedagógico / Devolutiva:
                  </div>
                  <p style={{ color: "var(--heading-color)", fontSize: "12px", lineHeight: 1.55, whiteSpace: "pre-line" }}>
                    {selectedPsychItem.explanation}
                  </p>
                </div>
              )}

              {/* Painel de Métricas Psicométricas da Questão */}
              <div
                style={{
                  padding: "14px",
                  borderRadius: "10px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <div style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--chumbo)" }}>
                  Diagnóstico Psicométrico do Item nesta Prova:
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px", textAlign: "center" }}>
                  <div style={{ padding: "10px", borderRadius: "8px", background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
                    <div style={{ fontSize: "10px", color: "var(--chumbo)" }}>Facilidade (p)</div>
                    <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--heading-color)", marginTop: "4px" }}>
                      {selectedPsychItem.facilityIndex !== null
                        ? `${(selectedPsychItem.facilityIndex * 100).toFixed(1)}% (p = ${selectedPsychItem.facilityIndex})`
                        : "—"}
                    </div>
                  </div>
                  <div style={{ padding: "10px", borderRadius: "8px", background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
                    <div style={{ fontSize: "10px", color: "var(--chumbo)" }}>Discriminação (D)</div>
                    <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--heading-color)", marginTop: "4px" }}>
                      {selectedPsychItem.discriminationIndex !== null
                        ? selectedPsychItem.discriminationIndex.toFixed(2)
                        : "—"}
                    </div>
                  </div>
                  <div style={{ padding: "10px", borderRadius: "8px", background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
                    <div style={{ fontSize: "10px", color: "var(--chumbo)" }}>Ponto-Bisserial (r)</div>
                    <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--heading-color)", marginTop: "4px" }}>
                      {selectedPsychItem.correctedPointBiserial !== null
                        ? selectedPsychItem.correctedPointBiserial.toFixed(2)
                        : "—"}
                    </div>
                  </div>
                </div>

                {/* Sinais Ativos */}
                {selectedPsychItem.flags.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <div style={{ fontSize: "10px", fontWeight: 600, color: "var(--chumbo)" }}>
                      Sinais e Alertas Identificados:
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {selectedPsychItem.flags.map((flag) => (
                        <div
                          key={flag.type}
                          className={`border ${flag.badgeClass}`}
                          style={{ padding: "8px 10px", borderRadius: "8px", fontSize: "12px", display: "flex", alignItems: "flex-start", gap: "8px" }}
                        >
                          <span style={{ fontWeight: 700, flexShrink: 0 }}>{flag.shortLabel}:</span>
                          <span>{flag.description}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: "11px", color: "#059669", fontWeight: 600 }}>
                    ✓ Item psicometricamente equilibrado: discriminação satisfatória e distribuição coerente de distratores.
                  </div>
                )}
              </div>
            </div>

            {/* Rodapé do Modal */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid var(--card-border)", paddingTop: "14px" }}>
              <button
                onClick={() => {
                  setSelectedFormulaTopic("geral");
                  setIsFormulasModalOpen(true);
                }}
                style={{ fontSize: "12px", color: "var(--pulso)", fontWeight: 600, background: "transparent", border: "none", cursor: "pointer" }}
              >
                Como esses indicadores são calculados?
              </button>
              <button
                onClick={() => setSelectedPsychItem(null)}
                style={{
                  padding: "8px 16px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  cursor: "pointer",
                }}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 5: GUIA EXPLICATIVO DE FÓRMULAS E CRITÉRIOS (DR. FILIPE / DR. BRUNO) ─── */}
      {isFormulasModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            background: "rgba(10, 14, 24, 0.65)",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.25)",
              padding: "24px",
              width: "100%",
              maxWidth: "680px",
              maxHeight: "85vh",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--card-border)",
                paddingBottom: "14px",
              }}
            >
              <div>
                <h3 style={{ fontWeight: 700, fontSize: "15px", color: "var(--heading-color)" }}>
                  Como são calculados os indicadores psicométricos
                </h3>
                <p style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "2px" }}>
                  Fórmulas e definições conforme ESPEC-B2B.md (Seção 6) e aprovações médicas (Dr. Filipe e Dr. Bruno).
                </p>
              </div>
              <button
                onClick={() => setIsFormulasModalOpen(false)}
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "8px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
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

            {/* Abas internas do guia de fórmulas */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                borderBottom: "1px solid var(--card-border)",
                paddingBottom: "10px",
                overflowX: "auto",
                fontSize: "12px",
              }}
            >
              {(
                [
                  { id: "geral", label: "Visão Geral" },
                  { id: "p", label: "Facilidade (p)" },
                  { id: "d", label: "Discriminação (D)" },
                  { id: "r", label: "Ponto-Bisserial (r)" },
                  { id: "kr20", label: "KR-20" },
                ] as const
              ).map((tab) => {
                const active = selectedFormulaTopic === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setSelectedFormulaTopic(tab.id)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "8px",
                      fontWeight: 600,
                      fontSize: "12px",
                      cursor: "pointer",
                      border: active ? "1px solid var(--pulso)" : "1px solid transparent",
                      background: active ? "var(--pulso)" : "var(--input-bg)",
                      color: active ? "#FFFFFF" : "var(--chumbo)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Conteúdo rolável */}
            <div
              style={{
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                paddingRight: "4px",
                flex: 1,
                fontSize: "12px",
                lineHeight: 1.6,
                color: "var(--chumbo)",
              }}
            >
              {selectedFormulaTopic === "geral" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <p>
                    A plataforma MedPleni utiliza os parâmetros clássicos da psicometria educacional e do Guia de Itens do INEP para avaliar a qualidade técnica das provas e de cada questão individual.
                  </p>
                  <div
                    style={{
                      padding: "12px",
                      borderRadius: "10px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                    }}
                  >
                    <div style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "12px" }}>Critérios e Amostras:</div>
                    <ul style={{ paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "4px", listStyleType: "disc" }}>
                      <li>
                        <strong>Amostra pequena (n &lt; 30):</strong> A plataforma calcula os indicadores normalmente, mas exibe aviso visual destacando risco de flutuação estatística.
                      </li>
                      <li>
                        <strong>Amostra insuficiente (n &lt; 10):</strong> Para n &lt; 10, o cálculo de Discriminação (D), Ponto-Bisserial (r) e KR-20 é desabilitado para evitar distorções graves.
                      </li>
                      <li>
                        <strong>Itens anulados:</strong> Saem integralmente do cálculo de consistência (KR-20) e do escore total dos alunos, não penalizando a turma.
                      </li>
                    </ul>
                  </div>
                  <p style={{ fontSize: "11px", color: "var(--pulso)" }}>
                    O documento completo com as fórmulas teóricas e o exemplo numérico resolvido passo a passo está disponível em{" "}
                    <code style={{ fontFamily: "monospace", background: "var(--input-bg)", padding: "2px 6px", borderRadius: "4px", border: "1px solid var(--card-border)" }}>
                      docs/b2b/FORMULAS.md
                    </code>.
                  </p>
                </div>
              )}

              {selectedFormulaTopic === "p" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div
                    style={{
                      padding: "12px",
                      borderRadius: "10px",
                      background: "var(--input-bg)",
                      border: "1px solid var(--card-border)",
                      fontFamily: "monospace",
                      textAlign: "center",
                      color: "var(--heading-color)",
                      fontWeight: 700,
                      fontSize: "13px",
                    }}
                  >
                    p = (Acertos no Item) ÷ (Total de Alunos da Amostra)
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ fontWeight: 700, color: "var(--heading-color)" }}>Como é calculado:</div>
                    <p>
                      O Índice de Facilidade (p) mede a proporção de alunos que responderam corretamente ao item. Varia entre 0,00 (0% de acerto) e 1,00 (100% de acerto).
                    </p>
                    <div style={{ fontWeight: 700, color: "var(--heading-color)" }}>Interpretação:</div>
                    <ul style={{ paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "4px", listStyleType: "disc" }}>
                      <li><strong>p &gt; 0,90 (Muito Fácil):</strong> Quase todos os estudantes acertam. Contribui pouco para discriminar níveis de proficiência.</li>
                      <li><strong>0,40 ≤ p ≤ 0,70 (Faixa Ideal):</strong> Dificuldade média adequada, onde o item atinge seu maior potencial discriminativo.</li>
                      <li><strong>p &lt; 0,20 (Muito Difícil):</strong> Menos de 20% de acertos. Recomenda-se analisar se houve excesso de complexidade ou ambiguidade.</li>
                    </ul>
                  </div>
                </div>
              )}

              {selectedFormulaTopic === "d" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div
                    style={{
                      padding: "12px",
                      borderRadius: "10px",
                      background: "var(--input-bg)",
                      border: "1px solid var(--card-border)",
                      fontFamily: "monospace",
                      textAlign: "center",
                      color: "var(--heading-color)",
                      fontWeight: 700,
                      fontSize: "13px",
                    }}
                  >
                    D = p(27% Superior) − p(27% Inferior)
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ fontWeight: 700, color: "var(--heading-color)" }}>Como é calculado:</div>
                    <p>
                      Conforme a clássica técnica de Kelley (1939), ordenam-se os alunos da prova por nota total e selecionam-se os 27% com melhor desempenho (grupo superior) e os 27% com menor desempenho (grupo inferior). O índice D é a diferença entre a taxa de acerto desses dois grupos.
                    </p>
                    <div style={{ fontWeight: 700, color: "var(--heading-color)" }}>Interpretação:</div>
                    <ul style={{ paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "4px", listStyleType: "disc" }}>
                      <li><strong>D ≥ 0,40:</strong> Discriminação excelente. Item de alto valor seletivo.</li>
                      <li><strong>0,20 ≤ D &lt; 0,40:</strong> Discriminação boa a moderada.</li>
                      <li><strong>D &lt; 0,20:</strong> Discriminação fraca.</li>
                      <li><strong>D &lt; 0 (Discriminação Negativa):</strong> Crítico. Alunos mais fracos acertaram mais que os alunos com melhor nota geral. Indica pegadinha involuntária ou erro de gabarito.</li>
                    </ul>
                  </div>
                </div>
              )}

              {selectedFormulaTopic === "r" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div
                    style={{
                      padding: "12px",
                      borderRadius: "10px",
                      background: "var(--input-bg)",
                      border: "1px solid var(--card-border)",
                      fontFamily: "monospace",
                      textAlign: "center",
                      color: "var(--heading-color)",
                      fontWeight: 700,
                      fontSize: "13px",
                    }}
                  >
                    r = Pearson(Acerto no Item, Nota Total sem o Item)
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ fontWeight: 700, color: "var(--heading-color)" }}>Como é calculado:</div>
                    <p>
                      Calcula a correlação de Pearson entre o vetor binário de acerto (0 ou 1) e o total de acertos nas outras questões da prova. A correção (exclusão do próprio item do total) é essencial para evitar falsa correlação espúria e auto-inflação estatística.
                    </p>
                    <div style={{ fontWeight: 700, color: "var(--heading-color)" }}>Interpretação:</div>
                    <ul style={{ paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "4px", listStyleType: "disc" }}>
                      <li><strong>r ≥ 0,30:</strong> Excelente coerência interna. O item caminha na mesma direção da prova.</li>
                      <li><strong>0,00 ≤ r &lt; 0,20 (Discriminação Baixa):</strong> O item pouco contribui para a régua da prova.</li>
                      <li><strong>r &lt; 0 (Discriminação Negativa):</strong> Alerta crítico. Deve ser inspecionado imediatamente pelo docente responsável.</li>
                    </ul>
                  </div>
                </div>
              )}

              {selectedFormulaTopic === "kr20" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div
                    style={{
                      padding: "12px",
                      borderRadius: "10px",
                      background: "var(--input-bg)",
                      border: "1px solid var(--card-border)",
                      fontFamily: "monospace",
                      textAlign: "center",
                      color: "var(--heading-color)",
                      fontWeight: 700,
                      fontSize: "13px",
                    }}
                  >
                    KR-20 = [k / (k − 1)] × [1 − (Σ pᵢ(1 − pᵢ)) / σ²]
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ fontWeight: 700, color: "var(--heading-color)" }}>Como é calculado:</div>
                    <p>
                      A fórmula Kuder-Richardson 20 afere a consistência interna da avaliação como um todo (equivalente ao Alfa de Cronbach para itens dicotômicos de acerto e erro). Compara a soma das variâncias dos itens com a variância populacional da nota total (σ²).
                    </p>
                    <div style={{ fontWeight: 700, color: "var(--heading-color)" }}>Interpretação e Leitura:</div>
                    <ul style={{ paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "4px", listStyleType: "disc" }}>
                      <li><strong>KR-20 ≥ 0,80:</strong> Excelente confiabilidade e consistência interna.</li>
                      <li><strong>0,70 ≤ KR-20 &lt; 0,80:</strong> Boa confiabilidade, amplamente recomendada para avaliações somativas e decisões de aprovação.</li>
                      <li><strong>0,60 ≤ KR-20 &lt; 0,70:</strong> Confiabilidade moderada, aceitável para testes formativos e diagnósticos.</li>
                      <li><strong>KR-20 &lt; 0,60:</strong> Baixa confiabilidade. Itens pouco correlacionados entre si ou pouca variação entre os alunos.</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", borderTop: "1px solid var(--card-border)", paddingTop: "14px" }}>
              <button
                onClick={() => setIsFormulasModalOpen(false)}
                style={{
                  padding: "8px 16px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  cursor: "pointer",
                }}
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
