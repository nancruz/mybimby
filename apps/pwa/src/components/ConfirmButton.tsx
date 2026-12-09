import { useState } from "react";

interface Props {
  label: string;
  confirmLabel: string;
  description: string;
  onConfirm: () => void | Promise<void>;
  danger?: boolean;
  className?: string;
}

/** Two-step button for destructive or session-ending actions (no browser dialogs). */
export function ConfirmButton({ label, confirmLabel, description, onConfirm, danger, className }: Props) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className={`btn ${danger ? "btn-danger" : ""} ${className ?? ""}`} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <div className="confirm" role="group" aria-label={label}>
      <p>{description}</p>
      <div className="row">
        <button
          type="button"
          className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
          onClick={async () => {
            setAsking(false);
            await onConfirm();
          }}
        >
          {confirmLabel}
        </button>
        <button type="button" className="btn" onClick={() => setAsking(false)} autoFocus>
          Cancelar
        </button>
      </div>
    </div>
  );
}
