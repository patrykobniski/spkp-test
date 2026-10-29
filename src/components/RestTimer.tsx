import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";

const PRESETS = [45, 90, 120, 180];

export type RestTimerHandle = {
  startFromGesture: (sec?: number) => void;
};

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString("pl-PL", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatSignedSeconds(sec: number): string {
  if (sec >= 0) return `${sec}s`;
  return `−${Math.abs(sec)}s`;
}

export const RestTimer = forwardRef<RestTimerHandle>(function RestTimer(_props, ref) {
  const [open, setOpen] = useState(false);
  const [seconds, setSeconds] = useState(90);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [readyAtLabel, setReadyAtLabel] = useState<string | null>(null);
  const endAt = useRef<number | null>(null);
  const running = remaining != null;

  useImperativeHandle(ref, () => ({
    startFromGesture(sec = 90) {
      start(sec);
    },
  }));

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (!endAt.current) return;
      setRemaining(Math.ceil((endAt.current - Date.now()) / 1000));
    }, 200);
    return () => clearInterval(id);
  }, [running]);

  function start(sec: number) {
    const end = Date.now() + sec * 1000;
    setSeconds(sec);
    endAt.current = end;
    setReadyAtLabel(formatClock(end));
    setRemaining(sec);
    setOpen(true);
  }

  function stop() {
    endAt.current = null;
    setRemaining(null);
    setReadyAtLabel(null);
  }

  const overdue = remaining != null && remaining < 0;
  const fabLabel = remaining != null ? formatSignedSeconds(remaining) : `${seconds}s`;

  return (
    <>
      {!open && (
        <button
          type="button"
          className={`rest-fab${overdue ? " overdue" : ""}${running ? " running" : ""}`}
          aria-label="Minutnik przerwy"
          onClick={() => setOpen(true)}
        >
          {fabLabel}
        </button>
      )}

      {open && (
        <div
          className={`rest-panel${overdue ? " overdue" : ""}`}
          role="dialog"
          aria-label="Minutnik przerwy"
        >
          <div className="rest-panel-head">
            <span className="rest-panel-title">Przerwa</span>
            <button
              type="button"
              className="rest-collapse"
              aria-label="Zwiń minutnik"
              onClick={() => setOpen(false)}
            >
              Zwiń
            </button>
          </div>

          <div className={`rest-time${overdue ? " overdue" : ""}`}>
            {remaining != null ? formatSignedSeconds(remaining) : `${seconds}s`}
          </div>

          {readyAtLabel && running && (
            <p className="rest-ready-at">
              {overdue ? "Po czasie · start był o " : "Ćwicz o "}
              <strong>{readyAtLabel}</strong>
            </p>
          )}

          <div className="rest-presets">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => start(p)}
                aria-label={`${p} sekund`}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="ex-actions">
            <button type="button" className="primary" onClick={() => start(seconds)}>
              Start
            </button>
            <button type="button" onClick={stop}>
              Stop
            </button>
          </div>
        </div>
      )}
    </>
  );
});
