import { Link } from 'react-router';
import { Card, useDocumentTitle } from '../../ui';
import { RULE_SECTIONS, type RuleSection } from './rulesCopy';
import styles from './Rules.module.css';

function Illustration({ section }: { section: RuleSection }) {
  if (!section.cards) return null;
  return (
    <figure className={styles.figure}>
      <div className={styles.cards}>
        {section.cards.map((card, i) => (
          <Card
            key={`${card ?? 'down'}-${i}`}
            card={card ?? undefined}
            faceDown={card === null}
            size="table"
            className={styles.card}
          />
        ))}
      </div>
      {section.caption && <figcaption className={styles.caption}>{section.caption}</figcaption>}
    </figure>
  );
}

export interface RulesContentProps {
  /** Heading level of each section: 2 on the Rules screen, 3 inside the table's drawer. */
  level?: 2 | 3;
  /** Prefix for the section ids, so two copies on one page never share an id. */
  idPrefix?: string;
  /** Draws its own chalkboard (inside the table's drawer, which is oak). */
  boxed?: boolean;
}

/** The House rules as chalkboard copy (README.md "House rules" is canonical). */
export function RulesContent({ level = 2, idPrefix = '', boxed = false }: RulesContentProps) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className={boxed ? `${styles.content} ${styles.board} ${styles.boxed}` : styles.content}>
      {RULE_SECTIONS.map((section) => (
        <section
          key={section.id}
          id={`${idPrefix}${section.id}`}
          className={styles.section}
          aria-labelledby={`${idPrefix}${section.id}-title`}
          data-rule={section.readme}
        >
          <Heading id={`${idPrefix}${section.id}-title`} className={styles.heading}>
            {section.title}
          </Heading>
          <div className={styles.body}>{section.body}</div>
          <Illustration section={section} />
        </section>
      ))}
    </div>
  );
}

/** /rules — the House rules, chalked up by the fire. */
export function Rules() {
  useDocumentTitle('House rules');
  return (
    <main className={styles.page}>
      <div className={styles.board}>
        <header className={styles.header}>
          <h1 className={styles.title}>House rules</h1>
          <p className={styles.intro}>
            Get rid of all your cards before anyone else. Whoever’s left holding the most is the
            Shithead.
          </p>
        </header>
        <nav aria-label="Rules contents" className={styles.toc}>
          <ol>
            {RULE_SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.title}</a>
              </li>
            ))}
          </ol>
        </nav>
        <RulesContent />
        <Link className={styles.back} to="/">
          Back to the bar
        </Link>
      </div>
    </main>
  );
}
