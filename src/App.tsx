import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityFeed } from './components/ActivityFeed';
import { AgentDetailDrawer } from './components/AgentDetailDrawer';
import { Header } from './components/Header';
import { MachineRoom } from './components/MachineRoom';
import { EmptyWorldPanel, ErrorPanel, LoadingPanel } from './components/StatePanels';
import { useAgentWorld } from './hooks/useAgentWorld';
import type { AgentKind, AgentSnapshot, MachineSnapshot } from './types';

interface SelectionTarget {
  machineId: string;
  agentKind: AgentKind;
}

export function App() {
  const { world, status, error, lastSyncAt, nowMs, retry } = useAgentWorld();
  const [selection, setSelection] = useState<SelectionTarget | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  const handleSelectAgent = useCallback(
    (machine: MachineSnapshot, agent: AgentSnapshot, triggerEl: HTMLElement) => {
      lastTriggerRef.current = triggerEl;
      setSelection({ machineId: machine.id, agentKind: agent.kind });
    },
    [],
  );

  const handleCloseDrawer = useCallback(() => {
    setSelection(null);
    const trigger = lastTriggerRef.current;
    if (trigger && trigger.isConnected) {
      window.requestAnimationFrame(() => trigger.focus());
    }
  }, []);

  const selectedPair = useMemo(() => {
    if (!selection || !world) {
      return { machine: null, agent: null };
    }
    const machine = world.machines.find((m) => m.id === selection.machineId) ?? null;
    const agent = machine?.agents.find((a) => a.kind === selection.agentKind) ?? null;
    return { machine, agent };
  }, [selection, world]);

  const selectedKey =
    selectedPair.machine && selectedPair.agent
      ? `${selectedPair.machine.id}:${selectedPair.agent.kind}`
      : null;

  return (
    <div className="aw-app">
      <Header
        summary={world?.summary ?? null}
        source={world?.source ?? null}
        status={status}
        lastSyncAt={lastSyncAt}
        nowMs={nowMs}
      />

      {world && error && (
        <div className="aw-reconnect-banner" role="status">
          <div className="aw-reconnect-inner">
            <span>Connection interrupted ({error}). Showing last synced snapshot.</span>
            <button type="button" className="aw-reconnect-btn" onClick={retry}>
              Reconnect
            </button>
          </div>
        </div>
      )}

      <main className="aw-main">
        {!world && !error && <LoadingPanel />}

        {!world && error && <ErrorPanel message={error} onRetry={retry} />}

        {world && world.machines.length === 0 && (
          <div className="aw-workspace-grid">
            <div className="aw-rooms-col">
              <EmptyWorldPanel />
            </div>
            <ActivityFeed entries={world.activity} nowMs={nowMs} />
          </div>
        )}

        {world && world.machines.length > 0 && (
          <div className="aw-workspace-grid">
            <div className="aw-rooms-col">
              {world.machines.map((machine) => (
                <MachineRoom
                  key={machine.id}
                  machine={machine}
                  nowMs={nowMs}
                  selectedKey={selectedKey}
                  onSelectAgent={handleSelectAgent}
                />
              ))}
            </div>

            <ActivityFeed entries={world.activity} nowMs={nowMs} />
          </div>
        )}
      </main>

      <footer className="aw-footer">
        <div className="aw-footer-inner">
          <span>Agent World · Event-driven 2D pixel monitor</span>
          <span>
            {world?.source === 'demo'
              ? 'Demo world active · Ready for authenticated collector ingest'
              : 'Live telemetry · Animations pause when tab is hidden'}
          </span>
        </div>
      </footer>

      <AgentDetailDrawer
        machine={selectedPair.machine}
        agent={selectedPair.agent}
        nowMs={nowMs}
        onClose={handleCloseDrawer}
      />
    </div>
  );
}

export default App;
