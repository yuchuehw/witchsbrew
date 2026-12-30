import { useEffect, useRef, useState, type FormEvent } from "react";
import { joinRoom, watchRoom, type RoomSnapshot } from "../client/onlineClient.ts";
import { Table } from "../components/Table";

type Handle = Awaited<ReturnType<typeof watchRoom>>;

export default function OnlineGame({ code }: { code: string }) {
  const [room, setRoom] = useState<RoomSnapshot | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [attempt, setAttempt] = useState(0);
  const handle = useRef<Handle>(null);

  useEffect(() => {
    let cancelled = false;
    watchRoom(code, (r) => { if (!cancelled) { setRoom(r); setError(""); } }, (e) => { if (!cancelled) setError(e.message); })
      .then((h) => { if (cancelled) h.stop(); else handle.current = h; })
      .catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; handle.current?.stop(); handle.current = null; };
  }, [code, attempt]);

  if (room?.view) return <Table view={room.view} roomCode={code} onSend={(a) => handle.current!.act(a)} />;

  const join = (e: FormEvent) => {
    e.preventDefault();
    joinRoom(code, name).then(() => setAttempt((n) => n + 1)).catch((err: Error) => setError(err.message));
  };

  return (
    <main className="centered">
      <div className="panel">
        <h1>Room {code}</h1>
        {room === undefined && !error && <p>Connecting.</p>}
        {room === null && (
          <form onSubmit={join}>
            <label>Your name <input value={name} maxLength={16} required onChange={(e) => setName(e.target.value)} /></label>
            <button className="button" type="submit">Join table</button>
          </form>
        )}
        {room && <>
          <p>Send friends the address of this page, or the code above.</p>
          <ol className="seat-list">{room.seats.map((s) => <li key={s.seat}>{s.name}{s.seat === room.seat ? " (you)" : ""}</li>)}</ol>
          {room.isHost
            ? <button className="button" disabled={room.seats.length < 3} onClick={() => handle.current?.start().catch((e: Error) => setError(e.message))}>
              {room.seats.length < 3 ? `Waiting for ${3 - room.seats.length} more` : "Start game"}
            </button>
            : <p>Waiting for the host to start.</p>}
        </>}
        {error && <p role="alert" className="action-error">{error}</p>}
        <a href="./">Back to the front page</a>
      </div>
    </main>
  );
}
