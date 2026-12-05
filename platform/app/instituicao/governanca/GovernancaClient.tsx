"use client";

import React, { useState, useTransition } from "react";
import {
  GovernanceAuditRecord,
  IndividualAccessRecord,
  AUDIT_EVENT_LABELS,
  GovernanceAuditEventType,
  PRIVACY_AND_DATA_POLICY_SECTIONS,
} from "@/lib/b2b/governance";
import {
  anonymizeStudentDataAction,
  archiveInstitutionAction,
  exportAuditedDataAction,
} from "@/lib/b2b/governance-actions";

interface GovernancaClientProps {
  institution: {
    id: string;
    name: string;
    cutScore: number;
    isActive: boolean;
  };
  auditLogs: GovernanceAuditRecord[];
  accessLogs: IndividualAccessRecord[];
  studentsList: Array<{ userId: string; name: string; registration: string }>;
  userRole: string;
}

export default function GovernancaClient({
  institution,
  auditLogs: initialAuditLogs,
  accessLogs: initialAccessLogs,
  studentsList,
  userRole,
}: GovernancaClientProps) {
  const [activeTab, setActiveTab] = useState<"acessos" | "auditoria" | "privacidade" | "retencao">("acessos");
  const [selectedEventType, setSelectedEventType] = useState<string>("todos");
  const [auditLogs, setAuditLogs] = useState<GovernanceAuditRecord[]>(initialAuditLogs);
  const [accessLogs] = useState<IndividualAccessRecord[]>(initialAccessLogs);
  const [accessSearch, setAccessSearch] = useState("");
  const [isPending, startTransition] = useTransition();
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Estados da Anonimização
  const [selectedStudentForAnon, setSelectedStudentForAnon] = useState<string>("");
  const [anonReason, setAnonReason] = useState<string>("Solicitação formal de discente com base no Art. 18 da LGPD.");
  const [isAnonModalOpen, setIsAnonModalOpen] = useState(false);

  // Estados do Encerramento
  const [archiveReason, setArchiveReason] = useState<string>("Término de convênio institucional.");
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);

  // Modal de Dicionário de Dados Exportado
  const [exportedDict, setExportedDict] = useState<
    Array<{ fieldName: string; dataType: string; description: string; legalBase: string }> | null
  >(null);

  // Filtro de logs de auditoria
  const filteredAuditLogs = selectedEventType === "todos"
    ? auditLogs
    : auditLogs.filter((log) => log.eventType === selectedEventType);

  // Filtro de logs de acesso individual
  const filteredAccessLogs = accessLogs.filter((log) => {
    if (!accessSearch) return true;
    const term = accessSearch.toLowerCase();
    return (
      log.studentName?.toLowerCase().includes(term) ||
      log.accessedByName?.toLowerCase().includes(term) ||
      log.studentRegistration?.toLowerCase().includes(term) ||
      log.context?.toLowerCase().includes(term)
    );
  });

  const handleExportAccessLogs = () => {
    startTransition(async () => {
      const res = await exportAuditedDataAction({
        institutionId: institution.id,
        exportType: "executive_report",
        targetTitle: "Log de Acessos a Dados Individuais (LGPD)",
        rowsCount: filteredAccessLogs.length,
        purpose: "Auditoria interna de governança e proteção de dados",
      });

      if (res.success) {
        setExportedDict(res.dictionary);
        setFeedbackMessage(res.message);

        // Dispara download do CSV no navegador
        const headers = ["ID", "Data_Hora", "Acessado_Por", "Papel", "Discente_Acessado", "Contexto", "Justificativa"];
        const rows = filteredAccessLogs.map((l) => [
          l.id,
          l.createdAt,
          l.accessedByName,
          l.accessedByRole,
          l.studentName || l.studentUserId,
          l.context,
          l.justification || "",
        ]);

        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.map((c) => `"${c}"`).join(","))].join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `auditoria_acessos_${institution.id}_${new Date().toISOString().split("T")[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    });
  };

  const handleConfirmAnon = () => {
    if (!selectedStudentForAnon) return;
    startTransition(async () => {
      const res = await anonymizeStudentDataAction({
        institutionId: institution.id,
        studentUserId: selectedStudentForAnon,
        reason: anonReason,
      });

      setIsAnonModalOpen(false);
      setFeedbackMessage(res.message);

      if (res.success) {
        // Atualiza a lista local de logs
        const newLog: GovernanceAuditRecord = {
          id: `log-anon-${Date.now()}`,
          institutionId: institution.id,
          eventType: "anonimizacao_aluno",
          performedBy: "usr-dirigente",
          performedByName: "Dirigente Institucional",
          performedByRole: "dirigente",
          targetId: selectedStudentForAnon,
          targetLabel: "Estudante Desidentificado",
          details: { reason: anonReason },
          createdAt: new Date().toISOString(),
        };
        setAuditLogs((prev) => [newLog, ...prev]);
      }
    });
  };

  const handleConfirmArchive = () => {
    startTransition(async () => {
      const res = await archiveInstitutionAction({
        institutionId: institution.id,
        reason: archiveReason,
      });

      setIsArchiveModalOpen(false);
      setFeedbackMessage(res.message);
    });
  };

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
              Conformidade LGPD &amp; Segurança Regulatória
            </span>
          </div>
          <h1 style={{ fontSize: "22px", fontWeight: 700, margin: "0 0 4px", color: "var(--heading-color)" }}>
            Governança, Privacidade e Auditoria
          </h1>
          <p style={{ margin: 0, fontSize: "13px", color: "var(--chumbo)" }}>
            Painel exclusivo da direção para fiscalização de acessos a dados individuais de alunos,
            trilha imutável de eventos operacionais e rotinas de retenção e conformidade.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span
            style={{
              fontSize: "11px",
              padding: "6px 12px",
              borderRadius: "8px",
              border: "1px solid var(--card-border)",
              background: "var(--input-bg)",
              fontFamily: "monospace",
              color: "var(--chumbo)",
            }}
          >
            Trilha: PostgreSQL Imutável (Trigger-protected)
          </span>
        </div>
      </div>

      {/* Abas de Navegação Limpas */}
      <div style={{ display: "flex", gap: "24px", borderBottom: "1px solid var(--card-border)", marginBottom: "20px", overflowX: "auto" }}>
        {[
          { id: "acessos", label: "Acessos a Dados Individuais" },
          { id: "auditoria", label: "Trilha de Auditoria Imutável" },
          { id: "privacidade", label: "Privacidade & Dados" },
          { id: "retencao", label: "Retenção, Anonimização & Exclusão" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as "acessos" | "auditoria" | "privacidade" | "retencao")}
            style={{
              padding: "10px 4px",
              fontSize: "13px",
              fontWeight: activeTab === tab.id ? 700 : 500,
              color: activeTab === tab.id ? "var(--pulso)" : "var(--chumbo)",
              borderBottom: activeTab === tab.id ? "2px solid var(--pulso)" : "2px solid transparent",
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

      {/* Feedback contextual */}
      {feedbackMessage && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between">
          <span>{feedbackMessage}</span>
          <button onClick={() => setFeedbackMessage(null)} className="text-xs hover:underline">
            Fechar
          </button>
        </div>
      )}

      {/* ── ABA 1: CONSULTA AO REGISTRO DE ACESSO A DADOS INDIVIDUAIS ── */}
      {activeTab === "acessos" && (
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
              <h2 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                Registro de Acessos a Perfis Individuais
              </h2>
              <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                Histórico auditado de todas as visualizações a dados sensíveis de discentes por docentes e gestores
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <input
                type="text"
                placeholder="Buscar por discente ou autor..."
                value={accessSearch}
                onChange={(e) => setAccessSearch(e.target.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: "10px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  color: "var(--heading-color)",
                  fontSize: "12px",
                  width: "224px",
                  maxWidth: "100%",
                }}
              />
              <button
                onClick={handleExportAccessLogs}
                disabled={isPending}
                style={{
                  padding: "8px 14px",
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  fontWeight: 600,
                  fontSize: "12px",
                  cursor: isPending ? "not-allowed" : "pointer",
                  opacity: isPending ? 0.6 : 1,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  flexShrink: 0,
                }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Exportar com Dicionário
              </button>
            </div>
          </div>

          <div style={{ overflowX: "auto", border: "1px solid var(--card-border)", borderRadius: "12px" }}>
            <table style={{ width: "100%", textAlign: "left", fontSize: "12px", borderCollapse: "collapse" }}>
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
                  <th style={{ padding: "11px 12px", fontWeight: 700 }}>Data / Hora</th>
                  <th style={{ padding: "11px 12px", fontWeight: 700 }}>Autor do Acesso</th>
                  <th style={{ padding: "11px 12px", fontWeight: 700 }}>Papel</th>
                  <th style={{ padding: "11px 12px", fontWeight: 700 }}>Estudante Acessado</th>
                  <th style={{ padding: "11px 12px", fontWeight: 700 }}>Contexto</th>
                  <th style={{ padding: "11px 12px", fontWeight: 700 }}>Justificativa Acadêmica</th>
                </tr>
              </thead>
              <tbody>
                {filteredAccessLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: "32px 16px", textAlign: "center", color: "var(--chumbo)", fontSize: "12px" }}>
                      Nenhum registro de acesso individual localizado para os critérios informados.
                    </td>
                  </tr>
                ) : (
                  filteredAccessLogs.map((log, idx) => (
                    <tr key={log.id} style={{ borderTop: idx > 0 ? "1px solid var(--card-border)" : "none" }}>
                      <td style={{ padding: "12px", color: "var(--chumbo)", fontFamily: "monospace", whiteSpace: "nowrap" }}>
                        {new Date(log.createdAt).toLocaleString("pt-BR")}
                      </td>
                      <td style={{ padding: "12px", fontWeight: 600, color: "var(--heading-color)" }}>
                        {log.accessedByName}
                      </td>
                      <td style={{ padding: "12px" }}>
                        <span
                          style={{
                            padding: "3px 8px",
                            borderRadius: "6px",
                            fontSize: "10px",
                            textTransform: "uppercase",
                            fontWeight: 700,
                            background: "var(--input-bg)",
                            border: "1px solid var(--card-border)",
                            color: "var(--heading-color)",
                          }}
                        >
                          {log.accessedByRole}
                        </span>
                      </td>
                      <td style={{ padding: "12px", fontWeight: 600, color: "var(--heading-color)" }}>
                        {log.studentName || log.studentUserId}
                      </td>
                      <td style={{ padding: "12px", color: "var(--chumbo)" }}>
                        {log.context}
                      </td>
                      <td style={{ padding: "12px", color: "var(--chumbo)", fontStyle: "italic" }}>
                        {log.justification || "Acompanhamento formativo"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── ABA 2: TRILHA DE AUDITORIA IMUTÁVEL ── */}
      {activeTab === "auditoria" && (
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
              <h2 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                Trilha de Auditoria Imutável do Sistema
              </h2>
              <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                Eventos críticos protegidos por trigger no banco contra alteração ou exclusão
              </p>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ fontSize: "12px", color: "var(--chumbo)", fontWeight: 500 }}>Filtrar por Evento:</span>
              <select
                value={selectedEventType}
                onChange={(e) => setSelectedEventType(e.target.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: "10px",
                  border: "1px solid var(--card-border)",
                  background: "var(--input-bg)",
                  color: "var(--heading-color)",
                  fontSize: "12px",
                  fontWeight: 600,
                }}
              >
                <option value="todos">Todos os Eventos ({auditLogs.length})</option>
                {Object.entries(AUDIT_EVENT_LABELS).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ overflowX: "auto", border: "1px solid var(--card-border)", borderRadius: "12px" }}>
            <table style={{ width: "100%", textAlign: "left", fontSize: "12px", borderCollapse: "collapse" }}>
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
                  <th style={{ padding: "11px 12px", fontWeight: 700 }}>Data / Hora</th>
                  <th style={{ padding: "11px 12px", fontWeight: 700 }}>Evento Auditado</th>
                  <th style={{ padding: "11px 12px", fontWeight: 700 }}>Responsável</th>
                  <th style={{ padding: "11px 12px", fontWeight: 700 }}>Alvo da Ação</th>
                  <th style={{ padding: "11px 12px", fontWeight: 700 }}>Detalhes e Parâmetros</th>
                </tr>
              </thead>
              <tbody>
                {filteredAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: "32px 16px", textAlign: "center", color: "var(--chumbo)", fontSize: "12px" }}>
                      Nenhum evento registrado para o filtro selecionado.
                    </td>
                  </tr>
                ) : (
                  filteredAuditLogs.map((log, idx) => {
                    const eventMeta = AUDIT_EVENT_LABELS[log.eventType] || { label: log.eventType, severity: "info" };
                    const sevBg =
                      eventMeta.severity === "critical"
                        ? "rgba(244, 63, 94, 0.12)"
                        : eventMeta.severity === "warning"
                        ? "rgba(245, 158, 11, 0.14)"
                        : "rgba(37, 99, 235, 0.12)";
                    const sevColor =
                      eventMeta.severity === "critical"
                        ? "#BE123C"
                        : eventMeta.severity === "warning"
                        ? "#B45309"
                        : "#2563EB";
                    return (
                      <tr key={log.id} style={{ borderTop: idx > 0 ? "1px solid var(--card-border)" : "none" }}>
                        <td style={{ padding: "12px", color: "var(--chumbo)", fontFamily: "monospace", whiteSpace: "nowrap" }}>
                          {new Date(log.createdAt).toLocaleString("pt-BR")}
                        </td>
                        <td style={{ padding: "12px" }}>
                          <span
                            style={{
                              padding: "3px 8px",
                              borderRadius: "6px",
                              fontSize: "10px",
                              fontWeight: 700,
                              background: sevBg,
                              color: sevColor,
                            }}
                          >
                            {eventMeta.label}
                          </span>
                        </td>
                        <td style={{ padding: "12px" }}>
                          <div style={{ fontWeight: 600, color: "var(--heading-color)" }}>{log.performedByName}</div>
                          <div style={{ fontSize: "10px", color: "var(--chumbo)", textTransform: "uppercase" }}>{log.performedByRole}</div>
                        </td>
                        <td style={{ padding: "12px", fontWeight: 600, color: "var(--heading-color)" }}>
                          {log.targetLabel || log.targetId || "Institucional"}
                        </td>
                        <td className="max-w-xs truncate" style={{ padding: "12px", fontFamily: "monospace", fontSize: "11px", color: "var(--chumbo)" }}>
                          {JSON.stringify(log.details)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── ABA 3: POLÍTICA DE PRIVACIDADE E DADOS (TEXTO EDITÁVEL) ── */}
      {activeTab === "privacidade" && (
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
          <div style={{ borderBottom: "1px solid var(--card-border)", paddingBottom: "14px" }}>
            <h2 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
              Política de Privacidade e Governança de Dados da Instituição
            </h2>
            <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "4px", marginBottom: 0 }}>
              Transparência pública sobre a coleta, finalidades educacionais, permissões e diretrizes de sigilo
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {PRIVACY_AND_DATA_POLICY_SECTIONS.map((sec) => (
              <div
                key={sec.id}
                style={{
                  padding: "16px 18px",
                  border: "1px solid var(--card-border)",
                  borderRadius: "12px",
                  background: "var(--input-bg)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                  <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                    {sec.title}
                  </h3>
                  <span
                    style={{
                      fontSize: "10px",
                      fontFamily: "monospace",
                      fontWeight: 700,
                      padding: "3px 8px",
                      borderRadius: "6px",
                      background: "rgba(245, 158, 11, 0.14)",
                      color: "#B45309",
                      border: "1px solid rgba(245, 158, 11, 0.3)",
                    }}
                  >
                    {sec.responsibleLegalNote}
                  </span>
                </div>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", lineHeight: 1.6, margin: 0 }}>
                  {sec.content}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── ABA 4: RETENÇÃO, ANONIMIZAÇÃO E ENCERRAMENTO ── */}
      {activeTab === "retencao" && (
        <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: "20px" }}>
          {/* Card 1: Anonimização de Estudante */}
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "22px 24px",
              boxShadow: "var(--card-shadow)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "16px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "10px",
                    background: "var(--pulso-dim)",
                    color: "var(--pulso)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </div>
                <div>
                  <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                    Anonimização a Pedido (LGPD Art. 18)
                  </h3>
                  <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "2px", marginBottom: 0 }}>
                    Desidentificação permanente dos dados pessoais de um discente
                  </p>
                </div>
              </div>

              <p style={{ fontSize: "12px", color: "var(--chumbo)", lineHeight: 1.6, margin: 0 }}>
                Esta ação desassocia de forma irreversível o nome, e-mail e RA do estudante da base de dados.
                Os registros de respostas e médias numéricas são mantidos anonimizados para preservar o
                histórico psicométrico e a curva de notas da turma.
              </p>
            </div>

            <div>
              <button
                onClick={() => setIsAnonModalOpen(true)}
                style={{
                  padding: "9px 16px",
                  borderRadius: "10px",
                  border: "none",
                  background: "#D97706",
                  color: "#FFFFFF",
                  fontWeight: 600,
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                Iniciar Anonimização de Estudante
              </button>
            </div>
          </div>

          {/* Card 2: Encerramento de Instituição */}
          <div
            style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "22px 24px",
              boxShadow: "var(--card-shadow)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "16px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "10px",
                    background: "rgba(244, 63, 94, 0.12)",
                    color: "#E11D48",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <line x1="9" y1="9" x2="15" y2="15" />
                    <line x1="15" y1="9" x2="9" y2="15" />
                  </svg>
                </div>
                <div>
                  <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                    Encerramento e Arquivamento Institucional
                  </h3>
                  <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "2px", marginBottom: 0 }}>
                    Inativação de contrato com exportação integral do acervo
                  </p>
                </div>
              </div>

              <p style={{ fontSize: "12px", color: "var(--chumbo)", lineHeight: 1.6, margin: 0 }}>
                Gera o manifesto completo de auditoria e exporta todas as avaliações, folhas corrigidas e
                provas geradas em arquivo criptografado para custódia da instituição, inativando o acesso
                operacional da faculdade na plataforma.
              </p>
            </div>

            <div>
              <button
                onClick={() => setIsArchiveModalOpen(true)}
                style={{
                  padding: "9px 16px",
                  borderRadius: "10px",
                  border: "none",
                  background: "#E11D48",
                  color: "#FFFFFF",
                  fontWeight: 600,
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                Exportar Acervo e Encerrar Instituição
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL DE ANONIMIZAÇÃO ── */}
      {isAnonModalOpen && (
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
              maxWidth: "460px",
              width: "100%",
              padding: "24px",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <h3 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
              Confirmar Anonimização de Estudante
            </h3>
            <p style={{ fontSize: "12px", color: "var(--chumbo)", lineHeight: 1.55, margin: 0 }}>
              Selecione o estudante que formalizou o pedido de anonimização com base na LGPD.
            </p>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Selecione o Estudante:
              </label>
              <select
                value={selectedStudentForAnon}
                onChange={(e) => setSelectedStudentForAnon(e.target.value)}
                style={{ width: "100%", padding: "9px 12px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
              >
                <option value="">Selecione...</option>
                {studentsList.map((s) => (
                  <option key={s.userId} value={s.userId}>
                    {s.name} ({s.registration})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Justificativa / Protocolo Formal:
              </label>
              <textarea
                rows={2}
                value={anonReason}
                onChange={(e) => setAnonReason(e.target.value)}
                style={{ width: "100%", padding: "9px 12px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "12px", borderTop: "1px solid var(--card-border)" }}>
              <button
                type="button"
                onClick={() => setIsAnonModalOpen(false)}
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
                disabled={!selectedStudentForAnon || isPending}
                onClick={handleConfirmAnon}
                style={{
                  padding: "8px 16px",
                  background: "#D97706",
                  color: "#FFFFFF",
                  borderRadius: "10px",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: !selectedStudentForAnon || isPending ? "not-allowed" : "pointer",
                  opacity: !selectedStudentForAnon || isPending ? 0.55 : 1,
                }}
              >
                {isPending ? "Processando..." : "Confirmar e Anonimizar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL DE ENCERRAMENTO ── */}
      {isArchiveModalOpen && (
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
              maxWidth: "460px",
              width: "100%",
              padding: "24px",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <h3 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
              Encerrar Instituição e Custodiar Acervo
            </h3>
            <p style={{ fontSize: "12px", color: "var(--chumbo)", lineHeight: 1.55, margin: 0 }}>
              O encerramento gerará o arquivo com todo o histórico avaliativo e marcará a instituição como inativa.
            </p>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "var(--heading-color)", display: "block", marginBottom: "6px" }}>
                Motivo do Encerramento:
              </label>
              <textarea
                rows={2}
                value={archiveReason}
                onChange={(e) => setArchiveReason(e.target.value)}
                style={{ width: "100%", padding: "9px 12px", border: "1px solid var(--card-border)", borderRadius: "10px", background: "var(--input-bg)", fontSize: "12px", color: "var(--heading-color)" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "12px", borderTop: "1px solid var(--card-border)" }}>
              <button
                type="button"
                onClick={() => setIsArchiveModalOpen(false)}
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
                disabled={isPending}
                onClick={handleConfirmArchive}
                style={{
                  padding: "8px 16px",
                  background: "#E11D48",
                  color: "#FFFFFF",
                  borderRadius: "10px",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: isPending ? "not-allowed" : "pointer",
                  opacity: isPending ? 0.55 : 1,
                }}
              >
                {isPending ? "Exportando..." : "Confirmar Encerramento"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL DO DICIONÁRIO DE DADOS EXPORTADO ── */}
      {exportedDict && (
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
              maxWidth: "580px",
              width: "100%",
              padding: "24px",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              maxHeight: "85vh",
              overflowY: "auto",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--card-border)", paddingBottom: "14px", gap: "12px" }}>
              <div>
                <h3 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: 0 }}>
                  Dicionário de Dados da Exportação
                </h3>
                <p style={{ fontSize: "12px", color: "var(--chumbo)", marginTop: "3px", marginBottom: 0 }}>
                  Estrutura técnica e base legal dos campos exportados
                </p>
              </div>
              <button
                onClick={() => setExportedDict(null)}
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

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {exportedDict.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: "12px 14px",
                    border: "1px solid var(--card-border)",
                    borderRadius: "10px",
                    background: "var(--input-bg)",
                    fontSize: "12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontFamily: "monospace", fontWeight: 700, color: "var(--heading-color)" }}>
                    <span>{item.fieldName}</span>
                    <span style={{ fontSize: "10px", color: "var(--chumbo)" }}>{item.dataType}</span>
                  </div>
                  <p style={{ color: "var(--chumbo)", margin: 0, lineHeight: 1.45 }}>{item.description}</p>
                  <div style={{ fontSize: "10px", color: "var(--pulso)", paddingTop: "2px" }}>
                    <strong>Base Legal:</strong> {item.legalBase}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: "12px", borderTop: "1px solid var(--card-border)" }}>
              <button
                onClick={() => setExportedDict(null)}
                style={{
                  padding: "8px 16px",
                  background: "var(--pulso)",
                  color: "#FFFFFF",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "10px",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── RODAPÉ PADRONIZADO BASE / PERÍODO / FONTE ── */}
      <div
        style={{
          marginTop: "20px",
          background: "var(--card-bg)",
          border: "1px solid var(--card-border)",
          borderRadius: "12px",
          padding: "14px 18px",
          fontSize: "12px",
          color: "var(--chumbo)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
          <span><strong>Base:</strong> Auditoria integral de governança ({accessLogs.length} acessos individuais monitorados)</span>
          <span>·</span>
          <span><strong>Período:</strong> Semestre Letivo 2026.1</span>
          <span>·</span>
          <span><strong>Fonte:</strong> Tabelas imutáveis b2b_governance_audit_logs e individual_access_log</span>
        </div>
        <div>
          Conformidade LGPD Art. 18 / 37
        </div>
      </div>
    </div>
  );
}
