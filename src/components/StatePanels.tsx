import { EmptyWorkshopIllustration } from './PixelSprites';

export function LoadingPanel() {
  return (
    <section className="aw-state-panel aw-loading-panel" aria-live="polite" aria-busy="true">
      <div className="aw-boot-badge">BOOTING COMMAND CENTER</div>
      <h2 className="aw-state-title">Syncing machine rooms...</h2>
      <p className="aw-state-copy">
        Opening live event stream and loading agent workstations.
      </p>
      <div className="aw-boot-bar" aria-hidden="true">
        <span className="aw-boot-bar-fill" />
      </div>
      <div className="aw-skeleton-grid" aria-hidden="true">
        <div className="aw-skeleton-card" />
        <div className="aw-skeleton-card" />
        <div className="aw-skeleton-card" />
        <div className="aw-skeleton-card" />
      </div>
    </section>
  );
}

export function EmptyWorldPanel() {
  return (
    <section className="aw-state-panel aw-empty-panel">
      <EmptyWorkshopIllustration />
      <h2 className="aw-state-title">No Machine Rooms Connected Yet</h2>
      <p className="aw-state-copy">
        Start the lightweight Node 22 collector on any Windows, macOS, or Linux host to spawn a
        live room automatically.
      </p>
      <pre className="aw-code-block aw-state-code">
{`AGENT_WORLD_URL="https://your-agent-world.up.railway.app"
INGEST_TOKEN="<your-ingest-token>"
MACHINE_NAME="Percy-Win"
node collector/index.mjs`}
      </pre>
    </section>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section className="aw-state-panel aw-error-panel" role="alert">
      <div className="aw-error-icon" aria-hidden="true">
        !
      </div>
      <h2 className="aw-state-title">Unable to Reach Agent World Server</h2>
      <p className="aw-state-copy">{message || 'Connection timed out while fetching state.'}</p>
      <button type="button" className="aw-retry-btn" onClick={onRetry}>
        Retry Connection
      </button>
    </section>
  );
}
