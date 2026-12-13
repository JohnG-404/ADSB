// Remoção e edição de campos em objetos JSON, usadas nas respostas dos players.

import type { JsonEdit, JsonPrune } from './services';

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null;
const WILDCARD = new Set(['*', '[-]']);

/** Chaves de `node` que casam com um segmento do caminho. */
function keysFor(node: Obj, segment: string): string[] {
  if (WILDCARD.has(segment)) return Object.keys(node);
  return Object.prototype.hasOwnProperty.call(node, segment) ? [segment] : [];
}

/** Objetos que ficam no fim de `segments` a partir de `root`. */
function walk(root: unknown, segments: string[]): Obj[] {
  let nodes: Obj[] = isObj(root) ? [root] : [];
  for (const seg of segments) {
    const next: Obj[] = [];
    for (const n of nodes) for (const k of keysFor(n, seg)) if (isObj(n[k])) next.push(n[k] as Obj);
    nodes = next;
    if (!nodes.length) break;
  }
  return nodes;
}

/** O caminho existe no objeto? */
export function hasPath(root: unknown, path: string): boolean {
  const segs = path.split('.');
  const last = segs.pop()!;
  return walk(root, segs).some((n) => keysFor(n, last).length > 0);
}

/** Remove um caminho. Retorna quantos campos saíram. */
export function removePath(root: unknown, path: string): number {
  const segs = path.split('.');
  const last = segs.pop()!;
  let removed = 0;
  for (const n of walk(root, segs)) {
    if (Array.isArray(n) && WILDCARD.has(last)) {
      removed += n.length;
      n.length = 0;
      continue;
    }
    for (const k of keysFor(n, last)) {
      delete n[k];
      removed++;
    }
  }
  return removed;
}

/** Aplica as regras de remoção ao objeto (no lugar). Retorna quantos campos saíram. */
export function pruneJson(root: unknown, rules: JsonPrune[]): number {
  if (!isObj(root)) return 0;
  let removed = 0;
  for (const rule of rules) {
    if (rule.require && !rule.require.every((p) => hasPath(root, p))) continue;
    for (const p of rule.remove) removed += removePath(root, p);
  }
  return removed;
}

/** Troca, em qualquer nível, o valor de toda chave com o nome dado. Retorna quantas trocou. */
export function editJson(root: unknown, edit: Pick<JsonEdit, 'key' | 'value'>): number {
  let changed = 0;
  const seen = new Set<unknown>();
  const visit = (node: unknown) => {
    if (!isObj(node) || seen.has(node)) return;
    seen.add(node);
    for (const k of Object.keys(node)) {
      if (k === edit.key && node[k] !== edit.value) {
        node[k] = edit.value;
        changed++;
      } else visit(node[k]);
    }
  };
  visit(root);
  return changed;
}
