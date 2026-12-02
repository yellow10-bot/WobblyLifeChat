"use client";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="center">
      <div className="card">
        <h1>Something went wrong</h1>
        <div className="err" style={{ wordBreak: "break-word" }}>{error.message}</div>
        <button onClick={() => reset()}>Try again</button>
        <a className="mute" href="/chats">← Back to your chats</a>
      </div>
    </div>
  );
}
