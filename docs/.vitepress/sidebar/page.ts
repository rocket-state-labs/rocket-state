import type { DefaultTheme } from 'vitepress';

export type SidebarItem = DefaultTheme.SidebarItem;

/**
 * One page in the sidebar. `typed` lists the things a developer types that the
 * page documents: each becomes a small chip under the page title, linking to the
 * heading that documents it. The page title says what problem is solved; the chips
 * say with what, so both questions are answered without opening the page.
 */
export function page(
  title: string,
  link: string,
  typed: Array<[label: string, anchor: string]> = [],
): SidebarItem {
  const item: SidebarItem = { text: title, link };
  if (typed.length > 0) {
    item.items = typed.map(([label, anchor]) => ({
      text: `<code>${escapeHtml(label)}</code>`,
      link: `${link}#${anchor}`,
    }));
  }
  return item;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
