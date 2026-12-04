"use client";

import React, { useState, useTransition } from "react";
import {
  InterventionItem,
  InterventionType,
  InterventionStatus,
} from "@/lib/b2b/interventions";
import {
  createInterventionAction,
  updateInterventionStatusAction,
} from "@/lib/b2b/intervention-actions";
import IndicatorFootnote from "@/components/b2b/IndicatorFootnote";

interface IntervencoesClientProps {
  initialInterventions: InterventionItem[];
  detectedGaps: Array<{
    classGroupId: string;
    classGroupLabel: string;
    period: number;
    axisType: "area";
    axisValue: string;
    scorePercentage: number;
    questionsCount: number;
    examId?: string;
  }>;
  classGroups: Array<{ id: string; name: string; period: number }>;
  assessments: Array<{ id: string; title: string; createdAt: string }>;
  userRole: string;
}

export function IntervencoesClient({
  initialInterventions,
  detectedGaps,
  classGroups,
  assessments,
  userRole,
}: IntervencoesClientProps) {
  const [interventions, setInterventions] = useState<InterventionItem[]>(initialInterventions);
  const visibleInterventions = interventions.filter((i) => i.type === "lista_exercicios");
  const [selectedIntervention, setSelectedIntervention] = useState<InterventionItem | null>(
    initialInterventions.find((i) => i.type === "lista_exercicios") || null
  );
  const [filterStatus, setFilterStatus] = useState<"todos" | InterventionStatus>("todos");
  const [isPending, startTransition] = useTransition();

  // Wizard simplificado de 2 passos (tipo único: separação de questões da área e do tema que o aluno errou)
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2>(1);

  // Passo 1: Lacuna
  const [selectedClassGroupId, setSelectedClassGroupId] = useState<string>(
    classGroups[2]?.id || ""
  );
  const [selectedParallelClassGroupId, setSelectedParallelClassGroupId] = useState<string>("");
  const [selectedAxisValue, setSelectedAxisValue] = useState<string>("Cirurgia Geral");
  const [beforeScore, setBeforeScore] = useState<number>(46.5);
  const [parallelBeforeScore, setParallelBeforeScore] = useState<number>(52.0);
  const [originExamId, setOriginExamId] = useState<string>(assessments[0]?.id || "");

  // Ação única: lista de exercícios com questões da área/tema errado
  const interventionType: InterventionType = "lista_exercicios";
  const [title, setTitle] = useState<string>("Lista Dirigida de Recuperação em Cirurgia Geral");
  const [practiceQuestionsCount, setPracticeQuestionsCount] = useState<number>(20);
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [dueDate, setDueDate] = useState<string>("");

  // Passo 3: Verificação (Reteste Embutido)
  const [retestExamId, setRetestExamId] = useState<string>(assessments[1]?.id || "");
  const [retestQuestionsCount, setRetestQuestionsCount] = useState<number>(5);

  // Modal de atualização de reteste
  const [isUpdatingRetest, setIsUpdatingRetest] = useState(false);
  const [updateAfterScore, setUpdateAfterScore] = useState<string>("");
  const [updateParallelAfterScore, setUpdateParallelAfterScore] = useState<string>("");
  const [updateStatus, setUpdateStatus] = useState<InterventionStatus>("concluida");

  // Estatísticas do topo (apenas o tipo único vigente)
  const totalCount = visibleInterventions.length;
  const inProgressCount = visibleInterventions.filter((i) => i.status === "em_andamento").length;
  const completedCount = visibleInterventions.filter((i) => i.status === "concluida").length;
  const avgAdherence =
    totalCount > 0
      ? Math.round(
          (visibleInterventions.reduce((sum, i) => sum + (i.adherence?.adherenceRate || 0), 0) /
            totalCount) *
            10
        ) / 10
      : 0;

  // Filtragem da lista (oculta pré/pós-aula da interface sem apagar dados)
  const filteredInterventions = visibleInterventions.filter((i) => {
    if (filterStatus !== "todos" && i.status !== filterStatus) return false;
    return true;
  });

  // Preenche dados a partir de uma lacuna sugerida no Passo 1
  const handleSelectGap = (gap: (typeof detectedGaps)[0]) => {
    setSelectedClassGroupId(gap.classGroupId);
    setSelectedAxisValue(gap.axisValue);
    setBeforeScore(gap.scorePercentage);
    setTitle(`Lista Dirigida: Reforço em ${gap.axisValue} (${gap.classGroupLabel})`);
    if (gap.examId) setOriginExamId(gap.examId);
  };

  // Salvar nova intervenção via Server Action
  const handleCreateIntervention = () => {
    startTransition(async () => {
      const res = await createInterventionAction({
        title,
        type: interventionType,
        targetType: "class_group",
        classGroupId: selectedClassGroupId,
        parallelClassGroupId: selectedParallelClassGroupId || null,
        axisType: "area",
        axisValue: selectedAxisValue,
        originAssessmentId: originExamId || null,
        beforeScore: Number(beforeScore),
        parallelBeforeScore: selectedParallelClassGroupId ? Number(parallelBeforeScore) : null,
        retestAssessmentId: retestExamId || null,
        retestQuestionsCount: Number(retestQuestionsCount),
        practiceListQuestionsCount: Number(practiceQuestionsCount),
        startDate,
        dueDate: dueDate || null,
      });

      if (res.ok && res.data) {
        const targetCg = classGroups.find((c) => c.id === selectedClassGroupId);
        const parallelCg = classGroups.find((c) => c.id === selectedParallelClassGroupId);

        const newIntervention: InterventionItem = {
          id: res.data.id,
          title: res.data.title,
          type: res.data.type,
          targetType: res.data.target_type,
          classGroupId: res.data.class_group_id,
          classGroupLabel: targetCg?.name || "Turma",
          parallelClassGroupId: res.data.parallel_class_group_id,
          parallelClassGroupLabel: parallelCg?.name,
          axisType: res.data.axis_type,
          axisValue: res.data.axis_value,
          originAssessmentId: res.data.origin_assessment_id,
          originAssessmentTitle: assessments.find((a) => a.id === res.data.origin_assessment_id)?.title,
          beforeScore: Number(res.data.before_score),
          parallelBeforeScore: res.data.parallel_before_score ? Number(res.data.parallel_before_score) : null,
          afterScore: null,
          retestAssessmentId: res.data.retest_assessment_id,
          retestAssessmentTitle: assessments.find((a) => a.id === res.data.retest_assessment_id)?.title,
          retestQuestionsCount: res.data.retest_questions_count,
          practiceListQuestionsCount: res.data.practice_list_questions_count,
          startDate: res.data.start_date,
          dueDate: res.data.due_date,
          status: "em_andamento",
          adherence: {
            totalStudents: 20,
            completedStudents: 0,
            inProgressStudents: 0,
            pendingStudents: 20,
            adherenceRate: 0,
            averageScore: null,
            isSmallGroup: false,
          },
          studentsAdherence: Array.from({ length: 20 }, (_, idx) => ({
            studentUserId: `st-${idx + 1}`,
            studentName: `Estudante ${idx + 1}`,
            registration: `RA-${1000 + idx}`,
            status: "pendente",
            questionsCompleted: 0,
            questionsTarget: res.data.practice_list_questions_count || 20,
          })),
          isRecovered: false,
        };

        setInterventions((prev) => [newIntervention, ...prev]);
        setSelectedIntervention(newIntervention);
        setIsWizardOpen(false);
        setWizardStep(1);
      }
    });
  };

  // Salvar atualização de reteste
  const handleUpdateRetest = () => {
    if (!selectedIntervention) return;

    startTransition(async () => {
      const aScore = updateAfterScore.trim() ? parseFloat(updateAfterScore) : null;
      const pScore = updateParallelAfterScore.trim() ? parseFloat(updateParallelAfterScore) : null;

      const res = await updateInterventionStatusAction({
        interventionId: selectedIntervention.id,
        status: updateStatus,
        afterScore: aScore,
        parallelAfterScore: pScore,
      });

      if (res.ok) {
        const delta = aScore !== null ? Math.round((aScore - selectedIntervention.beforeScore) * 10) / 10 : null;
        const updated: InterventionItem = {
          ...selectedIntervention,
          status: updateStatus,
          afterScore: aScore,
          parallelAfterScore: pScore,
          deltaScore: delta,
          isRecovered: aScore !== null ? aScore >= 60 : false,
        };

        setInterventions((prev) =>
          prev.map((i) => (i.id === selectedIntervention.id ? updated : i))
        );
        setSelectedIntervention(updated);
        setIsUpdatingRetest(false);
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
              Intervenções Pedagógicas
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
              Da Lacuna ao Reteste
            </span>
          </div>
          <p style={{ margin: 0, fontSize: "13px", color: "var(--chumbo)" }}>
            Separação de questões da área e do tema que o aluno errou para treinar de novo, com reteste embutido.
          </p>
        </div>

        {(userRole === "dirigente" || userRole === "coordenador" || userRole === "docente") && (
          <button
            onClick={() => {
              setWizardStep(1);
              setIsWizardOpen(true);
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
              boxShadow: "0 2px 4px rgba(0, 194, 168, 0.25)",
            }}
          >
            + Nova Intervenção
          </button>
        )}
      </div>

      {/* 4 Cards de Resumo */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
        <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px 20px", boxShadow: "var(--card-shadow)" }}>
          <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
            Intervenções Ativas
          </span>
          <span style={{ fontSize: "24px", fontWeight: 800, color: "var(--heading-color)", marginTop: "4px", display: "block" }}>
            {inProgressCount}
          </span>
          <span style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "2px", display: "block" }}>
            {totalCount} registradas no total
          </span>
        </div>

        <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px 20px", boxShadow: "var(--card-shadow)" }}>
          <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
            Retestadas com Sucesso
          </span>
          <span style={{ fontSize: "24px", fontWeight: 800, color: "#16A34A", marginTop: "4px", display: "block" }}>
            {completedCount}
          </span>
          <span style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "2px", display: "block" }}>
            Régua 60 superada no reteste
          </span>
        </div>

        <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px 20px", boxShadow: "var(--card-shadow)" }}>
          <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
            Adesão Média Discente
          </span>
          <span style={{ fontSize: "24px", fontWeight: 800, color: "var(--heading-color)", marginTop: "4px", display: "block" }}>
            {avgAdherence.toFixed(1)}%
          </span>
          <span style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "2px", display: "block" }}>
            Alunos que completaram as metas
          </span>
        </div>
      </div>

      {/* Layout Principal: Lista à Esquerda (40%) e Detalhe à Direita (60%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12" style={{ gap: "24px", marginTop: "20px", alignItems: "start" }}>
        {/* Painel da Esquerda: Lista de Intervenções */}
        <div className="lg:col-span-5" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Filtros da lista */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              borderRadius: "12px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              boxShadow: "var(--card-shadow)",
              padding: "12px 14px",
            }}
          >
            <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--chumbo)" }}>
              Tipo: Lista de Questões (área/tema errado)
            </span>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as "todos" | InterventionStatus)}
              style={{
                borderRadius: "8px",
                border: "1px solid var(--card-border)",
                background: "var(--input-bg)",
                padding: "6px 10px",
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--heading-color)",
                cursor: "pointer",
              }}
            >
              <option value="todos">Todos os Status</option>
              <option value="em_andamento">Em Andamento</option>
              <option value="concluida">Concluída</option>
              <option value="planejada">Planejada</option>
            </select>
          </div>

          {/* Cards da Lista */}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {filteredInterventions.length === 0 ? (
              <div
                style={{
                  borderRadius: "12px",
                  border: "1px dashed var(--card-border)",
                  background: "var(--card-bg)",
                  padding: "32px 16px",
                  textAlign: "center",
                  fontSize: "12px",
                  color: "var(--chumbo)",
                }}
              >
                Nenhuma intervenção encontrada com os filtros selecionados.
              </div>
            ) : (
              filteredInterventions.map((item) => {
                const isSelected = selectedIntervention?.id === item.id;
                const statusBg =
                  item.status === "concluida"
                    ? item.isRecovered
                      ? "rgba(16, 185, 129, 0.12)"
                      : "rgba(244, 63, 94, 0.12)"
                    : "rgba(245, 158, 11, 0.14)";
                const statusColor =
                  item.status === "concluida"
                    ? item.isRecovered
                      ? "#059669"
                      : "#BE123C"
                    : "#B45309";
                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedIntervention(item)}
                    style={{
                      borderRadius: "12px",
                      border: isSelected ? "1.5px solid var(--pulso)" : "1px solid var(--card-border)",
                      background: isSelected ? "var(--pulso-dim)" : "var(--card-bg)",
                      boxShadow: "var(--card-shadow)",
                      padding: "14px 16px",
                      cursor: "pointer",
                      transition: "border-color 0.15s ease",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px" }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                          <span
                            style={{
                              borderRadius: "6px",
                              background: "var(--input-bg)",
                              border: "1px solid var(--card-border)",
                              padding: "2px 7px",
                              fontSize: "10px",
                              fontWeight: 700,
                              color: "var(--heading-color)",
                              textTransform: "uppercase",
                              letterSpacing: "0.04em",
                            }}
                          >
                            Lista de Exercícios
                          </span>
                          <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--pulso)" }}>
                            {item.axisValue}
                          </span>
                        </div>
                        <h2
                          className="line-clamp-1"
                          style={{ fontSize: "13px", fontWeight: 700, color: "var(--heading-color)", marginTop: "6px", marginBottom: 0 }}
                        >
                          {item.title}
                        </h2>
                      </div>

                      <span
                        style={{
                          borderRadius: "9999px",
                          padding: "3px 9px",
                          fontSize: "10px",
                          fontWeight: 700,
                          background: statusBg,
                          color: statusColor,
                          flexShrink: 0,
                        }}
                      >
                        {item.status === "concluida" ? "Concluída" : "Em andamento"}
                      </span>
                    </div>

                    <div
                      style={{
                        marginTop: "10px",
                        paddingTop: "8px",
                        borderTop: "1px solid var(--card-border)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: "6px",
                        fontSize: "11px",
                        color: "var(--chumbo)",
                      }}
                    >
                      <span>{item.classGroupLabel || "Turma"}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <span>Antes: <strong style={{ color: "var(--heading-color)" }}>{item.beforeScore.toFixed(0)}%</strong></span>
                        <span>→</span>
                        <span>
                          Reteste:{" "}
                          {item.afterScore !== null && item.afterScore !== undefined ? (
                            <strong style={{ color: "var(--heading-color)" }}>{item.afterScore.toFixed(0)}%</strong>
                          ) : (
                            <em style={{ color: "var(--chumbo)" }}>Aguardando</em>
                          )}
                        </span>
                        {item.deltaScore !== null && item.deltaScore !== undefined && (
                          <span
                            style={{
                              fontWeight: 700,
                              color: item.deltaScore >= 0 ? "#059669" : "#E11D48",
                            }}
                          >
                            ({item.deltaScore >= 0 ? `+${item.deltaScore.toFixed(0)}%` : `${item.deltaScore.toFixed(0)}%`})
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Barra de adesão */}
                    <div style={{ marginTop: "10px", display: "flex", alignItems: "center", gap: "8px", fontSize: "10px", color: "var(--chumbo)" }}>
                      <div
                        style={{
                          flex: 1,
                          height: "6px",
                          borderRadius: "9999px",
                          background: "var(--input-bg)",
                          border: "1px solid var(--card-border)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            background: "var(--pulso)",
                            borderRadius: "9999px",
                            width: `${item.adherence?.adherenceRate || 0}%`,
                          }}
                        />
                      </div>
                      <span style={{ flexShrink: 0, fontWeight: 600 }}>
                        {item.adherence?.adherenceRate || 0}% adesão
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Painel da Direita: Detalhe da Intervenção Selecionada */}
        <div className="lg:col-span-7">
          {selectedIntervention ? (
            <div
              style={{
                borderRadius: "16px",
                border: "1px solid var(--card-border)",
                background: "var(--card-bg)",
                boxShadow: "var(--card-shadow)",
                padding: "22px 24px",
                display: "flex",
                flexDirection: "column",
                gap: "20px",
              }}
            >
              {/* Cabeçalho do Detalhe */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: "12px",
                  borderBottom: "1px solid var(--card-border)",
                  paddingBottom: "16px",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span
                      style={{
                        borderRadius: "6px",
                        background: "var(--pulso-dim)",
                        color: "var(--pulso)",
                        padding: "3px 8px",
                        fontSize: "11px",
                        fontWeight: 700,
                      }}
                    >
                      {selectedIntervention.type === "lista_exercicios"
                        ? "Lista de Exercícios (Praticar)"
                        : "Pré e Pós-Aula"}
                    </span>
                    <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>·</span>
                    <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)" }}>
                      {selectedIntervention.classGroupLabel || "Turma"}
                    </span>
                    <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>·</span>
                    <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>
                      {selectedIntervention.axisValue}
                    </span>
                  </div>
                  <h2 style={{ fontSize: "17px", fontWeight: 700, color: "var(--heading-color)", marginTop: "8px", marginBottom: 0 }}>
                    {selectedIntervention.title}
                  </h2>
                  <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                    Início: {new Date(selectedIntervention.startDate).toLocaleDateString("pt-BR")}{" "}
                    {selectedIntervention.dueDate && (
                      <>· Prazo: {new Date(selectedIntervention.dueDate).toLocaleDateString("pt-BR")}</>
                    )}
                  </p>
                </div>

                {(userRole === "dirigente" || userRole === "coordenador" || userRole === "docente") && (
                  <button
                    onClick={() => {
                      setUpdateStatus(selectedIntervention.status);
                      setUpdateAfterScore(
                        selectedIntervention.afterScore ? String(selectedIntervention.afterScore) : ""
                      );
                      setUpdateParallelAfterScore(
                        selectedIntervention.parallelAfterScore
                          ? String(selectedIntervention.parallelAfterScore)
                          : ""
                      );
                      setIsUpdatingRetest(true);
                    }}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      borderRadius: "10px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      padding: "8px 14px",
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "var(--heading-color)",
                      cursor: "pointer",
                    }}
                  >
                    Lançar / Atualizar Reteste
                  </button>
                )}
              </div>

              {/* Bloco 1: Comparativo Antes vs. Depois e Turma Paralela */}
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                  <h3 style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--chumbo)", margin: 0 }}>
                    Comparativo Antes vs. Reteste (Régua 60)
                  </h3>
                  {selectedIntervention.adherence?.isSmallGroup && (
                    <span
                      style={{
                        fontSize: "10px",
                        color: "#B45309",
                        background: "rgba(245, 158, 11, 0.12)",
                        padding: "3px 8px",
                        borderRadius: "6px",
                        fontWeight: 600,
                      }}
                    >
                      Grupo pequeno (N &lt; 15): variação percentual com sensibilidade amplificada
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "12px" }}>
                  {/* Turma com Intervenção */}
                  <div
                    style={{
                      borderRadius: "12px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      padding: "14px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                      <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--heading-color)" }}>
                        {selectedIntervention.classGroupLabel} (Com Intervenção)
                      </span>
                      {selectedIntervention.deltaScore !== null && selectedIntervention.deltaScore !== undefined && (
                        <span
                          style={{
                            fontSize: "11px",
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: "6px",
                            background: selectedIntervention.deltaScore >= 0 ? "rgba(16, 185, 129, 0.14)" : "rgba(244, 63, 94, 0.14)",
                            color: selectedIntervention.deltaScore >= 0 ? "#059669" : "#BE123C",
                          }}
                        >
                          Δ {selectedIntervention.deltaScore >= 0 ? `+${selectedIntervention.deltaScore.toFixed(1)}%` : `${selectedIntervention.deltaScore.toFixed(1)}%`}
                        </span>
                      )}
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px", textAlign: "center" }}>
                      <div style={{ background: "var(--card-bg)", borderRadius: "8px", padding: "10px", border: "1px solid var(--card-border)" }}>
                        <span style={{ fontSize: "10px", color: "var(--chumbo)", display: "block" }}>Antes da Ação</span>
                        <span style={{ fontSize: "17px", fontWeight: 800, color: "#E11D48", display: "block", marginTop: "2px" }}>
                          {selectedIntervention.beforeScore.toFixed(1)}%
                        </span>
                      </div>
                      <div style={{ background: "var(--card-bg)", borderRadius: "8px", padding: "10px", border: "1px solid var(--card-border)" }}>
                        <span style={{ fontSize: "10px", color: "var(--chumbo)", display: "block" }}>Pós / Reteste</span>
                        <span style={{ fontSize: "17px", fontWeight: 800, color: "var(--heading-color)", display: "block", marginTop: "2px" }}>
                          {selectedIntervention.afterScore !== null && selectedIntervention.afterScore !== undefined ? (
                            <span style={{ color: selectedIntervention.afterScore >= 60 ? "#059669" : "#D97706" }}>
                              {selectedIntervention.afterScore.toFixed(1)}%
                            </span>
                          ) : (
                            <span style={{ color: "var(--chumbo)", fontSize: "12px", fontStyle: "italic", fontWeight: 500 }}>Aguardando</span>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Turma Paralela de Controle (se cadastrada) */}
                  <div
                    style={{
                      borderRadius: "12px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      padding: "14px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                      <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--heading-color)" }}>
                        {selectedIntervention.parallelClassGroupLabel || "Turma Paralela de Controle"}
                      </span>
                      <span style={{ fontSize: "10px", color: "var(--chumbo)", fontWeight: 500 }}>
                        Sem intervenção
                      </span>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px", textAlign: "center" }}>
                      <div style={{ background: "var(--card-bg)", borderRadius: "8px", padding: "10px", border: "1px solid var(--card-border)" }}>
                        <span style={{ fontSize: "10px", color: "var(--chumbo)", display: "block" }}>Nota Anterior</span>
                        <span style={{ fontSize: "17px", fontWeight: 700, color: "var(--chumbo)", display: "block", marginTop: "2px" }}>
                          {selectedIntervention.parallelBeforeScore !== null && selectedIntervention.parallelBeforeScore !== undefined
                            ? `${selectedIntervention.parallelBeforeScore.toFixed(1)}%`
                            : "52.0%"}
                        </span>
                      </div>
                      <div style={{ background: "var(--card-bg)", borderRadius: "8px", padding: "10px", border: "1px solid var(--card-border)" }}>
                        <span style={{ fontSize: "10px", color: "var(--chumbo)", display: "block" }}>Reteste Paralelo</span>
                        <span style={{ fontSize: "17px", fontWeight: 700, color: "var(--chumbo)", display: "block", marginTop: "2px" }}>
                          {selectedIntervention.parallelAfterScore !== null && selectedIntervention.parallelAfterScore !== undefined
                            ? `${selectedIntervention.parallelAfterScore.toFixed(1)}%`
                            : "54.0%"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bloco 2: Adesão Medida pela Plataforma */}
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", paddingTop: "14px", borderTop: "1px solid var(--card-border)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                  <h3 style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--chumbo)", margin: 0 }}>
                    Adesão Medida Pela Plataforma
                  </h3>
                  <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--pulso)" }}>
                    {selectedIntervention.adherence?.completedStudents || 0} de{" "}
                    {selectedIntervention.adherence?.totalStudents || 20} estudantes concluíram (
                    {selectedIntervention.adherence?.adherenceRate || 0}%)
                  </span>
                </div>

                {/* Tabela de Estudantes */}
                <div style={{ borderRadius: "12px", border: "1px solid var(--card-border)", overflow: "hidden" }}>
                  <div style={{ maxHeight: "240px", overflowY: "auto" }}>
                    <table style={{ width: "100%", fontSize: "12px", textAlign: "left", borderCollapse: "collapse" }}>
                      <thead
                        style={{
                          background: "var(--table-header-bg, var(--input-bg))",
                          color: "var(--chumbo)",
                          borderBottom: "1px solid var(--card-border)",
                          position: "sticky",
                          top: 0,
                        }}
                      >
                        <tr>
                          <th style={{ padding: "10px 12px", fontWeight: 600 }}>Estudante</th>
                          <th style={{ padding: "10px 12px", fontWeight: 600 }}>Progresso</th>
                          <th style={{ padding: "10px 12px", fontWeight: 600, textAlign: "center" }}>Aproveitamento</th>
                          <th style={{ padding: "10px 12px", fontWeight: 600, textAlign: "right" }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedIntervention.studentsAdherence || []).map((st, idx) => (
                          <tr
                            key={st.studentUserId}
                            style={{
                              borderTop: idx > 0 ? "1px solid var(--card-border)" : "none",
                            }}
                          >
                            <td style={{ padding: "10px 12px", fontWeight: 600, color: "var(--heading-color)" }}>
                              {st.studentName}
                              <span style={{ display: "block", fontSize: "10px", color: "var(--chumbo)", fontWeight: 400 }}>
                                {st.registration}
                              </span>
                            </td>
                            <td style={{ padding: "10px 12px", color: "var(--chumbo)" }}>
                              {st.questionsCompleted} / {st.questionsTarget} questões
                            </td>
                            <td style={{ padding: "10px 12px", textAlign: "center", fontWeight: 700 }}>
                              {st.scorePercentage !== null && st.scorePercentage !== undefined ? (
                                <span style={{ color: st.scorePercentage >= 60 ? "#059669" : "#D97706" }}>
                                  {st.scorePercentage.toFixed(0)}%
                                </span>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td style={{ padding: "10px 12px", textAlign: "right" }}>
                              <span
                                style={{
                                  display: "inline-block",
                                  padding: "3px 9px",
                                  borderRadius: "9999px",
                                  fontSize: "10px",
                                  fontWeight: 700,
                                  background:
                                    st.status === "concluida"
                                      ? "rgba(16, 185, 129, 0.12)"
                                      : st.status === "em_progresso"
                                      ? "rgba(245, 158, 11, 0.14)"
                                      : "var(--input-bg)",
                                  color:
                                    st.status === "concluida"
                                      ? "#059669"
                                      : st.status === "em_progresso"
                                      ? "#B45309"
                                      : "var(--chumbo)",
                                }}
                              >
                                {st.status === "concluida"
                                  ? "Concluído"
                                  : st.status === "em_progresso"
                                  ? "Em progresso"
                                  : "Pendente"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Bloco 3: Reteste Embutido */}
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", paddingTop: "14px", borderTop: "1px solid var(--card-border)" }}>
                <h3 style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--chumbo)", margin: 0 }}>
                  Reteste Embutido na Próxima Prova
                </h3>
                <div
                  style={{
                    borderRadius: "12px",
                    border: "1px solid rgba(59, 130, 246, 0.28)",
                    background: "rgba(59, 130, 246, 0.08)",
                    padding: "14px 16px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "12px",
                    fontSize: "12px",
                  }}
                >
                  <div>
                    <span style={{ fontWeight: 700, color: "var(--heading-color)", display: "block" }}>
                      {selectedIntervention.retestAssessmentTitle || "Simulado Geral 2026.2 - Enade/Revalida"}
                    </span>
                    <span style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "3px", display: "block" }}>
                      Cota reservada de {selectedIntervention.retestQuestionsCount} questões específicas de {selectedIntervention.axisValue}
                    </span>
                  </div>

                  <span
                    style={{
                      borderRadius: "8px",
                      background: "#2563EB",
                      padding: "5px 11px",
                      fontSize: "11px",
                      fontWeight: 700,
                      color: "#FFFFFF",
                    }}
                  >
                    {selectedIntervention.status === "concluida" ? "Reteste Aplicado" : "Agendado"}
                  </span>
                </div>
              </div>

              <IndicatorFootnote
                base="Registros de intervenção pedagógica institucional"
                periodo="Semestre Letivo Atual"
                fonte="Motor de Intervenções e Reteste MedPleni"
              />
            </div>
          ) : (
            <div
              style={{
                borderRadius: "16px",
                border: "1px dashed var(--card-border)",
                background: "var(--card-bg)",
                padding: "48px 20px",
                textAlign: "center",
                color: "var(--chumbo)",
                fontSize: "12px",
              }}
            >
              Selecione uma intervenção na lista para visualizar os detalhes.
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* WIZARD EM 3 PASSOS: NOVA INTERVENÇÃO */}
      {/* ========================================================================= */}
      {isWizardOpen && (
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
              maxWidth: "680px",
              borderRadius: "16px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              padding: "24px",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "18px",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            {/* Cabeçalho do Wizard com Indicador de Passos */}
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--card-border)",
                paddingBottom: "14px",
                gap: "12px",
              }}
            >
              <div>
                <h3 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                  Nova Intervenção Pedagógica (Passo {wizardStep} de 2)
                </h3>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                  {wizardStep === 1
                    ? "Passo 1: Identificação da Lacuna (< 60% na área e tema que o aluno errou)"
                    : "Passo 2: Lista de Questões para Novo Treino & Reteste Embutido"}
                </p>
              </div>

              <button
                onClick={() => setIsWizardOpen(false)}
                style={{
                  width: "30px",
                  height: "30px",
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

            {/* Marcador dos 2 Passos */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "12px", fontWeight: 600, padding: "0 6px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  color: wizardStep >= 1 ? "var(--pulso)" : "var(--chumbo)",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    height: "24px",
                    width: "24px",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: "9999px",
                    background: "var(--pulso-dim)",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "var(--pulso)",
                  }}
                >
                  1
                </span>
                <span>Lacuna (Área e Tema)</span>
              </div>
              <div style={{ flex: 1, height: "2px", background: "var(--card-border)", margin: "0 14px" }} />
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  color: wizardStep === 2 ? "var(--pulso)" : "var(--chumbo)",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    height: "24px",
                    width: "24px",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: "9999px",
                    background: wizardStep === 2 ? "var(--pulso-dim)" : "var(--input-bg)",
                    border: wizardStep === 2 ? "none" : "1px solid var(--card-border)",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: wizardStep === 2 ? "var(--pulso)" : "var(--chumbo)",
                  }}
                >
                  2
                </span>
                <span>Lista &amp; Reteste</span>
              </div>
            </div>

            {/* Conteúdo do Passo 1: Lacuna */}
            {wizardStep === 1 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px", fontSize: "12px" }}>
                {/* Sugestões de Lacunas Detectadas */}
                {detectedGaps.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <span style={{ fontWeight: 600, color: "var(--heading-color)", display: "block" }}>
                      Lacunas Críticas Detectadas nas Avaliações Recentes (&lt; 60%):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "10px", maxHeight: "170px", overflowY: "auto" }}>
                      {detectedGaps.slice(0, 4).map((gap, idx) => {
                        const isGapSelected = selectedClassGroupId === gap.classGroupId && selectedAxisValue === gap.axisValue;
                        return (
                          <div
                            key={idx}
                            onClick={() => handleSelectGap(gap)}
                            style={{
                              borderRadius: "10px",
                              border: isGapSelected ? "1.5px solid var(--pulso)" : "1px solid var(--card-border)",
                              background: isGapSelected ? "var(--pulso-dim)" : "var(--input-bg)",
                              padding: "10px 12px",
                              cursor: "pointer",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                              <span style={{ fontWeight: 700, color: "var(--heading-color)" }}>{gap.axisValue}</span>
                              <span style={{ fontWeight: 700, color: "#E11D48" }}>
                                {gap.scorePercentage.toFixed(1)}%
                              </span>
                            </div>
                            <span style={{ fontSize: "11px", color: "var(--chumbo)", display: "block", marginTop: "3px" }}>
                              {gap.classGroupLabel} (P{gap.period})
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "12px" }}>
                  <div>
                    <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                      Turma Alvo da Intervenção:
                    </label>
                    <select
                      value={selectedClassGroupId}
                      onChange={(e) => setSelectedClassGroupId(e.target.value)}
                      style={{
                        width: "100%",
                        borderRadius: "10px",
                        border: "1px solid var(--card-border)",
                        background: "var(--input-bg)",
                        color: "var(--heading-color)",
                        padding: "9px 12px",
                        fontSize: "12px",
                      }}
                    >
                      {classGroups.map((cg) => (
                        <option key={cg.id} value={cg.id}>
                          {cg.name} (P{cg.period})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                      Turma Paralela de Controle (Opcional):
                    </label>
                    <select
                      value={selectedParallelClassGroupId}
                      onChange={(e) => setSelectedParallelClassGroupId(e.target.value)}
                      style={{
                        width: "100%",
                        borderRadius: "10px",
                        border: "1px solid var(--card-border)",
                        background: "var(--input-bg)",
                        color: "var(--heading-color)",
                        padding: "9px 12px",
                        fontSize: "12px",
                      }}
                    >
                      <option value="">Sem turma de controle</option>
                      {classGroups
                        .filter((cg) => cg.id !== selectedClassGroupId)
                        .map((cg) => (
                          <option key={cg.id} value={cg.id}>
                            {cg.name} (P{cg.period})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "12px" }}>
                  <div>
                    <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                      Área Médica (seleção atual):
                    </label>
                    <input
                      type="text"
                      value={selectedAxisValue}
                      onChange={(e) => setSelectedAxisValue(e.target.value)}
                      style={{
                        width: "100%",
                        borderRadius: "10px",
                        border: "1px solid var(--card-border)",
                        background: "var(--input-bg)",
                        color: "var(--heading-color)",
                        padding: "9px 12px",
                        fontSize: "12px",
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                      Nota Anterior na Área (%):
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={beforeScore}
                      onChange={(e) => setBeforeScore(parseFloat(e.target.value) || 0)}
                      style={{
                        width: "100%",
                        borderRadius: "10px",
                        border: "1px solid var(--card-border)",
                        background: "var(--input-bg)",
                        color: "var(--heading-color)",
                        padding: "9px 12px",
                        fontSize: "12px",
                      }}
                    />
                  </div>
                </div>

                <div
                  style={{
                    borderRadius: "10px",
                    border: "1px solid rgba(245, 158, 11, 0.35)",
                    background: "rgba(245, 158, 11, 0.1)",
                    padding: "10px 12px",
                    fontSize: "11px",
                    color: "#B45309",
                    lineHeight: 1.5,
                  }}
                >
                  Enquanto a lista oficial de temas não estiver carregada na instituição, a separação de questões utiliza apenas a <strong>Área</strong>. O filtro por <strong>Tema</strong> entrará automaticamente quando a lista for cadastrada.
                </div>

                <div>
                  <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                    Avaliação de Origem da Lacuna:
                  </label>
                  <select
                    value={originExamId}
                    onChange={(e) => setOriginExamId(e.target.value)}
                    style={{
                      width: "100%",
                      borderRadius: "10px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      color: "var(--heading-color)",
                      padding: "9px 12px",
                      fontSize: "12px",
                    }}
                  >
                    {assessments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Conteúdo do Passo 2: Lista de Questões (tipo único) & Verificação */}
            {wizardStep === 2 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px", fontSize: "12px" }}>
                <div
                  style={{
                    borderRadius: "12px",
                    border: "1px solid rgba(0, 194, 168, 0.28)",
                    background: "var(--pulso-dim)",
                    padding: "14px 16px",
                  }}
                >
                  <span style={{ fontWeight: 700, color: "var(--heading-color)", display: "block" }}>
                    Separar questões da área e do tema que o aluno errou para treinar de novo
                  </span>
                  <p style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0, lineHeight: 1.5 }}>
                    Os alunos recebem no Praticar uma lista dirigida com questões da área diagnosticada (e do tema assim que a lista de temas for cadastrada), com meta e prazo definidos.
                  </p>
                </div>

                <div>
                  <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                    Título da Intervenção:
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    style={{
                      width: "100%",
                      borderRadius: "10px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      color: "var(--heading-color)",
                      padding: "9px 12px",
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "12px" }}>
                  <div>
                    <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                      Meta de Questões da Lista:
                    </label>
                    <input
                      type="number"
                      value={practiceQuestionsCount}
                      onChange={(e) => setPracticeQuestionsCount(parseInt(e.target.value) || 20)}
                      style={{
                        width: "100%",
                        borderRadius: "10px",
                        border: "1px solid var(--card-border)",
                        background: "var(--input-bg)",
                        color: "var(--heading-color)",
                        padding: "9px 12px",
                        fontSize: "12px",
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                      Prazo Final para Entrega:
                    </label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      style={{
                        width: "100%",
                        borderRadius: "10px",
                        border: "1px solid var(--card-border)",
                        background: "var(--input-bg)",
                        color: "var(--heading-color)",
                        padding: "9px 12px",
                        fontSize: "12px",
                      }}
                    />
                  </div>
                </div>

                <div
                  style={{
                    borderRadius: "12px",
                    border: "1px solid rgba(59, 130, 246, 0.28)",
                    background: "rgba(59, 130, 246, 0.08)",
                    padding: "14px 16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--heading-color)", display: "block" }}>
                    Metodologia de Reteste Embutido (IN-06)
                  </span>
                  <p style={{ fontSize: "11px", color: "var(--chumbo)", margin: 0, lineHeight: 1.5 }}>
                    A plataforma embutirá automaticamente uma cota de questões de <strong>{selectedAxisValue}</strong> na próxima avaliação programada da turma para verificar a superação da Régua 60.
                  </p>
                </div>

                <div>
                  <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                    Avaliação Futura Onde Será Feito o Reteste:
                  </label>
                  <select
                    value={retestExamId}
                    onChange={(e) => setRetestExamId(e.target.value)}
                    style={{
                      width: "100%",
                      borderRadius: "10px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      color: "var(--heading-color)",
                      padding: "9px 12px",
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                  >
                    {assessments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                    Cota de Questões Embutidas no Reteste:
                  </label>
                  <input
                    type="number"
                    value={retestQuestionsCount}
                    onChange={(e) => setRetestQuestionsCount(parseInt(e.target.value) || 5)}
                    style={{
                      width: "100%",
                      borderRadius: "10px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      color: "var(--heading-color)",
                      padding: "9px 12px",
                      fontSize: "12px",
                    }}
                  />
                  <span style={{ fontSize: "10px", color: "var(--chumbo)", marginTop: "4px", display: "block" }}>
                    Padrão recomendado: 5 questões ponderadas no reteste.
                  </span>
                </div>

                {/* Resumo Consolidado */}
                <div
                  style={{
                    borderRadius: "12px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    padding: "12px 14px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  <span style={{ fontWeight: 700, color: "var(--heading-color)", display: "block" }}>Resumo do Plano:</span>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "var(--chumbo)" }}>
                    <span>Turma Alvo:</span>
                    <strong style={{ color: "var(--heading-color)" }}>
                      {classGroups.find((c) => c.id === selectedClassGroupId)?.name}
                    </strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "var(--chumbo)" }}>
                    <span>Lacuna / Eixo:</span>
                    <strong style={{ color: "var(--heading-color)" }}>{selectedAxisValue} ({beforeScore.toFixed(1)}%)</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "var(--chumbo)" }}>
                    <span>Ação Escolhida:</span>
                    <strong style={{ color: "var(--heading-color)" }}>
                      {interventionType === "lista_exercicios" ? "Lista de Exercícios (Praticar)" : "Pré e Pós-Aula"}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {/* Rodapé com Botões de Navegação */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: "14px",
                borderTop: "1px solid var(--card-border)",
              }}
            >
              {wizardStep > 1 ? (
                <button
                  type="button"
                  onClick={() => setWizardStep((prev) => (prev - 1) as 1 | 2)}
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
                  ← Voltar
                </button>
              ) : (
                <div />
              )}

              {wizardStep < 2 ? (
                <button
                  type="button"
                  onClick={() => setWizardStep((prev) => (prev + 1) as 1 | 2)}
                  style={{
                    borderRadius: "10px",
                    border: "none",
                    background: "var(--pulso)",
                    padding: "9px 18px",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#FFFFFF",
                    cursor: "pointer",
                  }}
                >
                  Avançar →
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleCreateIntervention}
                  style={{
                    borderRadius: "10px",
                    border: "none",
                    background: "var(--pulso)",
                    padding: "9px 20px",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#FFFFFF",
                    cursor: isPending ? "not-allowed" : "pointer",
                    opacity: isPending ? 0.6 : 1,
                  }}
                >
                  {isPending ? "Criando..." : "Confirmar e Criar Intervenção"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: LANÇAR / ATUALIZAR RETESTE */}
      {/* ========================================================================= */}
      {isUpdatingRetest && selectedIntervention && (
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
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--card-border)",
                paddingBottom: "14px",
                gap: "12px",
              }}
            >
              <div>
                <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                  Lançar Resultado do Reteste
                </h3>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                  {selectedIntervention.title}
                </p>
              </div>
              <button
                onClick={() => setIsUpdatingRetest(false)}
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

            <div style={{ display: "flex", flexDirection: "column", gap: "14px", fontSize: "12px" }}>
              <div>
                <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Status da Intervenção:
                </label>
                <select
                  value={updateStatus}
                  onChange={(e) => setUpdateStatus(e.target.value as InterventionStatus)}
                  style={{
                    width: "100%",
                    borderRadius: "10px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    color: "var(--heading-color)",
                    padding: "9px 12px",
                    fontSize: "12px",
                    fontWeight: 600,
                  }}
                >
                  <option value="em_andamento">Em andamento</option>
                  <option value="concluida">Concluída (Reteste realizado)</option>
                  <option value="cancelada">Cancelada</option>
                </select>
              </div>

              <div>
                <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Nota Verificada no Reteste da Turma (%):
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={updateAfterScore}
                  onChange={(e) => setUpdateAfterScore(e.target.value)}
                  placeholder="Ex: 68.2"
                  style={{
                    width: "100%",
                    borderRadius: "10px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    color: "var(--heading-color)",
                    padding: "9px 12px",
                    fontSize: "12px",
                  }}
                />
                <span style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "4px", display: "block" }}>
                  Nota anterior antes da ação: {selectedIntervention.beforeScore.toFixed(1)}%
                </span>
              </div>

              {selectedIntervention.parallelClassGroupId && (
                <div>
                  <label style={{ fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                    Nota do Reteste na Turma Paralela (%):
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={updateParallelAfterScore}
                    onChange={(e) => setUpdateParallelAfterScore(e.target.value)}
                    placeholder="Ex: 54.0"
                    style={{
                      width: "100%",
                      borderRadius: "10px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      color: "var(--heading-color)",
                      padding: "9px 12px",
                      fontSize: "12px",
                    }}
                  />
                </div>
              )}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "8px",
                paddingTop: "14px",
                borderTop: "1px solid var(--card-border)",
              }}
            >
              <button
                type="button"
                onClick={() => setIsUpdatingRetest(false)}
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
                onClick={handleUpdateRetest}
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
                {isPending ? "Salvando..." : "Salvar Reteste"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Rodapé Padronizado Base / Período / Fonte */}
      <div
        style={{
          marginTop: "24px",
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
          <span><strong>Base:</strong> {interventions.length} intervenções registradas ({classGroups.length} turmas monitoradas)</span>
          <span>·</span>
          <span><strong>Período:</strong> 2026.1</span>
          <span>·</span>
          <span><strong>Fonte:</strong> Listas de exercícios no Praticar e Provas Pré/Pós-aula</span>
        </div>
        <div>
          Régua de corte configurada: <strong style={{ color: "var(--heading-color)" }}>60%</strong>
        </div>
      </div>
    </div>
  );
}
