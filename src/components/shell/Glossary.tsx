/**
 * The glossary: a button in every page header (and the outside view's bar and the
 * landing nav), a "?" shortcut, a command-palette entry, and <Term> for inline words.
 * All of them open one searchable side panel.
 */
import { AnimatePresence, motion } from 'motion/react';
import { BookOpenText, ChevronDown, Search, X } from 'lucide-react';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { GLOSSARY, GLOSSARY_BY_ID, GLOSSARY_CATEGORIES, searchGlossary, type GlossaryCategory, type GlossaryTerm } from '@/data/glossary';
import { useGlossary } from '@/store/glossary';

/** The header button. `tone` matches where it sits. */
export function GlossaryButton({ tone = 'key', label = false }: { tone?: 'key' | 'glass' | 'dark'; label?: boolean }) {
  const show = useGlossary((s) => s.show);
  return (
    <button
      onClick={() => show()}
      aria-label="Open the glossary"
      title="Glossary: what every term means (?)"
      className={clsx(
        tone === 'key' && 'key-btn !h-10',
        tone === 'glass' && 'grid h-10 place-items-center rounded-xl px-2.5 text-[var(--color-ink-2)] hover:bg-white/50',
        tone === 'dark' && 'h-10 rounded-[5px] px-3 text-[13px] font-medium text-white/85 hover:bg-white/10 hover:text-white',
        label ? 'gap-2 !px-3' : tone === 'key' && '!w-10 !px-0',
        'inline-flex items-center justify-center',
      )}
    >
      <BookOpenText size={16} />
      {label && <span className="text-[13px] font-medium">Glossary</span>}
    </button>
  );
}

/** An inline word that opens the glossary at its entry. */
export function Term({ id, children }: { id: string; children: ReactNode }) {
  const show = useGlossary((s) => s.show);
  const t = GLOSSARY_BY_ID[id];
  if (!t) return <>{children}</>;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        show(id);
      }}
      title={`${t.term}${t.full ? ` (${t.full})` : ''}: ${t.meaning}`}
      className="cursor-help underline decoration-[var(--color-hairline-strong,currentColor)] decoration-dotted underline-offset-[3px] hover:decoration-solid"
    >
      {children}
    </button>
  );
}

/** "?" opens it from anywhere (not while typing); Esc closes it. */
function useGlossaryKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useGlossary.getState();
      if (e.key === 'Escape' && s.open) {
        e.stopPropagation();
        s.hide();
        return;
      }
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
      if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (s.open) s.hide();
        else s.show();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}

