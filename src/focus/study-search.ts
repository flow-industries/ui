import type {
  StudyCatalog,
  StudyCategory,
  StudyField,
  StudySubject,
} from "./types";

export interface CatalogFieldRef {
  category: StudyCategory;
  field: StudyField;
}

export type StudySearchHit =
  | {
      kind: "subject";
      id: string;
      subject: StudySubject;
      ref: CatalogFieldRef | null;
      score: number;
    }
  | {
      kind: "field";
      id: string;
      ref: CatalogFieldRef;
      /** The alias that matched when the label itself did not. */
      alias: string | null;
      score: number;
    };

export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** 4 exact, 3 prefix, 2 a later word's prefix, 1 substring, 0 no match.
 * Both sides are normalized here so callers can pass raw labels. */
export function matchScore(query: string, candidate: string): number {
  const normalizedQuery = normalizeSearchText(query);
  const normalizedCandidate = normalizeSearchText(candidate);
  if (!normalizedQuery || !normalizedCandidate) return 0;
  if (normalizedCandidate === normalizedQuery) return 4;
  if (normalizedCandidate.startsWith(normalizedQuery)) return 3;
  if (normalizedCandidate.includes(` ${normalizedQuery}`)) return 2;
  if (normalizedCandidate.includes(normalizedQuery)) return 1;
  return 0;
}

export function catalogFieldIndex(
  catalog: StudyCatalog,
): Map<string, CatalogFieldRef> {
  const index = new Map<string, CatalogFieldRef>();
  for (const category of catalog.categories) {
    for (const field of category.fields) {
      index.set(field.slug, { category, field });
    }
  }
  return index;
}

/** Subjects newest-used first. `lastUsedAt` starts at creation, so a subject
 * never practiced sorts by when it was added. */
export function recentSubjects(
  subjects: readonly StudySubject[],
  limit = 5,
): StudySubject[] {
  return [...subjects]
    .sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt))
    .slice(0, limit);
}

/** Catalog fields the user already keeps under the field's own name are
 * hidden from results — the subject hit covers them and picking the field
 * again would only re-create the same subject. A renamed subject ("Math for
 * my test" under Algebra) leaves the field visible for a second subject. */
export function fieldsCoveredBySubjects(
  subjects: readonly StudySubject[],
  index: Map<string, CatalogFieldRef>,
): Set<string> {
  const covered = new Set<string>();
  for (const subject of subjects) {
    if (!subject.field) continue;
    const ref = index.get(subject.field);
    if (!ref) continue;
    if (
      normalizeSearchText(subject.name) === normalizeSearchText(ref.field.label)
    ) {
      covered.add(subject.field);
    }
  }
  return covered;
}

function bestAliasMatch(
  query: string,
  field: StudyField,
): { alias: string; score: number } | null {
  let best: { alias: string; score: number } | null = null;
  for (const alias of field.aliases ?? []) {
    const score = matchScore(query, alias);
    if (score > (best?.score ?? 0)) best = { alias, score };
  }
  return best;
}

export function searchStudy(
  query: string,
  options: {
    catalog: StudyCatalog;
    subjects: readonly StudySubject[];
    limit?: number;
  },
): StudySearchHit[] {
  const { catalog, subjects, limit = 12 } = options;
  if (!normalizeSearchText(query)) return [];
  const index = catalogFieldIndex(catalog);
  const covered = fieldsCoveredBySubjects(subjects, index);
  const hits: StudySearchHit[] = [];

  for (const subject of subjects) {
    const ref = subject.field ? (index.get(subject.field) ?? null) : null;
    let score = matchScore(query, subject.name);
    if (ref) {
      score = Math.max(score, matchScore(query, ref.field.label));
      const alias = bestAliasMatch(query, ref.field);
      if (alias) score = Math.max(score, alias.score);
    }
    if (score > 0) {
      hits.push({ kind: "subject", id: subject.id, subject, ref, score });
    }
  }

  for (const ref of index.values()) {
    if (covered.has(ref.field.slug)) continue;
    const labelScore = matchScore(query, ref.field.label);
    const alias = bestAliasMatch(query, ref.field);
    const score = Math.max(labelScore, alias?.score ?? 0);
    if (score === 0) continue;
    hits.push({
      kind: "field",
      id: ref.field.slug,
      ref,
      alias: alias && alias.score > labelScore ? alias.alias : null,
      score,
    });
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.kind !== b.kind) return a.kind === "subject" ? -1 : 1;
    return hitLabel(a).localeCompare(hitLabel(b));
  });
  return hits.slice(0, limit);
}

export function hitLabel(hit: StudySearchHit): string {
  return hit.kind === "subject" ? hit.subject.name : hit.ref.field.label;
}
