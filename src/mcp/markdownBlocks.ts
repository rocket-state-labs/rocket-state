/**
 * The block structure of a Markdown document, read one line at a time as CommonMark
 * 0.31.2 reads it (https://spec.commonmark.org/0.31.2/, appendix "A parsing
 * strategy", phase 1), as far as one question needs: does this line start an HTML
 * block at the top level of the document, outside every block quote, list item and
 * code block?
 *
 * That is the only place `npx rocket-state skills` writes its markers, so it is the
 * only place it takes one for a marker. A marker shown as an example is anywhere
 * else: in a fenced or indented code block, in a list item (whose content is
 * measured from the item's own margin, not the document's), in a block quote, or
 * inside an HTML block that an earlier line opened.
 *
 * What a line holds after its first character is never read for its meaning: no
 * inline syntax, no link definitions. None of it can move a line in or out of a
 * container or a code block.
 *
 * Where the specification leaves a choice to its parser, this follows commonmark.js
 * and cmark, its reference parsers (cmark-gfm is what GitHub shows `AGENTS.md` with):
 * a tag alone on its line after a lazy paragraph line goes on with the paragraph.
 * (markdown-it opens an HTML block there; it agrees on every other line.)
 */
import {
  ATX_HEADING,
  CLOSING_FENCE,
  containsBlockEnd,
  enterQuote,
  HTML_BLOCKS,
  type HtmlBlockKind,
  OPENING_FENCE,
  readListMarker,
  SETEXT_UNDERLINE,
  TAG_ALONE,
  THEMATIC_BREAK,
} from './markdownBlockStarts';
import { MarkdownLine } from './markdownLine';

/** A block that holds other blocks, and that a line has to show it is still in. */
type Container =
  | { kind: 'quote' }
  /** `contentIndent`: the columns from the item's parent to where its content starts (§5.2). */
  | { kind: 'item'; contentIndent: number; hasContent: boolean };

/** The open block that holds lines rather than blocks. */
type Leaf =
  | { kind: 'paragraph' }
  /** `fence`: the run of backticks or tildes that opened it. */
  | { kind: 'fence'; fence: string }
  | { kind: 'indentedCode' }
  /**
   * `endsAt`: what a line of the block contains when it is the last; none: a blank
   * line ends it. `closing`: a line that ends it, for the kinds a blank line does not.
   */
  | { kind: 'html'; endsAt: RegExp | string | undefined; closing: string | undefined };

export class MarkdownBlocks {
  /** The containers the last line was in, outermost first. */
  private readonly containers: Container[] = [];
  /** The leaf the last line was in, which is in the innermost container. */
  private leaf: Leaf | undefined = undefined;
  /** The lines read so far, and the one (from 1) that opened `leaf`. */
  private linesRead = 0;
  private leafLine = 0;
  /** Whether the last line began a block of the document itself (see `startsAtTopLevel`). */
  private isLineAtTopLevel = false;

  /** Reads the next line; `true` when it starts an HTML block at the top level of the document. */
  readLine(text: string): boolean {
    this.linesRead += 1;
    this.isLineAtTopLevel = false;
    const line = new MarkdownLine(text);
    const matched = this.matchContainers(line);
    if (matched === this.containers.length && this.continueLeaf(line)) {
      return false;
    }
    this.isLineAtTopLevel = matched === 0;
    return this.startBlocks(line, matched);
  }

  /**
   * Phase 1, step 1: how many of the open containers the line shows it is still in.
   * A block quote needs its `>` (§5.1); a list item needs its content's indentation
   * or a blank line, unless the item has held nothing yet (§5.2, rule 3: an item
   * starts with at most one blank line).
   */
  private matchContainers(line: MarkdownLine): number {
    let matched = 0;
    for (const container of this.containers) {
      line.findNextNonspace();
      if (container.kind === 'quote') {
        if (line.isIndented || !line.rest.startsWith('>')) {
          break;
        }
        enterQuote(line);
      } else if (line.isBlank) {
        if (!container.hasContent) {
          break;
        }
        line.advanceToNextNonspace();
      } else if (line.indent >= container.contentIndent) {
        line.advanceColumns(container.contentIndent);
      } else {
        break;
      }
      matched += 1;
    }
    return matched;
  }

  /** Whether the open leaf takes the line, every container having taken it too. */
  private continueLeaf(line: MarkdownLine): boolean {
    const leaf = this.leaf;
    if (leaf === undefined) {
      return false;
    }
    line.findNextNonspace();
    if (leaf.kind === 'fence') {
      // §4.5: closed by a run of the same character, at least as long, indented
      // at most three columns from the container's margin
      const closing = line.isIndented ? undefined : CLOSING_FENCE.exec(line.rest)?.[1];
      if (closing?.[0] === leaf.fence[0] && closing.length >= leaf.fence.length) {
        this.leaf = undefined;
      }
      return true;
    }
    if (leaf.kind === 'indentedCode') {
      // §4.4: blank lines stay in the block; a line indented less ends it
      if (line.isIndented || line.isBlank) {
        return true;
      }
      this.leaf = undefined;
      return false;
    }
    if (leaf.kind === 'html') {
      const isLast =
        leaf.endsAt === undefined
          ? line.isBlank
          : containsBlockEnd(line.text.slice(line.offset), leaf.endsAt);
      if (isLast) {
        this.leaf = undefined;
      }
      return true;
    }
    if (line.isBlank) {
      this.leaf = undefined;
    }
    return false;
  }

