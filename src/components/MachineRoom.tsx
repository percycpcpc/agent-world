import { AGENT_ROLE_LABELS, AGENT_STATE_LABELS } from '../types';
import type { AgentSnapshot, MachineSnapshot } from '../types';
import {
  formatElapsed,
  formatExactTime,
  formatMemoryPair,
  formatPlatformLabel,
  formatRelativeTime,
} from '../utils/time';
import { PixelWorkstationScene } from './PixelSprites';

interface MachineRoomProps {
  machine: MachineSnapshot;
  nowMs: number;
  selectedKey: string | null;
  onSelectAgent: (machine: MachineSnapshot, agent: AgentSnapshot, triggerEl: HTMLElement) => void;
}

function meterTone(percent: number): 'ok' | 'warn' | 'crit' {
  if (percent >= 88) return 'crit';
  if (percent >= 70) return 'warn';
  return 'ok';
}

function PixelMeter({
  label,
  percent,
  detail,
  offline,
}: {
  label: string;
  percent: number;
  detail: string;
  offline: boolean;
}) {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)));
  const filledSegments = Math.round((clamped / 100) * 10);
  const tone = offline ? 'off' : meterTone(clamped);

  return (
    <div className={`aw-meter aw-meter-${tone}`}>
      <div className="aw-meter-head">
        <span className="aw-meter-label">{label}</span>
        <span className="aw-meter-value">
          {Math.round(percent)}% <span className="aw-meter-detail">{detail}</span>
        </span>
      </div>
      <div
        className="aw-meter-track"
        role="progressbar"
        aria-label={`${label} usage`}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {Array.from({ length: 10 }, (_, idx) => (
          <span
            key={idx}
            className={`aw-meter-seg${idx < filledSegments ? ' is-filled' : ''}`}
          />
        ))}
      </div>
    </div>
  );
}

export function MachineRoom({ machine, nowMs, selectedKey, onSelectAgent }: MachineRoomProps) {
  const activeCount = machine.agents.filter((a) => a.state !== 'offline').length;

  return (
    <section
      className={`aw-room${machine.online ? '' : ' aw-room-offline'}`}
      aria-label={`${machine.name} machine room`}
    >
      {/* Room Top Wall & Telemetry Bar */}
      <div className="aw-room-header">
        <div className="aw-room-identity">
          <div className="aw-room-title-row">
            <span
              className={`aw-room-lamp${machine.online ? ' is-online' : ' is-offline'}`}
              aria-hidden="true"
            />
            <h2 className="aw-room-name">{machine.name}</h2>
            <span className={`aw-room-status-tag ${machine.online ? 'is-online' : 'is-offline'}`}>
              {machine.online ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
          <div className="aw-room-meta">
            <span className="aw-room-tag">{machine.network}</span>
            <span className="aw-room-tag">{formatPlatformLabel(machine.platform)}</span>
            <span className="aw-room-tag">
              {activeCount}/{machine.agents.length} active
            </span>
            <span
              className="aw-room-hb"
              title={`Last heartbeat ${formatExactTime(machine.lastHeartbeatAt)}`}
            >
              Heartbeat {formatRelativeTime(machine.lastHeartbeatAt, nowMs)}
            </span>
          </div>
        </div>

        <div className="aw-room-meters">
          <PixelMeter
            label="CPU"
            percent={machine.cpuPercent}
            detail=""
            offline={!machine.online}
          />
          <PixelMeter
            label="RAM"
            percent={machine.ramPercent}
            detail={`· ${formatMemoryPair(machine.ramUsedMb, machine.ramTotalMb)}`}
            offline={!machine.online}
          />
        </div>
      </div>

      {/* Pixel Wall Scenery Strip */}
      <div className="aw-room-wall-strip" aria-hidden="true">
        <div className="aw-wall-window">
          <span className="aw-star aw-star-1" />
          <span className="aw-star aw-star-2" />
          <span className="aw-star aw-star-3" />
          <span className="aw-wall-moon" />
        </div>
        <div className="aw-wall-sconces">
          <span className="aw-sconce" />
          <span className="aw-sconce" />
          <span className="aw-sconce" />
        </div>
        <div className="aw-wall-rack">
          <span className={`aw-rack-led${machine.online ? ' is-live' : ''}`} />
          <span className={`aw-rack-led${machine.online ? ' is-amber' : ''}`} />
          <span className="aw-rack-led" />
        </div>
      </div>

      {/* Room Floor & Agent Workstations */}
      <div className="aw-room-floor">
        <div className="aw-workstations-grid" data-agent-count={machine.agents.length}>
          {machine.agents.map((agent) => {
            const key = `${machine.id}:${agent.kind}`;
            const isSelected = selectedKey === key;
            const showElapsed =
              agent.startedAt &&
              (agent.state === 'working' ||
                agent.state === 'waiting' ||
                agent.state === 'error' ||
                agent.state === 'sleeping');
            const elapsed = showElapsed ? formatElapsed(agent.startedAt, nowMs) : '';
            const bubbleText =
              agent.task ||
              (agent.state === 'offline'
                ? 'Station powered down'
                : `${agent.name} is ${AGENT_STATE_LABELS[agent.state].toLowerCase()}`);

            return (
              <button
                key={agent.kind}
                type="button"
                className={`aw-station aw-state-${agent.state}${isSelected ? ' is-selected' : ''}`}
                onClick={(event) => onSelectAgent(machine, agent, event.currentTarget)}
                aria-haspopup="dialog"
                aria-expanded={isSelected}
                aria-label={`${agent.name} (${AGENT_ROLE_LABELS[agent.kind]}) on ${machine.name}: ${AGENT_STATE_LABELS[agent.state]}. ${bubbleText}. Open details.`}
              >
                {/* Compact Speech / Status Bubble */}
                <div className="aw-bubble">
                  <div className="aw-bubble-top">
                    <span className={`aw-state-pill aw-pill-${agent.state}`}>
                      <span className="aw-pill-dot" aria-hidden="true" />
                      {AGENT_STATE_LABELS[agent.state]}
                    </span>
                    <span className="aw-bubble-times">
                      {elapsed && <span className="aw-elapsed">{elapsed}</span>}
                      <span className="aw-updated">
                        {formatRelativeTime(agent.lastSeenAt, nowMs)}
                      </span>
                    </span>
                  </div>
                  <p className="aw-bubble-task" title={bubbleText}>
                    {bubbleText}
                  </p>
                </div>

                {/* Procedural 2D Pixel Workstation */}
                <div className="aw-station-stage">
                  <PixelWorkstationScene kind={agent.kind} state={agent.state} />
                </div>

                {/* Workstation Nameplate */}
                <div className="aw-station-plate">
                  <div className="aw-station-id">
                    <span className="aw-station-name">{agent.name}</span>
                    <span className="aw-station-role">{AGENT_ROLE_LABELS[agent.kind]}</span>
                  </div>
                  <span className="aw-station-inspect" aria-hidden="true">
                    INSPECT ▸
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
