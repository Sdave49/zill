import type { ReachLabel } from './types';

interface HeapEntry {
  readonly label: ReachLabel;
  readonly seq: number;
}

function comesBefore(a: HeapEntry, b: HeapEntry): boolean {
  if (a.label.distM !== b.label.distM) return a.label.distM < b.label.distM;
  if (a.label.streakSec !== b.label.streakSec) return a.label.streakSec < b.label.streakSec;
  if (a.label.node !== b.label.node) return a.label.node < b.label.node;
  return a.seq < b.seq;
}

/**
 * Deterministic binary min-heap ordered by distM (ties broken by streakSec, node, push sequence).
 */
export class ReachMinHeap {
  private readonly items: HeapEntry[] = [];
  private nextSeq = 0;

  get size(): number {
    return this.items.length;
  }

  push(label: ReachLabel): void {
    const entry: HeapEntry = { label, seq: this.nextSeq++ };
    const a = this.items;
    a.push(entry);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (comesBefore(a[parent]!, entry)) break;
      a[i] = a[parent]!;
      i = parent;
    }
    a[i] = entry;
  }

  pop(): ReachLabel | undefined {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (!top) return undefined;
    if (!a.length || !last) return top.label;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= a.length) break;
      if (child + 1 < a.length && comesBefore(a[child + 1]!, a[child]!)) child++;
      if (comesBefore(last, a[child]!)) break;
      a[i] = a[child]!;
      i = child;
    }
    a[i] = last;
    return top.label;
  }
}
