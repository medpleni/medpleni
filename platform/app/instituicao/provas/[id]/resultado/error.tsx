"use client";

import React from "react";
import Link from "next/link";

export default function ResultadoError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      style={{
        maxWidth: "640px",
        margin: "48px auto",
        padding: "24px",
        background: "var(--card-bg)",
        border: "1px solid var(--card-border)",
        borderRadius: "12px",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <h2 style={{ fontSize: "16px", fontWeight: 700, color: "var(--heading-color)", margin: "0 0 8px" }}>
        Não foi possível carregar o resultado desta avaliação
      </h2>
      <p style={{ fontSize: "12.5px", color: "var(--chumbo)", margin: "0 0 18px" }}>
        {error?.message || "Erro inesperado ao consultar os dados da prova."}
      </p>
      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <button
          onClick={() => reset()}
          style={{
            padding: "8px 16px",
            fontSize: "12px",
            fontWeight: 600,
            borderRadius: "8px",
            border: "none",
            background: "var(--pulso)",
            color: "#FFFFFF",
            cursor: "pointer",
          }}
        >
          Tentar novamente
        </button>
        <Link
          href="/instituicao/provas"
          style={{
            padding: "8px 16px",
            fontSize: "12px",
            fontWeight: 600,
            borderRadius: "8px",
            border: "1px solid var(--card-border)",
            background: "var(--card-bg)",
            color: "var(--heading-color)",
            textDecoration: "none",
          }}
        >
          Voltar para Provas
        </Link>
      </div>
    </div>
  );
}
