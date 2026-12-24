import { text } from './dom';

type StudentResult =
  | { kind: 'student'; name: string }
  | { kind: 'multiple' | 'unavailable' | 'empty' };

export function getStudent(block: HTMLElement): StudentResult {
  for (const table of block.querySelectorAll<HTMLTableElement>('.tab-content table')) {
    const headers = Array.from(table.querySelectorAll('thead th'));
    const column = headers.findIndex(cell => text(cell) === 'Ученик');
    if (column < 0) continue;

    let name = '';
    for (const row of table.querySelectorAll<HTMLTableRowElement>('tbody tr')) {
      if (row.cells.length !== headers.length) continue;
      const value = text(row.cells[column]);
      if (!value) continue;
      if (name) return { kind: 'multiple' };
      name = value;
    }
    return name ? { kind: 'student', name } : { kind: 'empty' };
  }
  return { kind: 'unavailable' };
}
