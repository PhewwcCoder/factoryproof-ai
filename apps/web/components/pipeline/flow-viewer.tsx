'use client';
import { useEffect, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from 'react';
import {
  Braces,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  MessageCircleQuestion,
  Pause,
  Play,
  TriangleAlert,
  Type,
} from 'lucide-react';
import { pipelines, type Cargo, type Link, type Pipeline } from './pipelines';
import { StepArt } from './step-art';

const cargoIcons: Record<Cargo, typeof FileText> = {
  file: FileText,
  photo: ImageIcon,
  text: Type,
  data: Braces,
  ask: MessageCircleQuestion,
  ok: Check,
  alert: TriangleAlert,
};
type Size = { col: number; row: number; w: number; h: number; tall: boolean };
// Keep the same canvas size across tabs, including the two-row evidence flow.
const sizeFor = (tall: boolean, rows: number): Size => tall
  ? { col: 354 / rows, row: 116, w: 62, h: 56, tall }
  : { col: 200, row: 396 / rows, w: 82, h: 78, tall };

const corners = (p: Pipeline, link: Link) => {
  const at = (id: string) => p.steps.find((s) => s.id === id)!.at;
  return [at(link.from), ...(link.via ?? []), at(link.to)];
};
/** The same corners in chart units, from box centre to box centre. */
const track = (p: Pipeline, link: Link, { col, row, tall }: Size) =>
  corners(p, link).map(([x, y]) => {
    if (!tall) return [(x + 0.5) * col, (y + 0.5) * row];
    // Halfway bends on the narrow chart pass below the two-line labels.
    const bend = Number.isInteger(x) ? 0 : 0.16;
    return [(y + 0.5) * col, (x + 0.5 + bend) * row];
  });
/** An arrow from box edge to box edge, with rounded corners. */
function route(p: Pipeline, link: Link, size: Size) {
  const { w, h } = size,
    points = track(p, link, size);
  const toward = (a: number[], b: number[], by: number) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [a[0] + ((b[0] - a[0]) / length) * by, a[1] + ((b[1] - a[1]) / length) * by];
  };
  const edge = (a: number[], b: number[], gap: number) => {
    // Downward links must clear the name under the illustration.
    const offset = a[0] !== b[0] ? w / 2 : h / 2 + (b[1] > a[1] ? (size.tall ? 38 : 27) : 0);
    return toward(a, b, offset + gap);
  };
  const last = points.length - 1,
    start = edge(points[0], points[1], 0),
    end = edge(points[last], points[last - 1], 3);
  // Short mobile branches need a tighter turn so the arrow still points forward.
  const path = [start, ...points.slice(1, last), end];
  let d = `M${start}`;
  for (let i = 1; i < last; i++) {
    const corner = path[i];
    const distance = ([x, y]: number[]) => Math.hypot(x - corner[0], y - corner[1]);
    const radius = Math.min(10, distance(path[i - 1]) / 2, distance(path[i + 1]) / 2);
    d += `L${toward(corner, path[i - 1], radius)}Q${corner} ${toward(corner, path[i + 1], radius)}`;
  }
  return d + `L${end}`;
}
/** The middle of the longest stretch, in percent of the chart. */
function middle(p: Pipeline, link: Link, cols: number, rows: number): CSSProperties {
  const points = corners(p, link);
  const [a, b] = points
    .slice(1)
    .map((point, i) => [points[i], point])
    .sort((x, y) => Math.hypot(y[1][0] - y[0][0], y[1][1] - y[0][1]) - Math.hypot(x[1][0] - x[0][0], x[1][1] - x[0][1]))[0];
  return { left: `${(((a[0] + b[0]) / 2 + 0.5) / cols) * 100}%`, top: `${(((a[1] + b[1]) / 2 + 0.5) / rows) * 100}%` };
}

function Lines({ pipeline, size, cols, rows, near, moving }: {
  pipeline: Pipeline;
  size: Size;
  cols: number;
  rows: number;
  near: (link: Link) => boolean;
  moving: boolean;
}) {
  const [x, y] = size.tall ? [rows, cols] : [cols, rows],
    id = size.tall ? 'tall' : 'wide';
  return (
    <svg className={`flow-lines is-${id}`} viewBox={`0 0 ${x * size.col} ${y * size.row}`} aria-hidden="true">
      {['', 'is-near', 'is-backup'].map((name) => (
        <marker key={name} id={`${id}-${name}`} className={name} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M0 0L8 4L0 8Z" />
        </marker>
      ))}
      {pipeline.links
        .toSorted((a, b) => Number(near(a)) - Number(near(b)))
        .map((link) => {
          const path = route(pipeline, link, size);
          const active = near(link);
          const type = link.backup ? 'is-backup' : active ? 'is-near' : '';
          return (
            <g key={link.from + link.to}>
              <path
                d={path}
                className={[link.backup && 'is-backup', active && 'is-near'].filter(Boolean).join(' ')}
                markerEnd={`url(#${id}-${type})`}
              />
              {moving && active && (
                <circle
                  className="flow-pulse"
                  r="4.5"
                  fill={link.backup ? '#b77515' : 'var(--teal)'}
                  style={{ offsetPath: `path("${path}")`, animationDuration: `${TRAVEL}ms` }}
                />
              )}
            </g>
          );
        })}
    </svg>
  );
}

