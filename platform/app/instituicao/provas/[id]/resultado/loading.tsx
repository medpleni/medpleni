export default function ResultadoLoading() {
  return (
    <div className="max-w-7xl mx-auto py-8 px-4 space-y-4">
      <div className="bg-card border border-border rounded-xl p-6 animate-pulse space-y-3">
        <div className="h-5 w-64 bg-muted rounded" />
        <div className="h-3 w-96 bg-muted rounded" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="h-24 bg-card border border-border rounded-xl animate-pulse" />
        <div className="h-24 bg-card border border-border rounded-xl animate-pulse" />
        <div className="h-24 bg-card border border-border rounded-xl animate-pulse" />
        <div className="h-24 bg-card border border-border rounded-xl animate-pulse" />
      </div>
      <div className="text-xs text-muted-foreground text-center pt-2">
        Carregando resultado consolidado da avaliação...
      </div>
    </div>
  );
}
