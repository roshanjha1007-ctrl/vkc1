import React from 'react';
import { Link } from 'react-router-dom';

function isSafeHref(href) {
  if (!href || typeof href !== 'string') return false;
  const trimmed = href.trim();
  if (trimmed.startsWith('/')) return true;
  return /^(https?:|mailto:|tel:)/i.test(trimmed);
}

function renderInline(text) {
  const nodes = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={`b-${key++}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={`i-${key++}`}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(<code key={`c-${key++}`} className="md-code">{token.slice(1, -1)}</code>);
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        const [, label, href] = linkMatch;
        if (href.startsWith('/')) {
          nodes.push(<Link key={`l-${key++}`} to={href} className="md-link">{label}</Link>);
        } else {
          nodes.push(
            <a key={`a-${key++}`} href={href} target="_blank" rel="noopener noreferrer" className="md-link">
              {label}
            </a>
          );
        }
      } else {
        nodes.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

/**
 * Pure React Markdown renderer with zero dangerouslySetInnerHTML.
 */
export default function MarkdownRenderer({ content = '' }) {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trimEnd();
    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (line.startsWith('### ')) {
      blocks.push(<h3 key={`h3-${i}`} className="md-h3">{renderInline(line.slice(4))}</h3>);
      i += 1;
    } else if (line.startsWith('## ')) {
      blocks.push(<h2 key={`h2-${i}`} className="md-h2">{renderInline(line.slice(3))}</h2>);
      i += 1;
    } else if (line.startsWith('# ')) {
      blocks.push(<h1 key={`h1-${i}`} className="md-h1">{renderInline(line.slice(2))}</h1>);
      i += 1;
    } else if (/^[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(<li key={`li-${i}`}>{renderInline(lines[i].trim().replace(/^[-*]\s+/, ''))}</li>);
        i += 1;
      }
      blocks.push(<ul key={`ul-${i}`} className="md-ul">{items}</ul>);
    } else if (/^\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(<li key={`oli-${i}`}>{renderInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>);
        i += 1;
      }
      blocks.push(<ol key={`ol-${i}`} className="md-ol">{items}</ol>);
    } else {
      const paraLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^#{1,3}\s+/.test(lines[i]) &&
        !/^[-*]\s+/.test(lines[i].trim()) &&
        !/^\d+\.\s+/.test(lines[i].trim())
      ) {
        paraLines.push(lines[i].trim());
        i += 1;
      }
      blocks.push(
        <p key={`p-${i}`} className="md-p">
          {paraLines.map((pl, idx) => (
            <React.Fragment key={idx}>
              {renderInline(pl)}
              {idx < paraLines.length - 1 && <br />}
            </React.Fragment>
          ))}
        </p>
      );
    }
  }

  return <div className="md-prose">{blocks}</div>;
}
