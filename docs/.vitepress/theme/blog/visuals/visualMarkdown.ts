import type { ConsoleData, FlowData, MatrixData, TimelineData, VisualData } from './types.ts';

/**
 * An article's visual in the page's Markdown copy, written from the same data the drawing is:
 * a matrix as a table, a timeline as its events in order, a console as the calls and what they
 * returned, who talks to whom as its links. A language model that reads the copy reads what the
 * reader sees, step by step in the captions.
 */
function table(header: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [line(header), line(header.map(() => ':--')), ...rows.map(line)].join('\n');
}

function matrixMarkdown(data: MatrixData): string {
  const rows = data.rows.map((row) => [
    row.label,
    ...row.cells.map((cell) => {
      if (cell.mark === 'yes') return 'yes';
      if (cell.mark === 'no') return 'no';
      return cell.text ?? '';
    }),
  ]);
  return table([data.corner, ...data.columns], rows);
}

function timelineMarkdown(data: TimelineData): string {
  return data.runs
    .map((run) => {
      const events = run.events.map((event) => {
        const changes = event.changes.length === 0 ? 'no changes' : event.changes.map((change) => `\`${change}\``).join(', ');
        return `- ${event.at.toLocaleString('en-US')} ${data.unit}: \`${event.label}\`, ${changes}. The screen shows ${event.badge}.`;
      });
      return [run.label === undefined ? '' : `**${run.label}**\n`, ...events].filter((line) => line !== '').join('\n');
    })
    .join('\n\n');
}

function consoleMarkdown(data: ConsoleData): string {
  const calls = data.entries.map((entry) => {
    const trimmed = entry.trimmed === undefined ? '' : ` (${entry.trimmed})`;
    return `\`${entry.tool} ${entry.args}\` returned${trimmed}:\n\n\`\`\`json\n${entry.lines.join('\n')}\n\`\`\``;
  });
  const asked = data.prompt === undefined ? data.note : `Asked: "${data.prompt}" ${data.note}`;
  return [asked, ...calls].join('\n\n');
}

function flowMarkdown(data: FlowData): string {
  const nameOf = (id: string) => data.parties.find((party) => party.id === id)?.label ?? id;
  return data.links
    .map((link) => {
      const verb = link.isAbsent === true ? 'does not reach' : 'to';
      return `- ${nameOf(link.from)} ${verb} ${nameOf(link.to)}: ${link.label}`;
    })
    .join('\n');
}

function bodyOf(data: VisualData): string {
  switch (data.kind) {
    case 'matrix':
      return matrixMarkdown(data);
    case 'timeline':
      return timelineMarkdown(data);
    case 'console':
      return consoleMarkdown(data);
    case 'flow':
      return flowMarkdown(data);
    case 'drawing':
      return data.markdown;
  }
}

/** A sentence's last stop, once: a source that ends with one keeps it. */
function asSentence(text: string): string {
  return text.endsWith('.') ? text : `${text}.`;
}

export function visualMarkdown(data: VisualData): string {
  const steps = data.steps.map((step, index) => `${index + 1}. ${step.caption}`).join('\n');
  const source = data.source === undefined ? '' : `\n\n${asSentence(data.source)}`;
  return `**${data.title}.** ${data.alt}\n\n${bodyOf(data)}\n\n${steps}${source}`;
}
