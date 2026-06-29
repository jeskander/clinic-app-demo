"use client";

type Props = {
  message: string;
  onStop: () => void;
};

export function Snackbar({ message, onStop }: Props) {
  return (
    <div className="snackbar" role="status" aria-live="polite" aria-busy="true">
      <div className="snackbar-spinner" aria-hidden />
      <span className="snackbar-message">{message}</span>
      <button
        type="button"
        className="snackbar-stop"
        onClick={onStop}
        aria-label="Stop"
        title="Stop"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
          <rect x="2" y="2" width="10" height="10" rx="1" />
        </svg>
      </button>
    </div>
  );
}
