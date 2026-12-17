import React, { useMemo } from 'react';
import katex from 'katex';

interface FormattedMessageProps {
  content: string;
  className?: string;
}

/**
 * Parses and renders text with embedded LaTeX math ($...$ and $$...$$) and basic markdown formatting.
 */
export const FormattedMessage: React.FC<FormattedMessageProps> = ({ content, className = '' }) => {
  const renderedContent = useMemo(() => {
    if (!content) return null;

    // Pattern to match $$block math$$ or $inline math$, avoiding escaped dollar signs \$
    const regex = /(\$\$[\s\S]*?\$\$|(?<!\\)\$(?!\$)(?:\\\$|[\s\S])*?(?<!\\)\$)/g;
    const parts = content.split(regex);

    return parts.map((part, index) => {
      if (part.startsWith('$$') && part.endsWith('$$') && part.length >= 4) {
        // Block math
        const math = part.slice(2, -2).trim();
        try {
          const html = katex.renderToString(math, {
            displayMode: true,
            throwOnError: false,
            trust: false,
          });
          return (
            <span
              key={`block-math-${index}`}
              className="block my-2 overflow-x-auto py-1 text-cyan-200"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        } catch {
          return <span key={`raw-math-${index}`}>{part}</span>;
        }
      } else if (part.startsWith('$') && part.endsWith('$') && part.length >= 2) {
        // Inline math
        const math = part.slice(1, -1).trim();
        try {
          const html = katex.renderToString(math, {
            displayMode: false,
            throwOnError: false,
            trust: false,
          });
          return (
            <span
              key={`inline-math-${index}`}
              className="inline-block px-0.5 text-cyan-200 font-medium"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        } catch {
          return <span key={`raw-math-${index}`}>{part}</span>;
        }
      }

      // Plain text: unescape \$ to $ and support bold, italic, and inline code
      const plainPart = part.replace(/\\\$/g, '$');
      return renderFormattedText(plainPart, index);
    });
  }, [content]);

  return <div className={`leading-relaxed whitespace-pre-line ${className}`}>{renderedContent}</div>;
};

function renderFormattedText(text: string, partIndex: number): React.ReactNode {
  if (!text) return null;

  // Split by bold (**bold**) and inline code (`code`)
  const inlineRegex = /(\*\*.*?\*\*|`.*?`)/g;
  const segments = text.split(inlineRegex);

  return (
    <React.Fragment key={`text-part-${partIndex}`}>
      {segments.map((segment, sIdx) => {
        if (segment.startsWith('**') && segment.endsWith('**') && segment.length >= 4) {
          return (
            <strong key={`bold-${partIndex}-${sIdx}`} className="font-bold text-white">
              {segment.slice(2, -2)}
            </strong>
          );
        }
        if (segment.startsWith('`') && segment.endsWith('`') && segment.length >= 2) {
          return (
            <code
              key={`code-${partIndex}-${sIdx}`}
              className="px-1.5 py-0.5 rounded bg-slate-800/80 text-cyan-300 font-mono text-xs border border-slate-700/60"
            >
              {segment.slice(1, -1)}
            </code>
          );
        }
        return segment;
      })}
    </React.Fragment>
  );
}
