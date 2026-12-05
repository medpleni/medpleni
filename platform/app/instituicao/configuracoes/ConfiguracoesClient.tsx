"use client";

import React, { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  PageHeader,
  DataTable,
  EmptyState,
  IndicatorFootnote,
} from "@/components/b2b";
import type {
  B2BUserContext,
  Institution,
  Course,
  AcademicTerm,
  ClassGroup,
  B2BRole,
} from "@/lib/b2b/types";
import {
  saveCourse,
  archiveCourse,
  saveAcademicTerm,
  archiveAcademicTerm,
  saveClassGroup,
  archiveClassGroup,
  updateInstitutionParams,
  inviteB2BMember,
  updateMemberRole,
  toggleMemberActive,
  updateMemberScopes,
} from "@/lib/b2b/config-actions";
import {
  parseAndValidateEnrollmentCSV,
  generateErrorReportCSV,
  type ValidEnrollmentRow,
  type EnrollmentRowError,
} from "@/lib/b2b/csv-enrollment";

interface MemberWithProfile {
  id: string;
  user_id: string;
  role: B2BRole;
  is_active: boolean;
  name: string;
  email: string;
  scopedCourseIds: string[];
  scopedClassGroupIds: string[];
}

interface ClassGroupWithDetails extends ClassGroup {
  courseName?: string;
  termLabel?: string;
}

interface Props {
  context: B2BUserContext;
  courses: Course[];
  terms: AcademicTerm[];
  classGroups: ClassGroupWithDetails[];
  members: MemberWithProfile[];
  enrollmentCount: number;
}

type TabKey = "estrutura" | "matriculas" | "usuarios" | "parametros" | "checklist";