export function GlossaryPanel() {
  useGlossaryKeys();
  const { open, focus, hide } = useGlossary();
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="veil" className="fixed inset-0 z-[120] bg-[rgb(28_35_33/0.28)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={hide} aria-hidden />
          <motion.aside
            key="panel"
            role="dialog"
            aria-modal="true"
            aria-label="Glossary"
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1, transition: { duration: 0.26, ease: [0.16, 1, 0.3, 1] } }}
            exit={{ x: 40, opacity: 0, transition: { duration: 0.16 } }}
            className="fixed top-3 right-3 bottom-3 z-[121] flex w-[440px] flex-col overflow-hidden rounded-[10px] border border-[var(--color-hairline)] bg-[var(--enamel,#E4E6DF)] shadow-[0_24px_60px_rgb(28_35_33/0.28)] max-sm:inset-2 max-sm:w-auto"
          >
            <Body focus={focus} onClose={hide} />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function Body({ focus, onClose }: { focus: string | null; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<GlossaryCategory | 'All'>(focus ? (GLOSSARY_BY_ID[focus]?.cat ?? 'All') : 'All');
  const [expanded, setExpanded] = useState<string | null>(focus);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const results = useMemo(() => searchGlossary(query, cat), [query, cat]);

  useEffect(() => {
    if (focus) {
      requestAnimationFrame(() => list.current?.querySelector(`[data-term="${focus}"]`)?.scrollIntoView({ block: 'center' }));
    } else input.current?.focus();
  }, [focus]);

  const jump = (id: string) => {
    const t = GLOSSARY_BY_ID[id];
    if (!t) return;
    setQuery('');
    setCat('All');
    setExpanded(id);
    requestAnimationFrame(() => list.current?.querySelector(`[data-term="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  };

  return (
    <>
      <header className="border-b border-[var(--color-hairline)] px-5 pt-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="plate-title flex items-center gap-2 text-[22px] text-ink">
              <BookOpenText size={19} /> Glossary
            </h2>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {GLOSSARY.length} terms used in this prototype, in plain words. Press <kbd className="num rounded border border-[var(--color-hairline)] px-1 text-[11px]">?</kbd> to open it anywhere.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close the glossary" className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-muted hover:bg-white/60 hover:text-ink">
            <X size={17} />
          </button>
        </div>
        <label className="field mt-3 flex h-10 items-center gap-2 px-3">
          <Search size={15} className="text-subtle" />
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search: LEO, VGM, escrow, e-Way bill…"
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink outline-none placeholder:text-subtle"
            aria-label="Search the glossary"
          />
          {query && (
            <button onClick={() => setQuery('')} aria-label="Clear search" className="text-subtle hover:text-ink">
              <X size={14} />
            </button>
          )}
        </label>
        <div className="scroll-quiet -mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5 pb-0.5" role="tablist" aria-label="Categories">
          {(['All', ...GLOSSARY_CATEGORIES] as const).map((c) => (
            <button
              key={c}
              role="tab"
              aria-selected={cat === c}
              onClick={() => setCat(c)}
              className={clsx(
                'h-7 shrink-0 rounded-full px-3 text-[12px] font-medium whitespace-nowrap',
                cat === c ? 'bg-[var(--color-ink,#1C2321)] text-[var(--enamel,#E4E6DF)]' : 'bg-white/55 text-[var(--color-ink-2)] hover:bg-white',
              )}
            >
              {c}
            </button>
          ))}
        </div>
      </header>
      <ol ref={list} className="scroll-quiet min-h-0 flex-1 divide-y divide-[var(--color-hairline)] overflow-y-auto" aria-live="polite">
        {results.length === 0 && (
          <li className="px-5 py-10 text-center text-[13px] text-muted">
            No term matches “{query}”. Try a shorter word, or the abbreviation.
          </li>
        )}
        {results.map((t) => (
          <Entry key={t.id} t={t} open={expanded === t.id} onToggle={() => setExpanded((e) => (e === t.id ? null : t.id))} onJump={jump} />
        ))}
      </ol>
      <footer className="border-t border-[var(--color-hairline)] px-5 py-2.5 text-[11px] leading-snug text-subtle">
        A reading aid, not legal or tax advice. Rules change: check the issuing authority (CBIC, DGFT, RBI, GST Council) before acting.
      </footer>
    </>
  );
}

function Entry({ t, open, onToggle, onJump }: { t: GlossaryTerm; open: boolean; onToggle: () => void; onJump: (id: string) => void }) {
  return (
    <li data-term={t.id}>
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 px-5 py-3 text-left hover:bg-white/40">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[14px] font-semibold text-ink">{t.term}</span>
            {t.full && <span className="text-[12px] text-muted">{t.full}</span>}
          </span>
          <span className={clsx('mt-0.5 block text-[13px] leading-relaxed text-[var(--color-ink-2)]', !open && 'line-clamp-2')}>{t.meaning}</span>
        </span>
        <span className="mt-0.5 flex shrink-0 items-center gap-2">
          <span className="text-[10.5px] text-subtle max-sm:hidden">{t.cat}</span>
          <ChevronDown size={15} className={clsx('text-subtle transition-transform', open && 'rotate-180')} />
        </span>
      </button>
      {open && (t.inApp || t.example || t.see?.length) && (
        <div className="space-y-2 px-5 pb-3.5 text-[12.5px] leading-relaxed">
          {t.example && (
            <p className="text-[var(--color-ink-2)]">
              <span className="font-semibold text-ink">Example. </span>
              {t.example}
            </p>
          )}
          {t.inApp && (
            <p className="rounded-[6px] bg-white/55 px-3 py-2 text-[var(--color-ink-2)]">
              <span className="font-semibold text-ink">In this prototype. </span>
              {t.inApp}
            </p>
          )}
          {t.see && t.see.length > 0 && (
            <p className="flex flex-wrap items-center gap-1.5 text-muted">
              See also
              {t.see
                .filter((id) => GLOSSARY_BY_ID[id])
                .map((id) => (
                  <button key={id} onClick={() => onJump(id)} className="rounded-full bg-white/60 px-2 py-0.5 text-[11.5px] font-medium text-[var(--lever,#2747B8)] hover:bg-white">
                    {GLOSSARY_BY_ID[id].term}
                  </button>
                ))}
            </p>
          )}
        </div>
      )}
    </li>
  );
}
