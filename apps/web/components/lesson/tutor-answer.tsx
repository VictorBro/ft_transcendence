import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

/*
 * The tutor's answer, in the Markdown the model writes (#213): bold,
 * lists, headings, and with remark-gfm the tables and strikethrough a
 * model reaches for (a conjugation table, ~~allé~~). The text comes from an LLM, so no raw HTML: without
 * rehype-raw, react-markdown shows a tag as text, and its default
 * urlTransform drops javascript: links. Images are not shown either: one
 * would load from anywhere the model points to.
 *
 * Styled as RichText, the lesson's own teaching texts.
 */

const heading = 'font-semibold text-ink';

const components: Components = {
  p: ({ children }) => <p>{children}</p>,
  ul: ({ children }) => <ul className="flex list-disc flex-col gap-1 pl-6">{children}</ul>,
  ol: ({ children, start }) => (
    <ol start={start} className="flex list-decimal flex-col gap-1 pl-6">
      {children}
    </ol>
  ),
  strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  del: ({ children }) => <del className="text-ink-2 line-through">{children}</del>,
  // A wide table scrolls on its own on a phone, not the whole page, and so
  // takes the focus: the arrow keys scroll it too.
  table: ({ children }) => (
    <div tabIndex={0} className="tutor-answer-scroll">
      <table className="border-collapse text-left text-[15px]">{children}</table>
    </div>
  ),
  th: ({ children, style }) => (
    <th
      style={style}
      className="border border-hairline bg-fill-1 px-3 py-1.5 font-semibold text-ink"
    >
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td style={style} className="border border-hairline px-3 py-1.5">
      {children}
    </td>
  ),
  // A heading of an answer is a small title, not a page heading: the page has its own.
  h1: ({ children }) => <p className={`${heading} text-lg`}>{children}</p>,
  h2: ({ children }) => <p className={`${heading} text-lg`}>{children}</p>,
  h3: ({ children }) => <p className={heading}>{children}</p>,
  h4: ({ children }) => <p className={heading}>{children}</p>,
  h5: ({ children }) => <p className={heading}>{children}</p>,
  h6: ({ children }) => <p className={heading}>{children}</p>,
  code: ({ children }) => (
    <code className="rounded bg-fill-2 px-1 font-semibold text-accent">{children}</code>
  ),
  pre: ({ children }) => (
    <pre
      tabIndex={0}
      className="tutor-answer-scroll rounded-row bg-fill-1 p-3 [&_code]:bg-transparent [&_code]:p-0"
    >
      {children}
    </pre>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-ring pl-3 text-ink-2">{children}</blockquote>
  ),
  // A footnote link stays on the page; any other opens a new tab.
  a: ({ children, href }) =>
    href?.startsWith('#') ? (
      <a href={href} className="text-accent underline">
        {children}
      </a>
    ) : (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="text-accent underline"
      >
        {children}
      </a>
    ),
  hr: () => <hr className="border-hairline" />,
};

/**
 * cut: an answer stopped by an error. It trails off with a … at the end of
 * its last block, not on a line of its own, so it reads as cut short.
 */
export function TutorAnswer({ text, cut = false }: { text: string; cut?: boolean }) {
  return (
    <div
      className={`flex flex-col gap-3 leading-relaxed ${
        cut ? "[&>:last-child]:after:content-['…']" : ''
      }`}
    >
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={components}
        disallowedElements={['img']}
        unwrapDisallowed
      >
        {text}
      </Markdown>
    </div>
  );
}

/**
 * The tutor's turn before its first word (discussion.tsx): three dots where
 * the answer will start. Only seen: the discussion announces it in its own
 * live region. Still under prefers-reduced-motion. No data-turn: not a turn.
 * Class names written whole: Tailwind only sees literal strings.
 */
export function TutorThinking() {
  return (
    <li
      data-slot="tutor-thinking"
      aria-hidden="true"
      className="flex items-center gap-1.5 self-start py-2"
    >
      <span className="size-2 rounded-full bg-ink-3 motion-safe:animate-bounce motion-safe:[animation-delay:-0.3s]" />
      <span className="size-2 rounded-full bg-ink-3 motion-safe:animate-bounce motion-safe:[animation-delay:-0.15s]" />
      <span className="size-2 rounded-full bg-ink-3 motion-safe:animate-bounce" />
    </li>
  );
}
