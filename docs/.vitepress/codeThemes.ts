/**
 * The two code-block themes. The site is black and white with one warm accent, and
 * so is its code: structure is carried by weight and tone, and the accent marks the
 * literal values a reader is most likely to change.
 */
interface CodeTheme {
  name: string;
  type: 'light' | 'dark';
  colors: Record<string, string>;
  tokenColors: Array<{ scope: string[]; settings: { foreground?: string; fontStyle?: string } }>;
}

interface Palette {
  background: string;
  text: string;
  strong: string;
  muted: string;
  faint: string;
  accent: string;
}

function createCodeTheme(name: string, type: 'light' | 'dark', palette: Palette): CodeTheme {
  return {
    name,
    type,
    colors: {
      'editor.background': palette.background,
      'editor.foreground': palette.text,
    },
    tokenColors: [
      {
        scope: ['comment', 'punctuation.definition.comment'],
        settings: { foreground: palette.faint, fontStyle: 'italic' },
      },
      {
        scope: ['keyword', 'storage', 'storage.type', 'keyword.control', 'keyword.operator.new'],
        settings: { foreground: palette.strong, fontStyle: 'bold' },
      },
      {
        scope: ['string', 'string.template', 'constant.numeric', 'constant.language'],
        settings: { foreground: palette.accent },
      },
      {
        scope: ['entity.name.function', 'support.function', 'meta.function-call entity.name'],
        settings: { foreground: palette.strong },
      },
      {
        scope: ['entity.name.type', 'support.type', 'entity.name.class', 'entity.name.tag'],
        settings: { foreground: palette.strong },
      },
      {
        scope: ['punctuation', 'meta.brace', 'keyword.operator', 'entity.other.attribute-name'],
        settings: { foreground: palette.muted },
      },
      {
        scope: ['variable', 'variable.other', 'meta.object-literal.key', 'variable.parameter'],
        settings: { foreground: palette.text },
      },
    ],
  };
}

export const lightCodeTheme = createCodeTheme('rocket-light', 'light', {
  background: '#f7f7f6',
  text: '#33363c',
  strong: '#16181c',
  muted: '#636870',
  faint: '#6d727c',
  accent: '#9a5b13',
});

export const darkCodeTheme = createCodeTheme('rocket-dark', 'dark', {
  background: '#16181c',
  text: '#c3c7cd',
  strong: '#ffffff',
  muted: '#a6abb3',
  faint: '#7e848e',
  accent: '#e3a857',
});
