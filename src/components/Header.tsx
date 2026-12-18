import type { ConnectionStatus, WorldSummary } from '../types';
import { formatExactTime, formatRelativeTime } from '../utils/time';
import { BrandEmblem } from './PixelSprites';

interface HeaderProps {
  summary: WorldSummary | null;
  source: 'demo' | 'live' | null;
  status: ConnectionStatus;
  lastSyncAt: string | null;
  nowMs: number;
}

const CONNECTION_LABELS: Record<ConnectionStatus, string> = {
  live: 'LIVE SSE',
  polling: 'POLLING',
  connecting: 'SYNCING',
  offline: 'DISCONNECTED',
};

export function Header({ summary, source, status, lastSyncAt, nowMs }: HeaderProps) {
  return (
    <header className="aw-header">
      <div className="aw-header-inner">
        <div className="aw-brand-row">
          <div className="aw-brand">
            <BrandEmblem />
            <div className="aw-brand-text">
              <div className="aw-brand-title-line">
                <h1 className="aw-title">AGENT WORLD</h1>
                {source === 'demo' && (
                  <span
                    className="aw-demo-badge"
                    title="Seeded demo world is active. First authenticated collector snapshot replaces it automatically."
                  >
                    DEMO DATA
                  </span>
                )}
              </div>
              <p className="aw-subtitle">24/7 Pixel Command Center</p>
            </div>
          </div>

          <div className="aw-connection-group">
            <span
              className={`aw-conn-pill aw-conn-${status}`}
              role="status"
              aria-live="polite"
            >
              <span className="aw-conn-dot" aria-hidden="true" />
              {CONNECTION_LABELS[status]}
            </span>
            <span
              className="aw-last-sync"
              title={lastSyncAt ? `Last sync at ${formatExactTime(lastSyncAt)}` : 'Waiting for first sync'}
            >
              Sync: {lastSyncAt ? formatRelativeTime(lastSyncAt, nowMs) : '—'}
            </span>
          </div>
        </div>

        {summary && (
          <div className="aw-stats-bar" aria-label="Overall agent status counts">
            <div className="aw-stat-chip aw-stat-online">
              <span className="aw-stat-dot" aria-hidden="true" />
              <span className="aw-stat-label">Online</span>
              <strong className="aw-stat-val">{summary.online}</strong>
            </div>
            <div className="aw-stat-chip aw-stat-working">
              <span className="aw-stat-dot" aria-hidden="true" />
              <span className="aw-stat-label">Working</span>
              <strong className="aw-stat-val">{summary.working}</strong>
            </div>
            <div className="aw-stat-chip aw-stat-waiting">
              <span className="aw-stat-dot" aria-hidden="true" />
              <span className="aw-stat-label">Waiting</span>
              <strong className="aw-stat-val">{summary.waiting}</strong>
            </div>
            <div className="aw-stat-chip aw-stat-sleeping">
              <span className="aw-stat-dot" aria-hidden="true" />
              <span className="aw-stat-label">Sleeping</span>
              <strong className="aw-stat-val">{summary.sleeping}</strong>
            </div>
            <div className="aw-stat-chip aw-stat-offline">
              <span className="aw-stat-dot" aria-hidden="true" />
              <span className="aw-stat-label">Offline</span>
              <strong className="aw-stat-val">{summary.offline}</strong>
            </div>
            {summary.idle > 0 && (
              <div className="aw-stat-chip aw-stat-idle">
                <span className="aw-stat-dot" aria-hidden="true" />
                <span className="aw-stat-label">Idle</span>
                <strong className="aw-stat-val">{summary.idle}</strong>
              </div>
            )}
            {summary.error > 0 && (
              <div className="aw-stat-chip aw-stat-error">
                <span className="aw-stat-dot" aria-hidden="true" />
                <span className="aw-stat-label">Error</span>
                <strong className="aw-stat-val">{summary.error}</strong>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
