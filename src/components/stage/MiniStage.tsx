import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useSchedule, useShipment } from '@/store/shipment';
import { runStateAt, type RunState, type StationId } from './layout';
import type { StageView, Tag } from './RouteStage';

const RouteStage = lazy(() => import('./RouteStage'));

class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** The flagship's route model framed on one subject, for pages that need a window onto it. */
export function MiniStage({ view, onPick, fallback }: { view: StageView; onPick?: (id: StationId) => void; fallback: ReactNode }) {
  const schedule = useSchedule();
  const nowH = useShipment((s) => s.nowH);
  const state = useMemo(() => runStateAt(schedule, nowH), [schedule, nowH]);
  const run = useRef<RunState>(state);
  useEffect(() => {
    run.current = state;
  }, [state]);
  const tags = useRef<Record<string, Tag>>({});
  const [ready, setReady] = useState(false);
  const still = useMemo(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  return (
    <Guard fallback={fallback}>
      <div className="absolute inset-0 transition-opacity duration-500" style={{ opacity: ready ? 1 : 0 }}>
        <Suspense fallback={null}>
          <RouteStage run={run} signal={state.origin + state.main * 2 + state.dest * 4} view={view} nudge={0} lamps={[]} alert={null} tags={tags} still={still} live={false} onPick={onPick ?? (() => undefined)} onReady={() => setReady(true)} />
        </Suspense>
      </div>
    </Guard>
  );
}
