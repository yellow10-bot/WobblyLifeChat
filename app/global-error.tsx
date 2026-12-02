"use client";

// Last-resort screen for errors that escape every other boundary.
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "#0e1116", color: "#e8ecf2", fontFamily: "system-ui", padding: 24 }}>
        <h1>Something went wrong</h1>
        <p style={{ color: "#ff7b7b", wordBreak: "break-word" }}>{error?.message}</p>
        <button onClick={() => reset()}>Try again</button> <a href="/chats" style={{ color: "#8b95a5" }}>Back to your chats</a>
      </body>
    </html>
  );
}
