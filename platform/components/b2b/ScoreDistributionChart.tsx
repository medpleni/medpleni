"use client";

import React from "react";
import type { ScoreDistributionBucket } from "@/lib/b2b/results";

export interface ScoreDistributionChartProps {
  distribution: ScoreDistributionBucket[];
  cutScore: number;
  medianScore: number;
  minScore: number;
  maxScore: number;
  p10?: number;
  p25?: number;
  p75?: number;
  p90?: number;
  totalPresent: number;
  title?: string;
  subtitle?: string;
  footerBase?: string;
  footerPeriod?: string;
  footerSource?: string;
}

export default function ScoreDistributionChart({
  distribution,
  cutScore,
  medianScore,
  minScore,
  maxScore,
  p10,
  p25,
  p75,
  p90,
  totalPresent,
  title = "Curva de Distribuição das Notas (Faixas de 5 Pontos)",
  subtitle,
  footerBase,
  footerPeriod,
  footerSource,
}: ScoreDistributionChartProps) {
  const effectiveSubtitle =
    subtitle ||
    `Distribuição de frequência dos alunos presentes. Linha de referência no corte institucional de ${cutScore}% e mediana indicada.`;

  const maxCount = Math.max(...distribution.map((b) => b.count), 1);

  return (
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
          gap: "8px",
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
            {title}
          </h2>
          <p style={{ fontSize: "12px", color: "var(--chumbo)", margin: "4px 0 0" }}>
            {effectiveSubtitle}
          </p>
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "12px",
            fontSize: "12px",
            color: "var(--chumbo)",
            fontFamily: "'IBM Plex Mono', monospace",
          }}
        >
          <span>
            Mínima: <strong style={{ color: "var(--heading-color)" }}>{minScore}%</strong>
          </span>
          <span>
            Máxima: <strong style={{ color: "var(--heading-color)" }}>{maxScore}%</strong>
          </span>
        </div>
      </div>

      {/* Aviso de amostra pequena (< 10 alunos) */}
      {totalPresent > 0 && totalPresent < 10 && (
        <div
          style={{
            marginBottom: "16px",
            padding: "10px 14px",
            borderRadius: "8px",
            background: "rgba(245, 158, 11, 0.1)",
            border: "1px solid rgba(245, 158, 11, 0.35)",
            color: "#B45309",
            fontSize: "12px",
          }}
        >
          <strong>Amostra pequena (n = {totalPresent} alunos):</strong> com menos de 10 alunos
          presentes, a curva de distribuição e os percentis apresentam alta oscilação estatística.
        </div>
      )}

      {totalPresent === 0 ? (
        <div
          style={{
            padding: "40px 20px",
            textAlign: "center",
            fontSize: "12px",
            color: "var(--chumbo)",
            border: "1px dashed var(--card-border)",
            borderRadius: "10px",
            background: "var(--input-bg)",
          }}
        >
          Sem dados de notas finalizadas para exibir a curva de distribuição.
        </div>
      ) : (
        <>
          {/* Faixa de Percentis e Mediana */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
              gap: "10px",
              marginBottom: "18px",
            }}
          >
            {[
              { label: "P10", value: p10 !== undefined ? `${p10}%` : "—", highlight: false },
              { label: "P25", value: p25 !== undefined ? `${p25}%` : "—", highlight: false },
              { label: "Mediana (P50)", value: `${medianScore}%`, highlight: true },
              { label: "P75", value: p75 !== undefined ? `${p75}%` : "—", highlight: false },
              { label: "P90", value: p90 !== undefined ? `${p90}%` : "—", highlight: false },
            ].map((item) => (
              <div
                key={item.label}
                style={{
                  borderRadius: "10px",
                  border: item.highlight
                    ? "1px solid rgba(245, 158, 11, 0.45)"
                    : "1px solid var(--card-border)",
                  background: item.highlight
                    ? "rgba(245, 158, 11, 0.08)"
                    : "var(--input-bg)",
                  padding: "10px 12px",
                  textAlign: "center",
                }}
              >
                <div
                  style={{
                    fontSize: "10px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    color: item.highlight ? "#B45309" : "var(--chumbo)",
                  }}
                >
                  {item.label}
                </div>
                <div
                  style={{
                    fontSize: "16px",
                    fontWeight: 800,
                    marginTop: "2px",
                    fontFamily: "'IBM Plex Mono', monospace",
                    color: item.highlight ? "#B45309" : "var(--heading-color)",
                  }}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {/* Histograma em 20 Faixas */}
          <div
            style={{
              height: "220px",
              width: "100%",
              display: "flex",
              alignItems: "flex-end",
              gap: "6px",
              paddingTop: "28px",
              paddingBottom: "8px",
              paddingLeft: "4px",
              paddingRight: "4px",
              borderBottom: "1px solid var(--card-border)",
              overflowX: "auto",
            }}
          >
            {distribution.map((bucket) => {
              const heightPercent = Math.max(6, Math.round((bucket.count / maxCount) * 100));
              const isCutLine =
                bucket.isCutScoreBucket ||
                (cutScore >= bucket.min &&
                  cutScore <= bucket.max &&
                  bucket.min === Math.floor(cutScore / 5) * 5);
              const isBelowCut = bucket.max <= cutScore;

              return (
                <div
                  key={bucket.index}
                  className="group"
                  style={{
                    flex: "1 1 0%",
                    minWidth: "28px",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "flex-end",
                    alignItems: "center",
                    position: "relative",
                  }}
                >
                  {/* Linha do corte institucional */}
                  {isCutLine && (
                    <div
                      style={{
                        position: "absolute",
                        top: "-18px",
                        bottom: 0,
                        left: 0,
                        width: "2px",
                        background: "#E11D48",
                        zIndex: 10,
                      }}
                      title={`Linha do Corte (${cutScore}%)`}
                    >
                      <span
                        style={{
                          position: "absolute",
                          top: "-16px",
                          left: "-12px",
                          fontSize: "9px",
                          fontWeight: 700,
                          color: "#E11D48",
                          background: "rgba(225, 29, 72, 0.1)",
                          padding: "1px 5px",
                          borderRadius: "4px",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Corte {cutScore}%
                      </span>
                    </div>
                  )}

                  {/* Marcador de Mediana */}
                  {bucket.isMedianBucket && (
                    <div
                      style={{
                        position: "absolute",
                        top: "-22px",
                        fontSize: "9px",
                        fontWeight: 700,
                        color: "#B45309",
                        background: "rgba(245, 158, 11, 0.14)",
                        padding: "1px 5px",
                        borderRadius: "4px",
                        border: "1px solid rgba(245, 158, 11, 0.4)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      Mediana
                    </div>
                  )}

                  {/* Valor no topo da coluna */}
                  {bucket.count > 0 && (
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        color: "var(--chumbo)",
                        marginBottom: "4px",
                        fontFamily: "'IBM Plex Mono', monospace",
                      }}
                    >
                      {bucket.count}
                    </span>
                  )}

                  {/* Barra */}
                  <div
                    style={{
                      height: `${heightPercent}%`,
                      width: "100%",
                      borderRadius: "4px 4px 0 0",
                      background: isBelowCut
                        ? "rgba(244, 63, 94, 0.35)"
                        : "rgba(16, 185, 129, 0.4)",
                      border: bucket.isMedianBucket ? "2px solid #D97706" : "none",
                      transition: "all 0.2s ease",
                    }}
                    title={`${bucket.rangeLabel}: ${bucket.count} aluno(s) (${bucket.percentage}%)`}
                  />

                  {/* Rótulo da faixa */}
                  <span
                    style={{
                      fontSize: "9px",
                      fontWeight: 500,
                      color: "var(--chumbo)",
                      marginTop: "6px",
                      whiteSpace: "nowrap",
                      fontFamily: "'IBM Plex Mono', monospace",
                    }}
                  >
                    {bucket.min}
                  </span>
                </div>
              );
            })}
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              fontSize: "11px",
              color: "var(--chumbo)",
              marginTop: "12px",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "16px" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <span
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "2px",
                    background: "rgba(244, 63, 94, 0.45)",
                  }}
                />
                Abaixo do Corte (&lt; {cutScore}%)
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <span
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "2px",
                    background: "rgba(16, 185, 129, 0.5)",
                  }}
                />
                Proficiente (&ge; {cutScore}%)
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <span
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "2px",
                    border: "2px solid #D97706",
                  }}
                />
                Faixa da Mediana ({medianScore}%)
              </span>
            </div>
            {(footerBase || footerPeriod || footerSource) && (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px", fontSize: "10.5px" }}>
                {footerBase && <span>{footerBase}</span>}
                {footerPeriod && <span>· {footerPeriod}</span>}
                {footerSource && <span>· {footerSource}</span>}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
