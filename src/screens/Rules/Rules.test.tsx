import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Rules } from './Rules';
import { RULE_SECTIONS } from './rulesCopy';
import readme from '../../../README.md?raw';

/** The "### " headings under README.md "## House rules", in order. */
function readmeRuleHeadings(): string[] {
  const start = readme.indexOf('\n## House rules');
  expect(start, 'README.md has a "## House rules" section').toBeGreaterThan(-1);
  const rest = readme.slice(start + 1);
  const end = rest.indexOf('\n## ', 1);
  const section = end === -1 ? rest : rest.slice(0, end);
  return [...section.matchAll(/^### (.+)$/gm)].map((m) => (m[1] ?? '').trim());
}

describe('Rules screen', () => {
  it('has one section for every rule heading in README "House rules", in the same order', () => {
    const headings = readmeRuleHeadings();
    expect(headings.length).toBeGreaterThan(10);
    expect(RULE_SECTIONS.map((s) => s.readme)).toEqual(headings);
  });

  it('gives every section a unique id and title', () => {
    expect(new Set(RULE_SECTIONS.map((s) => s.id)).size).toBe(RULE_SECTIONS.length);
    expect(new Set(RULE_SECTIONS.map((s) => s.title)).size).toBe(RULE_SECTIONS.length);
  });

  it('renders every section as a titled region, with contents links', () => {
    render(
      <MemoryRouter>
        <Rules />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'House rules' })).toBeInTheDocument();
    const toc = screen.getByRole('navigation', { name: 'Rules contents' });
    for (const s of RULE_SECTIONS) {
      expect(screen.getByRole('region', { name: s.title })).toHaveAttribute('id', s.id);
      expect(within(toc).getByRole('link', { name: s.title })).toHaveAttribute('href', `#${s.id}`);
    }
    expect(screen.getByRole('link', { name: 'Back to the bar' })).toHaveAttribute('href', '/');
    expect(document.title).toBe('House rules · Shithead');
  });

  it('illustrates with named cards', () => {
    render(
      <MemoryRouter>
        <Rules />
      </MemoryRouter>,
    );
    const specials = screen.getByRole('region', { name: 'The specials' });
    expect(within(specials).getByRole('img', { name: 'Ten of hearts' })).toBeInTheDocument();
  });
});
