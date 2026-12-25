import { expect, it } from 'vitest';
import { pipelines } from '../components/pipeline/pipelines';

it.each(pipelines.map((p) => [p.tab, p] as const))('%s: every arrow joins real, separate steps and runs straight', (_, p) => {
  const ids = p.steps.map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(new Set(p.steps.map((s) => s.at.join())).size).toBe(ids.length);
  // Every step can be reached, except where data comes in.
  for (const s of p.steps.slice(1)) expect(s.kind === 'intake' || p.links.some((l) => l.to === s.id), s.id).toBe(true);
  for (const link of p.links) {
    expect(ids).toEqual(expect.arrayContaining([link.from, link.to]));
    const at = (id: string) => p.steps.find((s) => s.id === id)!.at,
      points = [at(link.from), ...(link.via ?? []), at(link.to)];
    points.slice(1).forEach((b, i) => expect(points[i][0] === b[0] || points[i][1] === b[1]).toBe(true));
  }
});
it.each(pipelines.map((p) => [p.tab, p] as const))('%s: the film uses real arrows and visits every step', (_, p) => {
  const seen = new Set(p.play.flat().flatMap(([from, to]) => [from, to]));
  for (const [from, to] of p.play.flat()) expect(p.links.some((l) => l.from === from && l.to === to), from + ' to ' + to).toBe(true);
  expect(p.steps.map((s) => s.id).filter((id) => !seen.has(id))).toEqual([]);
});
it('keeps primary model steps marked for release without publishing the model name', () => {
  const primary = pipelines.flatMap((p) => p.steps).filter((s) => s.name === 'Primary model');
  expect(primary.map((s) => s.stage)).toEqual(['release', 'release']);
  expect(JSON.stringify(pipelines)).not.toMatch(/GPT-|OpenAI/i);
});
