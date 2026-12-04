"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import type { B2BUserContext } from "@/lib/b2b/types";
import type { TaxArea } from "@/lib/b2b/taxonomy-types";
import type {
  ExamSummary,
  ExamMatrixDistribution,
  SelectedQuestionItem,
  ExamPreCheckResult,
} from "@/lib/b2b/exams-types";
import {
  getInepReferenceMatrix,
  autoSelectQuestionsAction,
  saveAndPublishExamAction,
  duplicateAssessmentAction,
  adoptMedPleniTemplateAction,
} from "@/lib/b2b/exams-actions";
import { runExamPreChecks } from "@/lib/b2b/exams-checker";
import { IndicatorFootnote } from "@/components/b2b";

interface ClassGroupOption {
  id: string;
  label: string;
  period: number;
  courseName: string;
}

interface TeacherOption {
  userId: string;
  name: string;
  role: string;
}

interface ProvasClientProps {
  context: B2BUserContext;
  initialAssessments: ExamSummary[];
  templates: ExamSummary[];
  classGroups: ClassGroupOption[];
  teachers: TeacherOption[];
  canonicalAreas: TaxArea[];
}

export default function ProvasClient({
  context,
  initialAssessments,
  templates,
  classGroups,
  teachers,
  canonicalAreas,
}: ProvasClientProps) {
  const [assessments, setAssessments] = useState<ExamSummary[]>(initialAssessments);
  const [statusFilter, setStatusFilter] = useState<string>("todos");
  const [typeFilter, setTypeFilter] = useState<string>("todos");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  // Modais
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [isTemplatesModalOpen, setIsTemplatesModalOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [feedbackMessage, setFeedbackMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Estado do Assistente (Wizard)
  const [title, setTitle] = useState("");
  const [examType, setExamType] = useState<string>("prova_regular");
  const [modality, setModality] = useState<string>("online");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [selectedClassGroups, setSelectedClassGroups] = useState<string[]>([]);
  const [coauthors, setCoauthors] = useState<string[]>([]);
  const [reviewerId, setReviewerId] = useState<string>("");
  const [reviewerFilterAreaOnly, setReviewerFilterAreaOnly] = useState(false);

  // Matriz
  const [matrix, setMatrix] = useState<ExamMatrixDistribution>({
    totalQuestions: 20,
    areas: {
      "Clínica Médica": 5,
      "Cirurgia Geral": 4,
      "Ginecologia e Obstetrícia": 4,
      Pediatria: 4,
      "Medicina de Família e Comunidade": 3,
    },
    difficultyCurve: { facil: 30, media: 50, dificil: 20 },
    minImageQuota: 2,
  });

  // Itens Selecionados no Caderno
  const [selectedItems, setSelectedItems] = useState<SelectedQuestionItem[]>([]);
  const [isAutoSelecting, setIsAutoSelecting] = useState(false);

  // KPIs
  const totalExams = assessments.length;
  const publishedCount = assessments.filter((a) => a.status === "publicada" || a.status === "aplicada").length;
  const inReviewOrDraftCount = assessments.filter((a) => a.status === "rascunho" || a.status === "em_revisao").length;
  const enamedCount = assessments.filter((a) => a.type.startsWith("simulado_enamed")).length;

  // Filtros de visualização
  const filteredAssessments = assessments.filter((a) => {
    if (statusFilter !== "todos" && a.status !== statusFilter) return false;
    if (typeFilter !== "todos" && a.type !== typeFilter) return false;
    if (searchTerm.trim() && !a.title.toLowerCase().includes(searchTerm.toLowerCase())) return false;
    return true;
  });

  // Ações do Assistente
  const handleLoadInepMatrix = async () => {
    const res = await getInepReferenceMatrix(examType);
    setMatrix(res.matrix);
  };

  const handleRunAutoSelection = async () => {
    setIsAutoSelecting(true);
    try {
      const items = await autoSelectQuestionsAction({
        matrix,
        classGroupIds: selectedClassGroups,
      });
      setSelectedItems(items);
    } catch {
      setFeedbackMessage({ text: "Erro ao executar seleção assistida.", type: "error" });
    } finally {
      setIsAutoSelecting(false);
    }
  };

  const handleDuplicate = async (examId: string) => {
    startTransition(async () => {
      const res = await duplicateAssessmentAction(examId);
      if (res.success && res.newAssessmentId) {
        setFeedbackMessage({ text: "Avaliação duplicada com sucesso como novo rascunho.", type: "success" });
        // Recarrega localmente
        const found = assessments.find((a) => a.id === examId);
        if (found) {
          setAssessments([
            {
              ...found,
              id: res.newAssessmentId,
              title: `${found.title} (Cópia)`,
              status: "rascunho",
              created_at: new Date().toISOString(),
            },
            ...assessments,
          ]);
        }
      } else {
        setFeedbackMessage({ text: res.message || "Erro ao duplicar.", type: "error" });
      }
    });
  };

  const handleAdoptTemplate = async (templateId: string) => {
    startTransition(async () => {
      const res = await adoptMedPleniTemplateAction(templateId);
      if (res.success && res.assessmentId) {
        setFeedbackMessage({ text: "Simulado Nacional adotado com sucesso!", type: "success" });
        setIsTemplatesModalOpen(false);
        const tpl = templates.find((t) => t.id === templateId);
        if (tpl) {
          setAssessments([
            {
              ...tpl,
              id: res.assessmentId,
              title: `${tpl.title} — ${context.institution.initials}`,
              status: "rascunho",
              is_template: false,
              created_at: new Date().toISOString(),
            },
            ...assessments,
          ]);
        }
      } else {
        setFeedbackMessage({ text: res.message || "Erro ao adotar simulado.", type: "error" });
      }
    });
  };

  const handleSaveExam = async (actionType: "save_draft" | "send_to_review" | "publish_now") => {
    startTransition(async () => {
      const res = await saveAndPublishExamAction({
        title,
        type: examType,
        modality,
        startsAt,
        endsAt,
        durationMinutes,
        classGroupIds: selectedClassGroups,
        coauthors,
        reviewerId: reviewerId || undefined,
        matrix,
        items: selectedItems,
        action: actionType,
      });

      if (res.success && res.assessmentId) {
        const msg =
          actionType === "publish_now"
            ? "Avaliação publicada oficialmente! Caderno congelado e 4 formas (A, B, C, D) geradas."
            : actionType === "send_to_review"
            ? "Avaliação enviada para a fila de revisão única."
            : "Rascunho salvo com sucesso.";
        setFeedbackMessage({ text: msg, type: "success" });
        setIsWizardOpen(false);
        // Atualiza lista
        setAssessments([
          {
            id: res.assessmentId,
            institution_id: context.institution.id,
            title,
            type: examType as ExamSummary["type"],
            modality: modality as ExamSummary["modality"],
            status: actionType === "publish_now" ? "publicada" : actionType === "send_to_review" ? "em_revisao" : "rascunho",
            duration_minutes: durationMinutes,
            author_id: context.userId,
            coauthors,
            planned_matrix: matrix,
            is_template: false,
            created_at: new Date().toISOString(),
            targets_count: selectedClassGroups.length,
          },
          ...assessments,
        ]);
      } else {
        setFeedbackMessage({ text: res.message || "Erro ao salvar avaliação.", type: "error" });
      }
    });
  };

  const preChecks: ExamPreCheckResult = runExamPreChecks(matrix, selectedItems);

  return (
    <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "8px 0 40px" }} className="space-y-6">
      {/* Notificação / Feedback */}
      {feedbackMessage && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: "10px",
            fontSize: "13px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: feedbackMessage.type === "success" ? "rgba(22, 163, 74, 0.08)" : "rgba(220, 38, 38, 0.08)",
            border: feedbackMessage.type === "success" ? "1px solid rgba(22, 163, 74, 0.25)" : "1px solid rgba(220, 38, 38, 0.25)",
            color: feedbackMessage.type === "success" ? "#16A34A" : "#DC2626",
          }}
        >
          <span>{feedbackMessage.text}</span>
          <button
            onClick={() => setFeedbackMessage(null)}
            style={{ background: "none", border: "none", fontSize: "11px", fontWeight: 700, textDecoration: "underline", cursor: "pointer", color: "inherit" }}
          >
            Fechar
          </button>
        </div>
      )}

      {/* BLOCO 1: Topo e Ações Principais */}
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
          <h1 style={{ fontSize: "22px", fontWeight: 700, margin: "0 0 4px", color: "var(--heading-color)" }}>
            Provas e Avaliações
          </h1>
          <p style={{ margin: 0, fontSize: "13px", color: "var(--chumbo)" }}>
            Gestão curricular, montagem assistida por matriz de referência e aplicação de simulados ENAMED.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <button
            onClick={() => setIsTemplatesModalOpen(true)}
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
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            Simulados Prontos MedPleni
          </button>
          <button
            onClick={() => {
              setIsWizardOpen(true);
              setWizardStep(1);
            }}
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
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Nova Prova (Assistente)
          </button>
        </div>
      </div>

      {/* BLOCO 2: KPIs Executivos */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
        <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px 20px", boxShadow: "var(--card-shadow)" }}>
          <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
            Total de Provas
          </span>
          <span style={{ fontSize: "24px", fontWeight: 800, color: "var(--heading-color)", marginTop: "4px", display: "block" }}>
            {totalExams}
          </span>
        </div>
        <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px 20px", boxShadow: "var(--card-shadow)" }}>
          <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
            Publicadas / Em Andamento
          </span>
          <span style={{ fontSize: "24px", fontWeight: 800, color: "#16A34A", marginTop: "4px", display: "block" }}>
            {publishedCount}
          </span>
        </div>
        <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px 20px", boxShadow: "var(--card-shadow)" }}>
          <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
            Em Revisão / Rascunhos
          </span>
          <span style={{ fontSize: "24px", fontWeight: 800, color: "#D97706", marginTop: "4px", display: "block" }}>
            {inReviewOrDraftCount}
          </span>
        </div>
        <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px 20px", boxShadow: "var(--card-shadow)" }}>
          <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
            Simulados ENAMED
          </span>
          <span style={{ fontSize: "24px", fontWeight: 800, color: "var(--pulso)", marginTop: "4px", display: "block" }}>
            {enamedCount}
          </span>
        </div>
      </div>

      {/* BLOCO 3: Barra de Filtros e Busca */}
      <div
        style={{
          background: "var(--card-bg)",
          border: "1px solid var(--card-border)",
          borderRadius: "12px",
          padding: "14px 18px",
          boxShadow: "var(--card-shadow)",
          display: "flex",
          flexWrap: "wrap",
          gap: "12px",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ flex: 1, minWidth: "260px" }}>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar prova por título..."
            style={{
              width: "100%",
              padding: "8px 12px",
              fontSize: "12px",
              borderRadius: "8px",
              border: "1px solid var(--card-border)",
              background: "var(--input-bg)",
              color: "var(--heading-color)",
              outline: "none",
            }}
          />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: "8px 12px",
              fontSize: "12px",
              fontWeight: 500,
              borderRadius: "8px",
              border: "1px solid var(--card-border)",
              background: "var(--input-bg)",
              color: "var(--heading-color)",
              cursor: "pointer",
              outline: "none",
            }}
          >
            <option value="todos">Todos os status</option>
            <option value="rascunho">Rascunho</option>
            <option value="em_revisao">Em revisão</option>
            <option value="aprovada">Aprovada</option>
            <option value="publicada">Publicada</option>
            <option value="aplicada">Aplicada</option>
            <option value="corrigida">Corrigida</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            style={{
              padding: "8px 12px",
              fontSize: "12px",
              fontWeight: 500,
              borderRadius: "8px",
              border: "1px solid var(--card-border)",
              background: "var(--input-bg)",
              color: "var(--heading-color)",
              cursor: "pointer",
              outline: "none",
            }}
          >
            <option value="todos">Todos os tipos</option>
            <option value="prova_regular">Prova regular</option>
            <option value="simulado_enamed_4">Simulado ENAMED 4º P</option>
            <option value="simulado_enamed_8">Simulado ENAMED 8º P</option>
            <option value="simulado_enamed_12">Simulado ENAMED 12º P</option>
            <option value="pre_aula">Pré-aula</option>
            <option value="pos_aula">Pós-aula</option>
          </select>
        </div>
      </div>

      {/* BLOCO 4: Lista de Avaliações */}
      <div
        style={{
          background: "var(--card-bg)",
          border: "1px solid var(--card-border)",
          borderRadius: "12px",
          boxShadow: "var(--card-shadow)",
          overflow: "hidden",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
            <thead>
              <tr style={{ background: "var(--table-header-bg, #F8FAFC)", borderBottom: "1px solid var(--card-border)" }}>
                <th style={{ padding: "12px 16px", fontWeight: 600, color: "var(--heading-color)" }}>Título / Tipo</th>
                <th style={{ padding: "12px 16px", fontWeight: 600, color: "var(--heading-color)" }}>Modalidade</th>
                <th style={{ padding: "12px 16px", fontWeight: 600, color: "var(--heading-color)" }}>Turmas Convocadas</th>
                <th style={{ padding: "12px 16px", fontWeight: 600, color: "var(--heading-color)" }}>Duração</th>
                <th style={{ padding: "12px 16px", fontWeight: 600, color: "var(--heading-color)" }}>Status</th>
                <th style={{ padding: "12px 16px", fontWeight: 600, color: "var(--heading-color)", textAlign: "right" }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredAssessments.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: "32px", textAlign: "center", color: "var(--chumbo)", fontSize: "12px" }}>
                    Nenhuma avaliação encontrada com os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredAssessments.map((exam) => {
                  const getStatusBadge = (st: string) => {
                    switch (st) {
                      case "publicada":
                      case "aplicada":
                        return { bg: "rgba(34, 197, 94, 0.12)", color: "#16A34A", label: "Publicada" };
                      case "corrigida":
                        return { bg: "rgba(2, 132, 199, 0.12)", color: "#0284C7", label: "Corrigida" };
                      case "em_revisao":
                        return { bg: "rgba(245, 166, 35, 0.12)", color: "#D97706", label: "Em Revisão" };
                      case "aprovada":
                        return { bg: "var(--pulso-dim)", color: "var(--pulso)", label: "Aprovada" };
                      default:
                        return { bg: "var(--input-bg)", color: "var(--chumbo)", label: "Rascunho" };
                    }
                  };
                  const badge = getStatusBadge(exam.status);

                  return (
                    <tr
                      key={exam.id}
                      style={{ borderBottom: "1px solid var(--card-border)", transition: "background 0.15s ease" }}
                    >
                      <td style={{ padding: "12px 16px" }}>
                        <Link
                          href={`/instituicao/provas/${exam.id}/resultado`}
                          style={{ fontWeight: 600, color: "var(--heading-color)", textDecoration: "none" }}
                        >
                          {exam.title}
                        </Link>
                        <div style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "2px", textTransform: "capitalize" }}>
                          {exam.type.replace(/_/g, " ")}
                        </div>
                      </td>
                      <td style={{ padding: "12px 16px", color: "var(--chumbo)", textTransform: "capitalize" }}>
                        {exam.modality}
                      </td>
                      <td style={{ padding: "12px 16px", color: "var(--chumbo)" }}>
                        {exam.class_groups_labels && exam.class_groups_labels.length > 0
                          ? exam.class_groups_labels.join(", ")
                          : "Geral da Instituição"}
                      </td>
                      <td style={{ padding: "12px 16px", color: "var(--chumbo)" }}>
                        {exam.duration_minutes} min
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "3px 10px",
                            borderRadius: "9999px",
                            fontSize: "11px",
                            fontWeight: 600,
                            textTransform: "uppercase",
                            letterSpacing: "0.04em",
                            background: badge.bg,
                            color: badge.color,
                          }}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <Link
                            href={`/instituicao/provas/${exam.id}/resultado`}
                            style={{
                              padding: "5px 12px",
                              fontSize: "11px",
                              fontWeight: 600,
                              borderRadius: "6px",
                              background: "var(--pulso)",
                              color: "#FFFFFF",
                              textDecoration: "none",
                            }}
                          >
                            Resultado
                          </Link>
                          <button
                            onClick={() => handleDuplicate(exam.id)}
                            disabled={isPending}
                            style={{
                              padding: "5px 12px",
                              fontSize: "11px",
                              fontWeight: 600,
                              borderRadius: "6px",
                              border: "1px solid var(--card-border)",
                              background: "var(--card-bg)",
                              color: "var(--heading-color)",
                              cursor: "pointer",
                            }}
                          >
                            Duplicar
                          </button>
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

      {/* BLOCO 5: Rodapé Padronizado */}
      <IndicatorFootnote
        base={`${assessments.length} avaliações cadastradas`}
        periodo="Ano Letivo 2027"
        fonte="Módulo de Provas MedPleni B2B (PR-01 a PR-06)"
      />

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL 1: ASSISTENTE DE NOVA PROVA EM 4 PASSOS (WIZARD)                 */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {isWizardOpen && (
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
              width: "100%",
              maxWidth: "880px",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            {/* Topo do Wizard com Navegação em 4 Passos */}
            <div
              style={{
                padding: "18px 24px",
                borderBottom: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                  Assistente de Nova Prova — Passo {wizardStep} de 4
                </h2>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                  {wizardStep === 1 && "Definição: parâmetros gerais, turmas e coautores"}
                  {wizardStep === 2 && "Matriz: distribuição por área, dificuldade e cota de imagem"}
                  {wizardStep === 3 && "Seleção assistida: composição inteligente e checagem de reuso"}
                  {wizardStep === 4 && "Revisão única e publicação com formas embaralhadas"}
                </p>
              </div>
              <button
                onClick={() => setIsWizardOpen(false)}
                style={{
                  width: "30px",
                  height: "30px",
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

            {/* Stepper Visual */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                borderBottom: "1px solid var(--card-border)",
                textAlign: "center",
                fontSize: "12px",
              }}
            >
              {[
                { step: 1, label: "1. Definição" },
                { step: 2, label: "2. Matriz" },
                { step: 3, label: "3. Seleção" },
                { step: 4, label: "4. Revisão" },
              ].map((s) => {
                const isActive = wizardStep === s.step;
                const isDone = wizardStep > s.step;
                return (
                  <div
                    key={s.step}
                    style={{
                      padding: "10px 8px",
                      borderBottom: isActive
                        ? "2px solid var(--pulso)"
                        : isDone
                        ? "2px solid #10B981"
                        : "2px solid transparent",
                      background: isActive ? "var(--pulso-dim)" : "transparent",
                      color: isActive ? "var(--pulso)" : isDone ? "#059669" : "var(--chumbo)",
                      fontWeight: isActive ? 700 : isDone ? 600 : 500,
                    }}
                  >
                    {s.label}
                  </div>
                );
              })}
            </div>

            {/* Conteúdo do Passo */}
            <div style={{ padding: "22px 24px", flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "18px" }}>
              {/* PASSO 1: DEFINIÇÃO */}
              {wizardStep === 1 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                  <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: "16px" }}>
                    <div>
                      <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                        Título da Avaliação *
                      </label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Ex: Simulado Integrado ENAMED — 8º Período"
                        style={{
                          width: "100%",
                          padding: "9px 12px",
                          fontSize: "12px",
                          borderRadius: "10px",
                          border: "1px solid var(--card-border)",
                          background: "var(--input-bg)",
                          color: "var(--heading-color)",
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                        Tipo de Avaliação *
                      </label>
                      <select
                        value={examType}
                        onChange={(e) => setExamType(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "9px 12px",
                          fontSize: "12px",
                          borderRadius: "10px",
                          border: "1px solid var(--card-border)",
                          background: "var(--input-bg)",
                          color: "var(--heading-color)",
                        }}
                      >
                        <option value="prova_regular">Prova regular</option>
                        <option value="simulado_enamed_4">Simulado ENAMED 4º Período</option>
                        <option value="simulado_enamed_8">Simulado ENAMED 8º Período</option>
                        <option value="simulado_enamed_12">Simulado ENAMED 12º Período</option>
                        <option value="pre_aula">Pré-aula</option>
                        <option value="pos_aula">Pós-aula</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3" style={{ gap: "16px" }}>
                    <div>
                      <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                        Modalidade *
                      </label>
                      <select
                        value={modality}
                        onChange={(e) => setModality(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "9px 12px",
                          fontSize: "12px",
                          borderRadius: "10px",
                          border: "1px solid var(--card-border)",
                          background: "var(--input-bg)",
                          color: "var(--heading-color)",
                        }}
                      >
                        <option value="online">100% Online (com tempo por item)</option>
                        <option value="papel">Papel (folha de respostas com QR code)</option>
                        <option value="hibrida">Híbrida (caderno papel + link)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                        Duração (minutos)
                      </label>
                      <input
                        type="number"
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(Number(e.target.value))}
                        style={{
                          width: "100%",
                          padding: "9px 12px",
                          fontSize: "12px",
                          borderRadius: "10px",
                          border: "1px solid var(--card-border)",
                          background: "var(--input-bg)",
                          color: "var(--heading-color)",
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                        Janela de Aplicação (Início)
                      </label>
                      <input
                        type="datetime-local"
                        value={startsAt}
                        onChange={(e) => setStartsAt(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "9px 12px",
                          fontSize: "12px",
                          borderRadius: "10px",
                          border: "1px solid var(--card-border)",
                          background: "var(--input-bg)",
                          color: "var(--heading-color)",
                        }}
                      />
                    </div>
                  </div>

                  {/* Turmas Convocadas */}
                  <div>
                    <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "8px" }}>
                      Turmas Convocadas
                    </label>
                    <div
                      className="grid grid-cols-2 sm:grid-cols-3"
                      style={{
                        gap: "10px",
                        border: "1px solid var(--card-border)",
                        background: "var(--input-bg)",
                        padding: "12px 14px",
                        borderRadius: "10px",
                        maxHeight: "150px",
                        overflowY: "auto",
                      }}
                    >
                      {classGroups.map((cg) => (
                        <label
                          key={cg.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            fontSize: "12px",
                            color: "var(--heading-color)",
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={selectedClassGroups.includes(cg.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedClassGroups([...selectedClassGroups, cg.id]);
                              } else {
                                setSelectedClassGroups(selectedClassGroups.filter((id) => id !== cg.id));
                              }
                            }}
                          />
                          <span>
                            {cg.label} ({cg.period}º P)
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Edição Compartilhada (Coautores - Voto SPR 11) */}
                  <div>
                    <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "8px" }}>
                      Coautores (Edição Compartilhada entre Professores)
                    </label>
                    <div
                      className="grid grid-cols-2 sm:grid-cols-3"
                      style={{
                        gap: "10px",
                        border: "1px solid var(--card-border)",
                        background: "var(--input-bg)",
                        padding: "12px 14px",
                        borderRadius: "10px",
                        maxHeight: "135px",
                        overflowY: "auto",
                      }}
                    >
                      {teachers
                        .filter((t) => t.userId !== context.userId)
                        .map((t) => (
                          <label
                            key={t.userId}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              fontSize: "12px",
                              color: "var(--heading-color)",
                              cursor: "pointer",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={coauthors.includes(t.userId)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setCoauthors([...coauthors, t.userId]);
                                } else {
                                  setCoauthors(coauthors.filter((id) => id !== t.userId));
                                }
                              }}
                            />
                            <span>{t.name}</span>
                          </label>
                        ))}
                    </div>
                  </div>
                </div>
              )}

              {/* PASSO 2: MATRIZ */}
              {wizardStep === 2 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "12px",
                      padding: "14px 16px",
                      borderRadius: "12px",
                      background: "var(--input-bg)",
                      border: "1px solid var(--card-border)",
                    }}
                  >
                    <div>
                      <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--heading-color)", display: "block" }}>
                        Matriz de Referência do INEP (ENAMED)
                      </span>
                      <span style={{ fontSize: "11px", color: "var(--chumbo)", display: "block", marginTop: "2px" }}>
                        Carregue a distribuição oficial de 100 itens divididos nas 7 áreas canônicas.
                      </span>
                    </div>
                    <button
                      onClick={handleLoadInepMatrix}
                      style={{
                        padding: "8px 14px",
                        fontSize: "12px",
                        fontWeight: 600,
                        borderRadius: "10px",
                        border: "none",
                        background: "var(--pulso)",
                        color: "#FFFFFF",
                        cursor: "pointer",
                      }}
                    >
                      Carregar Matriz Padrão INEP
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3" style={{ gap: "16px" }}>
                    <div>
                      <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                        Total de Questões
                      </label>
                      <input
                        type="number"
                        value={matrix.totalQuestions}
                        onChange={(e) =>
                          setMatrix({ ...matrix, totalQuestions: Number(e.target.value) })
                        }
                        style={{
                          width: "100%",
                          padding: "8px 12px",
                          fontSize: "12px",
                          borderRadius: "10px",
                          border: "1px solid var(--card-border)",
                          background: "var(--input-bg)",
                          color: "var(--heading-color)",
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                        Cota Mínima com Imagem
                      </label>
                      <input
                        type="number"
                        value={matrix.minImageQuota}
                        onChange={(e) =>
                          setMatrix({ ...matrix, minImageQuota: Number(e.target.value) })
                        }
                        style={{
                          width: "100%",
                          padding: "8px 12px",
                          fontSize: "12px",
                          borderRadius: "10px",
                          border: "1px solid var(--card-border)",
                          background: "var(--input-bg)",
                          color: "var(--heading-color)",
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                        Curva de Dificuldade (% Fácil / Média / Difícil)
                      </label>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <input
                          type="number"
                          placeholder="Fácil"
                          value={matrix.difficultyCurve.facil}
                          onChange={(e) =>
                            setMatrix({
                              ...matrix,
                              difficultyCurve: {
                                ...matrix.difficultyCurve,
                                facil: Number(e.target.value),
                              },
                            })
                          }
                          style={{
                            width: "33.33%",
                            padding: "8px 6px",
                            fontSize: "12px",
                            borderRadius: "10px",
                            border: "1px solid var(--card-border)",
                            background: "var(--input-bg)",
                            color: "var(--heading-color)",
                            textAlign: "center",
                          }}
                        />
                        <input
                          type="number"
                          placeholder="Média"
                          value={matrix.difficultyCurve.media}
                          onChange={(e) =>
                            setMatrix({
                              ...matrix,
                              difficultyCurve: {
                                ...matrix.difficultyCurve,
                                media: Number(e.target.value),
                              },
                            })
                          }
                          style={{
                            width: "33.33%",
                            padding: "8px 6px",
                            fontSize: "12px",
                            borderRadius: "10px",
                            border: "1px solid var(--card-border)",
                            background: "var(--input-bg)",
                            color: "var(--heading-color)",
                            textAlign: "center",
                          }}
                        />
                        <input
                          type="number"
                          placeholder="Difícil"
                          value={matrix.difficultyCurve.dificil}
                          onChange={(e) =>
                            setMatrix({
                              ...matrix,
                              difficultyCurve: {
                                ...matrix.difficultyCurve,
                                dificil: Number(e.target.value),
                              },
                            })
                          }
                          style={{
                            width: "33.33%",
                            padding: "8px 6px",
                            fontSize: "12px",
                            borderRadius: "10px",
                            border: "1px solid var(--card-border)",
                            background: "var(--input-bg)",
                            color: "var(--heading-color)",
                            textAlign: "center",
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Distribuição por Área Canônica */}
                  <div>
                    <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "8px" }}>
                      Quantidade de Questões por Área
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3" style={{ gap: "10px" }}>
                      {canonicalAreas.map((area) => {
                        const count = matrix.areas[area.name] || 0;
                        return (
                          <div
                            key={area.id}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              padding: "10px 12px",
                              borderRadius: "10px",
                              border: "1px solid var(--card-border)",
                              background: "var(--input-bg)",
                            }}
                          >
                            <span style={{ fontSize: "12px", color: "var(--heading-color)", fontWeight: 500, paddingRight: "8px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {area.name}
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={count}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setMatrix({
                                  ...matrix,
                                  areas: { ...matrix.areas, [area.name]: val },
                                });
                              }}
                              style={{
                                width: "64px",
                                padding: "5px 8px",
                                fontSize: "12px",
                                borderRadius: "8px",
                                border: "1px solid var(--card-border)",
                                background: "var(--card-bg)",
                                color: "var(--heading-color)",
                                textAlign: "center",
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* PASSO 3: SELEÇÃO ASSISTIDA */}
              {wizardStep === 3 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "12px",
                      padding: "14px 16px",
                      borderRadius: "12px",
                      background: "var(--pulso-dim)",
                      border: "1px solid rgba(0, 194, 168, 0.28)",
                    }}
                  >
                    <div>
                      <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--heading-color)", display: "block" }}>
                        Montagem Assistida Inteligente
                      </span>
                      <span style={{ fontSize: "11px", color: "var(--chumbo)", display: "block", marginTop: "2px" }}>
                        A plataforma busca no acervo e propõe itens que cumprem exatamente sua matriz de áreas, dificuldades e cota de imagens.
                      </span>
                    </div>
                    <button
                      onClick={handleRunAutoSelection}
                      disabled={isAutoSelecting}
                      style={{
                        padding: "9px 16px",
                        fontSize: "12px",
                        fontWeight: 700,
                        borderRadius: "10px",
                        border: "none",
                        background: "var(--pulso)",
                        color: "#FFFFFF",
                        cursor: isAutoSelecting ? "not-allowed" : "pointer",
                        opacity: isAutoSelecting ? 0.6 : 1,
                      }}
                    >
                      {isAutoSelecting ? "Selecionando..." : "Executar Seleção Assistida"}
                    </button>
                  </div>

                  {/* Resumo da Matriz e Itens Selecionados */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "12px", color: "var(--chumbo)", padding: "0 4px" }}>
                    <span>
                      Total Selecionado:{" "}
                      <strong style={{ color: "var(--heading-color)" }}>{selectedItems.length}</strong> de{" "}
                      <strong style={{ color: "var(--heading-color)" }}>{matrix.totalQuestions}</strong> questões
                    </span>
                    <span>
                      Itens com imagem:{" "}
                      <strong style={{ color: "var(--heading-color)" }}>
                        {selectedItems.filter((i) => i.has_image).length}
                      </strong>{" "}
                      (mínimo: {matrix.minImageQuota})
                    </span>
                  </div>

                  {/* Lista de Itens com Badges e Avisos de Reuso */}
                  <div
                    style={{
                      border: "1px solid var(--card-border)",
                      borderRadius: "12px",
                      maxHeight: "340px",
                      overflowY: "auto",
                      background: "var(--card-bg)",
                    }}
                  >
                    {selectedItems.length === 0 ? (
                      <div style={{ padding: "32px 16px", textAlign: "center", fontSize: "12px", color: "var(--chumbo)" }}>
                        Nenhuma questão selecionada ainda. Clique no botão acima para montar o caderno assistido.
                      </div>
                    ) : (
                      selectedItems.map((item, idx) => (
                        <div
                          key={item.id}
                          style={{
                            padding: "12px 14px",
                            borderBottom: idx < selectedItems.length - 1 ? "1px solid var(--card-border)" : "none",
                            display: "flex",
                            flexDirection: "column",
                            gap: "8px",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
                            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                                <span style={{ fontWeight: 700, fontSize: "12px", color: "var(--heading-color)" }}>
                                  #{idx + 1}
                                </span>
                                <span style={{ padding: "2px 7px", borderRadius: "6px", fontSize: "10px", fontWeight: 600, background: "var(--input-bg)", border: "1px solid var(--card-border)", color: "var(--heading-color)" }}>
                                  {item.area_name}
                                </span>
                                <span style={{ padding: "2px 7px", borderRadius: "6px", fontSize: "10px", fontWeight: 600, background: "var(--input-bg)", color: "var(--chumbo)", textTransform: "uppercase" }}>
                                  {item.difficulty}
                                </span>
                                {item.has_image && (
                                  <span style={{ padding: "2px 7px", borderRadius: "6px", fontSize: "10px", fontWeight: 600, background: "rgba(59, 130, 246, 0.12)", color: "#2563EB" }}>
                                    Com Imagem
                                  </span>
                                )}
                                <span style={{ fontSize: "10px", color: "var(--chumbo)" }}>
                                  Origem: {item.origin_label}
                                </span>
                              </div>
                              <p className="line-clamp-2" style={{ fontSize: "12px", color: "var(--heading-color)", margin: 0, lineHeight: 1.45 }}>
                                {item.statement}
                              </p>
                            </div>
                            <button
                              onClick={() =>
                                setSelectedItems(selectedItems.filter((_, i) => i !== idx))
                              }
                              style={{
                                width: "26px",
                                height: "26px",
                                borderRadius: "6px",
                                border: "1px solid var(--card-border)",
                                background: "var(--input-bg)",
                                color: "var(--chumbo)",
                                fontSize: "12px",
                                cursor: "pointer",
                                flexShrink: 0,
                              }}
                              title="Remover questão do caderno"
                            >
                              ✕
                            </button>
                          </div>

                          {/* Aviso se já foi aplicada à mesma turma (PR-03) */}
                          {item.already_applied_warning && (
                            <div
                              style={{
                                padding: "8px 10px",
                                borderRadius: "8px",
                                background: "rgba(245, 158, 11, 0.1)",
                                border: "1px solid rgba(245, 158, 11, 0.35)",
                                fontSize: "11px",
                                color: "#B45309",
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                fontWeight: 500,
                              }}
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                                <line x1="12" y1="9" x2="12" y2="13" />
                                <line x1="12" y1="17" x2="12.01" y2="17" />
                              </svg>
                              {item.already_applied_warning}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* PASSO 4: REVISÃO ÚNICA E PUBLICAÇÃO */}
              {wizardStep === 4 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {/* Checagens Automáticas Pré-Publicação */}
                  <div
                    style={{
                      padding: "16px",
                      borderRadius: "12px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    <h3 style={{ fontSize: "11px", fontWeight: 700, color: "var(--heading-color)", textTransform: "uppercase", letterSpacing: "0.06em", margin: 0 }}>
                      Checagens Automáticas do Caderno
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "10px", fontSize: "12px", color: "var(--heading-color)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ color: preChecks.matrixFulfilled ? "#059669" : "#D97706", fontWeight: 700 }}>
                          {preChecks.matrixFulfilled ? "✓" : "⚠"}
                        </span>
                        <span>
                          Matriz Cumprida: {preChecks.totalSelected} / {preChecks.totalPlanned}
                        </span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ color: preChecks.allKeysPresent ? "#059669" : "#E11D48", fontWeight: 700 }}>
                          {preChecks.allKeysPresent ? "✓" : "✗"}
                        </span>
                        <span>Gabaritos 100% Preenchidos</span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ color: preChecks.noDuplicates ? "#059669" : "#E11D48", fontWeight: 700 }}>
                          {preChecks.noDuplicates ? "✓" : "✗"}
                        </span>
                        <span>Sem Questões Duplicadas</span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ color: preChecks.imageQuotaMet ? "#059669" : "#D97706", fontWeight: 700 }}>
                          {preChecks.imageQuotaMet ? "✓" : "⚠"}
                        </span>
                        <span>Cota de Imagens Atendida</span>
                      </div>
                    </div>

                    {preChecks.discrepancies.length > 0 && (
                      <div
                        style={{
                          padding: "12px",
                          borderRadius: "10px",
                          background: "rgba(245, 158, 11, 0.1)",
                          border: "1px solid rgba(245, 158, 11, 0.35)",
                          fontSize: "12px",
                          color: "#B45309",
                          display: "flex",
                          flexDirection: "column",
                          gap: "4px",
                        }}
                      >
                        <div style={{ fontWeight: 700 }}>Pontos de Atenção:</div>
                        <ul style={{ listStyleType: "disc", paddingLeft: "18px", margin: 0 }}>
                          {preChecks.discrepancies.map((d, i) => (
                            <li key={i}>{d}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Revisor Designado (Revisão Única - PR-04 / PR-06) */}
                  <div
                    style={{
                      padding: "16px",
                      borderRadius: "12px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    <h3 style={{ fontSize: "11px", fontWeight: 700, color: "var(--heading-color)", textTransform: "uppercase", letterSpacing: "0.06em", margin: 0 }}>
                      Revisão Única por Docente
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "14px", alignItems: "end" }}>
                      <div>
                        <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                          Professor Revisor Designado
                        </label>
                        <select
                          value={reviewerId}
                          onChange={(e) => setReviewerId(e.target.value)}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            fontSize: "12px",
                            borderRadius: "10px",
                            border: "1px solid var(--card-border)",
                            background: "var(--card-bg)",
                            color: "var(--heading-color)",
                          }}
                        >
                          <option value="">Selecione um professor revisor...</option>
                          {teachers.map((t) => (
                            <option key={t.userId} value={t.userId}>
                              {t.name} ({t.role})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "8px", paddingBottom: "8px" }}>
                        <input
                          type="checkbox"
                          id="areaOnlyToggle"
                          checked={reviewerFilterAreaOnly}
                          onChange={(e) => setReviewerFilterAreaOnly(e.target.checked)}
                        />
                        <label htmlFor="areaOnlyToggle" style={{ fontSize: "12px", color: "var(--heading-color)", cursor: "pointer" }}>
                          Permitir que o revisor veja apenas itens da sua área (PR-04)
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Rodapé do Wizard com Navegação */}
            <div
              style={{
                padding: "16px 24px",
                borderTop: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div>
                {wizardStep > 1 && (
                  <button
                    onClick={() => setWizardStep((wizardStep - 1) as 1 | 2 | 3 | 4)}
                    style={{
                      padding: "8px 14px",
                      fontSize: "12px",
                      fontWeight: 500,
                      borderRadius: "10px",
                      border: "1px solid var(--card-border)",
                      background: "var(--card-bg)",
                      color: "var(--heading-color)",
                      cursor: "pointer",
                    }}
                  >
                    ← Voltar
                  </button>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                {wizardStep < 4 ? (
                  <button
                    onClick={() => {
                      if (wizardStep === 1 && !title.trim()) {
                        setFeedbackMessage({ text: "Informe o título da avaliação.", type: "error" });
                        return;
                      }
                      setWizardStep((wizardStep + 1) as 1 | 2 | 3 | 4);
                    }}
                    style={{
                      padding: "9px 18px",
                      fontSize: "12px",
                      fontWeight: 600,
                      borderRadius: "10px",
                      border: "none",
                      background: "var(--pulso)",
                      color: "#FFFFFF",
                      cursor: "pointer",
                    }}
                  >
                    Avançar →
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => handleSaveExam("save_draft")}
                      disabled={isPending}
                      style={{
                        padding: "8px 14px",
                        fontSize: "12px",
                        fontWeight: 500,
                        borderRadius: "10px",
                        border: "1px solid var(--card-border)",
                        background: "var(--card-bg)",
                        color: "var(--heading-color)",
                        cursor: isPending ? "not-allowed" : "pointer",
                        opacity: isPending ? 0.6 : 1,
                      }}
                    >
                      Salvar Rascunho
                    </button>
                    {reviewerId && (
                      <button
                        onClick={() => handleSaveExam("send_to_review")}
                        disabled={isPending}
                        style={{
                          padding: "8px 14px",
                          fontSize: "12px",
                          fontWeight: 600,
                          borderRadius: "10px",
                          border: "none",
                          background: "#D97706",
                          color: "#FFFFFF",
                          cursor: isPending ? "not-allowed" : "pointer",
                          opacity: isPending ? 0.6 : 1,
                        }}
                      >
                        Enviar para Revisão
                      </button>
                    )}
                    <button
                      onClick={() => handleSaveExam("publish_now")}
                      disabled={isPending || selectedItems.length === 0}
                      style={{
                        padding: "9px 18px",
                        fontSize: "12px",
                        fontWeight: 700,
                        borderRadius: "10px",
                        border: "none",
                        background: "#059669",
                        color: "#FFFFFF",
                        cursor: isPending || selectedItems.length === 0 ? "not-allowed" : "pointer",
                        opacity: isPending || selectedItems.length === 0 ? 0.6 : 1,
                      }}
                    >
                      Aprovar e Publicar Agora
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL 2: CALENDÁRIO DE SIMULADOS PRONTOS DA MEDPLENI                   */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {isTemplatesModalOpen && (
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
              width: "100%",
              maxWidth: "680px",
              maxHeight: "85vh",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "18px 24px",
                borderBottom: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                  Simulados Prontos da MedPleni (Calendário Nacional)
                </h2>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                  Simulados oficiais montados pela equipe pedagógica para adoção imediata com 1 clique
                </p>
              </div>
              <button
                onClick={() => setIsTemplatesModalOpen(false)}
                style={{
                  width: "30px",
                  height: "30px",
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

            <div style={{ padding: "20px 24px", flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "12px" }}>
              {templates.length === 0 ? (
                <div style={{ padding: "32px 16px", textAlign: "center", fontSize: "12px", color: "var(--chumbo)" }}>
                  Nenhum modelo publicado pela MedPleni no momento.
                </div>
              ) : (
                templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    style={{
                      padding: "16px",
                      borderRadius: "12px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "12px",
                    }}
                  >
                    <div style={{ flex: 1, minWidth: "220px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 700, fontSize: "13px", color: "var(--heading-color)" }}>
                          {tpl.title}
                        </span>
                        <span
                          style={{
                            padding: "2px 8px",
                            borderRadius: "6px",
                            fontSize: "10px",
                            fontWeight: 700,
                            background: "var(--pulso-dim)",
                            color: "var(--pulso)",
                          }}
                        >
                          {tpl.template_month}
                        </span>
                      </div>
                      <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                        100 questões inéditas e comentadas cobrindo as 7 áreas do INEP • Duração: 4h • Gabarito oficial congelado
                      </p>
                    </div>
                    <button
                      onClick={() => handleAdoptTemplate(tpl.id)}
                      disabled={isPending}
                      style={{
                        padding: "9px 14px",
                        fontSize: "12px",
                        fontWeight: 700,
                        borderRadius: "10px",
                        border: "none",
                        background: "var(--pulso)",
                        color: "#FFFFFF",
                        cursor: isPending ? "not-allowed" : "pointer",
                        opacity: isPending ? 0.6 : 1,
                        whiteSpace: "nowrap",
                      }}
                    >
                      Adotar com 1 Clique
                    </button>
                  </div>
                ))
              )}
            </div>

            <div
              style={{
                padding: "14px 24px",
                borderTop: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                textAlign: "right",
              }}
            >
              <button
                onClick={() => setIsTemplatesModalOpen(false)}
                style={{
                  padding: "8px 16px",
                  fontSize: "12px",
                  fontWeight: 500,
                  borderRadius: "10px",
                  border: "1px solid var(--card-border)",
                  background: "var(--card-bg)",
                  color: "var(--heading-color)",
                  cursor: "pointer",
                }}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
