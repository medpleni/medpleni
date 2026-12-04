export default function ResultadoLoading() {
  return (
    <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "8px 0 40px", display: "flex", flexDirection: "column", gap: "20px" }}>
      <div
        style={{
          background: "var(--card-bg)",
          border: "1px solid var(--card-border)",
          borderRadius: "12px",
          padding: "24px",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <div style={{ height: "20px", width: "260px", background: "var(--input-bg)", borderRadius: "6px", marginBottom: "10px" }} />
        <div style={{ height: "12px", width: "380px", maxWidth: "100%", background: "var(--input-bg)", borderRadius: "6px" }} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "14px" }}>
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            style={{
              height: "96px",
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "12px",
              boxShadow: "var(--card-shadow)",
            }}
          />
        ))}
      </div>
      <div style={{ fontSize: "12px", color: "var(--chumbo)", textAlign: "center", paddingTop: "6px" }}>
        Carregando resultado consolidado da avaliação...
      </div>
    </div>
  );
}
