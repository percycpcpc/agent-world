import { useMemo, useState } from 'react';
import { AGENT_DISPLAY_NAMES } from '../types';
import type { WorldActivityEntry } from '../types';
import { formatExactTime, formatRelativeTime } from '../utils/time';

interface ActivityFeedProps {
  entries: WorldActivityEntry[];
  nowMs: number;
}

type FeedFilter = 'all' | 'alerts';

export function ActivityFeed({ entries, nowMs }: ActivityFeedProps) {
  const [filter, setFilter] = useState<FeedFilter>('all');

  const filtered = useMemo(() => {
    if (filter === 'alerts') {
      return entries.filter((item) => item.level === 'warn' || item.level === 'error');
    }
    return entries;
  }, [entries, filter]);

  const alertCount = useMemo(
    () => entries.filter((item) => item.level === 'warn' || item.level === 'error').length,
    [entries],
  );

  return (
    <aside className="aw-feed" aria-label="Live activity feed">
      <div className="aw-feed-header">
        <div>
          <h2 className="aw-feed-title">ACTIVITY LOG</h2>
          <p className="aw-feed-sub">Bounded state transitions & alerts</p>
        </div>

        <div className="aw-feed-tabs" role="tablist" aria-label="Filter activity events">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`aw-feed-tab${filter === 'all' ? ' is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All ({entries.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'alerts'}
            className={`aw-feed-tab${filter === 'alerts' ? ' is-active' : ''}`}
            onClick={() => setFilter('alerts')}
          >
            Alerts ({alertCount})
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="aw-feed-empty">
          <span className="aw-feed-empty-dot" aria-hidden="true" />
          <p>
            {filter === 'alerts'
              ? 'All quiet — no warnings or errors logged.'
              : 'No events logged yet. State updates will appear here automatically.'}
          </p>
        </div>
      ) : (
        <ol className="aw-feed-list">
          {filtered.slice(0, 35).map((entry) => (
            <li key={entry.id} className={`aw-feed-item aw-lvl-${entry.level}`}>
              <div className="aw-feed-item-meta">
                <span className="aw-feed-badge">
                  {entry.agentKind
                    ? AGENT_DISPLAY_NAMES[entry.agentKind].toUpperCase()
                    : entry.machineName}
                </span>
                <span className="aw-feed-machine">{entry.machineName}</span>
                <time
                  className="aw-feed-time"
                  dateTime={entry.timestamp}
                  title={formatExactTime(entry.timestamp)}
                >
                  {formatRelativeTime(entry.timestamp, nowMs)}
                </time>
              </div>
              <p className="aw-feed-msg">{entry.message}</p>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
