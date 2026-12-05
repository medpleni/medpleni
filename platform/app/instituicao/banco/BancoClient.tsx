"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader, EmptyState, IndicatorFootnote } from "@/components/b2b";
import type {
  B2BQuestionSummary,
  B2BQuestionFull,
  BankOverviewStats,
  QuestionDifficulty,
} from "@/lib/b2b/bank-types";
import type { B2BUserContext } from "@/lib/b2b/types";
import type { TaxArea, TaxCenario, TaxTema, TaxCompetencia } from "@/lib/b2b/taxonomy-types";
import {
  searchBankQuestionsAction,
  getQuestionFullDetails,
  createDocentQuestionAction,
  reviewQuestionAction,
  disputeQuestionAction,
} from "@/lib/b2b/bank-actions";

interface Props {
  context: B2BUserContext;
  overview: BankOverviewStats;
  initialQuestions: B2BQuestionSummary[];
  initialTotalCount: number;
  taxonomy: {
    areas: TaxArea[];
    cenarios: TaxCenario[];
    temas: TaxTema[];
    competencias: TaxCompetencia[];
  };
}

type TabKey = "visao_geral" | "explorar" | "revisao" | "nova_questao";

export default function BancoClient({
  context,
  overview: initialOverview,
  initialQuestions,
  initialTotalCount,
  taxonomy,
}: Props) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>("visao_geral");
  const [isPending, startTransition] = useTransition();

  // Estados de Busca e Filtros
  const [search, setSearch] = useState("");
  const [filterAreaId, setFilterAreaId] = useState("");
  const [filterCenarioId, setFilterCenarioId] = useState("");
  const [filterDifficulty, setFilterDifficulty] = useState("");
  const [filterYear, setFilterYear] = useState("");
  const [filterOrigin, setFilterOrigin] = useState("");
  const [filterHasImage, setFilterHasImage] = useState<string>("todos");
  const [filterUsedInExams, setFilterUsedInExams] = useState<string>("todos");
  const [filterStatus, setFilterStatus] = useState<string>("todos");

  const [questions, setQuestions] = useState<B2BQuestionSummary[]>(initialQuestions);
  const [totalCount, setTotalCount] = useState<number>(initialTotalCount);
  const [page, setPage] = useState(1);

  // Estados da Fila de Revisão
  const [onlyMyArea, setOnlyMyArea] = useState(false);
  const [selectedQuestionForReview, setSelectedQuestionForReview] = useState<B2BQuestionSummary | null>(null);
  const [reviewDecision, setReviewDecision] = useState<"approved" | "returned_with_comments">("approved");
  const [reviewComments, setReviewComments] = useState("");
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewStatusMsg, setReviewStatusMsg] = useState<string | null>(null);

  // Estados de Ficha da Questão
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [selectedQuestionDetails, setSelectedQuestionDetails] = useState<B2BQuestionFull | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  // Estados de Contestação (QB-15)
  const [disputeModalOpen, setDisputeModalOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeFeedback, setDisputeFeedback] = useState<string | null>(null);

  // Estados de Nova Questão
  const [newStatement, setNewStatement] = useState("");
  const [newClinicalContext, setNewClinicalContext] = useState("");
  const [newAreaId, setNewAreaId] = useState(taxonomy.areas[0]?.id || "");
  const [newCenarioId, setNewCenarioId] = useState("");
  const [newTemaId, setNewTemaId] = useState("");
  const [newCompId, setNewCompId] = useState("");
  const [newDifficulty, setNewDifficulty] = useState<QuestionDifficulty>("media");
  const [newExplanation, setNewExplanation] = useState("");
  const [newProvenance, setNewProvenance] = useState("");
  const [newAlternatives, setNewAlternatives] = useState<
    { letter: "A" | "B" | "C" | "D" | "E"; text: string; is_correct: boolean }[]
  >([
    { letter: "A", text: "", is_correct: true },
    { letter: "B", text: "", is_correct: false },
    { letter: "C", text: "", is_correct: false },
    { letter: "D", text: "", is_correct: false },
    { letter: "E", text: "", is_correct: false },
  ]);
  const [newQuestionFeedback, setNewQuestionFeedback] = useState<string | null>(null);

  // ───────────────────────────────────────────────────────────────────────────
  // AÇÃO DE BUSCA E FILTROS
  // ───────────────────────────────────────────────────────────────────────────
  const handleApplyFilters = (overridePage?: number) => {
    const targetPage = overridePage ?? page;
    startTransition(async () => {
      const res = await searchBankQuestionsAction(
        {
          search: search || undefined,
          areaId: filterAreaId || undefined,
          cenarioId: filterCenarioId || undefined,
          difficulty: filterDifficulty || undefined,
          year: filterYear ? Number(filterYear) : undefined,
          origin: filterOrigin || undefined,
          hasImage: filterHasImage === "sim" ? true : filterHasImage === "nao" ? false : undefined,
          usedInExams:
            filterUsedInExams === "sim" ? true : filterUsedInExams === "nao" ? false : undefined,
          status: filterStatus !== "todos" ? filterStatus : undefined,
          page: targetPage,
          pageSize: 15,
        },
        context.institution.id
      );

      setQuestions(res.questions);
      setTotalCount(res.totalCount);
      if (overridePage) setPage(overridePage);
    });
  };

  // ───────────────────────────────────────────────────────────────────────────
  // CARREGA FICHA COMPLETA DA QUESTÃO
  // ───────────────────────────────────────────────────────────────────────────
  const handleOpenDetails = async (questionId: string) => {
    setIsLoadingDetails(true);
    setDetailsModalOpen(true);
    setSelectedQuestionDetails(null);

    const full = await getQuestionFullDetails(questionId);
    setSelectedQuestionDetails(full);
    setIsLoadingDetails(false);
  };

  // ───────────────────────────────────────────────────────────────────────────
  // EXECUTA REVISÃO EM 1 ETAPA
  // ───────────────────────────────────────────────────────────────────────────
  const handleExecuteReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuestionForReview) return;
    setReviewStatusMsg("Gravando parecer...");

    startTransition(async () => {
      try {
        await reviewQuestionAction(selectedQuestionForReview.id, {
          decision: reviewDecision,
          comments: reviewComments,
        });

        setReviewStatusMsg(
          reviewDecision === "approved"
            ? "Questão aprovada e publicada no acervo institucional!"
            : "Questão devolvida ao docente com apontamentos."
        );

        setTimeout(() => {
          setReviewModalOpen(false);
          setReviewStatusMsg(null);
          setSelectedQuestionForReview(null);
          setReviewComments("");
          handleApplyFilters(1);
          router.refresh();
        }, 1200);
      } catch (err: unknown) {
        setReviewStatusMsg(`Erro: ${(err as Error).message}`);
      }
    });
  };

  // ───────────────────────────────────────────────────────────────────────────
  // ENVIO DE CONTESTAÇÃO (QB-15)
  // ───────────────────────────────────────────────────────────────────────────
  const handleSendDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuestionDetails) return;
    setDisputeFeedback("Registrando contestação...");

    startTransition(async () => {
      try {
        await disputeQuestionAction(selectedQuestionDetails.id, disputeReason);
        setDisputeFeedback("Contestação enviada com sucesso para análise pedagógica.");
        setTimeout(() => {
          setDisputeModalOpen(false);
          setDisputeFeedback(null);
          setDisputeReason("");
        }, 1200);
      } catch (err: unknown) {
        setDisputeFeedback(`Erro: ${(err as Error).message}`);
      }
    });
  };

  // ───────────────────────────────────────────────────────────────────────────
  // CADASTRO DE NOVA QUESTÃO
  // ───────────────────────────────────────────────────────────────────────────
  const handleCreateQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewQuestionFeedback("Salvando questão e submetendo para revisão...");

    startTransition(async () => {
      try {
        await createDocentQuestionAction({
          statement: newStatement,
          clinicalContext: newClinicalContext || undefined,
          areaId: newAreaId,
          cenarioId: newCenarioId || undefined,
          temaId: newTemaId || undefined,
          competenciaId: newCompId || undefined,
          difficulty: newDifficulty,
          alternatives: newAlternatives,
          explanation: newExplanation,
          provenanceSource: newProvenance || undefined,
        });

        setNewQuestionFeedback("Questão criada com sucesso e encaminhada para a Fila de Revisão!");
        setNewStatement("");
        setNewClinicalContext("");
        setNewExplanation("");
        setNewProvenance("");
        setNewAlternatives([
          { letter: "A", text: "", is_correct: true },
          { letter: "B", text: "", is_correct: false },
          { letter: "C", text: "", is_correct: false },
          { letter: "D", text: "", is_correct: false },
          { letter: "E", text: "", is_correct: false },
        ]);

        setTimeout(() => {
          setNewQuestionFeedback(null);
          setActiveTab("revisao");
          handleApplyFilters(1);
          router.refresh();
        }, 1500);
      } catch (err: unknown) {
        setNewQuestionFeedback(`Erro: ${(err as Error).message}`);
      }
    });
  };

  // Fila de revisão (questões com status in_review)
  const reviewQuestions = questions.filter((q) => q.b2b_status === "in_review");

  return (
    <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "8px 0 40px" }} className="space-y-6">
      {/* Bloco 1: Cabeçalho do Banco */}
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
            Banco de Questões
          </h1>
          <p style={{ margin: 0, fontSize: "13px", color: "var(--chumbo)" }}>
            Acervo oficial MedPleni e questões privativas de {context.institution.name}.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Link
            href="/instituicao/banco/importar"
            style={{
              padding: "8px 14px",
              fontSize: "12px",
              fontWeight: 600,
              borderRadius: "8px",
              border: "1px solid var(--card-border)",
              background: "var(--card-bg)",
              color: "var(--heading-color)",
              textDecoration: "none",
              boxShadow: "var(--card-shadow)",
            }}
          >
            Importar Arquivo
          </Link>
          <button
            onClick={() => setActiveTab("nova_questao")}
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
            + Nova Questão
          </button>
        </div>
      </div>

      {/* Bloco 2: Navegação por Abas Limpa e Moderna */}
      <div style={{ display: "flex", gap: "24px", borderBottom: "1px solid var(--card-border)", marginBottom: "20px", overflowX: "auto" }}>
        {[
          { key: "visao_geral", label: "Visão Geral & Cobertura" },
          { key: "explorar", label: `Explorar Acervo (${totalCount})` },
          {
            key: "revisao",
            label: `Fila de Revisão (${initialOverview.total_in_review})`,
          },
          { key: "nova_questao", label: "+ Elaborar Questão" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setActiveTab(tab.key as TabKey);
              if (tab.key === "explorar") handleApplyFilters(1);
            }}
            style={{
              padding: "10px 4px",
              fontSize: "13px",
              fontWeight: activeTab === tab.key ? 700 : 500,
              color: activeTab === tab.key ? "var(--pulso)" : "var(--chumbo)",
              borderBottom: activeTab === tab.key ? "2px solid var(--pulso)" : "2px solid transparent",
              background: "transparent",
              borderTop: "none",
              borderLeft: "none",
              borderRight: "none",
              cursor: "pointer",
              whiteSpace: "nowrap",
              transition: "all 0.15s ease",
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* ABA 1: VISÃO GERAL & MATRIZ ÁREA × CENÁRIO */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === "visao_geral" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Sub-bloco A: KPIs Gerais */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
            <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px 20px", boxShadow: "var(--card-shadow)" }}>
              <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Publicadas Disponíveis</div>
              <div style={{ fontSize: "24px", fontWeight: 800, color: "#16A34A", marginTop: "4px" }}>
                {initialOverview.total_published}
              </div>
            </div>
            <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px 20px", boxShadow: "var(--card-shadow)" }}>
              <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Em Fila de Revisão</div>
              <div style={{ fontSize: "24px", fontWeight: 800, color: "#D97706", marginTop: "4px" }}>
                {initialOverview.total_in_review}
              </div>
            </div>
            <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px 20px", boxShadow: "var(--card-shadow)" }}>
              <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Banco Privado Institucional</div>
              <div style={{ fontSize: "24px", fontWeight: 800, color: "var(--pulso)", marginTop: "4px" }}>
                {initialOverview.total_private}
              </div>
            </div>
            <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px 20px", boxShadow: "var(--card-shadow)" }}>
              <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Plano Contratado</div>
              <div style={{ fontSize: "18px", fontWeight: 800, color: "var(--heading-color)", textTransform: "uppercase", marginTop: "6px" }}>
                {initialOverview.plan === "plus"
                  ? "Plus (Apexus)"
                  : initialOverview.plan === "acervo"
                  ? "Com Acervo"
                  : "Plataforma Vazia"}
              </div>
            </div>
          </div>

          {/* Sub-bloco B: Distribuição por Grande Área */}
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "20px 24px",
              boxShadow: "var(--card-shadow)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <div>
              <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
                Distribuição por Grande Área (7 Áreas INEP)
              </h3>
              <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                Volume de itens catalogados por eixo curricular
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" style={{ gap: "12px" }}>
              {taxonomy.areas.map((area) => {
                const stat = initialOverview.area_stats.find((s) => s.area_id === area.id);
                const count = stat ? stat.published_count : 0;
                const inRev = stat ? stat.in_review_count : 0;

                return (
                  <div
                    key={area.id}
                    style={{
                      padding: "14px 16px",
                      borderRadius: "12px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          padding: "3px 8px",
                          borderRadius: "6px",
                          backgroundColor: `${area.color_hex || "#00C2A8"}18`,
                          color: area.color_hex || "#00C2A8",
                        }}
                      >
                        {area.code}
                      </span>
                      {inRev > 0 && (
                        <span style={{ fontSize: "10px", color: "#D97706", fontWeight: 600 }}>{inRev} em revisão</span>
                      )}
                    </div>
                    <div style={{ fontWeight: 600, fontSize: "12px", color: "var(--chumbo)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {area.name}
                    </div>
                    <div style={{ fontSize: "18px", fontWeight: 800, color: "var(--heading-color)" }}>
                      {count} questões
                    </div>
                  </div>
                );
              })}
            </div>
            <IndicatorFootnote base="Acervo institucional e MedPleni" periodo="Vigência atual" fonte="Tabela public.questions e tax_areas" />
          </div>

          {/* Sub-bloco C: Mapa Área × Cenário (QB-03: sem meta por célula, só quantidade) */}
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "20px 24px",
              boxShadow: "var(--card-shadow)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <div>
              <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
                Mapa de Cobertura: Área × Cenário
              </h3>
              <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                Cruzamento dimensional de densidade de itens (sem metas artificiais, exibindo apenas o quantitativo real)
              </p>
            </div>

            {taxonomy.cenarios.length === 0 ? (
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  border: "1px solid var(--card-border)",
                  fontSize: "12px",
                  color: "var(--chumbo)",
                  lineHeight: 1.5,
                }}
              >
                ℹ️ Cenários ainda não cadastrados. Assim que a lista oficial for importada, a matriz bidimensional será calculada automaticamente.
              </div>
            ) : (
              <div style={{ overflowX: "auto", border: "1px solid var(--card-border)", borderRadius: "12px" }}>
                <table style={{ width: "100%", fontSize: "12px", textAlign: "center", borderCollapse: "collapse" }}>
                  <thead
                    style={{
                      background: "var(--table-header-bg, var(--input-bg))",
                      color: "var(--chumbo)",
                      textTransform: "uppercase",
                      fontSize: "10px",
                      letterSpacing: "0.05em",
                      borderBottom: "1px solid var(--card-border)",
                    }}
                  >
                    <tr>
                      <th style={{ padding: "11px 14px", textAlign: "left", fontWeight: 700 }}>Grande Área</th>
                      {taxonomy.cenarios.map((c) => (
                        <th key={c.id} style={{ padding: "11px 10px", fontWeight: 700 }}>
                          {c.code}
                        </th>
                      ))}
                      <th style={{ padding: "11px 14px", fontWeight: 700 }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {taxonomy.areas.map((a, idx) => {
                      let rowTotal = 0;
                      return (
                        <tr key={a.id} style={{ borderTop: idx > 0 ? "1px solid var(--card-border)" : "none" }}>
                          <td style={{ padding: "10px 14px", textAlign: "left", fontWeight: 600, color: "var(--heading-color)" }}>
                            {a.name}
                          </td>
                          {taxonomy.cenarios.map((c) => {
                            const gridItem = initialOverview.grid_stats.find(
                              (g) => g.area_id === a.id && g.cenario_id === c.id
                            );
                            const val = gridItem ? gridItem.count : 0;
                            rowTotal += val;
                            return (
                              <td
                                key={c.id}
                                style={{
                                  padding: "10px 8px",
                                  fontFamily: "monospace",
                                  fontWeight: val > 0 ? 700 : 400,
                                  color: val > 0 ? "var(--heading-color)" : "var(--chumbo)",
                                  background: val > 0 ? "var(--pulso-dim)" : "transparent",
                                }}
                              >
                                {val}
                              </td>
                            );
                          })}
                          <td style={{ padding: "10px 14px", fontFamily: "monospace", fontWeight: 700, color: "var(--pulso)" }}>
                            {rowTotal}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <IndicatorFootnote base="Matriz canônica INEP" periodo="Tempo real" fonte="Função RPC get_bank_overview_stats" />
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* ABA 2: EXPLORAR ACERVO COM FILTROS COMBINADOS (QB-04) */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === "explorar" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Sub-bloco A: Barra de Busca e Filtros */}
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "20px 24px",
              boxShadow: "var(--card-shadow)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
              <input
                type="text"
                placeholder="Buscar por palavras no enunciado ou contexto clínico..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleApplyFilters(1)}
                style={{
                  flex: "1 1 280px",
                  padding: "9px 12px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  fontSize: "12px",
                  color: "var(--heading-color)",
                }}
              />
              <button
                onClick={() => handleApplyFilters(1)}
                style={{
                  padding: "9px 18px",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  borderRadius: "10px",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                Filtrar Questões
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8" style={{ gap: "10px", fontSize: "12px" }}>
              {/* Área */}
              <div>
                <label style={{ fontSize: "10px", fontWeight: 600, color: "var(--chumbo)", display: "block", marginBottom: "4px" }}>Área</label>
                <select
                  value={filterAreaId}
                  onChange={(e) => setFilterAreaId(e.target.value)}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--input-bg)", color: "var(--heading-color)", fontSize: "12px" }}
                >
                  <option value="">Todas as Áreas</option>
                  {taxonomy.areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Cenário */}
              <div>
                <label style={{ fontSize: "10px", fontWeight: 600, color: "var(--chumbo)", display: "block", marginBottom: "4px" }}>Cenário</label>
                <select
                  value={filterCenarioId}
                  onChange={(e) => setFilterCenarioId(e.target.value)}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--input-bg)", color: "var(--heading-color)", fontSize: "12px" }}
                >
                  <option value="">Todos</option>
                  {taxonomy.cenarios.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Dificuldade */}
              <div>
                <label style={{ fontSize: "10px", fontWeight: 600, color: "var(--chumbo)", display: "block", marginBottom: "4px" }}>Dificuldade</label>
                <select
                  value={filterDifficulty}
                  onChange={(e) => setFilterDifficulty(e.target.value)}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--input-bg)", color: "var(--heading-color)", fontSize: "12px" }}
                >
                  <option value="">Todas</option>
                  <option value="facil">Fácil</option>
                  <option value="media">Média</option>
                  <option value="dificil">Difícil</option>
                </select>
              </div>

              {/* Status */}
              <div>
                <label style={{ fontSize: "10px", fontWeight: 600, color: "var(--chumbo)", display: "block", marginBottom: "4px" }}>Status</label>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--input-bg)", color: "var(--heading-color)", fontSize: "12px" }}
                >
                  <option value="todos">Todos</option>
                  <option value="published">Publicadas</option>
                  <option value="in_review">Em Revisão</option>
                  <option value="draft">Rascunhos</option>
                </select>
              </div>

              {/* Ano */}
              <div>
                <label style={{ fontSize: "10px", fontWeight: 600, color: "var(--chumbo)", display: "block", marginBottom: "4px" }}>Ano</label>
                <input
                  type="number"
                  placeholder="Ex: 2024"
                  value={filterYear}
                  onChange={(e) => setFilterYear(e.target.value)}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--input-bg)", color: "var(--heading-color)", fontSize: "12px" }}
                />
              </div>

              {/* Origem */}
              <div>
                <label style={{ fontSize: "10px", fontWeight: 600, color: "var(--chumbo)", display: "block", marginBottom: "4px" }}>Banca / Origem</label>
                <input
                  type="text"
                  placeholder="Ex: USP, ENARE"
                  value={filterOrigin}
                  onChange={(e) => setFilterOrigin(e.target.value)}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--input-bg)", color: "var(--heading-color)", fontSize: "12px" }}
                />
              </div>

              {/* Com Imagem */}
              <div>
                <label style={{ fontSize: "10px", fontWeight: 600, color: "var(--chumbo)", display: "block", marginBottom: "4px" }}>Imagem</label>
                <select
                  value={filterHasImage}
                  onChange={(e) => setFilterHasImage(e.target.value)}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--input-bg)", color: "var(--heading-color)", fontSize: "12px" }}
                >
                  <option value="todos">Todos</option>
                  <option value="sim">Com Imagem</option>
                  <option value="nao">Sem Imagem</option>
                </select>
              </div>

              {/* Já Usada em Provas */}
              <div>
                <label style={{ fontSize: "10px", fontWeight: 600, color: "var(--chumbo)", display: "block", marginBottom: "4px" }}>Uso em Provas</label>
                <select
                  value={filterUsedInExams}
                  onChange={(e) => setFilterUsedInExams(e.target.value)}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--input-bg)", color: "var(--heading-color)", fontSize: "12px" }}
                >
                  <option value="todos">Todos</option>
                  <option value="sim">Já Utilizada</option>
                  <option value="nao">Inédita em Provas</option>
                </select>
              </div>
            </div>
          </div>

          {/* Sub-bloco B: Lista de Questões Encontradas */}
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "20px 24px",
              boxShadow: "var(--card-shadow)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "12px", color: "var(--chumbo)" }}>
              <span><strong style={{ color: "var(--heading-color)" }}>{totalCount}</strong> questões encontradas</span>
              <span>Página {page} de {Math.max(1, Math.ceil(totalCount / 15))}</span>
            </div>

            {questions.length === 0 ? (
              <EmptyState
                title="Nenhuma questão encontrada"
                description="Tente ajustar os filtros ou os termos de pesquisa."
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {questions.map((q) => (
                  <div
                    key={q.id}
                    onClick={() => handleOpenDetails(q.id)}
                    style={{
                      padding: "14px 16px",
                      cursor: "pointer",
                      borderRadius: "12px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
                      {q.classification?.area_code && (
                        <span
                          style={{
                            fontSize: "10px",
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: "6px",
                            backgroundColor: `${q.classification.area_color || "#00C2A8"}20`,
                            color: q.classification.area_color || "#00C2A8",
                          }}
                        >
                          {q.classification.area_name}
                        </span>
                      )}
                      <span
                        style={{
                          fontSize: "10px",
                          fontFamily: "monospace",
                          padding: "2px 8px",
                          borderRadius: "6px",
                          background: "var(--card-bg)",
                          border: "1px solid var(--card-border)",
                          color: "var(--chumbo)",
                        }}
                      >
                        {q.origin_label}
                      </span>
                      <span
                        style={{
                          fontSize: "10px",
                          padding: "2px 8px",
                          borderRadius: "6px",
                          textTransform: "capitalize",
                          background: "var(--card-bg)",
                          border: "1px solid var(--card-border)",
                          color: "var(--heading-color)",
                        }}
                      >
                        Dificuldade: {q.classification?.difficulty || "Média"}
                      </span>
                      {q.has_image && (
                        <span style={{ fontSize: "10px", padding: "2px 8px", borderRadius: "6px", background: "rgba(59, 130, 246, 0.12)", color: "#2563EB", fontWeight: 600 }}>
                          Com Imagem
                        </span>
                      )}
                      {q.b2b_visibility === "institution_private" && (
                        <span style={{ fontSize: "10px", padding: "2px 8px", borderRadius: "6px", background: "rgba(147, 51, 234, 0.12)", color: "#7E22CE", fontWeight: 600 }}>
                          Privada da Instituição
                        </span>
                      )}
                      {q.times_used_in_exams > 0 && (
                        <span style={{ fontSize: "10px", color: "var(--chumbo)" }}>
                          Utilizada em {q.times_used_in_exams} prova(s)
                        </span>
                      )}
                    </div>

                    <div className="line-clamp-2" style={{ fontSize: "12px", color: "var(--heading-color)", fontWeight: 500, lineHeight: 1.5 }}>
                      {q.statement}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Paginação */}
            {totalCount > 15 && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: "14px", borderTop: "1px solid var(--card-border)", fontSize: "12px", color: "var(--chumbo)" }}>
                <button
                  disabled={page <= 1}
                  onClick={() => handleApplyFilters(page - 1)}
                  style={{
                    padding: "7px 14px",
                    border: "1px solid var(--card-border)",
                    borderRadius: "8px",
                    background: "var(--input-bg)",
                    color: "var(--heading-color)",
                    cursor: page <= 1 ? "not-allowed" : "pointer",
                    opacity: page <= 1 ? 0.5 : 1,
                  }}
                >
                  ← Página Anterior
                </button>
                <span>Página {page}</span>
                <button
                  disabled={page >= Math.ceil(totalCount / 15)}
                  onClick={() => handleApplyFilters(page + 1)}
                  style={{
                    padding: "7px 14px",
                    border: "1px solid var(--card-border)",
                    borderRadius: "8px",
                    background: "var(--input-bg)",
                    color: "var(--heading-color)",
                    cursor: page >= Math.ceil(totalCount / 15) ? "not-allowed" : "pointer",
                    opacity: page >= Math.ceil(totalCount / 15) ? 0.5 : 1,
                  }}
                >
                  Próxima Página →
                </button>
              </div>
            )}
            <IndicatorFootnote base="Itens filtrados" periodo="Tempo real" fonte="Índices de alta performance em public.questions" />
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* ABA 3: FILA DE REVISÃO ÚNICA (QB-07 / QB-12) */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === "revisao" && (
        <div
          style={{
            background: "var(--card-bg)",
            border: "1px solid var(--card-border)",
            borderRadius: "16px",
            padding: "20px 24px",
            boxShadow: "var(--card-shadow)",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
            <div>
              <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
                Fila de Revisão Pedagógica em 1 Etapa
              </h3>
              <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                Itens submetidos pelo corpo docente aguardando aprovação ou devolução com parecer
              </p>
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "12px", fontWeight: 600, color: "var(--heading-color)" }}>
              <input
                type="checkbox"
                checked={onlyMyArea}
                onChange={(e) => setOnlyMyArea(e.target.checked)}
              />
              <span>Só minha área</span>
            </label>
          </div>

          {reviewQuestions.length === 0 ? (
            <EmptyState
              title="Fila de revisão zerada"
              description="Nenhuma questão pendente de revisão pedagógica no momento."
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {reviewQuestions.map((q) => (
                <div
                  key={q.id}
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
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--pulso)" }}>
                        {q.classification?.area_name || "Geral"}
                      </span>
                      <span style={{ fontSize: "10px", padding: "2px 8px", borderRadius: "6px", background: "rgba(245, 158, 11, 0.14)", color: "#B45309", fontWeight: 700 }}>
                        Aguardando Parecer
                      </span>
                      <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>{q.origin_label}</span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <button
                        onClick={() => handleOpenDetails(q.id)}
                        style={{
                          fontSize: "12px",
                          padding: "7px 12px",
                          border: "1px solid var(--card-border)",
                          borderRadius: "8px",
                          background: "var(--card-bg)",
                          color: "var(--heading-color)",
                          fontWeight: 500,
                          cursor: "pointer",
                        }}
                      >
                        Ver Ficha Completa
                      </button>
                      <button
                        onClick={() => {
                          setSelectedQuestionForReview(q);
                          setReviewDecision("approved");
                          setReviewComments("Questão aprovada para uso em provas e simulados.");
                          setReviewStatusMsg(null);
                          setReviewModalOpen(true);
                        }}
                        style={{
                          fontSize: "12px",
                          padding: "7px 14px",
                          background: "var(--pulso)",
                          color: "#FFFFFF",
                          borderRadius: "8px",
                          border: "none",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Avaliar / Revisar →
                      </button>
                    </div>
                  </div>

                  <p className="line-clamp-2" style={{ fontSize: "12px", color: "var(--heading-color)", margin: 0, lineHeight: 1.5 }}>
                    {q.statement}
                  </p>
                </div>
              ))}
            </div>
          )}
          <IndicatorFootnote base="Fila editorial" periodo="Tempo real" fonte="Tabela public.question_reviews" />
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* ABA 4: NOVA QUESTÃO POR DOCENTE (QB-06) */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === "nova_questao" && (
        <form onSubmit={handleCreateQuestionSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "22px 24px",
              boxShadow: "var(--card-shadow)",
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            <div>
              <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
                Elaboração de Nova Questão (Docente)
              </h3>
              <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                Classificação nos 4 eixos taxonômicos, alternativas e justificativa pedagógica obrigatória
              </p>
            </div>

            {/* Enunciado e Contexto */}
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Enunciado Principal *
                </label>
                <textarea
                  required
                  rows={3}
                  value={newStatement}
                  onChange={(e) => setNewStatement(e.target.value)}
                  placeholder="Descreva a situação-problema e a pergunta clínica objetiva..."
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    border: "1px solid var(--card-border)",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    fontSize: "12px",
                    color: "var(--heading-color)",
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Contexto Clínico / Caso (Opcional)
                </label>
                <textarea
                  rows={2}
                  value={newClinicalContext}
                  onChange={(e) => setNewClinicalContext(e.target.value)}
                  placeholder="Ex: Paciente de 45 anos, hipertenso prévio, dá entrada com dor precordial..."
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    border: "1px solid var(--card-border)",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    fontSize: "12px",
                    color: "var(--heading-color)",
                  }}
                />
              </div>
            </div>

            {/* 4 Eixos da Taxonomia */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" style={{ gap: "12px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  1. Grande Área *
                </label>
                <select
                  required
                  value={newAreaId}
                  onChange={(e) => setNewAreaId(e.target.value)}
                  style={{ width: "100%", padding: "9px 10px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                >
                  {taxonomy.areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  2. Cenário de Prática
                </label>
                <select
                  value={newCenarioId}
                  onChange={(e) => setNewCenarioId(e.target.value)}
                  style={{ width: "100%", padding: "9px 10px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                >
                  <option value="">Selecione o cenário...</option>
                  {taxonomy.cenarios.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  3. Tema
                </label>
                <select
                  value={newTemaId}
                  onChange={(e) => setNewTemaId(e.target.value)}
                  style={{ width: "100%", padding: "9px 10px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                >
                  <option value="">Selecione o tema...</option>
                  {taxonomy.temas
                    .filter((t) => t.area_id === newAreaId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  4. Competência
                </label>
                <select
                  value={newCompId}
                  onChange={(e) => setNewCompId(e.target.value)}
                  style={{ width: "100%", padding: "9px 10px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                >
                  <option value="">Selecione a competência...</option>
                  {taxonomy.competencias.map((comp) => (
                    <option key={comp.id} value={comp.id}>
                      {comp.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Dificuldade */}
            <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "12px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Dificuldade Estimada
                </label>
                <select
                  value={newDifficulty}
                  onChange={(e) => setNewDifficulty(e.target.value as QuestionDifficulty)}
                  style={{ width: "100%", padding: "9px 10px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                >
                  <option value="facil">Fácil</option>
                  <option value="media">Média</option>
                  <option value="dificil">Difícil</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Fonte / Referência
                </label>
                <input
                  type="text"
                  placeholder="Ex: Diretriz SBC 2024 / Harrison 21ª Ed."
                  value={newProvenance}
                  onChange={(e) => setNewProvenance(e.target.value)}
                  style={{ width: "100%", padding: "9px 12px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                />
              </div>
            </div>

            {/* Alternativas A a E */}
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)" }}>
                Alternativas (Selecione a correta como Gabarito) *
              </label>
              {newAlternatives.map((alt, idx) => (
                <div key={alt.letter} style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <button
                    type="button"
                    onClick={() => {
                      setNewAlternatives((prev) =>
                        prev.map((a, i) => ({ ...a, is_correct: i === idx }))
                      );
                    }}
                    style={{
                      width: "30px",
                      height: "30px",
                      borderRadius: "9999px",
                      fontSize: "12px",
                      fontWeight: 700,
                      border: alt.is_correct ? "1px solid #059669" : "1px solid var(--card-border)",
                      background: alt.is_correct ? "#10B981" : "var(--input-bg)",
                      color: alt.is_correct ? "#FFFFFF" : "var(--chumbo)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      cursor: "pointer",
                    }}
                  >
                    {alt.letter}
                  </button>
                  <input
                    type="text"
                    required
                    value={alt.text}
                    onChange={(e) => {
                      const text = e.target.value;
                      setNewAlternatives((prev) =>
                        prev.map((a, i) => (i === idx ? { ...a, text } : a))
                      );
                    }}
                    placeholder={`Texto da alternativa ${alt.letter}...`}
                    style={{ width: "100%", padding: "9px 12px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                  />
                </div>
              ))}
            </div>

            {/* Devolutiva Pedagógica (Obrigatória) */}
            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Comentário Explicativo / Devolutiva Pedagógica (Obrigatório - QB-06) *
              </label>
              <textarea
                required
                rows={3}
                value={newExplanation}
                onChange={(e) => setNewExplanation(e.target.value)}
                placeholder="Explique detalhadamente por que o gabarito é o correto e por que cada distrator está incorreto..."
                style={{ width: "100%", padding: "10px 12px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
              />
            </div>

            {newQuestionFeedback && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: 500,
                  background: newQuestionFeedback.startsWith("Erro") ? "rgba(244, 63, 94, 0.1)" : "rgba(16, 185, 129, 0.1)",
                  color: newQuestionFeedback.startsWith("Erro") ? "#BE123C" : "#059669",
                  border: newQuestionFeedback.startsWith("Erro") ? "1px solid rgba(244, 63, 94, 0.3)" : "1px solid rgba(16, 185, 129, 0.3)",
                }}
              >
                {newQuestionFeedback}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: "6px" }}>
              <button
                type="submit"
                disabled={isPending}
                style={{
                  padding: "9px 20px",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  borderRadius: "10px",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: isPending ? "not-allowed" : "pointer",
                  opacity: isPending ? 0.6 : 1,
                }}
              >
                {isPending ? "Processando..." : "Submeter para Revisão"}
              </button>
            </div>
            <IndicatorFootnote base="Banco privado" periodo="Tempo real" fonte="Submissão docente em public.questions" />
          </div>
        </form>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: FICHA DA QUESTÃO COMPLETA (QB-05) */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {detailsModalOpen && (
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
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              maxWidth: "700px",
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "24px",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            {isLoadingDetails || !selectedQuestionDetails ? (
              <div style={{ padding: "48px 16px", textAlign: "center", fontSize: "12px", color: "var(--chumbo)" }}>
                Carregando ficha técnica da questão...
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderBottom: "1px solid var(--card-border)",
                    paddingBottom: "14px",
                    gap: "12px",
                  }}
                >
                  <div>
                    <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
                      Ficha Técnica da Questão
                    </h3>
                    <div style={{ fontSize: "12px", color: "var(--chumbo)", display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
                      <span>Rótulo: <strong style={{ color: "var(--heading-color)" }}>{selectedQuestionDetails.origin_label}</strong></span>
                      <span>• Versão v{selectedQuestionDetails.version}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => setDetailsModalOpen(false)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "8px",
                      border: "1px solid var(--card-border)",
                      background: "var(--input-bg)",
                      color: "var(--chumbo)",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    ✕ Fechar
                  </button>
                </div>

                {/* 4 Eixos e Tags */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", fontSize: "11px" }}>
                  {selectedQuestionDetails.classification?.area_name && (
                    <span
                      style={{
                        padding: "3px 8px",
                        borderRadius: "6px",
                        fontWeight: 700,
                        backgroundColor: `${selectedQuestionDetails.classification.area_color || "#00C2A8"}20`,
                        color: selectedQuestionDetails.classification.area_color || "#00C2A8",
                      }}
                    >
                      Área: {selectedQuestionDetails.classification.area_name}
                    </span>
                  )}
                  {selectedQuestionDetails.classification?.cenario_name && (
                    <span style={{ padding: "3px 8px", borderRadius: "6px", background: "var(--input-bg)", border: "1px solid var(--card-border)", color: "var(--heading-color)" }}>
                      Cenário: {selectedQuestionDetails.classification.cenario_name}
                    </span>
                  )}
                  {selectedQuestionDetails.classification?.tema_name && (
                    <span style={{ padding: "3px 8px", borderRadius: "6px", background: "var(--input-bg)", border: "1px solid var(--card-border)", color: "var(--heading-color)" }}>
                      Tema: {selectedQuestionDetails.classification.tema_name}
                    </span>
                  )}
                  <span style={{ padding: "3px 8px", borderRadius: "6px", textTransform: "capitalize", background: "var(--input-bg)", border: "1px solid var(--card-border)", color: "var(--heading-color)" }}>
                    Dificuldade: {selectedQuestionDetails.classification?.difficulty || "Média"}
                  </span>
                </div>

                {/* Enunciado */}
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {selectedQuestionDetails.clinical_context && (
                    <div
                      style={{
                        padding: "12px 14px",
                        borderRadius: "10px",
                        background: "var(--input-bg)",
                        fontSize: "12px",
                        fontStyle: "italic",
                        color: "var(--chumbo)",
                        borderLeft: "3px solid var(--pulso)",
                        lineHeight: 1.55,
                      }}
                    >
                      {selectedQuestionDetails.clinical_context}
                    </div>
                  )}
                  <div style={{ fontSize: "12px", color: "var(--heading-color)", fontWeight: 500, whiteSpace: "pre-line", lineHeight: 1.6 }}>
                    {selectedQuestionDetails.statement}
                  </div>
                </div>

                {/* Alternativas */}
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", paddingTop: "4px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--heading-color)" }}>Alternativas:</div>
                  {selectedQuestionDetails.options.map((opt) => (
                    <div
                      key={opt.letter}
                      style={{
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: opt.is_correct ? "1px solid rgba(16, 185, 129, 0.45)" : "1px solid var(--card-border)",
                        background: opt.is_correct ? "rgba(16, 185, 129, 0.08)" : "var(--input-bg)",
                        color: opt.is_correct ? "#059669" : "var(--heading-color)",
                        fontWeight: opt.is_correct ? 600 : 400,
                        fontSize: "12px",
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "10px",
                      }}
                    >
                      <span style={{ fontWeight: 700, flexShrink: 0 }}>{opt.letter})</span>
                      <span>{opt.text}</span>
                      {opt.is_correct && <span style={{ marginLeft: "auto", fontWeight: 700, fontSize: "10px", flexShrink: 0 }}>GABARITO</span>}
                    </div>
                  ))}
                </div>

                {/* Comentário / Devolutiva */}
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    border: "1px solid var(--card-border)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--heading-color)" }}>Devolutiva Pedagógica:</div>
                  <p style={{ fontSize: "12px", color: "var(--chumbo)", whiteSpace: "pre-line", lineHeight: 1.55, margin: 0 }}>
                    {selectedQuestionDetails.explanation}
                  </p>
                </div>

                {/* Métricas Psicométricas Históricas */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                    gap: "10px",
                    padding: "12px",
                    borderRadius: "10px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    fontSize: "12px",
                    textAlign: "center",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "10px", color: "var(--chumbo)" }}>Índice Facilidade (p)</div>
                    <div style={{ fontWeight: 700, color: "var(--heading-color)", marginTop: "3px" }}>
                      {selectedQuestionDetails.historical_facility_p !== null
                        ? selectedQuestionDetails.historical_facility_p
                        : "Sem dados"}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "10px", color: "var(--chumbo)" }}>Ponto-Bisserial (r)</div>
                    <div style={{ fontWeight: 700, color: "var(--heading-color)", marginTop: "3px" }}>
                      {selectedQuestionDetails.historical_point_biserial_r !== null
                        ? selectedQuestionDetails.historical_point_biserial_r
                        : "Sem dados"}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "10px", color: "var(--chumbo)" }}>Uso em Provas</div>
                    <div style={{ fontWeight: 700, color: "var(--heading-color)", marginTop: "3px" }}>
                      {selectedQuestionDetails.times_used_in_exams} vez(es)
                    </div>
                  </div>
                </div>

                {/* Histórico de Desempenho por Aplicação (PR-09 / QB-12) */}
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "10px",
                    border: "1px solid var(--card-border)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
                  <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--heading-color)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span>Histórico de Desempenho por Aplicação</span>
                    <span style={{ fontSize: "11px", fontWeight: 400, color: "var(--chumbo)" }}>
                      {selectedQuestionDetails.application_performances?.length || 0} registro(s)
                    </span>
                  </div>

                  {selectedQuestionDetails.application_performances &&
                  selectedQuestionDetails.application_performances.length > 0 ? (
                    <div style={{ overflowX: "auto", maxHeight: "170px", overflowY: "auto" }}>
                      <table style={{ width: "100%", fontSize: "11px", textAlign: "left", borderCollapse: "collapse" }}>
                        <thead>
                          <tr style={{ borderBottom: "1px solid var(--card-border)", color: "var(--chumbo)", fontWeight: 600 }}>
                            <th style={{ paddingBottom: "6px" }}>Avaliação</th>
                            <th style={{ paddingBottom: "6px", textAlign: "center" }}>Amostra (n)</th>
                            <th style={{ paddingBottom: "6px", textAlign: "center" }}>Facilidade (p)</th>
                            <th style={{ paddingBottom: "6px", textAlign: "center" }}>Discriminação (D)</th>
                            <th style={{ paddingBottom: "6px", textAlign: "center" }}>Ponto-Bisserial (r)</th>
                            <th style={{ paddingBottom: "6px", textAlign: "right" }}>Sinais</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedQuestionDetails.application_performances.map((perf, idx) => (
                            <tr key={perf.id} style={{ borderTop: idx > 0 ? "1px solid var(--card-border)" : "none" }}>
                              <td className="truncate max-w-[140px]" style={{ padding: "8px 0", fontWeight: 600, color: "var(--heading-color)" }} title={perf.exam_title}>
                                {perf.exam_title}
                              </td>
                              <td style={{ padding: "8px 0", textAlign: "center", color: "var(--chumbo)" }}>
                                {perf.sample_size}
                              </td>
                              <td style={{ padding: "8px 0", textAlign: "center", fontWeight: 600, color: "var(--heading-color)" }}>
                                {perf.facility_p !== null ? (perf.facility_p * 100).toFixed(1) + "%" : "—"}
                              </td>
                              <td style={{ padding: "8px 0", textAlign: "center", color: "var(--heading-color)" }}>
                                {perf.discrimination_d !== null ? perf.discrimination_d.toFixed(2) : "—"}
                              </td>
                              <td style={{ padding: "8px 0", textAlign: "center", color: "var(--heading-color)" }}>
                                {perf.point_biserial_r !== null ? perf.point_biserial_r.toFixed(2) : "—"}
                              </td>
                              <td style={{ padding: "8px 0", textAlign: "right" }}>
                                {perf.flags && perf.flags.length > 0 ? (
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", justifyContent: "flex-end" }}>
                                    {perf.flags.map((flag) => (
                                      <span
                                        key={flag}
                                        style={{
                                          display: "inline-block",
                                          padding: "2px 6px",
                                          borderRadius: "4px",
                                          fontSize: "9px",
                                          fontWeight: 600,
                                          background: "rgba(245, 158, 11, 0.14)",
                                          color: "#B45309",
                                        }}
                                      >
                                        {flag.replace(/_/g, " ")}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <span style={{ fontSize: "10px", color: "#059669", fontWeight: 600 }}>Normal</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p style={{ fontSize: "11px", color: "var(--chumbo)", fontStyle: "italic", margin: 0 }}>
                      Esta questão ainda não possui dados históricos de aplicação consolidada.
                    </p>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: "12px", borderTop: "1px solid var(--card-border)" }}>
                  <button
                    onClick={() => {
                      setDisputeReason("");
                      setDisputeFeedback(null);
                      setDisputeModalOpen(true);
                    }}
                    style={{ fontSize: "12px", color: "#E11D48", background: "transparent", border: "none", fontWeight: 600, cursor: "pointer" }}
                  >
                    Contestar / Apontar Inconsistência (QB-15)
                  </button>

                  <button
                    onClick={() => setDetailsModalOpen(false)}
                    style={{
                      padding: "8px 16px",
                      background: "var(--pulso)",
                      color: "#FFFFFF",
                      borderRadius: "10px",
                      border: "none",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Fechar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: PARECER DE REVISÃO EM 1 ETAPA (QB-07) */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {reviewModalOpen && selectedQuestionForReview && (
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
          <form
            onSubmit={handleExecuteReview}
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "24px",
              maxWidth: "460px",
              width: "100%",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
              Parecer de Revisão Pedagógica
            </h3>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Decisão do Revisor
              </label>
              <select
                value={reviewDecision}
                onChange={(e) => setReviewDecision(e.target.value as "approved" | "returned_with_comments")}
                style={{ width: "100%", padding: "9px 12px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
              >
                <option value="approved">Aprovar e Publicar no Acervo</option>
                <option value="returned_with_comments">Devolver ao Docente com Apontamentos</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Comentário / Parecer *
              </label>
              <textarea
                required
                rows={3}
                value={reviewComments}
                onChange={(e) => setReviewComments(e.target.value)}
                placeholder="Insira os apontamentos pedagógicos ou motivos da aprovação/devolução..."
                style={{ width: "100%", padding: "10px 12px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
              />
            </div>

            {reviewStatusMsg && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: 500,
                  background: reviewStatusMsg.startsWith("Erro") ? "rgba(244, 63, 94, 0.1)" : "rgba(16, 185, 129, 0.1)",
                  color: reviewStatusMsg.startsWith("Erro") ? "#BE123C" : "#059669",
                }}
              >
                {reviewStatusMsg}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "8px" }}>
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                style={{
                  padding: "8px 14px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  color: "var(--heading-color)",
                  fontSize: "12px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isPending}
                style={{
                  padding: "8px 16px",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  borderRadius: "10px",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: isPending ? "not-allowed" : "pointer",
                  opacity: isPending ? 0.6 : 1,
                }}
              >
                {isPending ? "Gravando..." : "Confirmar Parecer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: CONTESTAÇÃO DE QUESTÃO (QB-15) */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {disputeModalOpen && selectedQuestionDetails && (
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
          <form
            onSubmit={handleSendDispute}
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "24px",
              maxWidth: "460px",
              width: "100%",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
              Contestar Questão
            </h3>
            <p style={{ fontSize: "12px", color: "var(--chumbo)", margin: 0, lineHeight: 1.5 }}>
              Aponte inconsistência bibliográfica, ambiguidade no enunciado ou erro no gabarito oficial.
            </p>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Justificativa da Contestação *
              </label>
              <textarea
                required
                rows={4}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Ex: Conforme a nova diretriz de 2024, a conduta recomendada passou a ser..."
                style={{ width: "100%", padding: "10px 12px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
              />
            </div>

            {disputeFeedback && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: 500,
                  background: disputeFeedback.startsWith("Erro") ? "rgba(244, 63, 94, 0.1)" : "rgba(16, 185, 129, 0.1)",
                  color: disputeFeedback.startsWith("Erro") ? "#BE123C" : "#059669",
                }}
              >
                {disputeFeedback}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "8px" }}>
              <button
                type="button"
                onClick={() => setDisputeModalOpen(false)}
                style={{
                  padding: "8px 14px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  color: "var(--heading-color)",
                  fontSize: "12px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isPending}
                style={{
                  padding: "8px 16px",
                  background: "#E11D48",
                  color: "#FFFFFF",
                  borderRadius: "10px",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: isPending ? "not-allowed" : "pointer",
                  opacity: isPending ? 0.6 : 1,
                }}
              >
                {isPending ? "Enviando..." : "Enviar Contestação"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
