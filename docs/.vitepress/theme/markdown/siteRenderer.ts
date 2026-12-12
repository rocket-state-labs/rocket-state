import { absoluteUrl } from '../blog/site.ts';
import { figureCaption } from '../../pageMarkdown.ts';
import type { ComponentRenderer } from '../../pageMarkdown.ts';
import { COMPONENT_FORMS } from './componentForms.ts';
import { BLOCK_FIGURES, INLINE_FIGURES } from './figureMarkdown.ts';

/**
 * The site's renderer of components into Markdown (`pageToMarkdown`'s `renderer`), from the forms
 * decided for each (`componentForms.ts`) and the figures read from the repository
 * (`figureMarkdown.ts`). A component with no decided form stops the copy: it never vanishes
 * unnoticed.
 */
export function siteRenderer(pageUrl: string): ComponentRenderer {
  const onPage = absoluteUrl(pageUrl);
  return {
    block(name, attributes, inner, clean) {
      const form = COMPONENT_FORMS[name];
      if (form === undefined) throw new Error(`${pageUrl}: <${name}> has no Markdown form (theme/markdown/componentForms.ts)`);
      if (name === 'BlogFigure') return figureCaption(attributes.caption ?? '', pageUrl);
      switch (form.kind) {
        case 'figures': {
          const render = BLOCK_FIGURES[name] ?? INLINE_FIGURES[name];
          if (render === undefined) throw new Error(`<${name}> shows figures, and figureMarkdown.ts has none for it`);
          return render(attributes);
        }
        case 'content': {
          const kept = clean(inner);
          return form.render === undefined ? kept : form.render(attributes, kept);
        }
        case 'sentence':
          return `*${form.text}, shown on the page: ${onPage}*`;
        default:
          return undefined;
      }
    },
    inline(name, attributes) {
      const render = INLINE_FIGURES[name];
      if (render !== undefined) return render(attributes);
      if (COMPONENT_FORMS[name] === undefined) throw new Error(`${pageUrl}: <${name}> has no Markdown form (theme/markdown/componentForms.ts)`);
      return '';
    },
  };
}