const calm = '(prefers-reduced-motion: reduce)';
const watchCalm = (change: () => void) => {
  const query = matchMedia(calm);
  query.addEventListener('change', change);
  return () => query.removeEventListener('change', change);
};
const TRAVEL = 1300,
  WORK = 1000;

/** Playback follows sample data. Choosing a step pauses playback and shows its details. */
export function FlowViewer() {
  const [tab, setTab] = useState(0),
    [step, setStep] = useState(0),
    [move, setMove] = useState(0),
    [arrived, setArrived] = useState(false),
    [choice, setChoice] = useState<boolean>();
  const still = useSyncExternalStore(watchCalm, () => matchMedia(calm).matches, () => true),
    playing = choice ?? !still;
  const pipeline = pipelines[tab],
    hops = pipeline.play[move],
    index = (id: string) => pipeline.steps.findIndex((s) => s.id === id),
    shown = playing ? index(hops[0][arrived ? 1 : 0]) : step,
    chosen = pipeline.steps[shown],
    busy = new Set(playing ? hops.map((hop) => hop[arrived ? 1 : 0]) : [chosen.id]),
    cols = Math.max(...pipeline.steps.map((s) => s.at[0])) + 1,
    rows = Math.max(...pipeline.steps.map((s) => s.at[1])) + 1;
  const near = (l: Link) =>
    playing ? hops.some(([from, to]) => l.from === from && l.to === to) : l.from === chosen.id || l.to === chosen.id;

  useEffect(() => {
    if (!playing) return;
    const last = move === pipelines[tab].play.length - 1;
    const arrive = setTimeout(() => setArrived(true), TRAVEL - 150),
      next = setTimeout(
        () => {
          setArrived(false);
          setMove(last ? 0 : move + 1);
        },
        TRAVEL + WORK * (last ? 2 : 1),
      );
    return () => {
      clearTimeout(arrive);
      clearTimeout(next);
    };
  }, [playing, tab, move]);

  function open(i: number) {
    setTab(i);
    setStep(0);
    setMove(0);
    setArrived(false);
  }
  function stopAt(i: number) {
    setChoice(false);
    setStep(i);
  }
  function toggle() {
    if (playing) return stopAt(shown);
    setMove(Math.max(0, pipeline.play.findIndex((m) => m.some((hop) => hop[0] === chosen.id))));
    setArrived(false);
    setChoice(true);
  }
  function keys(e: KeyboardEvent) {
    const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = (tab + by + pipelines.length) % pipelines.length;
    open(next);
    document.getElementById('tab-' + pipelines[next].id)?.focus();
  }
  return (
    <div className="viewer">
      <div className="viewer-head">
        <div>
          <h1>AI architecture</h1>
          <p>{pipeline.summary}</p>
        </div>
        <div className="viewer-tabs" role="tablist" aria-label="Architecture" onKeyDown={keys}>
          {pipelines.map((p, i) => (
            <button
              key={p.id}
              id={'tab-' + p.id}
              type="button"
              role="tab"
              aria-selected={i === tab}
              aria-controls="pipeline-panel"
              tabIndex={i === tab ? 0 : -1}
              onClick={() => open(i)}
            >
              {p.tab}
            </button>
          ))}
        </div>
      </div>
      <div id="pipeline-panel" role="tabpanel" aria-labelledby={'tab-' + pipeline.id}>
        <div className="flow" style={{ '--cols': cols, '--rows': rows } as CSSProperties}>
          {[false, true].map((tall) => (
            <Lines
              key={String(tall)}
              pipeline={pipeline}
              size={sizeFor(tall, rows)}
              cols={cols}
              rows={rows}
              near={near}
              moving={playing && !still && !arrived}
            />
          ))}
          {pipeline.links.map(
            (l) =>
              l.label && (
                <span key={l.from + l.to} className="flow-label" style={middle(pipeline, l, cols, rows)}>
                  {l.label}
                </span>
              ),
          )}
          <ol>
            {pipeline.steps.map((s, i) => (
              <li key={s.id} style={{ '--c': s.at[0], '--r': s.at[1] } as CSSProperties}>
                <button type="button" aria-current={busy.has(s.id) ? 'step' : undefined} onClick={() => stopAt(i)} title={s.does}>
                  <StepArt kind={s.kind} />
                  <strong>{s.name}</strong>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className="step-card" data-playing={playing}>
          <div className="step-count" aria-hidden="true">
            <b>{String(shown + 1).padStart(2, '0')}</b> / {String(pipeline.steps.length).padStart(2, '0')}
          </div>
          <div className="step-copy" aria-live={playing ? 'off' : 'polite'}>
            <h2 className="step-title">{chosen.name}</h2>
            <p>{playing ? chosen.does : chosen.detail}</p>
          </div>
          <div className="flow-sample">
            <small>Synthetic sample data</small>
            {playing && hops.map(([from, to, cargo, text]) => {
              const Icon = cargoIcons[cargo];
              return (
                <span key={from + to} className="packet">
                  <Icon size={15} aria-hidden="true" />
                  {text}
                </span>
              );
            })}
          </div>
          <div className="step-move">
            <button type="button" aria-label="Back" disabled={!shown} onClick={() => stopAt(shown - 1)}>
              <ChevronLeft size={21} />
            </button>
            <button type="button" className="step-toggle" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
            </button>
            <button
              type="button"
              aria-label="Next"
              disabled={shown === pipeline.steps.length - 1}
              onClick={() => stopAt(shown + 1)}
            >
              <ChevronRight size={21} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