  /**
   * Phase 1, step 2: the containers and the leaf the line opens, from where the open
   * ones left it. `matched` containers are still open; any other is closed when the
   * line opens a block, or when it is not the lazy continuation of a paragraph.
   */
  private startBlocks(line: MarkdownLine, matched: number): boolean {
    let depth = matched;
    // A paragraph the line is still in may be interrupted by only some blocks (§5.2, §4.6)
    let interruptsParagraph = depth === this.containers.length && this.leaf?.kind === 'paragraph';
    for (;;) {
      line.findNextNonspace();
      const rest = line.rest;
      if (line.isIndented) {
        // §4.4: indented code cannot interrupt a paragraph, a lazy one included
        if (line.isBlank || this.leaf?.kind === 'paragraph') {
          break;
        }
        this.addLeaf(depth, { kind: 'indentedCode' });
        return false;
      }
      if (rest.startsWith('>')) {
        enterQuote(line);
        this.openContainer(depth, { kind: 'quote' });
        depth = this.containers.length;
        interruptsParagraph = false;
        continue;
      }
      if (ATX_HEADING.test(rest) || THEMATIC_BREAK.test(rest)) {
        this.addLeaf(depth, undefined);
        return false;
      }
      const fence = OPENING_FENCE.exec(rest);
      if (fence !== null) {
        this.addLeaf(depth, { kind: 'fence', fence: fence[0] });
        return false;
      }
      const htmlBlock = HTML_BLOCKS.find(({ start }) => start.test(rest));
      if (htmlBlock !== undefined && (htmlBlock !== TAG_ALONE || this.leaf?.kind !== 'paragraph')) {
        return this.startHtmlBlock(line, depth, htmlBlock);
      }
      if (interruptsParagraph && SETEXT_UNDERLINE.test(rest)) {
        this.isLineAtTopLevel = false;
        this.leaf = undefined;
        return false;
      }
      const contentIndent = readListMarker(line, interruptsParagraph);
      if (contentIndent === undefined) {
        break;
      }
      this.openContainer(depth, { kind: 'item', contentIndent, hasContent: false });
      depth = this.containers.length;
      interruptsParagraph = false;
    }
    // §5.1, §5.2: text after containers the line left is the lazy continuation of
    // their paragraph, and keeps them open
    if (!line.isBlank && this.leaf?.kind === 'paragraph') {
      this.isLineAtTopLevel = false;
      return false;
    }
    this.closeContainers(depth);
    if (!line.isBlank) {
      this.addLeaf(depth, { kind: 'paragraph' });
    }
    return false;
  }

  /** §4.6: an HTML block, which ends on its first line when that line contains its end. */
  private startHtmlBlock(line: MarkdownLine, depth: number, kind: HtmlBlockKind): boolean {
    const opening = line.text.slice(line.offset);
    const { endsAt } = kind;
    const endsHere = endsAt !== undefined && containsBlockEnd(opening, endsAt);
    const closing = kind.closing?.(line.rest);
    this.addLeaf(depth, endsHere ? undefined : { kind: 'html', endsAt, closing });
    return this.containers.length === 0;
  }

  private closeContainers(depth: number): void {
    if (depth < this.containers.length) {
      this.containers.length = depth;
      this.leaf = undefined;
    }
  }

  private openContainer(depth: number, container: Container): void {
    this.addLeaf(depth, undefined);
    this.containers.push(container);
  }

  /** Puts a block in the innermost container that is still open, closing the leaf before it. */
  private addLeaf(depth: number, leaf: Leaf | undefined): void {
    this.closeContainers(depth);
    const parent = this.containers[this.containers.length - 1];
    if (parent !== undefined && parent.kind === 'item') {
      parent.hasContent = true;
    }
    this.leaf = leaf;
    this.leafLine = this.linesRead;
  }

  /**
   * Whether the last line began a block of the document itself, in no container that
   * was open before it and continuing no paragraph or code block: a line after a
   * section's end marker does. (It may open a list item or a block quote of its own.)
   */
  get startsAtTopLevel(): boolean {
    return this.isLineAtTopLevel;
  }

  /** The line (from 1) that opened the last block put in a container or the document. */
  get lastBlockLine(): number {
    return this.leafLine;
  }

  /**
   * The line that ends the block the last line was in, when a blank line would not:
   * a fenced code block's own fence, or the closing text of an HTML block such as a
   * comment or a `<script>`, written inside the containers the block is in, so that
   * it ends the block and nothing else. A block that runs to the end of the document
   * reads the same ended there (§4.5, §4.6).
   */
  get closingLine(): string | undefined {
    const leaf = this.leaf;
    let closing: string | undefined;
    if (leaf?.kind === 'fence') {
      closing = leaf.fence;
    } else if (leaf?.kind === 'html') {
      closing = leaf.closing;
    }
    if (closing === undefined) {
      return undefined;
    }
    const margins = this.containers.map((container) =>
      container.kind === 'quote' ? '> ' : ' '.repeat(container.contentIndent),
    );
    return margins.join('') + closing;
  }
}
