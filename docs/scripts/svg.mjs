// Small helpers shared by the scripts that draw the README's images.
//
// GitHub shows an SVG in a README as an image: no JavaScript runs and no web font
// loads, so these files use system fonts and plain CSS. Each image is written twice,
// for light and dark pages, and the README picks one with <picture>.

export const THEMES = {
  light: {
    paper: '#ffffff',
    tint: '#f7f7f6',
    ink: '#16181c',
    muted: '#5b5f66',
    faint: '#6d727c',
    border: '#e4e4e0',
    still: '#c9cbce',
    accent: '#9a5b13',
    panel: '#16181c',
    panelBorder: '#2c2f36',
    panelSoft: '#1f2227',
    panelText: '#b9bec6',
    panelBright: '#e7e9ec',
    panelLabel: '#7e848e',
    panelAccent: '#e3a857',
  },
  dark: {
    paper: '#0d1117',
    tint: '#161b22',
    ink: '#f2f3f5',
    muted: '#a6abb3',
    faint: '#8a9099',
    border: '#2c2f36',
    still: '#3a3d44',
    accent: '#e3a857',
    panel: '#16181c',
    panelBorder: '#2c2f36',
    panelSoft: '#1f2227',
    panelText: '#b9bec6',
    panelBright: '#e7e9ec',
    panelLabel: '#7e848e',
    panelAccent: '#e3a857',
  },
};

export const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
export const MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace";

export function escapeXml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function svgDocument({ width, height, title, style = '', body }) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" ` +
    `height="${height}" role="img" aria-label="${escapeXml(title)}">\n` +
    `<title>${escapeXml(title)}</title>\n` +
    (style === '' ? '' : `<style>${style}</style>\n`) +
    `${body}\n</svg>\n`
  );
}
