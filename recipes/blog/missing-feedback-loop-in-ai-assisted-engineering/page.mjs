// page.mjs: how this article reads the page and types into it. jsdom is a DOM, not a browser
// tool: the outline is written for this article, and nothing here claims what a browser tool
// would print.

/** The page as a browser tool's text snapshot would list it. Written for this article. */
export function outline() {
  const lines = [];
  const walk = (element, depth) => {
    const tag = element.tagName.toLowerCase();
    const pad = '  '.repeat(depth);
    const text = (element.textContent ?? '').trim();
    if (tag === 'input')
      return void lines.push(`${pad}- textbox "Search parts" value="${element.value}"`);
    if (tag === 'button') return void lines.push(`${pad}- button "${text}"`);
    if (tag === 'li') return void lines.push(`${pad}- listitem "${text}"`);
    if (tag === 'p') return void lines.push(`${pad}- text "${text}"`);
    for (const child of element.children) walk(child, depth + (tag === 'ul' ? 1 : 0));
  };
  walk(document.body, 0);
  return lines.join('\n');
}

/** Types into the textbox the way a user does: a value change and an input event. */
export function type(input, value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
}