export default function ConfiguracoesClient({
  context,
  courses: initialCourses,
  terms: initialTerms,
  classGroups: initialClassGroups,
  members: initialMembers,
  enrollmentCount: initialEnrollmentCount,
}: Props) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>("estrutura");
  const [isPending, startTransition] = useTransition();

  // Permissões
  const canManageRoles = context.isMedPleniAdmin || context.role === "dirigente";
  const canManageStructure = context.isMedPleniAdmin || context.role === "dirigente" || context.role === "coordenador";

  // Estados de Estrutura
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [courseName, setCourseName] = useState("");

  const [termModalOpen, setTermModalOpen] = useState(false);
  const [editingTerm, setEditingTerm] = useState<AcademicTerm | null>(null);
  const [termLabel, setTermLabel] = useState("");
  const [termStartDate, setTermStartDate] = useState("");
  const [termEndDate, setTermEndDate] = useState("");

  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassGroupWithDetails | null>(null);
  const [classCourseId, setClassCourseId] = useState("");
  const [classTermId, setClassTermId] = useState("");
  const [classPeriod, setClassPeriod] = useState(1);
  const [classLabel, setClassLabel] = useState("");

  // Estados de Matrículas (CSV)
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [validRows, setValidRows] = useState<ValidEnrollmentRow[]>([]);
  const [invalidRows, setInvalidRows] = useState<EnrollmentRowError[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  // Estados de Usuários e Convites
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<B2BRole>("docente");
  const [inviteScopes, setInviteScopes] = useState<string[]>([]);
  const [inviteStatusMsg, setInviteStatusMsg] = useState<string | null>(null);

  // Estados de Parâmetros
  const settings = (context.institution.settings || { alerts: {}, readiness: {} }) as {
    alerts?: Record<string, boolean>;
    readiness?: Record<string, unknown>;
    decision_zone_min?: number;
    decision_zone_max?: number;
    weekly_target?: { enabled?: boolean; questions?: number };
    atypical_config?: {
      minQuestionsThreshold?: number;
      chute?: { maxAverageSeconds?: number; maxAccuracyPercentage?: number };
      refazendo?: { minRepeatedRatio?: number; minAccuracyPercentage?: number };
      consultaExterna?: { minAccuracyPercentage?: number; maxAverageSeconds?: number; maxStdDevSeconds?: number };
    };
  };
  const [cutScore, setCutScore] = useState(context.institution.cut_score || 60);
  const [decisionZoneMin, setDecisionZoneMin] = useState(
    Number(settings.decision_zone_min ?? 51)
  );
  const [decisionZoneMax, setDecisionZoneMax] = useState(
    Number(settings.decision_zone_max ?? 63)
  );
  const [logoUrl, setLogoUrl] = useState(context.institution.logo_url || "");
  const [alerts, setAlerts] = useState({
    below_cut: settings.alerts?.below_cut ?? false,
    no_login: settings.alerts?.no_login ?? false,
    no_questions: settings.alerts?.no_questions ?? false,
    pace_drop: settings.alerts?.pace_drop ?? false,
  });
  const [weeklyTargetEnabled, setWeeklyTargetEnabled] = useState(
    Boolean(settings.weekly_target?.enabled)
  );
  const [weeklyTargetQuestions, setWeeklyTargetQuestions] = useState(
    settings.weekly_target?.questions || 50
  );

  // Parâmetros de Sessões Atípicas (Voto SPR nº 9 / Seção 4.10)
  const initialAtypical = settings.atypical_config || {};
  const [atypicalMinQuestions, setAtypicalMinQuestions] = useState(
    initialAtypical.minQuestionsThreshold ?? 20
  );
  const [atypicalChuteMaxSeconds, setAtypicalChuteMaxSeconds] = useState(
    initialAtypical.chute?.maxAverageSeconds ?? 15
  );
  const [atypicalChuteMaxAccuracy, setAtypicalChuteMaxAccuracy] = useState(
    initialAtypical.chute?.maxAccuracyPercentage ?? 30
  );
  const [atypicalRefazendoMinRatio, setAtypicalRefazendoMinRatio] = useState(
    initialAtypical.refazendo?.minRepeatedRatio ?? 0.7
  );
  const [atypicalRefazendoMinAccuracy, setAtypicalRefazendoMinAccuracy] = useState(
    initialAtypical.refazendo?.minAccuracyPercentage ?? 85
  );
  const [atypicalConsultaMinAccuracy, setAtypicalConsultaMinAccuracy] = useState(
    initialAtypical.consultaExterna?.minAccuracyPercentage ?? 90
  );
  const [atypicalConsultaMaxSeconds, setAtypicalConsultaMaxSeconds] = useState(
    initialAtypical.consultaExterna?.maxAverageSeconds ?? 25
  );
  const [atypicalConsultaMaxStdDev, setAtypicalConsultaMaxStdDev] = useState(
    initialAtypical.consultaExterna?.maxStdDevSeconds ?? 8.0
  );
  const [paramFeedback, setParamFeedback] = useState<string | null>(null);

  // ───────────────────────────────────────────────────────────────────────────
  // CHECKLIST DE IMPLANTAÇÃO DINÂMICO
  // ───────────────────────────────────────────────────────────────────────────
  const checklist = useMemo(() => {
    const hasCourse = initialCourses.some((c) => c.is_active);
    const hasTerm = initialTerms.some((t) => t.is_active);
    const hasClass = initialClassGroups.some((cg) => cg.is_active);
    const hasDirigente = initialMembers.some((m) => m.role === "dirigente" && m.is_active);
    const hasCoordenador = initialMembers.some((m) => m.role === "coordenador" && m.is_active);
    const hasDocente = initialMembers.some((m) => m.role === "docente" && m.is_active);
    const hasEnrollments = initialEnrollmentCount > 0;
    const hasParameters = cutScore > 0;

    const items = [
      { id: "course", label: "Cadastrar pelo menos 1 Curso ativo", ok: hasCourse, tab: "estrutura" as TabKey },
      { id: "term", label: "Definir Termo Letivo ativo (ex: 2027.1)", ok: hasTerm, tab: "estrutura" as TabKey },
      { id: "class", label: "Criar Turmas dos períodos acadêmicos", ok: hasClass, tab: "estrutura" as TabKey },
      { id: "dirigente", label: "Designar Dirigente institucional", ok: hasDirigente, tab: "usuarios" as TabKey },
      { id: "coordenador", label: "Designar Coordenador de curso", ok: hasCoordenador, tab: "usuarios" as TabKey },
      { id: "docente", label: "Vincular corpo docente e suas turmas", ok: hasDocente, tab: "usuarios" as TabKey },
      { id: "matriculas", label: "Importar matrículas dos alunos (CSV)", ok: hasEnrollments, tab: "matriculas" as TabKey },
      { id: "parametros", label: "Configurar régua de corte e logo oficial", ok: hasParameters, tab: "parametros" as TabKey },
    ];

    const completedCount = items.filter((i) => i.ok).length;
    const progressPercent = Math.round((completedCount / items.length) * 100);

    return { items, completedCount, total: items.length, progressPercent };
  }, [initialCourses, initialTerms, initialClassGroups, initialMembers, initialEnrollmentCount, cutScore]);

  // ───────────────────────────────────────────────────────────────────────────
  // AÇÕES DE CSV DE MATRÍCULAS
  // ───────────────────────────────────────────────────────────────────────────
  const handleCSVUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCsvFile(file);
    setImportFeedback(null);

    const text = await file.text();
    const classRefs = initialClassGroups
      .filter((cg) => cg.is_active)
      .map((cg) => ({ id: cg.id, label: cg.label, period: cg.period }));

    const result = parseAndValidateEnrollmentCSV(text, classRefs);
    setValidRows(result.validRows);
    setInvalidRows(result.invalidRows);
  };

  const downloadErrorReport = () => {
    if (invalidRows.length === 0) return;
    const csvContent = generateErrorReportCSV(invalidRows);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `relatorio-erros-matriculas-${context.institution.slug}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadTemplateCSV = () => {
    const sampleClasses = initialClassGroups.slice(0, 3).map((c) => c.label).join(" ou ") || "MED-2027-8P";
    const content = `\uFEFFNome,Email,RA,Turma\nCarlos Henrique Lima,carlos.lima@faculdade.edu.br,RA202701,${initialClassGroups[0]?.label || "MED-2027-1P"}\nMariana Santos Costa,mariana.costa@faculdade.edu.br,RA202702,${initialClassGroups[1]?.label || "MED-2027-2P"}\n`;
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-importacao-matriculas.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmImport = async () => {
    if (validRows.length === 0) return;
    setIsImporting(true);
    setImportFeedback(null);

    try {
      const res = await fetch("/api/b2b/enrollments/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          institutionId: context.institution.id,
          rows: validRows,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Falha ao gravar matrículas.");
      }

      setImportFeedback(
        `Sucesso: ${data.imported_count || 0} alunos matriculados e ${data.updated_count || 0} atualizados sem duplicação.`
      );
      setValidRows([]);
      setInvalidRows([]);
      setCsvFile(null);
      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao importar matrículas.";
      setImportFeedback(`Erro: ${msg}`);
    } finally {
      setIsImporting(false);
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // AÇÕES DE CONVITE E USUÁRIOS
  // ───────────────────────────────────────────────────────────────────────────
  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteStatusMsg(null);

    startTransition(async () => {
      try {
        const res = await inviteB2BMember(context.institution.id, {
          fullName: inviteName,
          email: inviteEmail,
          role: inviteRole,
          scopes: inviteScopes,
        });

        if (res.isDemo) {
          setInviteStatusMsg("Convite cadastrado com sucesso. (Modo Demo: envio de e-mail real omitido).");
        } else {
          setInviteStatusMsg("Convite enviado por e-mail com sucesso.");
        }

        setInviteName("");
        setInviteEmail("");
        setInviteScopes([]);
        setTimeout(() => {
          setInviteModalOpen(false);
          setInviteStatusMsg(null);
          router.refresh();
        }, 1200);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Erro ao enviar convite.";
        setInviteStatusMsg(`Erro: ${msg}`);
      }
    });
  };

  // ───────────────────────────────────────────────────────────────────────────
  // AÇÕES DE PARÂMETROS
  // ───────────────────────────────────────────────────────────────────────────
  const handleSaveParams = async (e: React.FormEvent) => {
    e.preventDefault();
    setParamFeedback(null);

    startTransition(async () => {
      try {
        await updateInstitutionParams(context.institution.id, {
          cut_score: Number(cutScore),
          decision_zone_min: Number(decisionZoneMin),
          decision_zone_max: Number(decisionZoneMax),
          logo_url: logoUrl,
          alerts,
          weekly_target_enabled: weeklyTargetEnabled,
          weekly_target_questions: Number(weeklyTargetQuestions),
          atypical_config: {
            minQuestionsThreshold: Number(atypicalMinQuestions),
            chute: {
              maxAverageSeconds: Number(atypicalChuteMaxSeconds),
              maxAccuracyPercentage: Number(atypicalChuteMaxAccuracy),
            },
            refazendo: {
              minRepeatedRatio: Number(atypicalRefazendoMinRatio),
              minAccuracyPercentage: Number(atypicalRefazendoMinAccuracy),
            },
            consultaExterna: {
              minAccuracyPercentage: Number(atypicalConsultaMinAccuracy),
              maxAverageSeconds: Number(atypicalConsultaMaxSeconds),
              maxStdDevSeconds: Number(atypicalConsultaMaxStdDev),
            },
          },
        });
        setParamFeedback("Parâmetros da instituição salvos com sucesso.");
        setTimeout(() => setParamFeedback(null), 3000);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Erro ao salvar parâmetros.";
        setParamFeedback(`Erro: ${msg}`);
      }
    });
  };

  return (
    <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "8px 0 40px" }} className="space-y-6">
      {/* Bloco 1: Cabeçalho da Página */}
      <PageHeader
        title="Configurações e Implantação"
        subtitle={`Gestão cadastral, estrutura acadêmica e parâmetros operacionais de ${context.institution.name}`}
      />

      {/* Bloco 2: Navegação por Abas Limpa e Moderna */}
      <div style={{ display: "flex", gap: "24px", borderBottom: "1px solid var(--card-border)", marginBottom: "20px", overflowX: "auto" }}>
        {[
          { key: "estrutura", label: "Estrutura Acadêmica" },
          { key: "matriculas", label: "Importação de Matrículas (CSV)" },
          { key: "usuarios", label: "Usuários e Papéis" },
          { key: "parametros", label: "Parâmetros Institucionais" },
          { key: "checklist", label: `Checklist de Implantação (${checklist.completedCount}/${checklist.total})` },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as TabKey)}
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
      {/* ABA 1: ESTRUTURA (CURSOS, TERMOS, TURMAS) */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === "estrutura" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Sub-bloco A: Cursos e Termos */}
          <div className="grid grid-cols-1 lg:grid-cols-2" style={{ gap: "20px" }}>
            {/* Cursos */}
            <div
              style={{
                background: "var(--card-bg)",
                border: "1px solid var(--card-border)",
                borderRadius: "16px",
                padding: "20px 24px",
                boxShadow: "var(--card-shadow)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "16px",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px", gap: "12px" }}>
                  <div>
                    <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>Cursos</h3>
                    <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                      Graduações ativas vinculadas à instituição
                    </p>
                  </div>
                  {canManageStructure && (
                    <button
                      onClick={() => {
                        setEditingCourse(null);
                        setCourseName("");
                        setCourseModalOpen(true);
                      }}
                      style={{
                        fontSize: "12px",
                        padding: "7px 14px",
                        background: "var(--pulso)",
                        color: "#FFFFFF",
                        borderRadius: "10px",
                        border: "none",
                        fontWeight: 600,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      + Novo Curso
                    </button>
                  )}
                </div>

                {initialCourses.length === 0 ? (
                  <EmptyState title="Nenhum curso cadastrado" description="Cadastre ao menos o curso de Medicina." />
                ) : (
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {initialCourses.map((c, idx) => (
                      <div
                        key={c.id}
                        style={{
                          padding: "10px 0",
                          borderTop: idx > 0 ? "1px solid var(--card-border)" : "none",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          fontSize: "13px",
                          gap: "12px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span
                            style={{
                              width: "8px",
                              height: "8px",
                              borderRadius: "9999px",
                              background: c.is_active ? "#10B981" : "var(--chumbo)",
                            }}
                          />
                          <span
                            style={{
                              fontWeight: 600,
                              color: c.is_active ? "var(--heading-color)" : "var(--chumbo)",
                              textDecoration: c.is_active ? "none" : "line-through",
                            }}
                          >
                            {c.name}
                          </span>
                        </div>
                        {canManageStructure && c.is_active && (
                          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                            <button
                              onClick={() => {
                                setEditingCourse(c);
                                setCourseName(c.name);
                                setCourseModalOpen(true);
                              }}
                              style={{ fontSize: "12px", color: "var(--chumbo)", background: "transparent", border: "none", fontWeight: 500, cursor: "pointer" }}
                            >
                              Editar
                            </button>
                            <button
                              onClick={() => {
                                if (confirm(`Deseja arquivar o curso ${c.name}?`)) {
                                  archiveCourse(context.institution.id, c.id);
                                }
                              }}
                              style={{ fontSize: "12px", color: "#E11D48", background: "transparent", border: "none", fontWeight: 500, cursor: "pointer" }}
                            >
                              Arquivar
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <IndicatorFootnote base="Instituição ativa" periodo="Vigência atual" fonte="Tabela public.courses" />
            </div>

            {/* Termos Letivos */}
            <div
              style={{
                background: "var(--card-bg)",
                border: "1px solid var(--card-border)",
                borderRadius: "16px",
                padding: "20px 24px",
                boxShadow: "var(--card-shadow)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "16px",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px", gap: "12px" }}>
                  <div>
                    <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>Termos Letivos</h3>
                    <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                      Ciclos acadêmicos (ex: 2027.1, 2027.2)
                    </p>
                  </div>
                  {canManageStructure && (
                    <button
                      onClick={() => {
                        setEditingTerm(null);
                        setTermLabel("");
                        setTermStartDate("");
                        setTermEndDate("");
                        setTermModalOpen(true);
                      }}
                      style={{
                        fontSize: "12px",
                        padding: "7px 14px",
                        background: "var(--pulso)",
                        color: "#FFFFFF",
                        borderRadius: "10px",
                        border: "none",
                        fontWeight: 600,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      + Novo Termo
                    </button>
                  )}
                </div>

                {initialTerms.length === 0 ? (
                  <EmptyState title="Nenhum termo ativo" description="Crie o período letivo para vincular às turmas." />
                ) : (
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {initialTerms.map((t, idx) => (
                      <div
                        key={t.id}
                        style={{
                          padding: "10px 0",
                          borderTop: idx > 0 ? "1px solid var(--card-border)" : "none",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          fontSize: "13px",
                          gap: "12px",
                        }}
                      >
                        <div>
                          <span style={{ fontWeight: 600, color: "var(--heading-color)" }}>{t.label}</span>
                          {(t.start_date || t.end_date) && (
                            <span style={{ fontSize: "12px", color: "var(--chumbo)", marginLeft: "8px" }}>
                              ({t.start_date || "?"} a {t.end_date || "?"})
                            </span>
                          )}
                        </div>
                        {canManageStructure && t.is_active && (
                          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                            <button
                              onClick={() => {
                                setEditingTerm(t);
                                setTermLabel(t.label);
                                setTermStartDate(t.start_date || "");
                                setTermEndDate(t.end_date || "");
                                setTermModalOpen(true);
                              }}
                              style={{ fontSize: "12px", color: "var(--chumbo)", background: "transparent", border: "none", fontWeight: 500, cursor: "pointer" }}
                            >
                              Editar
                            </button>
                            <button
                              onClick={() => {
                                if (confirm(`Deseja arquivar o termo ${t.label}?`)) {
                                  archiveAcademicTerm(context.institution.id, t.id);
                                }
                              }}
                              style={{ fontSize: "12px", color: "#E11D48", background: "transparent", border: "none", fontWeight: 500, cursor: "pointer" }}
                            >
                              Arquivar
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <IndicatorFootnote base="Instituição ativa" periodo="Calendário vigente" fonte="Tabela public.academic_terms" />
            </div>
          </div>

          {/* Sub-bloco B: Turmas (class_groups) */}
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
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
              <div>
                <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
                  Turmas dos Períodos Acadêmicos
                </h3>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                  Turmas do 1º ao 12º período do curso de Medicina
                </p>
              </div>
              {canManageStructure && (
                <button
                  onClick={() => {
                    setEditingClass(null);
                    setClassCourseId(initialCourses[0]?.id || "");
                    setClassTermId(initialTerms[0]?.id || "");
                    setClassPeriod(1);
                    setClassLabel("");
                    setClassModalOpen(true);
                  }}
                  style={{
                    fontSize: "12px",
                    padding: "7px 14px",
                    background: "var(--pulso)",
                    color: "#FFFFFF",
                    borderRadius: "10px",
                    border: "none",
                    fontWeight: 600,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  + Nova Turma
                </button>
              )}
            </div>

            <DataTable
              data={initialClassGroups}
              keyExtractor={(cg) => cg.id}
              columns={[
                {
                  key: "period",
                  header: "Período",
                  render: (cg) => (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        padding: "3px 8px",
                        borderRadius: "6px",
                        fontSize: "11px",
                        fontWeight: 700,
                        background: "var(--input-bg)",
                        border: "1px solid var(--card-border)",
                        color: "var(--heading-color)",
                      }}
                    >
                      {cg.period}º Período
                    </span>
                  ),
                },
                {
                  key: "label",
                  header: "Rótulo da Turma",
                  render: (cg) => <span style={{ fontWeight: 600, color: "var(--heading-color)" }}>{cg.label}</span>,
                },
                {
                  key: "courseName",
                  header: "Curso",
                  render: (cg) => <span style={{ color: "var(--chumbo)" }}>{cg.courseName || "Medicina"}</span>,
                },
                {
                  key: "termLabel",
                  header: "Termo Letivo",
                  render: (cg) => <span style={{ color: "var(--chumbo)" }}>{cg.termLabel || "-"}</span>,
                },
                {
                  key: "status",
                  header: "Status",
                  render: (cg) => (
                    <span
                      style={{
                        fontSize: "11px",
                        padding: "3px 9px",
                        borderRadius: "9999px",
                        fontWeight: 600,
                        background: cg.is_active ? "rgba(16, 185, 129, 0.12)" : "var(--input-bg)",
                        color: cg.is_active ? "#059669" : "var(--chumbo)",
                      }}
                    >
                      {cg.is_active ? "Ativa" : "Arquivada"}
                    </span>
                  ),
                },
                {
                  key: "actions",
                  header: "Ações",
                  render: (cg) =>
                    canManageStructure && (
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <button
                          onClick={() => {
                            setEditingClass(cg);
                            setClassCourseId(cg.course_id);
                            setClassTermId(cg.term_id || "");
                            setClassPeriod(cg.period);
                            setClassLabel(cg.label);
                            setClassModalOpen(true);
                          }}
                          style={{ fontSize: "12px", color: "var(--pulso)", background: "transparent", border: "none", fontWeight: 600, cursor: "pointer" }}
                        >
                          Editar
                        </button>
                        {cg.is_active && (
                          <button
                            onClick={() => {
                              if (confirm(`Deseja arquivar a turma ${cg.label}?`)) {
                                archiveClassGroup(context.institution.id, cg.id);
                              }
                            }}
                            style={{ fontSize: "12px", color: "#E11D48", background: "transparent", border: "none", fontWeight: 500, cursor: "pointer" }}
                          >
                            Arquivar
                          </button>
                        )}
                      </div>
                    ),
                },
              ]}
            />
            <IndicatorFootnote base="Turmas da instituição" periodo="Semestre vigente" fonte="Tabela public.class_groups" />
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* ABA 2: MATRÍCULAS (IMPORTAÇÃO CSV) */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === "matriculas" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Bloco 1: Upload e Orientações */}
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
                  Importação em Lote de Matrículas
                </h3>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                  Arquivo CSV com cabeçalhos: <code style={{ color: "var(--pulso)", fontFamily: "monospace", fontWeight: 700 }}>Nome, Email, RA, Turma</code>.
                  Suporta mais de 200 alunos em poucos segundos com validação linha a linha.
                </p>
              </div>
              <button
                onClick={downloadTemplateCSV}
                style={{
                  fontSize: "12px",
                  padding: "8px 14px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  fontWeight: 600,
                  color: "var(--heading-color)",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                Baixar Modelo CSV
              </button>
            </div>

            {/* Input de Arquivo */}
            <div
              style={{
                border: "2px dashed var(--card-border)",
                borderRadius: "14px",
                background: "var(--input-bg)",
                padding: "28px 20px",
                textAlign: "center",
              }}
            >
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCSVUpload}
                id="csv-file-input"
                className="hidden"
              />
              <label htmlFor="csv-file-input" style={{ cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                <div
                  style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "9999px",
                    background: "var(--pulso-dim)",
                    color: "var(--pulso)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: "12px",
                  }}
                >
                  CSV
                </div>
                <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--heading-color)" }}>
                  {csvFile ? csvFile.name : "Clique para selecionar o arquivo CSV de alunos"}
                </div>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", margin: 0 }}>
                  Delimitadores aceitos: vírgula (,) ou ponto-e-vírgula (;). Reimportações não duplicam matrículas.
                </p>
              </label>
            </div>

            {importFeedback && (
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: 600,
                  background: importFeedback.startsWith("Sucesso") ? "rgba(16, 185, 129, 0.1)" : "rgba(244, 63, 94, 0.1)",
                  color: importFeedback.startsWith("Sucesso") ? "#059669" : "#BE123C",
                  border: importFeedback.startsWith("Sucesso") ? "1px solid rgba(16, 185, 129, 0.3)" : "1px solid rgba(244, 63, 94, 0.3)",
                }}
              >
                {importFeedback}
              </div>
            )}
          </div>

          {/* Bloco 2: Resumo e Pré-visualização */}
          {(validRows.length > 0 || invalidRows.length > 0) && (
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
                <div style={{ display: "flex", alignItems: "center", gap: "14px", fontSize: "12px", flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 700, color: "var(--heading-color)" }}>
                    Total: {validRows.length + invalidRows.length} linhas
                  </span>
                  <span style={{ color: "#059669", fontWeight: 600 }}>
                    ✓ {validRows.length} válidas para gravação
                  </span>
                  {invalidRows.length > 0 && (
                    <span style={{ color: "#E11D48", fontWeight: 600 }}>
                      ✕ {invalidRows.length} com inconsistência
                    </span>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  {invalidRows.length > 0 && (
                    <button
                      onClick={downloadErrorReport}
                      style={{
                        fontSize: "12px",
                        padding: "8px 12px",
                        border: "1px solid rgba(244, 63, 94, 0.35)",
                        background: "rgba(244, 63, 94, 0.08)",
                        color: "#BE123C",
                        borderRadius: "10px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Baixar Relatório de Erros ({invalidRows.length})
                    </button>
                  )}
                  <button
                    onClick={handleConfirmImport}
                    disabled={isImporting || validRows.length === 0}
                    style={{
                      fontSize: "12px",
                      padding: "8px 16px",
                      background: "var(--pulso)",
                      color: "#FFFFFF",
                      borderRadius: "10px",
                      border: "none",
                      fontWeight: 600,
                      cursor: isImporting || validRows.length === 0 ? "not-allowed" : "pointer",
                      opacity: isImporting || validRows.length === 0 ? 0.55 : 1,
                    }}
                  >
                    {isImporting ? "Gravando no Banco..." : `Confirmar e Gravar ${validRows.length} Matrículas`}
                  </button>
                </div>
              </div>

              {/* Tabela de Amostra Pré-visualizada */}
              <div style={{ border: "1px solid var(--card-border)", borderRadius: "12px", overflow: "hidden" }}>
                <div style={{ maxHeight: "320px", overflowY: "auto" }}>
                  <table style={{ width: "100%", fontSize: "12px", textAlign: "left", borderCollapse: "collapse" }}>
                    <thead
                      style={{
                        background: "var(--table-header-bg, var(--input-bg))",
                        color: "var(--chumbo)",
                        textTransform: "uppercase",
                        fontSize: "10px",
                        letterSpacing: "0.05em",
                        position: "sticky",
                        top: 0,
                        borderBottom: "1px solid var(--card-border)",
                      }}
                    >
                      <tr>
                        <th style={{ padding: "10px 12px" }}>Linha</th>
                        <th style={{ padding: "10px 12px" }}>Nome</th>
                        <th style={{ padding: "10px 12px" }}>E-mail</th>
                        <th style={{ padding: "10px 12px" }}>RA</th>
                        <th style={{ padding: "10px 12px" }}>Turma Mapeada</th>
                        <th style={{ padding: "10px 12px" }}>Validação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {validRows.slice(0, 15).map((r, idx) => (
                        <tr key={`valid-${r.rowNumber}`} style={{ borderTop: idx > 0 ? "1px solid var(--card-border)" : "none" }}>
                          <td style={{ padding: "10px 12px", fontFamily: "monospace", color: "var(--chumbo)" }}>{r.rowNumber}</td>
                          <td style={{ padding: "10px 12px", fontWeight: 600, color: "var(--heading-color)" }}>{r.name}</td>
                          <td style={{ padding: "10px 12px", color: "var(--chumbo)" }}>{r.email}</td>
                          <td style={{ padding: "10px 12px", fontFamily: "monospace", color: "var(--heading-color)" }}>{r.ra}</td>
                          <td style={{ padding: "10px 12px", color: "var(--heading-color)" }}>{r.classGroupLabel}</td>
                          <td style={{ padding: "10px 12px", color: "#059669", fontWeight: 600 }}>✓ Válido</td>
                        </tr>
                      ))}
                      {invalidRows.slice(0, 10).map((r) => (
                        <tr key={`invalid-${r.rowNumber}`} style={{ borderTop: "1px solid var(--card-border)", background: "rgba(244, 63, 94, 0.06)" }}>
                          <td style={{ padding: "10px 12px", fontFamily: "monospace", color: "#E11D48" }}>{r.rowNumber}</td>
                          <td style={{ padding: "10px 12px", color: "var(--heading-color)" }}>{r.name || "-"}</td>
                          <td style={{ padding: "10px 12px", color: "var(--chumbo)" }}>{r.email || "-"}</td>
                          <td style={{ padding: "10px 12px", fontFamily: "monospace", color: "var(--heading-color)" }}>{r.ra || "-"}</td>
                          <td style={{ padding: "10px 12px", color: "var(--heading-color)" }}>{r.turma || "-"}</td>
                          <td style={{ padding: "10px 12px", color: "#BE123C", fontWeight: 600 }}>✕ {r.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <IndicatorFootnote base="Validação prévia local" periodo="Tempo real" fonte="Parser platform/lib/b2b/csv-enrollment.ts" />
            </div>
          )}
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* ABA 3: USUÁRIOS E PAPÉIS */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === "usuarios" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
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
                  Equipe e Membros da Instituição
                </h3>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                  Dirigentes, Coordenadores, Docentes e Alunos com escopos atribuídos.
                </p>
              </div>
              {canManageRoles && (
                <button
                  onClick={() => {
                    setInviteModalOpen(true);
                    setInviteStatusMsg(null);
                  }}
                  style={{
                    fontSize: "12px",
                    padding: "8px 14px",
                    background: "var(--pulso)",
                    color: "#FFFFFF",
                    borderRadius: "10px",
                    border: "none",
                    fontWeight: 600,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  + Convidar Usuário
                </button>
              )}
            </div>

            <DataTable
              data={initialMembers}
              keyExtractor={(m) => m.id}
              columns={[
                {
                  key: "name",
                  header: "Nome",
                  render: (m) => (
                    <div>
                      <div style={{ fontWeight: 600, color: "var(--heading-color)" }}>{m.name}</div>
                      <div style={{ fontSize: "11px", color: "var(--chumbo)" }}>{m.email}</div>
                    </div>
                  ),
                },
                {
                  key: "role",
                  header: "Papel",
                  render: (m) => {
                    const roleColors: Record<B2BRole, { bg: string; color: string }> = {
                      dirigente: { bg: "rgba(147, 51, 234, 0.12)", color: "#7E22CE" },
                      coordenador: { bg: "rgba(37, 99, 235, 0.12)", color: "#2563EB" },
                      docente: { bg: "rgba(245, 158, 11, 0.14)", color: "#B45309" },
                      aluno: { bg: "rgba(16, 185, 129, 0.12)", color: "#059669" },
                    };
                    return (
                      <span
                        style={{
                          fontSize: "11px",
                          padding: "3px 9px",
                          borderRadius: "9999px",
                          fontWeight: 700,
                          textTransform: "capitalize",
                          background: roleColors[m.role].bg,
                          color: roleColors[m.role].color,
                        }}
                      >
                        {m.role}
                      </span>
                    );
                  },
                },
                {
                  key: "scopes",
                  header: "Escopo de Acesso",
                  render: (m) => {
                    if (m.role === "dirigente") return <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>Acesso Integral</span>;
                    if (m.role === "coordenador") {
                      return (
                        <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>
                          {m.scopedCourseIds.length > 0 ? `${m.scopedCourseIds.length} curso(s)` : "Todos os cursos"}
                        </span>
                      );
                    }
                    if (m.role === "docente") {
                      return (
                        <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>
                          {m.scopedClassGroupIds.length > 0 ? `${m.scopedClassGroupIds.length} turma(s)` : "Sem turmas atribuídas"}
                        </span>
                      );
                    }
                    return <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>Turma matriculada</span>;
                  },
                },
                {
                  key: "status",
                  header: "Status",
                  render: (m) => (
                    <span
                      style={{
                        fontSize: "11px",
                        padding: "3px 9px",
                        borderRadius: "9999px",
                        fontWeight: 600,
                        background: m.is_active ? "rgba(16, 185, 129, 0.12)" : "var(--input-bg)",
                        color: m.is_active ? "#059669" : "var(--chumbo)",
                      }}
                    >
                      {m.is_active ? "Ativo" : "Inativo"}
                    </span>
                  ),
                },
                {
                  key: "actions",
                  header: "Ações",
                  render: (m) =>
                    canManageRoles &&
                    m.user_id !== context.userId && (
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <button
                          onClick={() => {
                            if (confirm(`Deseja ${m.is_active ? "desativar" : "reativar"} o acesso de ${m.name}?`)) {
                              toggleMemberActive(context.institution.id, m.id, !m.is_active);
                            }
                          }}
                          style={{
                            fontSize: "12px",
                            background: "transparent",
                            border: "none",
                            cursor: "pointer",
                            fontWeight: 600,
                            color: m.is_active ? "#E11D48" : "#059669",
                          }}
                        >
                          {m.is_active ? "Desativar" : "Reativar"}
                        </button>
                      </div>
                    ),
                },
              ]}
            />
            <IndicatorFootnote base="Membros institucionais" periodo="Atual" fonte="Tabelas public.institution_members e member_scopes" />
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* ABA 4: PARÂMETROS DA INSTITUIÇÃO */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === "parametros" && (
        <form onSubmit={handleSaveParams} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "22px 24px",
              boxShadow: "var(--card-shadow)",
              display: "flex",
              flexDirection: "column",
              gap: "20px",
            }}
          >
            <div>
              <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
                Régua de Corte e Identidade Visual
              </h3>
              <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                Configurações operacionais conforme a Seção 0 e Seção 2 da Especificação Técnica B2B.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: "18px" }}>
              {/* Corte de Referência */}
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)" }}>
                  Corte de Referência Padrão (%)
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    step="0.5"
                    value={cutScore}
                    onChange={(e) => setCutScore(Number(e.target.value))}
                    disabled={!canManageRoles}
                    style={{
                      width: "110px",
                      padding: "8px 12px",
                      border: "1px solid var(--card-border)",
                      borderRadius: "10px",
                      background: "var(--input-bg)",
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "var(--heading-color)",
                    }}
                  />
                  <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>
                    Padrão institucional: <strong style={{ color: "var(--heading-color)" }}>60%</strong> (Régua 60)
                  </span>
                </div>
              </div>

              {/* Zona de Decisão (Mínimo e Máximo) */}
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)" }}>
                  Zona de Decisão (% mínimo e % máximo)
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={decisionZoneMin}
                    onChange={(e) => setDecisionZoneMin(Number(e.target.value))}
                    disabled={!canManageRoles}
                    style={{
                      width: "80px",
                      padding: "8px 10px",
                      border: "1px solid var(--card-border)",
                      borderRadius: "10px",
                      background: "var(--input-bg)",
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "var(--heading-color)",
                    }}
                  />
                  <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>a</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={decisionZoneMax}
                    onChange={(e) => setDecisionZoneMax(Number(e.target.value))}
                    disabled={!canManageRoles}
                    style={{
                      width: "80px",
                      padding: "8px 10px",
                      border: "1px solid var(--card-border)",
                      borderRadius: "10px",
                      background: "var(--input-bg)",
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "var(--heading-color)",
                    }}
                  />
                  <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>
                    % (padrão: <strong style={{ color: "var(--heading-color)" }}>51% a 63%</strong>; não altera o corte 60% nem as faixas de cor do mapa de calor)
                  </span>
                </div>
              </div>

              {/* Logo URL para PDFs */}
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)" }}>
                  URL do Logo Oficial (Cabeçalhos de Provas e Relatórios em PDF)
                </label>
                <input
                  type="url"
                  placeholder="https://suafaculdade.edu.br/logo.png"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  disabled={!canManageRoles}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    border: "1px solid var(--card-border)",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    fontSize: "13px",
                    color: "var(--heading-color)",
                  }}
                />
              </div>
            </div>

            <div style={{ borderTop: "1px solid var(--card-border)" }} />

            {/* Alertas de Engajamento */}
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <h4 style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", color: "var(--chumbo)", letterSpacing: "0.06em", margin: 0 }}>
                Alertas de Engajamento Acadêmico (Desligados por Padrão)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: "10px", fontSize: "12px" }}>
                {[
                  { key: "below_cut", label: "Sinalizar aluno com média abaixo do corte de referência" },
                  { key: "no_login", label: "Alertar quando aluno estiver sem login há mais de 7 dias" },
                  { key: "no_questions", label: "Alertar quando aluno não responder questões na semana" },
                  { key: "pace_drop", label: "Alertar sobre queda de ritmo de resolução > 30%" },
                ].map((alt) => (
                  <label key={alt.key} style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", color: "var(--heading-color)" }}>
                    <input
                      type="checkbox"
                      checked={Boolean((alerts as Record<string, boolean>)[alt.key])}
                      onChange={(e) =>
                        setAlerts((prev) => ({ ...prev, [alt.key]: e.target.checked }))
                      }
                      disabled={!canManageRoles}
                    />
                    <span>{alt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div style={{ borderTop: "1px solid var(--card-border)" }} />

            {/* Meta Semanal de Questões */}
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <input
                  type="checkbox"
                  id="target-toggle"
                  checked={weeklyTargetEnabled}
                  onChange={(e) => setWeeklyTargetEnabled(e.target.checked)}
                  disabled={!canManageRoles}
                />
                <label htmlFor="target-toggle" style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", cursor: "pointer" }}>
                  Habilitar Meta Semanal de Questões Praticadas por Aluno
                </label>
              </div>

              {weeklyTargetEnabled && (
                <div style={{ display: "flex", alignItems: "center", gap: "10px", paddingLeft: "22px" }}>
                  <input
                    type="number"
                    min="10"
                    max="500"
                    step="10"
                    value={weeklyTargetQuestions}
                    onChange={(e) => setWeeklyTargetQuestions(Number(e.target.value))}
                    disabled={!canManageRoles}
                    style={{
                      width: "96px",
                      padding: "8px 10px",
                      border: "1px solid var(--card-border)",
                      borderRadius: "10px",
                      background: "var(--input-bg)",
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "var(--heading-color)",
                    }}
                  />
                  <span style={{ fontSize: "12px", color: "var(--chumbo)" }}>questões recomendadas por semana</span>
                </div>
              )}
            </div>

            <div style={{ borderTop: "1px solid var(--card-border)" }} />

            {/* Parâmetros de Detecção de Sessões Atípicas (Voto SPR nº 9 / Seção 4.10) */}
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <h4 style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", color: "var(--chumbo)", letterSpacing: "0.06em", margin: 0 }}>
                  Detecção de Sessões Atípicas (Gestão Acadêmica)
                </h4>
                <p style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                  Limiares matemáticos configuráveis para sinalização pedagógica de padrões incomuns de resposta.
                  Sessões abaixo de 20 questões não são classificadas.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4" style={{ gap: "12px", fontSize: "12px" }}>
                {/* Mínimo de questões */}
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "12px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  <label style={{ fontSize: "11px", fontWeight: 600, color: "var(--heading-color)" }}>
                    Mínimo de Questões / Sessão
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="100"
                    value={atypicalMinQuestions}
                    onChange={(e) => setAtypicalMinQuestions(Number(e.target.value))}
                    disabled={!canManageRoles}
                    style={{ width: "100%", padding: "7px 10px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--card-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                  />
                  <span style={{ fontSize: "10px", color: "var(--chumbo)", display: "block" }}>Padrão: 20 questões</span>
                </div>

                {/* Chute */}
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "12px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#B45309", display: "block" }}>
                    1. Padrão Chute
                  </span>
                  <div>
                    <label style={{ fontSize: "10px", color: "var(--chumbo)", display: "block", marginBottom: "3px" }}>Tempo Máx (s):</label>
                    <input
                      type="number"
                      value={atypicalChuteMaxSeconds}
                      onChange={(e) => setAtypicalChuteMaxSeconds(Number(e.target.value))}
                      disabled={!canManageRoles}
                      style={{ width: "100%", padding: "6px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--card-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "10px", color: "var(--chumbo)", display: "block", marginBottom: "3px" }}>Acerto Máx (%):</label>
                    <input
                      type="number"
                      value={atypicalChuteMaxAccuracy}
                      onChange={(e) => setAtypicalChuteMaxAccuracy(Number(e.target.value))}
                      disabled={!canManageRoles}
                      style={{ width: "100%", padding: "6px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--card-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                    />
                  </div>
                </div>

                {/* Refazendo */}
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "12px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#7E22CE", display: "block" }}>
                    2. Padrão Refazendo
                  </span>
                  <div>
                    <label style={{ fontSize: "10px", color: "var(--chumbo)", display: "block", marginBottom: "3px" }}>Proporção Repetidas (0-1):</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="1"
                      value={atypicalRefazendoMinRatio}
                      onChange={(e) => setAtypicalRefazendoMinRatio(Number(e.target.value))}
                      disabled={!canManageRoles}
                      style={{ width: "100%", padding: "6px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--card-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "10px", color: "var(--chumbo)", display: "block", marginBottom: "3px" }}>Acerto Mínimo (%):</label>
                    <input
                      type="number"
                      value={atypicalRefazendoMinAccuracy}
                      onChange={(e) => setAtypicalRefazendoMinAccuracy(Number(e.target.value))}
                      disabled={!canManageRoles}
                      style={{ width: "100%", padding: "6px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--card-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                    />
                  </div>
                </div>

                {/* Consulta Externa */}
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "12px",
                    border: "1px solid var(--card-border)",
                    background: "var(--input-bg)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#2563EB", display: "block" }}>
                    3. Consulta Externa
                  </span>
                  <div>
                    <label style={{ fontSize: "10px", color: "var(--chumbo)", display: "block", marginBottom: "3px" }}>Acerto Mínimo (%):</label>
                    <input
                      type="number"
                      value={atypicalConsultaMinAccuracy}
                      onChange={(e) => setAtypicalConsultaMinAccuracy(Number(e.target.value))}
                      disabled={!canManageRoles}
                      style={{ width: "100%", padding: "6px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--card-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "10px", color: "var(--chumbo)", display: "block", marginBottom: "3px" }}>Tempo Máx (s):</label>
                    <input
                      type="number"
                      value={atypicalConsultaMaxSeconds}
                      onChange={(e) => setAtypicalConsultaMaxSeconds(Number(e.target.value))}
                      disabled={!canManageRoles}
                      style={{ width: "100%", padding: "6px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--card-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "10px", color: "var(--chumbo)", display: "block", marginBottom: "3px" }}>Desvio Padrão Máx (s):</label>
                    <input
                      type="number"
                      step="0.5"
                      value={atypicalConsultaMaxStdDev}
                      onChange={(e) => setAtypicalConsultaMaxStdDev(Number(e.target.value))}
                      disabled={!canManageRoles}
                      style={{ width: "100%", padding: "6px 8px", border: "1px solid var(--card-border)", borderRadius: "8px", background: "var(--card-bg)", fontSize: "12px", color: "var(--heading-color)" }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {paramFeedback && (
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: 600,
                  background: paramFeedback.startsWith("Erro") ? "rgba(244, 63, 94, 0.1)" : "rgba(16, 185, 129, 0.1)",
                  color: paramFeedback.startsWith("Erro") ? "#BE123C" : "#059669",
                  border: paramFeedback.startsWith("Erro") ? "1px solid rgba(244, 63, 94, 0.3)" : "1px solid rgba(16, 185, 129, 0.3)",
                }}
              >
                {paramFeedback}
              </div>
            )}

            {canManageRoles && (
              <div style={{ paddingTop: "6px", display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="submit"
                  disabled={isPending}
                  style={{
                    fontSize: "12px",
                    padding: "9px 18px",
                    background: "var(--pulso)",
                    color: "#FFFFFF",
                    borderRadius: "10px",
                    border: "none",
                    fontWeight: 600,
                    cursor: isPending ? "not-allowed" : "pointer",
                    opacity: isPending ? 0.6 : 1,
                  }}
                >
                  {isPending ? "Salvando..." : "Salvar Parâmetros"}
                </button>
              </div>
            )}
            <IndicatorFootnote base="Instituição" periodo="Vigência atual" fonte="Tabela public.institutions (cut_score, settings)" />
          </div>
        </form>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* ABA 5: CHECKLIST DE IMPLANTAÇÃO */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === "checklist" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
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
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
                <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
                  Prontidão para Entrada em Operação
                </h3>
                <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--pulso)" }}>
                  {checklist.progressPercent}% Concluído
                </span>
              </div>
              {/* Barra de Progresso */}
              <div
                style={{
                  width: "100%",
                  background: "var(--input-bg)",
                  border: "1px solid var(--card-border)",
                  borderRadius: "9999px",
                  height: "10px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    background: "var(--pulso)",
                    height: "100%",
                    borderRadius: "9999px",
                    width: `${checklist.progressPercent}%`,
                  }}
                />
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column" }}>
              {checklist.items.map((item, idx) => (
                <div
                  key={item.id}
                  style={{
                    padding: "12px 0",
                    borderTop: idx > 0 ? "1px solid var(--card-border)" : "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: "12px",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span
                      style={{
                        width: "22px",
                        height: "22px",
                        borderRadius: "9999px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 700,
                        fontSize: "11px",
                        background: item.ok ? "rgba(16, 185, 129, 0.14)" : "var(--input-bg)",
                        border: item.ok ? "none" : "1px solid var(--card-border)",
                        color: item.ok ? "#059669" : "var(--chumbo)",
                        flexShrink: 0,
                      }}
                    >
                      {item.ok ? "✓" : idx + 1}
                    </span>
                    <span style={{ fontWeight: 600, color: item.ok ? "var(--heading-color)" : "var(--chumbo)" }}>
                      {item.label}
                    </span>
                  </div>

                  {item.ok ? (
                    <span style={{ color: "#059669", fontWeight: 700 }}>Concluído</span>
                  ) : (
                    <button
                      onClick={() => setActiveTab(item.tab)}
                      style={{
                        color: "var(--pulso)",
                        background: "transparent",
                        border: "none",
                        fontWeight: 700,
                        cursor: "pointer",
                        fontSize: "12px",
                      }}
                    >
                      Configurar →
                    </button>
                  )}
                </div>
              ))}
            </div>
            <IndicatorFootnote base="Auditoria de prontidão" periodo="Tempo real" fonte="Verificação automatizada do banco" />
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: NOVO / EDITAR CURSO */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {courseModalOpen && (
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
              padding: "24px",
              maxWidth: "440px",
              width: "100%",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
              {editingCourse ? "Editar Curso" : "Novo Curso"}
            </h3>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Nome do Curso
              </label>
              <input
                type="text"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="Ex: Medicina"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  fontSize: "13px",
                  color: "var(--heading-color)",
                }}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "8px", borderTop: "1px solid var(--card-border)" }}>
              <button
                type="button"
                onClick={() => setCourseModalOpen(false)}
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
                type="button"
                onClick={async () => {
                  if (!courseName.trim()) return;
                  await saveCourse(context.institution.id, {
                    id: editingCourse?.id,
                    name: courseName,
                  });
                  setCourseModalOpen(false);
                  router.refresh();
                }}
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
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: NOVO / EDITAR TERMO LETIVO */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {termModalOpen && (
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
              padding: "24px",
              maxWidth: "460px",
              width: "100%",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
              {editingTerm ? "Editar Termo Letivo" : "Novo Termo Letivo"}
            </h3>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Rótulo (ex: 2027.1)
              </label>
              <input
                type="text"
                value={termLabel}
                onChange={(e) => setTermLabel(e.target.value)}
                placeholder="2027.1"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  fontSize: "13px",
                  color: "var(--heading-color)",
                }}
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Início (opcional)
                </label>
                <input
                  type="date"
                  value={termStartDate}
                  onChange={(e) => setTermStartDate(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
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
                  Término (opcional)
                </label>
                <input
                  type="date"
                  value={termEndDate}
                  onChange={(e) => setTermEndDate(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    border: "1px solid var(--card-border)",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    fontSize: "12px",
                    color: "var(--heading-color)",
                  }}
                />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "8px", borderTop: "1px solid var(--card-border)" }}>
              <button
                type="button"
                onClick={() => setTermModalOpen(false)}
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
                type="button"
                onClick={async () => {
                  if (!termLabel.trim()) return;
                  await saveAcademicTerm(context.institution.id, {
                    id: editingTerm?.id,
                    label: termLabel,
                    start_date: termStartDate || null,
                    end_date: termEndDate || null,
                  });
                  setTermModalOpen(false);
                  router.refresh();
                }}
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
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: NOVA / EDITAR TURMA */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {classModalOpen && (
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
              padding: "24px",
              maxWidth: "460px",
              width: "100%",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
              {editingClass ? "Editar Turma" : "Nova Turma"}
            </h3>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Curso
              </label>
              <select
                value={classCourseId}
                onChange={(e) => setClassCourseId(e.target.value)}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  fontSize: "13px",
                  color: "var(--heading-color)",
                }}
              >
                {initialCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Período (1 a 12)
                </label>
                <select
                  value={classPeriod}
                  onChange={(e) => setClassPeriod(Number(e.target.value))}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    border: "1px solid var(--card-border)",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    fontSize: "13px",
                    color: "var(--heading-color)",
                  }}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((p) => (
                    <option key={p} value={p}>
                      {p}º Período
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Termo Letivo
                </label>
                <select
                  value={classTermId}
                  onChange={(e) => setClassTermId(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    border: "1px solid var(--card-border)",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    fontSize: "13px",
                    color: "var(--heading-color)",
                  }}
                >
                  <option value="">Sem termo</option>
                  {initialTerms.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Rótulo / Identificação da Turma
              </label>
              <input
                type="text"
                value={classLabel}
                onChange={(e) => setClassLabel(e.target.value)}
                placeholder="Ex: MED-2027-8P ou Turma A"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  fontSize: "13px",
                  color: "var(--heading-color)",
                }}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "8px", borderTop: "1px solid var(--card-border)" }}>
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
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
                type="button"
                onClick={async () => {
                  if (!classLabel.trim() || !classCourseId) return;
                  await saveClassGroup(context.institution.id, {
                    id: editingClass?.id,
                    course_id: classCourseId,
                    term_id: classTermId || null,
                    period: classPeriod,
                    label: classLabel,
                  });
                  setClassModalOpen(false);
                  router.refresh();
                }}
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
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* MODAL: CONVIDAR USUÁRIO */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {inviteModalOpen && (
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
            onSubmit={handleSendInvite}
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "24px",
              maxWidth: "480px",
              width: "100%",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <h3 style={{ fontWeight: 700, color: "var(--heading-color)", fontSize: "16px", margin: 0 }}>
              Convidar Membro para {context.institution.name}
            </h3>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Nome Completo
              </label>
              <input
                type="text"
                required
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Ex: Dra. Mariana Albuquerque"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  fontSize: "13px",
                  color: "var(--heading-color)",
                }}
              />
            </div>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                E-mail Profissional
              </label>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="mariana@faculdade.edu.br"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  fontSize: "13px",
                  color: "var(--heading-color)",
                }}
              />
            </div>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Papel Institucional
              </label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as B2BRole)}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "10px",
                  background: "var(--input-bg)",
                  fontSize: "13px",
                  color: "var(--heading-color)",
                }}
              >
                {context.isMedPleniAdmin && <option value="dirigente">Dirigente (Gestão Integral)</option>}
                <option value="coordenador">Coordenador de Curso</option>
                <option value="docente">Docente</option>
                <option value="aluno">Aluno Individual</option>
              </select>
            </div>

            {/* Escopos seletivos */}
            {inviteRole === "coordenador" && (
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Cursos sob Coordenação (opcional)
                </label>
                <select
                  multiple
                  value={inviteScopes}
                  onChange={(e) =>
                    setInviteScopes(Array.from(e.target.selectedOptions, (option) => option.value))
                  }
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    border: "1px solid var(--card-border)",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    fontSize: "12px",
                    color: "var(--heading-color)",
                    height: "84px",
                  }}
                >
                  {initialCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <p style={{ fontSize: "10px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                  Deixe vazio para coordenar todos os cursos.
                </p>
              </div>
            )}

            {inviteRole === "docente" && (
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                  Turmas Atribuídas ao Docente
                </label>
                <select
                  multiple
                  value={inviteScopes}
                  onChange={(e) =>
                    setInviteScopes(Array.from(e.target.selectedOptions, (option) => option.value))
                  }
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    border: "1px solid var(--card-border)",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    fontSize: "12px",
                    color: "var(--heading-color)",
                    height: "96px",
                  }}
                >
                  {initialClassGroups.map((cg) => (
                    <option key={cg.id} value={cg.id}>
                      {cg.period}ºP - {cg.label}
                    </option>
                  ))}
                </select>
                <p style={{ fontSize: "10px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
                  Segure Ctrl/Cmd para selecionar múltiplas turmas.
                </p>
              </div>
            )}

            {context.institution.is_demo && (
              <div style={{ padding: "10px 12px", borderRadius: "10px", background: "var(--input-bg)", border: "1px solid var(--card-border)", color: "var(--chumbo)", fontSize: "11px", lineHeight: 1.45 }}>
                Esta instituição está em modo Demonstração. O convite é criado no banco, mas o disparo de e-mail via Resend é desativado.
              </div>
            )}

            {inviteStatusMsg && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: 600,
                  background: inviteStatusMsg.startsWith("Erro") ? "rgba(244, 63, 94, 0.1)" : "rgba(16, 185, 129, 0.1)",
                  color: inviteStatusMsg.startsWith("Erro") ? "#BE123C" : "#059669",
                }}
              >
                {inviteStatusMsg}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "8px", borderTop: "1px solid var(--card-border)" }}>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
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
                {isPending ? "Processando..." : "Gerar Convite"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
