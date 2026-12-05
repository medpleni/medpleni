"use client";

import React, { useState, useTransition } from "react";
import {
  AxisType,
  ENAMED_MILESTONES,
  LongitudinalMatrixResult,
  LongitudinalTrajectoryResult,
  ActionPlanItem,
  formatTimelineActionPlans,
  calculateLongitudinalTrajectory,
} from "@/lib/b2b/longitudinal";
import { createActionPlanAction, updateActionPlanStatusAction } from "@/lib/b2b/longitudinal-actions";
import IndicatorFootnote from "@/components/b2b/IndicatorFootnote";

interface LongitudinalClientProps {
  initialMatrix: LongitudinalMatrixResult;
  classGroups: Array<{ id: string; period: number; name: string }>;
  assessments: Array<{ id: string; title: string; createdAt: string }>;
  initialPlans: ActionPlanItem[];
  userRole: string;
}

export function LongitudinalClient({
  initialMatrix,
  classGroups,
  assessments,
  initialPlans,
  userRole,
}: LongitudinalClientProps) {
  const [activeTab, setActiveTab] = useState<"matriz" | "trilha" | "planos">("matriz");
  const [axisType, setAxisType] = useState<AxisType>("area");
  const [selectedAxisValue, setSelectedAxisValue] = useState<string>("Clínica Médica");
  const [plans, setPlans] = useState<ActionPlanItem[]>(initialPlans);
  const [isPending, startTransition] = useTransition();

  // Modal de novo plano
  const [isNewPlanModalOpen, setIsNewPlanModalOpen] = useState(false);
  const [modalTargetType, setModalTargetType] = useState<"class_group" | "student">("class_group");
  const [modalClassGroupId, setModalClassGroupId] = useState<string>(classGroups[2]?.id || "");
  const [modalAxisValue, setModalAxisValue] = useState<string>("Clínica Médica");
  const [modalActionDescription, setModalActionDescription] = useState<string>("");
  const [modalResponsibleName, setModalResponsibleName] = useState<string>("Coordenação de Curso");
  const [modalAgreedDate, setModalAgreedDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [modalDeadlineDate, setModalDeadlineDate] = useState<string>("");
  const [modalVerificationExamId, setModalVerificationExamId] = useState<string>("");
  const [modalInitialScore, setModalInitialScore] = useState<number>(48.0);
  const [modalNotes, setModalNotes] = useState<string>("");

  // Modal de atualização de plano
  const [editingPlan, setEditingPlan] = useState<ActionPlanItem | null>(null);
  const [editStatus, setEditStatus] = useState<ActionPlanItem["status"]>("em_andamento");
  const [editVerifiedScore, setEditVerifiedScore] = useState<string>("");
  const [editNotes, setEditNotes] = useState<string>("");

  // Tooltip ou detalhe de célula clicada
  const [selectedCellDetail, setSelectedCellDetail] = useState<{
    axis: string;
    period: number;
    score: number | null;
    questionsCount: number;
    examsCount: number;
    warning: string | null;
  } | null>(null);

  // Calcula a trilha dinâmica para o eixo selecionado
  const trajectory: LongitudinalTrajectoryResult = calculateLongitudinalTrajectory({
    axisValue: selectedAxisValue,
    axisType,
    matrixResult: initialMatrix,
    classGroups,
  });

  const timelinePlans = formatTimelineActionPlans(plans);

  // Salvar novo plano
  const handleSavePlan = () => {
    if (!modalActionDescription.trim()) return;

    startTransition(async () => {
      const res = await createActionPlanAction({
        targetType: modalTargetType,
        classGroupId: modalTargetType === "class_group" ? modalClassGroupId : null,
        axisType,
        axisValue: modalAxisValue,
        actionDescription: modalActionDescription,
        responsibleName: modalResponsibleName,
        agreedDate: modalAgreedDate,
        deadlineDate: modalDeadlineDate || null,
        verificationAssessmentId: modalVerificationExamId || null,
        initialScore: Number(modalInitialScore),
        notes: modalNotes,
      });

      if (res.ok && res.data) {
        const targetCg = classGroups.find((c) => c.id === modalClassGroupId);
        const newPlan: ActionPlanItem = {
          id: res.data.id,
          targetType: res.data.target_type,
          classGroupId: res.data.class_group_id,
          classGroupLabel: targetCg?.name || "Turma",
          axisType: res.data.axis_type,
          axisValue: res.data.axis_value,
          actionDescription: res.data.action_description,
          responsibleName: res.data.responsible_name,
          agreedDate: res.data.agreed_date,
          deadlineDate: res.data.deadline_date,
          verificationAssessmentId: res.data.verification_assessment_id,
          verificationAssessmentTitle: assessments.find((a) => a.id === res.data.verification_assessment_id)?.title,
          initialScore: Number(res.data.initial_score),
          status: res.data.status,
          notes: res.data.notes,
        };
        setPlans((prev) => [newPlan, ...prev]);
        setIsNewPlanModalOpen(false);
        setModalActionDescription("");
        setModalNotes("");
      }
    });
  };

  // Atualizar plano existente
  const handleUpdatePlan = () => {
    if (!editingPlan) return;

    startTransition(async () => {
      const vScore = editVerifiedScore.trim() ? parseFloat(editVerifiedScore) : null;
      const res = await updateActionPlanStatusAction({
        planId: editingPlan.id,
        status: editStatus,
        verifiedScore: vScore,
        notes: editNotes,
      });

      if (res.ok) {
        setPlans((prev) =>
          prev.map((p) =>
            p.id === editingPlan.id
              ? {
                  ...p,
                  status: editStatus,
                  verifiedScore: vScore,
                  notes: editNotes,
                }
              : p
          )
        );
        setEditingPlan(null);
      }
    });
  };

  return (
    <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "8px 0 40px" }} className="space-y-6">
      {/* Cabeçalho */}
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
              Avaliação Longitudinal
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
              DCNs art. 36–37
            </span>
          </div>
          <p style={{ margin: 0, fontSize: "13px", color: "var(--chumbo)" }}>
            Acompanhamento curricular e progressão por períodos com referência na Régua 60 e marcos do ENAMED.
          </p>
        </div>

        {/* Abas Modernas com Indicador de Foco */}
        <div
          style={{
            display: "inline-flex",
            background: "var(--input-bg)",
            padding: "3px",
            borderRadius: "8px",
            border: "1px solid var(--card-border)",
          }}
        >
          <button
            onClick={() => setActiveTab("matriz")}
            style={{
              padding: "6px 14px",
              fontSize: "12px",
              fontWeight: 600,
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              background: activeTab === "matriz" ? "var(--card-bg)" : "transparent",
              color: activeTab === "matriz" ? "var(--heading-color)" : "var(--chumbo)",
              boxShadow: activeTab === "matriz" ? "var(--card-shadow)" : "none",
              transition: "all 0.15s ease",
            }}
          >
            Matriz Currículo × Eixo
          </button>
          <button
            onClick={() => setActiveTab("trilha")}
            style={{
              padding: "6px 14px",
              fontSize: "12px",
              fontWeight: 600,
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              background: activeTab === "trilha" ? "var(--card-bg)" : "transparent",
              color: activeTab === "trilha" ? "var(--heading-color)" : "var(--chumbo)",
              boxShadow: activeTab === "trilha" ? "var(--card-shadow)" : "none",
              transition: "all 0.15s ease",
            }}
          >
            Trilha Longitudinal
          </button>
          <button
            onClick={() => setActiveTab("planos")}
            style={{
              padding: "6px 14px",
              fontSize: "12px",
              fontWeight: 600,
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              background: activeTab === "planos" ? "var(--card-bg)" : "transparent",
              color: activeTab === "planos" ? "var(--heading-color)" : "var(--chumbo)",
              boxShadow: activeTab === "planos" ? "var(--card-shadow)" : "none",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              transition: "all 0.15s ease",
            }}
          >
            <span>Planos de Acompanhamento</span>
            {plans.length > 0 && (
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 700,
                  padding: "1px 6px",
                  borderRadius: "9999px",
                  background: "var(--pulso-dim)",
                  color: "var(--pulso)",
                }}
              >
                {plans.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ABA 1: MATRIZ CURRÍCULO × EIXO */}
      {/* ========================================================================= */}
      {activeTab === "matriz" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          {/* Barra de Controles: Seletor de Eixo e Resumo de Células */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "14px",
              borderRadius: "14px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              boxShadow: "var(--card-shadow)",
              padding: "14px 18px",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Eixo em análise:
              </span>
              <div
                style={{
                  display: "inline-flex",
                  flexWrap: "wrap",
                  gap: "4px",
                  borderRadius: "10px",
                  border: "1px solid var(--card-border)",
                  padding: "4px",
                  background: "var(--input-bg)",
                }}
              >
                {(["area", "cenario", "tema", "competencia"] as AxisType[]).map((type) => {
                  const active = axisType === type;
                  return (
                    <button
                      key={type}
                      onClick={() => setAxisType(type)}
                      style={{
                        borderRadius: "7px",
                        padding: "6px 12px",
                        fontSize: "12px",
                        fontWeight: active ? 700 : 500,
                        border: "none",
                        background: active ? "var(--pulso)" : "transparent",
                        color: active ? "#FFFFFF" : "var(--chumbo)",
                        cursor: "pointer",
                      }}
                    >
                      {type === "area"
                        ? "Áreas (7 INEP)"
                        : type === "cenario"
                        ? "Cenários de Prática"
                        : type === "tema"
                        ? "Temas"
                        : "Competências"}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Legenda de Faixas */}
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px", fontSize: "11px" }}>
              <span style={{ color: "var(--chumbo)", fontWeight: 600 }}>Faixas (Régua 60):</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <span style={{ height: "12px", width: "12px", borderRadius: "3px", background: "rgba(244, 63, 94, 0.2)", border: "1px solid rgba(244, 63, 94, 0.45)" }} />
                <span style={{ color: "var(--chumbo)" }}>&lt; 51% (Crítico)</span>
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <span style={{ height: "12px", width: "12px", borderRadius: "3px", background: "rgba(245, 158, 11, 0.25)", border: "1px solid rgba(245, 158, 11, 0.5)" }} />
                <span style={{ fontWeight: 600, color: "#B45309" }}>51–60% (Zona Decisão)</span>
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <span style={{ height: "12px", width: "12px", borderRadius: "3px", background: "rgba(16, 185, 129, 0.16)", border: "1px solid rgba(16, 185, 129, 0.35)" }} />
                <span style={{ color: "var(--chumbo)" }}>61–70%</span>
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <span style={{ height: "12px", width: "12px", borderRadius: "3px", background: "rgba(16, 185, 129, 0.3)", border: "1px solid rgba(16, 185, 129, 0.6)" }} />
                <span style={{ color: "var(--chumbo)" }}>≥ 71%</span>
              </span>
            </div>
          </div>

          {/* Destaque dos 3 Marcos ENAMED */}
          <div className="grid grid-cols-1 md:grid-cols-3" style={{ gap: "12px" }}>
            {[4, 8, 12].map((p) => {
              const m = ENAMED_MILESTONES[p];
              return (
                <div
                  key={p}
                  style={{
                    borderRadius: "12px",
                    border: "1px solid rgba(37, 99, 235, 0.24)",
                    background: "rgba(37, 99, 235, 0.06)",
                    padding: "14px 16px",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "12px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      height: "32px",
                      width: "32px",
                      flexShrink: 0,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: "8px",
                      background: "#2563EB",
                      color: "#FFFFFF",
                      fontWeight: 700,
                      fontSize: "12px",
                    }}
                  >
                    P{p}
                  </div>
                  <div>
                    <h2 style={{ fontSize: "12px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                      {m.label}
                    </h2>
                    <p style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0, lineHeight: 1.45 }}>
                      {m.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tabela da Matriz com Períodos P1 a P12 */}
          <div
            style={{
              borderRadius: "16px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              boxShadow: "var(--card-shadow)",
              overflow: "hidden",
            }}
          >
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", fontSize: "12px", textAlign: "left", borderCollapse: "collapse", minWidth: "980px" }}>
                <thead>
                  <tr
                    style={{
                      borderBottom: "1px solid var(--card-border)",
                      background: "var(--table-header-bg, var(--input-bg))",
                      color: "var(--chumbo)",
                    }}
                  >
                    <th style={{ padding: "12px 16px", fontWeight: 700, width: "210px", position: "sticky", left: 0, background: "var(--table-header-bg, var(--input-bg))", zIndex: 10 }}>
                      {axisType === "area"
                        ? "Área (INEP)"
                        : axisType === "cenario"
                        ? "Cenário"
                        : axisType === "tema"
                        ? "Tema"
                        : "Competência"}
                    </th>
                    <th style={{ padding: "12px 12px", fontWeight: 700, textAlign: "center", width: "96px" }}>Média Geral</th>
                    {initialMatrix.periods.map((p) => {
                      const isMilestone = p === 4 || p === 8 || p === 12;
                      return (
                        <th
                          key={p}
                          style={{
                            padding: "10px 8px",
                            textAlign: "center",
                            fontWeight: 700,
                            width: "68px",
                            background: isMilestone ? "rgba(37, 99, 235, 0.1)" : "transparent",
                            color: isMilestone ? "#1D4ED8" : "var(--chumbo)",
                            borderLeft: isMilestone ? "1px solid rgba(37, 99, 235, 0.25)" : "none",
                            borderRight: isMilestone ? "1px solid rgba(37, 99, 235, 0.25)" : "none",
                          }}
                        >
                          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                            <span>P{p}</span>
                            {isMilestone && (
                              <span style={{ fontSize: "9px", fontWeight: 800, color: "#2563EB", textTransform: "uppercase" }}>
                                ENAMED
                              </span>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {initialMatrix.rows.map((row, rIdx) => (
                    <tr key={row.axisValue} style={{ borderTop: rIdx > 0 ? "1px solid var(--card-border)" : "none" }}>
                      {/* Eixo / Área */}
                      <td
                        style={{
                          padding: "12px 16px",
                          fontWeight: 600,
                          color: "var(--heading-color)",
                          position: "sticky",
                          left: 0,
                          background: "var(--card-bg)",
                          zIndex: 10,
                          borderRight: "1px solid var(--card-border)",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                          <button
                            onClick={() => {
                              setSelectedAxisValue(row.axisValue);
                              setActiveTab("trilha");
                            }}
                            style={{
                              textAlign: "left",
                              fontWeight: 600,
                              color: "var(--heading-color)",
                              background: "transparent",
                              border: "none",
                              padding: 0,
                              fontSize: "12px",
                              cursor: "pointer",
                            }}
                            title="Ver evolução longitudinal desta área"
                          >
                            {row.axisValue}
                          </button>
                          <span style={{ fontSize: "10px", color: "var(--chumbo)", whiteSpace: "nowrap" }}>
                            {row.totalQuestions} itens
                          </span>
                        </div>
                      </td>

                      {/* Média Geral da Linha */}
                      <td style={{ padding: "10px 12px", textAlign: "center", borderRight: "1px solid var(--card-border)", fontWeight: 700 }}>
                        {row.overallAverage !== null ? (
                          <span
                            style={{
                              display: "inline-block",
                              padding: "3px 8px",
                              borderRadius: "6px",
                              fontSize: "11px",
                              fontWeight: 700,
                              background:
                                row.overallAverage < 51
                                  ? "rgba(244, 63, 94, 0.12)"
                                  : row.overallAverage <= initialMatrix.cutScore
                                  ? "rgba(245, 158, 11, 0.14)"
                                  : "rgba(16, 185, 129, 0.12)",
                              color:
                                row.overallAverage < 51
                                  ? "#BE123C"
                                  : row.overallAverage <= initialMatrix.cutScore
                                  ? "#B45309"
                                  : "#059669",
                            }}
                          >
                            {row.overallAverage.toFixed(1)}%
                          </span>
                        ) : (
                          <span style={{ color: "var(--chumbo)" }}>—</span>
                        )}
                      </td>

                      {/* Células P1 a P12 */}
                      {initialMatrix.periods.map((p) => {
                        const cell = row.cells[p];
                        const isMilestone = p === 4 || p === 8 || p === 12;

                        let cellBg = "transparent";
                        let cellColor = "var(--chumbo)";
                        let cellWeight: number = 400;
                        let cellBorder = "none";
                        if (cell.scoreBand === "abaixo_50") {
                          cellBg = "rgba(244, 63, 94, 0.14)";
                          cellColor = "#BE123C";
                          cellWeight = 700;
                        } else if (cell.scoreBand === "51_60") {
                          cellBg = "rgba(245, 158, 11, 0.2)";
                          cellColor = "#B45309";
                          cellWeight = 700;
                          cellBorder = "1px solid rgba(245, 158, 11, 0.35)";
                        } else if (cell.scoreBand === "61_70") {
                          cellBg = "rgba(16, 185, 129, 0.14)";
                          cellColor = "#047857";
                          cellWeight = 600;
                        } else if (cell.scoreBand === "71_mais") {
                          cellBg = "rgba(16, 185, 129, 0.24)";
                          cellColor = "#065F46";
                          cellWeight = 700;
                        }

                        return (
                          <td
                            key={p}
                            onClick={() =>
                              setSelectedCellDetail({
                                axis: row.axisValue,
                                period: p,
                                score: cell.averageScore,
                                questionsCount: cell.questionsCount,
                                examsCount: cell.examsCount,
                                warning: cell.warning,
                              })
                            }
                            style={{
                              padding: "8px 5px",
                              textAlign: "center",
                              cursor: "pointer",
                              borderLeft: isMilestone ? "1px solid rgba(37, 99, 235, 0.22)" : "none",
                              borderRight: isMilestone ? "1px solid rgba(37, 99, 235, 0.22)" : "none",
                            }}
                          >
                            <div
                              style={{
                                padding: "6px 4px",
                                borderRadius: "6px",
                                fontSize: "12px",
                                position: "relative",
                                background: cellBg,
                                color: cellColor,
                                fontWeight: cellWeight,
                                border: cellBorder,
                              }}
                            >
                              {cell.averageScore !== null ? (
                                <div style={{ lineHeight: 1.2 }}>
                                  <span>{cell.averageScore.toFixed(0)}%</span>
                                  <span style={{ display: "block", fontSize: "9px", opacity: 0.75, fontWeight: 400 }}>
                                    {cell.questionsCount}q
                                  </span>
                                </div>
                              ) : (
                                <span style={{ opacity: 0.45, fontSize: "11px" }}>—</span>
                              )}

                              {/* Alerta discreto de interpretação */}
                              {cell.warning && (
                                <span
                                  style={{
                                    position: "absolute",
                                    top: "3px",
                                    right: "3px",
                                    height: "6px",
                                    width: "6px",
                                    borderRadius: "9999px",
                                    background: "#F59E0B",
                                  }}
                                  title={
                                    cell.warning === "poucas_questoes"
                                      ? "Menos de 5 questões sustentam esta média"
                                      : cell.warning === "poucas_provas"
                                      ? "Baseado em apenas 1 avaliação"
                                      : "Sem dados suficientes"
                                  }
                                />
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Aviso Metodológico no Rodapé da Tabela */}
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                borderTop: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                padding: "12px 18px",
                gap: "10px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "11px", color: "var(--chumbo)" }}>
                <span style={{ height: "8px", width: "8px", borderRadius: "9999px", background: "#F59E0B", flexShrink: 0 }} />
                <span>
                  O ponto âmbar no canto da célula sinaliza aviso de interpretação (menos de 5 questões ou apenas 1 prova no período).
                </span>
              </div>

              <IndicatorFootnote
                base="Avaliações aplicadas na instituição"
                periodo="Períodos 1 a 12 (Ciclo Básico, Clínico e Internato)"
                fonte="Motor de Avaliação Longitudinal MedPleni"
              />
            </div>
          </div>

          {/* Modal / Detalhe da Célula Clicada */}
          {selectedCellDetail && (
            <div
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 50,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(10, 14, 24, 0.65)",
                backdropFilter: "blur(4px)",
                padding: "16px",
              }}
            >
              <div
                style={{
                  width: "100%",
                  maxWidth: "460px",
                  borderRadius: "16px",
                  border: "1px solid var(--card-border)",
                  background: "var(--card-bg)",
                  padding: "24px",
                  boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "16px",
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px" }}>
                  <div>
                    <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--pulso)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      Detalhamento do Período P{selectedCellDetail.period}
                    </span>
                    <h3 style={{ fontSize: "17px", fontWeight: 700, color: "var(--heading-color)", marginTop: "3px", marginBottom: 0 }}>
                      {selectedCellDetail.axis}
                    </h3>
                  </div>
                  <button
                    onClick={() => setSelectedCellDetail(null)}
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

                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px", textAlign: "center" }}>
                  <div style={{ borderRadius: "10px", background: "var(--input-bg)", border: "1px solid var(--card-border)", padding: "12px" }}>
                    <span style={{ fontSize: "11px", color: "var(--chumbo)", display: "block" }}>Aproveitamento Médio</span>
                    <span style={{ fontSize: "20px", fontWeight: 800, color: "var(--heading-color)", display: "block", marginTop: "3px" }}>
                      {selectedCellDetail.score !== null ? `${selectedCellDetail.score.toFixed(1)}%` : "—"}
                    </span>
                  </div>
                  <div style={{ borderRadius: "10px", background: "var(--input-bg)", border: "1px solid var(--card-border)", padding: "12px" }}>
                    <span style={{ fontSize: "11px", color: "var(--chumbo)", display: "block" }}>Itens Avaliados</span>
                    <span style={{ fontSize: "20px", fontWeight: 800, color: "var(--heading-color)", display: "block", marginTop: "3px" }}>
                      {selectedCellDetail.questionsCount}
                    </span>
                  </div>
                </div>

                {selectedCellDetail.warning && (
                  <div
                    style={{
                      borderRadius: "10px",
                      border: "1px solid rgba(245, 158, 11, 0.35)",
                      background: "rgba(245, 158, 11, 0.1)",
                      padding: "12px",
                      fontSize: "12px",
                      color: "#B45309",
                      lineHeight: 1.5,
                    }}
                  >
                    <strong>Aviso de Interpretação:</strong>{" "}
                    {selectedCellDetail.warning === "poucas_questoes"
                      ? "Esta média é sustentada por menos de 5 questões. Recomenda-se cautela ao inferir proficiência definitiva sem novos instrumentos avaliativos."
                      : selectedCellDetail.warning === "poucas_provas"
                      ? "Houve apenas uma prova realizada neste período para o eixo em questão."
                      : "Sem volume amostral suficiente."}
                  </div>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: "8px", paddingTop: "4px" }}>
                  <button
                    onClick={() => {
                      setSelectedAxisValue(selectedCellDetail.axis);
                      setSelectedCellDetail(null);
                      setActiveTab("trilha");
                    }}
                    style={{
                      width: "100%",
                      borderRadius: "10px",
                      border: "none",
                      background: "var(--pulso)",
                      padding: "10px 14px",
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "#FFFFFF",
                      cursor: "pointer",
                    }}
                  >
                    Explorar na Trilha Longitudinal
                  </button>
                  {(userRole === "dirigente" || userRole === "coordenador") && (
                    <button
                      onClick={() => {
                        const targetCg = classGroups.find((c) => c.period === selectedCellDetail.period);
                        setModalAxisValue(selectedCellDetail.axis);
                        if (targetCg) setModalClassGroupId(targetCg.id);
                        setModalInitialScore(selectedCellDetail.score || 50.0);
                        setSelectedCellDetail(null);
                        setIsNewPlanModalOpen(true);
                      }}
                      style={{
                        width: "100%",
                        borderRadius: "10px",
                        border: "1px solid var(--card-border)",
                        background: "var(--input-bg)",
                        padding: "10px 14px",
                        fontSize: "12px",
                        fontWeight: 600,
                        color: "var(--heading-color)",
                        cursor: "pointer",
                      }}
                    >
                      Criar Plano de Acompanhamento para P{selectedCellDetail.period}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 2: TRILHA LONGITUDINAL */}
      {/* ========================================================================= */}
      {activeTab === "trilha" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          {/* Seletor do Eixo para a Trilha */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "14px",
              borderRadius: "14px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              boxShadow: "var(--card-shadow)",
              padding: "16px 20px",
            }}
          >
            <div>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
                Visualizando Trilha de:
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "6px", flexWrap: "wrap" }}>
                <select
                  value={selectedAxisValue}
                  onChange={(e) => setSelectedAxisValue(e.target.value)}
                  style={{
                    borderRadius: "10px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    padding: "8px 12px",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "var(--heading-color)",
                  }}
                >
                  {initialMatrix.rows.map((r) => (
                    <option key={r.axisValue} value={r.axisValue}>
                      {r.axisValue}
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>
                  (Régua de referência: {initialMatrix.cutScore}%)
                </span>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  borderRadius: "9999px",
                  background: "var(--input-bg)",
                  border: "1px solid var(--card-border)",
                  padding: "5px 12px",
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "var(--chumbo)",
                }}
              >
                <span style={{ height: "8px", width: "8px", borderRadius: "9999px", background: "#2563EB" }} />
                Marcos ENAMED destacados
              </span>
            </div>
          </div>

          {/* Gráfico / Visualização da Evolução Temporal da Coorte */}
          <div
            style={{
              borderRadius: "16px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              boxShadow: "var(--card-shadow)",
              padding: "22px 24px",
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            <div>
              <h2 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                Evolução da Coorte ao Longo dos Períodos (P1 a P12)
              </h2>
              <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                Trajetória contínua da média discente em <strong style={{ color: "var(--heading-color)" }}>{selectedAxisValue}</strong> em comparação com o corte de 60%.
              </p>
            </div>

            {/* Representação Vetorial / Barras com Trajetória e Corte */}
            <div style={{ paddingTop: "16px" }}>
              <div style={{ position: "relative", borderBottom: "1px solid var(--card-border)", paddingBottom: "16px" }}>
                {/* Linha de corte 60% */}
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: "16px",
                    left: "60%",
                    borderLeft: "2px dashed var(--pulso)",
                    zIndex: 10,
                    pointerEvents: "none",
                  }}
                >
                  <span
                    style={{
                      position: "absolute",
                      top: "-18px",
                      left: "-26px",
                      borderRadius: "6px",
                      background: "var(--pulso)",
                      padding: "2px 7px",
                      fontSize: "10px",
                      fontWeight: 700,
                      color: "#FFFFFF",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Corte 60%
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {trajectory.cohortTrajectory.map((point) => {
                    const isMilestone = point.period === 4 || point.period === 8 || point.period === 12;
                    return (
                      <div key={point.period} style={{ display: "flex", alignItems: "center", fontSize: "12px", gap: "12px" }}>
                        {/* Rótulo do Período */}
                        <div style={{ width: "110px", flexShrink: 0, fontWeight: 600, color: "var(--heading-color)", display: "flex", alignItems: "center", gap: "8px" }}>
                          <span
                            style={{
                              display: "inline-flex",
                              height: "22px",
                              width: "24px",
                              alignItems: "center",
                              justifyContent: "center",
                              borderRadius: "6px",
                              fontSize: "10px",
                              fontWeight: 700,
                              background: isMilestone ? "#2563EB" : "var(--input-bg)",
                              border: isMilestone ? "none" : "1px solid var(--card-border)",
                              color: isMilestone ? "#FFFFFF" : "var(--chumbo)",
                              flexShrink: 0,
                            }}
                          >
                            P{point.period}
                          </span>
                          <span className="truncate">{point.classGroupLabel}</span>
                        </div>

                        {/* Barra de Progresso com marcador de 60 */}
                        <div
                          style={{
                            position: "relative",
                            flex: 1,
                            height: "30px",
                            borderRadius: "8px",
                            background: "var(--input-bg)",
                            border: "1px solid var(--card-border)",
                            overflow: "hidden",
                            display: "flex",
                            alignItems: "center",
                            padding: "0 10px",
                          }}
                        >
                          <div
                            style={{
                              position: "absolute",
                              left: 0,
                              top: 0,
                              bottom: 0,
                              width: `${Math.min(100, point.averageScore)}%`,
                              background:
                                point.averageScore < 51
                                  ? "rgba(244, 63, 94, 0.28)"
                                  : point.isInDecisionZone
                                  ? "rgba(245, 158, 11, 0.35)"
                                  : "rgba(16, 185, 129, 0.3)",
                            }}
                          />

                          <span style={{ position: "relative", zIndex: 10, fontWeight: 700, color: "var(--heading-color)", fontSize: "12px" }}>
                            {point.averageScore.toFixed(1)}%
                          </span>
                          <span style={{ position: "relative", zIndex: 10, marginLeft: "auto", fontSize: "10px", color: "var(--chumbo)" }}>
                            {point.questionsCount} itens analisados
                          </span>
                        </div>

                        {/* Indicador de Status */}
                        <div style={{ width: "112px", flexShrink: 0, textAlign: "right" }}>
                          {point.averageScore < 51 ? (
                            <span style={{ display: "inline-flex", alignItems: "center", borderRadius: "9999px", background: "rgba(244, 63, 94, 0.12)", padding: "3px 9px", fontSize: "10px", fontWeight: 700, color: "#BE123C" }}>
                              Abaixo de 51%
                            </span>
                          ) : point.isInDecisionZone ? (
                            <span style={{ display: "inline-flex", alignItems: "center", borderRadius: "9999px", background: "rgba(245, 158, 11, 0.14)", padding: "3px 9px", fontSize: "10px", fontWeight: 700, color: "#B45309" }}>
                              Zona Decisão
                            </span>
                          ) : (
                            <span style={{ display: "inline-flex", alignItems: "center", borderRadius: "9999px", background: "rgba(16, 185, 129, 0.12)", padding: "3px 9px", fontSize: "10px", fontWeight: 700, color: "#059669" }}>
                              Adequado (≥60)
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Comparativo entre Turmas Paralelas no Mesmo Período */}
            <div style={{ paddingTop: "14px", borderTop: "1px solid var(--card-border)" }}>
              <h2 style={{ fontSize: "14px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                Comparativo Entre Turmas Paralelas nos Marcos do ENAMED
              </h2>
              <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                Avaliação de consistência institucional entre coortes nos pontos de checagem intermediários.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3" style={{ gap: "14px", marginTop: "14px" }}>
                {trajectory.parallelCohortsComparison.map((comp) => {
                  const m = ENAMED_MILESTONES[comp.period];
                  return (
                    <div
                      key={comp.period}
                      style={{
                        borderRadius: "12px",
                        border: "1px solid var(--card-border)",
                        background: "var(--input-bg)",
                        padding: "14px 16px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--card-border)", paddingBottom: "8px" }}>
                        <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--heading-color)" }}>
                          {m?.shortLabel || `Período P${comp.period}`}
                        </span>
                        <span style={{ fontSize: "11px", color: "var(--chumbo)" }}>
                          {comp.classes.length} turmas
                        </span>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                        {comp.classes.map((cls) => (
                          <div
                            key={cls.classGroupId}
                            style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "12px", gap: "8px" }}
                          >
                            <span className="truncate max-w-[140px]" style={{ color: "var(--chumbo)" }}>
                              {cls.classLabel}
                            </span>
                            <span
                              style={{
                                fontWeight: 700,
                                padding: "2px 8px",
                                borderRadius: "6px",
                                fontSize: "11px",
                                background: cls.averageScore >= 60 ? "rgba(16, 185, 129, 0.12)" : "rgba(245, 158, 11, 0.14)",
                                color: cls.averageScore >= 60 ? "#059669" : "#B45309",
                              }}
                            >
                              {cls.averageScore.toFixed(1)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <IndicatorFootnote
              base="Turmas e coortes da graduação médica"
              periodo="Trajetória longitudinal completa"
              fonte="Motor de Avaliação Longitudinal MedPleni"
            />
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 3: PLANOS DE ACOMPANHAMENTO (AP-04 / DCN art. 36-37) */}
      {/* ========================================================================= */}
      {activeTab === "planos" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          {/* Banner de Ação */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "14px",
              borderRadius: "14px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              boxShadow: "var(--card-shadow)",
              padding: "16px 20px",
            }}
          >
            <div style={{ flex: 1, minWidth: "240px" }}>
              <h2 style={{ fontSize: "15px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                Planos de Acompanhamento Curricular e Reteste
              </h2>
              <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0, lineHeight: 1.5 }}>
                Instrumento formativo formal para estudantes ou turmas com aproveitamento abaixo de 60%, com reteste embutido na avaliação seguinte.
              </p>
            </div>

            {(userRole === "dirigente" || userRole === "coordenador") && (
              <button
                onClick={() => setIsNewPlanModalOpen(true)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--pulso)",
                  padding: "9px 16px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#FFFFFF",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                + Novo Plano de Acompanhamento
              </button>
            )}
          </div>

          {/* Linha do Tempo Visual das Ações e Ganhos Verificados */}
          <div
            style={{
              borderRadius: "16px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              boxShadow: "var(--card-shadow)",
              padding: "20px 24px",
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            <h2 style={{ fontSize: "15px", fontWeight: 700, color: "var(--heading-color)", borderBottom: "1px solid var(--card-border)", paddingBottom: "12px", margin: 0 }}>
              Linha do Tempo de Ações Combinadas e Resultados de Reteste
            </h2>

            {timelinePlans.length === 0 ? (
              <div style={{ textAlign: "center", padding: "36px 16px", color: "var(--chumbo)", fontSize: "12px" }}>
                Nenhum plano de acompanhamento registrado até o momento.
              </div>
            ) : (
              <div style={{ position: "relative", paddingLeft: "26px", display: "flex", flexDirection: "column", gap: "16px" }}>
                <div style={{ position: "absolute", left: "7px", top: "8px", bottom: "8px", width: "2px", background: "var(--card-border)" }} />
                {timelinePlans.map((plan) => (
                  <div key={plan.id} style={{ position: "relative" }}>
                    {/* Marcador circular da timeline */}
                    <div
                      style={{
                        position: "absolute",
                        left: "-26px",
                        top: "8px",
                        height: "14px",
                        width: "14px",
                        borderRadius: "9999px",
                        border: "2px solid var(--card-bg)",
                        background:
                          plan.status === "concluida"
                            ? plan.isRecovered
                              ? "#10B981"
                              : "#F43F5E"
                            : "#F59E0B",
                      }}
                    />

                    <div
                      style={{
                        borderRadius: "12px",
                        border: "1px solid var(--card-border)",
                        background: "var(--input-bg)",
                        padding: "16px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                      }}
                    >
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <span style={{ borderRadius: "6px", background: "var(--pulso-dim)", padding: "3px 8px", fontSize: "11px", fontWeight: 700, color: "var(--pulso)" }}>
                            {plan.axisValue}
                          </span>
                          <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--heading-color)" }}>
                            {plan.targetType === "class_group"
                              ? plan.classGroupLabel || "Turma"
                              : plan.studentName || "Estudante Individual"}
                          </span>
                          <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>·</span>
                          <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>
                            Pactuado em: {new Date(plan.agreedDate).toLocaleDateString("pt-BR")}
                          </span>
                        </div>

                        {/* Status badge */}
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span
                            style={{
                              borderRadius: "9999px",
                              padding: "3px 10px",
                              fontSize: "11px",
                              fontWeight: 700,
                              background:
                                plan.status === "concluida"
                                  ? plan.isRecovered
                                    ? "rgba(16, 185, 129, 0.12)"
                                    : "rgba(244, 63, 94, 0.12)"
                                  : "rgba(245, 158, 11, 0.14)",
                              color:
                                plan.status === "concluida"
                                  ? plan.isRecovered
                                    ? "#059669"
                                    : "#BE123C"
                                  : "#B45309",
                            }}
                          >
                            {plan.timelineStatusLabel}
                          </span>

                          {(userRole === "dirigente" || userRole === "coordenador") && (
                            <button
                              onClick={() => {
                                setEditingPlan(plan);
                                setEditStatus(plan.status);
                                setEditVerifiedScore(plan.verifiedScore ? String(plan.verifiedScore) : "");
                                setEditNotes(plan.notes || "");
                              }}
                              style={{
                                fontSize: "12px",
                                color: "var(--pulso)",
                                background: "transparent",
                                border: "none",
                                fontWeight: 600,
                                cursor: "pointer",
                                padding: "2px 4px",
                              }}
                            >
                              Atualizar
                            </button>
                          )}
                        </div>
                      </div>

                      <p style={{ fontSize: "12px", color: "var(--heading-color)", lineHeight: 1.55, fontWeight: 500, margin: 0 }}>
                        {plan.actionDescription}
                      </p>

                      {/* Caixa de Reteste e Ganho */}
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "16px", paddingTop: "10px", borderTop: "1px solid var(--card-border)", fontSize: "12px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <span style={{ color: "var(--chumbo)" }}>Responsável:</span>
                          <span style={{ fontWeight: 600, color: "var(--heading-color)" }}>{plan.responsibleName}</span>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <span style={{ color: "var(--chumbo)" }}>Nota Inicial:</span>
                          <span style={{ fontWeight: 700, color: "#E11D48" }}>
                            {plan.initialScore.toFixed(1)}%
                          </span>
                          <span style={{ color: "var(--chumbo)" }}>→</span>
                          <span style={{ color: "var(--chumbo)" }}>Reteste:</span>
                          {plan.verifiedScore !== undefined && plan.verifiedScore !== null ? (
                            <span style={{ fontWeight: 700, color: plan.verifiedScore >= 60 ? "#059669" : "#D97706" }}>
                              {plan.verifiedScore.toFixed(1)}%
                            </span>
                          ) : (
                            <span style={{ color: "var(--chumbo)", fontStyle: "italic" }}>Aguardando prova</span>
                          )}

                          {plan.gain !== null && (
                            <span style={{ fontSize: "11px", fontWeight: 700, color: plan.gain >= 0 ? "#059669" : "#E11D48" }}>
                              ({plan.gain >= 0 ? `+${plan.gain.toFixed(1)}%` : `${plan.gain.toFixed(1)}%`})
                            </span>
                          )}
                        </div>
                      </div>

                      {plan.notes && (
                        <p style={{ fontSize: "11px", color: "var(--chumbo)", fontStyle: "italic", paddingTop: "6px", borderTop: "1px solid var(--card-border)", margin: 0 }}>
                          <strong>Observações:</strong> {plan.notes}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <IndicatorFootnote
              base="Planos formativos formalizados no sistema"
              periodo="Semestre Letivo Atual"
              fonte="Comitê de Acompanhamento / DCNs art. 36-37"
            />
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: NOVO PLANO DE ACOMPANHAMENTO */}
      {/* ========================================================================= */}
      {isNewPlanModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(10, 14, 24, 0.65)",
            backdropFilter: "blur(4px)",
            padding: "16px",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "540px",
              borderRadius: "16px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              padding: "24px",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", borderBottom: "1px solid var(--card-border)", paddingBottom: "14px", gap: "12px" }}>
              <div>
                <h3 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                  Novo Plano de Acompanhamento Formativo
                </h3>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                  Registrar ação combinada para grupo ou estudante abaixo da Régua 60.
                </p>
              </div>
              <button
                onClick={() => setIsNewPlanModalOpen(false)}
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

            <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "12px" }}>
              {/* Alvo */}
              <div>
                <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>Público-alvo:</label>
                <div style={{ display: "flex", gap: "16px" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer", color: "var(--heading-color)" }}>
                    <input
                      type="radio"
                      checked={modalTargetType === "class_group"}
                      onChange={() => setModalTargetType("class_group")}
                    />
                    <span>Turma Inteira</span>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer", color: "var(--heading-color)" }}>
                    <input
                      type="radio"
                      checked={modalTargetType === "student"}
                      onChange={() => setModalTargetType("student")}
                    />
                    <span>Estudante Específico</span>
                  </label>
                </div>
              </div>

              {/* Seletor de Turma */}
              {modalTargetType === "class_group" && (
                <div>
                  <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>Turma:</label>
                  <select
                    value={modalClassGroupId}
                    onChange={(e) => setModalClassGroupId(e.target.value)}
                    style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--card-border)", background: "var(--input-bg)", color: "var(--heading-color)", padding: "9px 12px", fontSize: "12px" }}
                  >
                    {classGroups.map((cg) => (
                      <option key={cg.id} value={cg.id}>
                        {cg.name} (P{cg.period})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Eixo e Nota Inicial */}
              <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "12px" }}>
                <div>
                  <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>Eixo / Área:</label>
                  <input
                    type="text"
                    value={modalAxisValue}
                    onChange={(e) => setModalAxisValue(e.target.value)}
                    style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--card-border)", background: "var(--input-bg)", color: "var(--heading-color)", padding: "9px 12px", fontSize: "12px" }}
                  />
                </div>
                <div>
                  <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>Nota Inicial (%):</label>
                  <input
                    type="number"
                    step="0.1"
                    value={modalInitialScore}
                    onChange={(e) => setModalInitialScore(parseFloat(e.target.value) || 0)}
                    style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--card-border)", background: "var(--input-bg)", color: "var(--heading-color)", padding: "9px 12px", fontSize: "12px" }}
                  />
                </div>
              </div>

              {/* Descrição da Ação Combinada */}
              <div>
                <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Ação Combinada (Ex: lista de exercícios, mentoria clínica, revisão prática):
                </label>
                <textarea
                  rows={3}
                  value={modalActionDescription}
                  onChange={(e) => setModalActionDescription(e.target.value)}
                  placeholder="Descreva as medidas formativas pactuadas..."
                  style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--card-border)", background: "var(--input-bg)", color: "var(--heading-color)", padding: "9px 12px", fontSize: "12px" }}
                />
              </div>

              {/* Responsável e Data */}
              <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "12px" }}>
                <div>
                  <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>Responsável:</label>
                  <input
                    type="text"
                    value={modalResponsibleName}
                    onChange={(e) => setModalResponsibleName(e.target.value)}
                    style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--card-border)", background: "var(--input-bg)", color: "var(--heading-color)", padding: "9px 12px", fontSize: "12px" }}
                  />
                </div>
                <div>
                  <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>Data do Acordo:</label>
                  <input
                    type="date"
                    value={modalAgreedDate}
                    onChange={(e) => setModalAgreedDate(e.target.value)}
                    style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--card-border)", background: "var(--input-bg)", color: "var(--heading-color)", padding: "9px 12px", fontSize: "12px" }}
                  />
                </div>
              </div>

              {/* Avaliação de Verificação (Reteste) */}
              <div>
                <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Prova onde será verificado o reteste:
                </label>
                <select
                  value={modalVerificationExamId}
                  onChange={(e) => setModalVerificationExamId(e.target.value)}
                  style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--card-border)", background: "var(--input-bg)", color: "var(--heading-color)", padding: "9px 12px", fontSize: "12px" }}
                >
                  <option value="">Selecione uma avaliação futura...</option>
                  {assessments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Observações */}
              <div>
                <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>Observações Adicionais:</label>
                <input
                  type="text"
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  placeholder="Informações relevantes para o prontuário pedagógico..."
                  style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--card-border)", background: "var(--input-bg)", color: "var(--heading-color)", padding: "9px 12px", fontSize: "12px" }}
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "14px", borderTop: "1px solid var(--card-border)" }}>
              <button
                type="button"
                onClick={() => setIsNewPlanModalOpen(false)}
                style={{
                  borderRadius: "10px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  color: "var(--heading-color)",
                  padding: "8px 14px",
                  fontSize: "12px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isPending || !modalActionDescription.trim()}
                onClick={handleSavePlan}
                style={{
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--pulso)",
                  padding: "8px 16px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#FFFFFF",
                  cursor: isPending || !modalActionDescription.trim() ? "not-allowed" : "pointer",
                  opacity: isPending || !modalActionDescription.trim() ? 0.6 : 1,
                }}
              >
                {isPending ? "Gravando..." : "Salvar Plano"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ATUALIZAR STATUS / NOTA DE RETESTE */}
      {/* ========================================================================= */}
      {editingPlan && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(10, 14, 24, 0.65)",
            backdropFilter: "blur(4px)",
            padding: "16px",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "460px",
              borderRadius: "16px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              padding: "24px",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", borderBottom: "1px solid var(--card-border)", paddingBottom: "14px", gap: "12px" }}>
              <div>
                <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                  Atualizar Plano de Acompanhamento
                </h3>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>{editingPlan.axisValue}</p>
              </div>
              <button
                onClick={() => setEditingPlan(null)}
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

            <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "12px" }}>
              <div>
                <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>Status da Ação:</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as ActionPlanItem["status"])}
                  style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--card-border)", background: "var(--input-bg)", color: "var(--heading-color)", padding: "9px 12px", fontSize: "12px" }}
                >
                  <option value="planejada">Planejada</option>
                  <option value="em_andamento">Em andamento</option>
                  <option value="concluida">Concluída / Verificada</option>
                  <option value="cancelada">Cancelada</option>
                </select>
              </div>

              <div>
                <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Nota Verificada no Reteste (%):
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={editVerifiedScore}
                  onChange={(e) => setEditVerifiedScore(e.target.value)}
                  placeholder="Ex: 64.5"
                  style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--card-border)", background: "var(--input-bg)", color: "var(--heading-color)", padding: "9px 12px", fontSize: "12px" }}
                />
                <span style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "4px", display: "block" }}>
                  Nota inicial pactuada: {editingPlan.initialScore.toFixed(1)}%
                </span>
              </div>

              <div>
                <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Anotações de Conclusão / Desempenho:
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Ex: Aluno realizou o reteste e superou a régua de 60%..."
                  style={{ width: "100%", borderRadius: "10px", border: "1px solid var(--card-border)", background: "var(--input-bg)", color: "var(--heading-color)", padding: "9px 12px", fontSize: "12px" }}
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "14px", borderTop: "1px solid var(--card-border)" }}>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                style={{
                  borderRadius: "10px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  color: "var(--heading-color)",
                  padding: "8px 14px",
                  fontSize: "12px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleUpdatePlan}
                style={{
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--pulso)",
                  padding: "8px 16px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#FFFFFF",
                  cursor: isPending ? "not-allowed" : "pointer",
                  opacity: isPending ? 0.6 : 1,
                }}
              >
                {isPending ? "Atualizando..." : "Salvar Alterações"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Rodapé Padronizado Base / Período / Fonte */}
      <div
        style={{
          marginTop: "20px",
          padding: "14px 18px",
          borderRadius: "12px",
          border: "1px solid var(--card-border)",
          background: "var(--card-bg)",
          boxShadow: "var(--card-shadow)",
          fontSize: "12px",
          color: "var(--chumbo)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
          <span><strong>Base:</strong> Matriz curricular de 12 períodos acompanhados longitudinalmente</span>
          <span>·</span>
          <span><strong>Período:</strong> 2026.1 (Ciclo Anual de Acompanhamento)</span>
          <span>·</span>
          <span><strong>Fonte:</strong> Provas somativas, simulados ENAMED e planos de acompanhamento</span>
        </div>
        <div>
          Régua de corte configurada: <strong style={{ color: "var(--heading-color)" }}>60%</strong>
        </div>
      </div>
    </div>
  );
}
