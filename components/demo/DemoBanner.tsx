type Props = {
  onReset?: () => void;
};

export function DemoBanner({ onReset }: Props) {
  return (
    <aside className="demo-banner" role="note">
      <div className="demo-banner-text">
        <strong>Demo mockup</strong>
        <span>
          Sample patients are synthetic — not real people or records. Anything you enter is
          processed by AI for demonstration only, is not stored on a server, and is lost when you
          refresh or leave this page. Not for clinical use.
        </span>
      </div>
      {onReset ? (
        <button type="button" className="demo-reset-btn" onClick={onReset}>
          Reset demo
        </button>
      ) : null}
    </aside>
  );
}
