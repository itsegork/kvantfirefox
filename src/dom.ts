export const cardSelector = '.block.block-themed';
export const tabsSelector = ':scope > .block .nav-tabs';

export function text(element?: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

export function findByText(root: ParentNode, selector: string, label: string) {
  return Array.from(root.querySelectorAll<HTMLElement>(selector)).find(el => text(el) === label);
}
