import { useEffect, useRef } from 'react';
import { AGENT_ROLE_LABELS, AGENT_STATE_LABELS } from '../types';
import type { AgentSnapshot, MachineSnapshot } from '../types';
import {
  formatElapsed,
  formatExactDateTime,
  formatExactTime,
  formatMemoryPair,
  formatRelativeTime,
} from '../utils/time';
import { PixelWorkstationScene } from './PixelSprites';

interface AgentDetailDrawerProps {
  machine: MachineSnapshot | null;
  agent: AgentSnapshot | null;
  nowMs: number;
  onClose: () => void;
}

export function AgentDetailDrawer({ machine, agent, nowMs, onClose }: AgentDetailDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!agent) return undefined;

    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [agent, onClose]);

  if (!machine || !agent) {
    return null;
  }

  const elapsed = agent.startedAt && agent.state !== 'offline' ? formatElapsed(agent.startedAt, nowMs) : '';
  const originHint =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://your-agent-world.up.railway.app';

  return (
    <div
      className="aw-drawer-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        className={`aw-drawer aw-drawer-state-${agent.state}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="aw-drawer-title"
      >
        <div className="aw-drawer-header">
          <div className="aw-drawer-heading">
            <span className={`aw-state-pill aw-pill-${agent.state}`}>
              <span className="aw-pill-dot" aria-hidden="true" />
              {AGENT_STATE_LABELS[agent.state]}
            </span>
            <h2 id="aw-drawer-title" className="aw-drawer-title">
              {agent.name}
            </h2>
            <p className="aw-drawer-subtitle">
              {agent.kind} · {AGENT_ROLE_LABELS[agent.kind]} · {machine.name}
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            className="aw-drawer-close"
            onClick={onClose}
            aria-label="Close agent detail drawer"
          >
            ✕
          </button>
        </div>

        <div className="aw-drawer-body">
          {/* Pixel Portrait Preview */}
          <div className="aw-drawer-stage">
            <PixelWorkstationScene kind={agent.kind} state={agent.state} compact />
          </div>

          {/* Current Task & Step */}
          <div className="aw-detail-card">
            <h3 className="aw-detail-card-title">Current Activity</h3>
            <dl className="aw-detail-dl">
              <div className="aw-detail-row">
                <dt>Task</dt>
                <dd>{agent.task || 'No task reported'}</dd>
              </div>
              <div className="aw-detail-row">
                <dt>Step</dt>
                <dd>{agent.step || '—'}</dd>
              </div>
              <div className="aw-detail-row">
                <dt>Machine</dt>
                <dd>
                  {machine.name} ({machine.network})
                </dd>
              </div>
              <div className="aw-detail-row">
                <dt>Host Load</dt>
                <dd>
                  CPU {Math.round(machine.cpuPercent)}% · RAM {Math.round(machine.ramPercent)}% (
                  {formatMemoryPair(machine.ramUsedMb, machine.ramTotalMb)})
                </dd>
              </div>
            </dl>
          </div>

          {/* Timestamps */}
          <div className="aw-detail-grid">
            <div className="aw-time-box">
              <span className="aw-time-label">Started</span>
              <strong className="aw-time-val">
                {elapsed ? `${elapsed} ago` : formatRelativeTime(agent.startedAt, nowMs)}
              </strong>
              <span className="aw-time-sub">{formatExactDateTime(agent.startedAt)}</span>
            </div>
            <div className="aw-time-box">
              <span className="aw-time-label">Last Seen</span>
              <strong className="aw-time-val">{formatRelativeTime(agent.lastSeenAt, nowMs)}</strong>
              <span className="aw-time-sub">{formatExactDateTime(agent.lastSeenAt)}</span>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="aw-detail-card">
            <h3 className="aw-detail-card-title">Recent Activity</h3>
            {agent.recentActivity.length === 0 ? (
              <p className="aw-detail-empty">No recent events recorded for {agent.name} yet.</p>
            ) : (
              <ul className="aw-drawer-events">
                {agent.recentActivity.slice(0, 8).map((item) => (
                  <li key={item.id} className={`aw-drawer-event aw-lvl-${item.level}`}>
                    <span className="aw-drawer-event-time" title={formatExactDateTime(item.timestamp)}>
                      {formatExactTime(item.timestamp)}
                    </span>
                    <span className="aw-drawer-event-msg">{item.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Read-only Collector Setup Hint (Never shows secrets) */}
          <div className="aw-detail-card aw-hint-card">
            <h3 className="aw-detail-card-title">Collector Setup Hint (Read-Only)</h3>
            <p className="aw-hint-note">
              Process detection reports whether <code>{agent.kind}</code> is running. Set friendly
              task/step labels in <code>collector/agent-labels.json</code>.
            </p>
            <pre className="aw-code-block">
{`AGENT_WORLD_URL="${originHint}"
INGEST_TOKEN="<your-ingest-token>"
MACHINE_ID="${machine.id}"
MACHINE_NAME="${machine.name}"
node collector/index.mjs`}
            </pre>
          </div>
        </div>
      </aside>
    </div>
  );
}
