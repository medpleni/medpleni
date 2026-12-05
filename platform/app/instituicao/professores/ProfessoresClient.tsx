"use client";

import React, { useState } from "react";
import {
  TeacherAdherenceSummary,
  TeacherAdherenceRecord,
} from "@/lib/b2b/docente";
import IndicatorFootnote from "@/components/b2b/IndicatorFootnote";

interface ProfessoresClientProps {
  summary: TeacherAdherenceSummary;
}

export default function ProfessoresClient({ summary }: ProfessoresClientProps) {
  const [filterStatus, setFilterStatus] = useState<
    "todos" | "active" | "inactive_30_days" | "never_accessed"
  >("todos");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredTeachers = summary.teachers.filter((t) => {
    if (filterStatus !== "todos" && t.activityStatus !== filterStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = t.name.toLowerCase().includes(q);
      const matchEmail = t.email.toLowerCase().includes(q);
      const matchClass = t.assignedClasses.some((c) => c.toLowerCase().includes(q));
      if (!matchName && !matchEmail && !matchClass) return false;
    }
    return true;
  });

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
              Adesão dos Professores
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
              Gestão Acadêmica · Adesão Docente
            </span>
          </div>
          <p style={{ margin: 0, fontSize: "13px", color: "var(--chumbo)" }}>
            Métricas de engajamento e adesão do corpo docente ao ecossistema MedPleni.
          </p>
        </div>
      </div>

      {/* AVISO METODOLÓGICO OBRIGATÓRIO (SPR nº 6) */}
      <div
        style={{
          background: "rgba(2, 132, 199, 0.08)",
          border: "1px solid rgba(2, 132, 199, 0.25)",
          borderRadius: "12px",
          padding: "16px 20px",
          display: "flex",
          alignItems: "flex-start",
          gap: "12px",
        }}
      >
        <span style={{ fontSize: "16px", marginTop: "2px", flexShrink: 0 }}>ℹ️</span>
        <div style={{ fontSize: "12px", lineHeight: 1.6, color: "var(--chumbo)" }}>
          <strong style={{ color: "var(--heading-color)" }}>Aviso de Interpretação Institucional:</strong> Este painel reflete exclusivamente
          indicadores de <strong>uso e adesão à ferramenta na plataforma</strong> (último login,
          provas montadas, retestes e submissão de questões), e <strong>não</strong> constitui uma
          avaliação de desempenho pedagógico, competência técnica ou mérito docente.
        </div>
      </div>

      {/* 4 Cards de Resumo */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
        <div
          onClick={() => setFilterStatus("todos")}
          style={{
            background: "var(--card-bg)",
            border: filterStatus === "todos" ? "2px solid var(--pulso)" : "1px solid var(--card-border)",
            borderRadius: "12px",
            padding: "16px 20px",
            boxShadow: "var(--card-shadow)",
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--chumbo)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
            Cadastrados
          </span>
          <span style={{ fontSize: "24px", fontWeight: 800, color: "var(--heading-color)", marginTop: "4px", display: "block" }}>
            {summary.totalRegistered}
          </span>
          <span style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "2px", display: "block" }}>
            Docentes no sistema
          </span>
        </div>

        <div
          onClick={() => setFilterStatus("active")}
          style={{
            background: "var(--card-bg)",
            border: filterStatus === "active" ? "2px solid #16A34A" : "1px solid var(--card-border)",
            borderRadius: "12px",
            padding: "16px 20px",
            boxShadow: "var(--card-shadow)",
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <span style={{ fontSize: "11px", fontWeight: 600, color: "#16A34A", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
            Ativos no Período
          </span>
          <span style={{ fontSize: "24px", fontWeight: 800, color: "#16A34A", marginTop: "4px", display: "block" }}>
            {summary.activeInPeriod}
          </span>
          <span style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "2px", display: "block" }}>
            Acesso nos últimos 30 dias
          </span>
        </div>

        <div
          onClick={() => setFilterStatus("inactive_30_days")}
          style={{
            background: "var(--card-bg)",
            border: filterStatus === "inactive_30_days" ? "2px solid #D97706" : "1px solid var(--card-border)",
            borderRadius: "12px",
            padding: "16px 20px",
            boxShadow: "var(--card-shadow)",
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <span style={{ fontSize: "11px", fontWeight: 600, color: "#D97706", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
            Sem Acesso 30+ Dias
          </span>
          <span style={{ fontSize: "24px", fontWeight: 800, color: "#D97706", marginTop: "4px", display: "block" }}>
            {summary.inactiveOver30Days}
          </span>
          <span style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "2px", display: "block" }}>
            Demanda contato da coordenação
          </span>
        </div>

        <div
          onClick={() => setFilterStatus("never_accessed")}
          style={{
            background: "var(--card-bg)",
            border: filterStatus === "never_accessed" ? "2px solid #DC2626" : "1px solid var(--card-border)",
            borderRadius: "12px",
            padding: "16px 20px",
            boxShadow: "var(--card-shadow)",
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <span style={{ fontSize: "11px", fontWeight: 600, color: "#DC2626", textTransform: "uppercase", letterSpacing: "0.05em", display: "block" }}>
            Nunca Acessaram
          </span>
          <span style={{ fontSize: "24px", fontWeight: 800, color: "#DC2626", marginTop: "4px", display: "block" }}>
            {summary.neverAccessed}
          </span>
          <span style={{ fontSize: "11px", color: "var(--chumbo)", marginTop: "2px", display: "block" }}>
            Pendente onboarding inicial
          </span>
        </div>
      </div>

      {/* Barra de Filtros e Busca */}
      <div
        style={{
          marginTop: "18px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          borderRadius: "14px",
          border: "1px solid var(--card-border)",
          background: "var(--card-bg)",
          padding: "14px 18px",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <button
            onClick={() => setFilterStatus("todos")}
            style={{
              borderRadius: "8px",
              padding: "6px 12px",
              fontSize: "12px",
              fontWeight: 600,
              border: filterStatus === "todos" ? "none" : "1px solid var(--card-border)",
              background: filterStatus === "todos" ? "var(--pulso)" : "var(--input-bg)",
              color: filterStatus === "todos" ? "#FFFFFF" : "var(--chumbo)",
              cursor: "pointer",
            }}
          >
            Todos ({summary.totalRegistered})
          </button>
          <button
            onClick={() => setFilterStatus("active")}
            style={{
              borderRadius: "8px",
              padding: "6px 12px",
              fontSize: "12px",
              fontWeight: 600,
              border: filterStatus === "active" ? "none" : "1px solid var(--card-border)",
              background: filterStatus === "active" ? "#059669" : "var(--input-bg)",
              color: filterStatus === "active" ? "#FFFFFF" : "var(--chumbo)",
              cursor: "pointer",
            }}
          >
            Ativos ({summary.activeInPeriod})
          </button>
          <button
            onClick={() => setFilterStatus("inactive_30_days")}
            style={{
              borderRadius: "8px",
              padding: "6px 12px",
              fontSize: "12px",
              fontWeight: 600,
              border: filterStatus === "inactive_30_days" ? "none" : "1px solid var(--card-border)",
              background: filterStatus === "inactive_30_days" ? "#D97706" : "var(--input-bg)",
              color: filterStatus === "inactive_30_days" ? "#FFFFFF" : "var(--chumbo)",
              cursor: "pointer",
            }}
          >
            Sem Acesso 30+ Dias ({summary.inactiveOver30Days})
          </button>
          <button
            onClick={() => setFilterStatus("never_accessed")}
            style={{
              borderRadius: "8px",
              padding: "6px 12px",
              fontSize: "12px",
              fontWeight: 600,
              border: filterStatus === "never_accessed" ? "none" : "1px solid var(--card-border)",
              background: filterStatus === "never_accessed" ? "#DC2626" : "var(--input-bg)",
              color: filterStatus === "never_accessed" ? "#FFFFFF" : "var(--chumbo)",
              cursor: "pointer",
            }}
          >
            Nunca Acessaram ({summary.neverAccessed})
          </button>
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar professor ou turma..."
          style={{
            borderRadius: "10px",
            border: "1px solid var(--card-border)",
            background: "var(--input-bg)",
            padding: "8px 12px",
            fontSize: "12px",
            color: "var(--heading-color)",
            width: "260px",
            maxWidth: "100%",
          }}
        />
      </div>

      {/* Tabela de Professores */}
      <div
        style={{
          marginTop: "18px",
          borderRadius: "16px",
          border: "1px solid var(--card-border)",
          background: "var(--card-bg)",
          boxShadow: "var(--card-shadow)",
          overflow: "hidden",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", fontSize: "12px", textAlign: "left", minWidth: "850px", borderCollapse: "collapse" }}>
            <thead
              style={{
                background: "var(--table-header-bg, var(--input-bg))",
                color: "var(--chumbo)",
                borderBottom: "1px solid var(--card-border)",
              }}
            >
              <tr>
                <th style={{ padding: "12px 16px", fontWeight: 700 }}>Professor / E-mail</th>
                <th style={{ padding: "12px 12px", fontWeight: 700 }}>Turmas Atribuídas</th>
                <th style={{ padding: "12px 12px", fontWeight: 700, textAlign: "center" }}>Último Acesso</th>
                <th style={{ padding: "12px 12px", fontWeight: 700, textAlign: "center" }}>Provas Criadas</th>
                <th style={{ padding: "12px 12px", fontWeight: 700, textAlign: "center" }}>Provas Aplicadas</th>
                <th style={{ padding: "12px 12px", fontWeight: 700, textAlign: "center" }}>Alunos Alcançados</th>
                <th style={{ padding: "12px 12px", fontWeight: 700, textAlign: "center" }}>Questões ao Banco</th>
                <th style={{ padding: "12px 16px", fontWeight: 700, textAlign: "right" }}>Situação</th>
              </tr>
            </thead>
            <tbody>
              {filteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: "32px 16px", textAlign: "center", color: "var(--chumbo)", fontSize: "12px" }}>
                    Nenhum docente encontrado com o filtro atual.
                  </td>
                </tr>
              ) : (
                filteredTeachers.map((t, idx) => (
                  <tr
                    key={t.userId}
                    style={{
                      borderTop: idx > 0 ? "1px solid var(--card-border)" : "none",
                    }}
                  >
                    <td style={{ padding: "12px 16px", fontWeight: 600, color: "var(--heading-color)" }}>
                      <span style={{ fontWeight: 700, color: "var(--heading-color)", display: "block" }}>{t.name}</span>
                      <span style={{ fontSize: "11px", color: "var(--chumbo)", fontWeight: 400 }}>
                        {t.email}
                      </span>
                    </td>

                    <td style={{ padding: "12px 12px" }}>
                      {t.assignedClasses.length > 0 ? (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                          {t.assignedClasses.map((cls, cIdx) => (
                            <span
                              key={cIdx}
                              style={{
                                borderRadius: "6px",
                                background: "var(--input-bg)",
                                border: "1px solid var(--card-border)",
                                padding: "2px 8px",
                                fontSize: "10px",
                                fontWeight: 600,
                                color: "var(--heading-color)",
                              }}
                            >
                              {cls}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span style={{ color: "var(--chumbo)", fontStyle: "italic", fontSize: "11px" }}>
                          Sem turmas atribuídas
                        </span>
                      )}
                    </td>

                    <td style={{ padding: "12px 12px", textAlign: "center", color: "var(--chumbo)" }}>
                      {t.lastSignInAt ? (
                        <span>
                          {new Date(t.lastSignInAt).toLocaleDateString("pt-BR")}{" "}
                          <span style={{ fontSize: "10px", display: "block", opacity: 0.75 }}>
                            {new Date(t.lastSignInAt).toLocaleTimeString("pt-BR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </span>
                      ) : (
                        <span style={{ color: "#E11D48", fontWeight: 600, fontSize: "11px" }}>
                          Nunca acessou
                        </span>
                      )}
                    </td>

                    <td style={{ padding: "12px 12px", textAlign: "center", fontWeight: 700, color: "var(--heading-color)" }}>
                      {t.examsCreatedCount}
                    </td>

                    <td style={{ padding: "12px 12px", textAlign: "center", fontWeight: 700, color: "var(--heading-color)" }}>
                      {t.examsAppliedCount}
                    </td>

                    <td style={{ padding: "12px 12px", textAlign: "center", fontWeight: 700, color: "var(--heading-color)" }}>
                      {t.studentsReachedCount}
                    </td>

                    <td style={{ padding: "12px 12px", textAlign: "center", fontWeight: 700, color: "var(--heading-color)" }}>
                      {t.questionsSubmittedCount}
                    </td>

                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "3px 10px",
                          borderRadius: "9999px",
                          fontSize: "10px",
                          fontWeight: 700,
                          background:
                            t.activityStatus === "active"
                              ? "rgba(16, 185, 129, 0.12)"
                              : t.activityStatus === "inactive_30_days"
                              ? "rgba(245, 158, 11, 0.14)"
                              : "rgba(244, 63, 94, 0.12)",
                          color:
                            t.activityStatus === "active"
                              ? "#059669"
                              : t.activityStatus === "inactive_30_days"
                              ? "#B45309"
                              : "#BE123C",
                        }}
                      >
                        {t.activityStatus === "active"
                          ? "Ativo"
                          : t.activityStatus === "inactive_30_days"
                          ? "Inativo 30+ d"
                          : "Nunca acessou"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div style={{ borderTop: "1px solid var(--card-border)", background: "var(--input-bg)", padding: "12px 18px" }}>
          <IndicatorFootnote
            base="Membros com papel docente e escopos ativos"
            periodo="Semestre Letivo Atual"
            fonte="Gestão de Acessos e Auditoria MedPleni"
          />
        </div>
      </div>
    </div>
  );
}
