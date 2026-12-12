import { describe, expect, it } from 'vitest';
import { GLOSSARY, GLOSSARY_BY_ID, GLOSSARY_CATEGORIES, searchGlossary } from './glossary';

describe('glossary', () => {
  it('has unique ids and terms', () => {
    expect(new Set(GLOSSARY.map((t) => t.id)).size).toBe(GLOSSARY.length);
    expect(new Set(GLOSSARY.map((t) => t.term.toLowerCase())).size).toBe(GLOSSARY.length);
  });

  it('every see-also points at a real entry', () => {
    for (const t of GLOSSARY) for (const id of t.see ?? []) expect(GLOSSARY_BY_ID[id], `${t.id} → ${id}`).toBeDefined();
  });

  it('every category is used and every meaning is a sentence', () => {
    for (const c of GLOSSARY_CATEGORIES) expect(GLOSSARY.some((t) => t.cat === c), c).toBe(true);
    for (const t of GLOSSARY) expect(t.meaning.trim().endsWith('.'), t.id).toBe(true);
  });

  it('search puts the exact term first and matches expansions', () => {
    expect(searchGlossary('leo')[0].id).toBe('leo');
    expect(searchGlossary('verified gross').map((t) => t.id)).toContain('vgm');
    expect(searchGlossary('zzzz')).toHaveLength(0);
  });

  it('search respects the category filter', () => {
    const r = searchGlossary('', 'Carbon');
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((t) => t.cat === 'Carbon')).toBe(true);
  });
});
