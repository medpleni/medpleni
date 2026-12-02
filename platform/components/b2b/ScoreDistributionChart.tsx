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
    <div className="bg-card border border-border rounded-xl p-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-bold text-foreground uppercase tracking-wider">
            {title}
          </h2>
          <p className="text-xs text-muted-foreground">{effectiveSubtitle}</p>
        </div>
        <div className="text-xs font-semibold text-muted-foreground flex flex-wrap items-center gap-3">
          <span>
            Nota Mínima: <strong className="text-foreground">{minScore}%</strong>
          </span>
          <span>
            Nota Máxima: <strong className="text-foreground">{maxScore}%</strong>
          </span>
        </div>
      </div>

      {/* Aviso de amostra pequena (< 10 alunos) */}
      {totalPresent > 0 && totalPresent < 10 && (
        <div className="mb-4 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300">
          <strong>Amostra pequena (n = {totalPresent} alunos):</strong> com menos de 10 alunos presentes, a curva de distribuição e os percentis apresentam alta oscilação estatística.
        </div>
      )}

      {totalPresent === 0 ? (
        <div className="py-12 text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg">
          Sem dados de notas finalizadas para exibir a curva de distribuição.
        </div>
      ) : (
        <>
          {/* Faixa de Percentis e Mediana */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
            <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-center">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase">P10</div>
              <div className="text-sm font-bold text-foreground">
                {p10 !== undefined ? `${p10}%` : "—"}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-center">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase">P25</div>
              <div className="text-sm font-bold text-foreground">
                {p25 !== undefined ? `${p25}%` : "—"}
              </div>
            </div>
            <div className="rounded-lg border border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-800 px-3 py-2 text-center">
              <div className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase">Mediana</div>
              <div className="text-sm font-bold text-amber-800 dark:text-amber-300">{medianScore}%</div>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-center">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase">P75</div>
              <div className="text-sm font-bold text-foreground">
                {p75 !== undefined ? `${p75}%` : "—"}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-center col-span-2 sm:col-span-1">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase">P90</div>
              <div className="text-sm font-bold text-foreground">
                {p90 !== undefined ? `${p90}%` : "—"}
              </div>
            </div>
          </div>

          {/* Histograma em 20 Faixas */}
          <div className="h-56 w-full flex items-end gap-1.5 pt-6 pb-2 px-1 border-b border-border overflow-x-auto">
            {distribution.map((bucket) => {
              const heightPercent = Math.max(6, Math.round((bucket.count / maxCount) * 100));
              const isCutLine = bucket.isCutScoreBucket || (cutScore >= bucket.min && cutScore <= bucket.max && bucket.min === Math.floor(cutScore / 5) * 5);
              const isBelowCut = bucket.max <= cutScore;

              return (
                <div
                  key={bucket.index}
                  className="flex-1 min-w-[28px] h-full flex flex-col justify-end items-center relative group"
                >
                  {/* Linha do corte institucional */}
                  {isCutLine && (
                    <div
                      className="absolute -top-4 bottom-0 left-0 w-0.5 bg-rose-500 z-10"
                      title={`Linha do Corte (${cutScore}%)`}
                    >
                      <span className="absolute -top-4 -left-3 text-[9px] font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/60 px-1 rounded whitespace-nowrap">
                        Corte {cutScore}%
                      </span>
                    </div>
                  )}

                  {/* Marcador de Mediana */}
                  {bucket.isMedianBucket && (
                    <div className="absolute -top-5 text-[9px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/60 px-1 rounded border border-amber-300 whitespace-nowrap">
                      Mediana
                    </div>
                  )}

                  {/* Valor no topo da coluna */}
                  {bucket.count > 0 && (
                    <span className="text-[10px] font-semibold text-muted-foreground mb-1">
                      {bucket.count}
                    </span>
                  )}

                  {/* Barra */}
                  <div
                    style={{ height: `${heightPercent}%` }}
                    className={`w-full rounded-t-sm transition-all duration-200 ${
                      isBelowCut
                        ? "bg-rose-200 dark:bg-rose-900/60 hover:bg-rose-300"
                        : "bg-emerald-200 dark:bg-emerald-900/60 hover:bg-emerald-300"
                    } ${bucket.isMedianBucket ? "ring-2 ring-amber-500" : ""}`}
                  />

                  {/* Rótulo da faixa */}
                  <span className="text-[9px] font-medium text-muted-foreground mt-1.5 -rotate-45 sm:rotate-0 whitespace-nowrap">
                    {bucket.min}
                  </span>

                  {/* Tooltip ao passar o mouse */}
                  <div className="absolute bottom-full mb-2 hidden group-hover:flex flex-col items-center bg-popover text-popover-foreground border border-border shadow-md rounded px-2 py-1 text-[11px] whitespace-nowrap z-20">
                    <span className="font-bold">{bucket.rangeLabel}</span>
                    <span>
                      {bucket.count} aluno(s) ({bucket.percentage}%)
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground mt-3">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-300 dark:bg-rose-900" />
                Abaixo do Corte (&lt; {cutScore}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-300 dark:bg-emerald-900" />
                Proficiente (&ge; {cutScore}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm border-2 border-amber-500" />
                Faixa da Mediana ({medianScore}%)
              </span>
            </div>
            {(footerBase || footerPeriod || footerSource) && (
              <div className="flex flex-wrap items-center gap-3 text-[10px]">
                {footerBase && <span>{footerBase}</span>}
                {footerPeriod && <span>{footerPeriod}</span>}
                {footerSource && <span>{footerSource}</span>}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
