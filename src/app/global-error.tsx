"use client";

/**
 * Last-resort boundary, for errors in the root layout itself. The
 * dictionaries and fonts may be what failed, so it is self-contained and says
 * the same thing in both languages.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: "1.5rem",
          background: "#f7f4ee",
          color: "#292724",
          fontFamily: "Georgia, serif",
        }}
      >
        <main style={{ maxWidth: "32rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
          <h1 style={{ fontWeight: 400, margin: 0 }}>Toujours didn’t load</h1>
          <p lang="fr" style={{ margin: 0, opacity: 0.75 }}>
            Toujours ne s’est pas chargé.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              alignSelf: "start",
              minHeight: "2.75rem",
              padding: "0 1.5rem",
              border: 0,
              borderRadius: "0.5rem",
              background: "#713d46",
              color: "#f7f4ee",
              font: "inherit",
              cursor: "pointer",
            }}
          >
            Try again · Réessayer
          </button>
        </main>
      </body>
    </html>
  );
}
