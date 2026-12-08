import type { Row } from '../types';

export function isDone(row: Pick<Row, 'status'>): boolean {
  return row.status.category === 'done';
}

export function doneCount(rows: readonly Pick<Row, 'status'>[]): number {
  return rows.filter(isDone).length;
}
