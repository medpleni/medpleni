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
    <div className="max-w-2xl mx-auto my-12 p-6 bg-card border border-border rounded-xl space-y-4">
      <h2 className="text-base font-bold text-foreground">
        Não foi possível carregar o resultado desta avaliação
      </h2>
      <p className="text-xs text-muted-foreground">
        {error?.message || "Erro inesperado ao consultar os dados da prova."}
      </p>
      <div className="flex items-center gap-3">
        <button
          onClick={() => reset()}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
        >
          Tentar novamente
        </button>
        <Link
          href="/instituicao/provas"
          className="px-4 py-2 text-xs font-semibold rounded-lg border border-border hover:bg-muted"
        >
          Voltar para Provas
        </Link>
      </div>
    </div>
  );
}
