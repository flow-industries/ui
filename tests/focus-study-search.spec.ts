import { expect, test } from "@playwright/test";
import {
  catalogFieldIndex,
  fieldsCoveredBySubjects,
  hitLabel,
  matchScore,
  normalizeSearchText,
  recentSubjects,
  type StudyCatalog,
  type StudySubject,
  searchStudy,
} from "../src/focus/core";

const catalog: StudyCatalog = {
  version: 1,
  categories: [
    {
      slug: "languages",
      label: "Languages",
      fields: [
        {
          slug: "languages/chinese",
          label: "Chinese",
          aliases: ["Mandarin", "Putonghua"],
        },
        { slug: "languages/japanese", label: "Japanese", aliases: ["Nihongo"] },
        { slug: "languages/french", label: "French", aliases: ["Français"] },
      ],
    },
    {
      slug: "math",
      label: "Math",
      fields: [
        { slug: "math/algebra", label: "Algebra" },
        { slug: "math/linear-algebra", label: "Linear algebra" },
        { slug: "math/calculus", label: "Calculus", aliases: ["Calc"] },
      ],
    },
    {
      slug: "programming",
      label: "Programming",
      fields: [
        { slug: "programming/python", label: "Python" },
        { slug: "programming/rust", label: "Rust" },
      ],
    },
    {
      slug: "science",
      label: "Science",
      fields: [
        { slug: "science/physics", label: "Physics" },
        { slug: "science/astronomy", label: "Astronomy" },
      ],
    },
    {
      slug: "music",
      label: "Music",
      fields: [
        { slug: "music/piano", label: "Piano" },
        { slug: "music/guitar", label: "Guitar" },
      ],
    },
  ],
};

function subject(
  overrides: Partial<StudySubject> & { id: string },
): StudySubject {
  return {
    field: null,
    name: overrides.id,
    archivedAt: null,
    lastUsedAt: "2026-08-01T00:00:00.000Z",
    createdAt: "2026-08-01T00:00:00.000Z",
    ...overrides,
  };
}

test.describe("the test catalog", () => {
  test("has unique slugs, each under its own category", () => {
    const seen = new Set<string>();
    for (const category of catalog.categories) {
      expect(category.fields.length).toBeGreaterThan(0);
      for (const field of category.fields) {
        expect(field.slug.startsWith(`${category.slug}/`)).toBe(true);
        expect(seen.has(field.slug)).toBe(false);
        seen.add(field.slug);
      }
    }
    expect(catalog.categories.length).toBeGreaterThanOrEqual(5);
    expect(
      catalogFieldIndex(catalog).get("languages/chinese")?.field.label,
    ).toBe("Chinese");
  });
});

test.describe("normalizeSearchText / matchScore", () => {
  test("folds case, accents and whitespace", () => {
    expect(normalizeSearchText("  Français  ")).toBe("francais");
    expect(matchScore("francais", "Français")).toBe(4);
  });

  test("ranks exact over prefix over word-prefix over substring", () => {
    expect(matchScore("chinese", "Chinese")).toBe(4);
    expect(matchScore("chin", "Chinese")).toBe(3);
    expect(matchScore("alg", "Linear algebra")).toBe(2);
    expect(matchScore("near", "Linear algebra")).toBe(1);
    expect(matchScore("zzz", "Linear algebra")).toBe(0);
    expect(matchScore("", "Linear algebra")).toBe(0);
  });
});

test.describe("searchStudy", () => {
  test('"chin" finds Chinese under Languages', () => {
    const hits = searchStudy("chin", { catalog, subjects: [] });
    const first = hits[0];
    expect(first?.kind).toBe("field");
    if (first?.kind !== "field") throw new Error("expected a field hit");
    expect(first.ref.field.slug).toBe("languages/chinese");
    expect(first.ref.category.label).toBe("Languages");
    expect(first.alias).toBeNull();
  });

  test('"mandarin" finds Chinese through its alias', () => {
    const hits = searchStudy("Mandarin", { catalog, subjects: [] });
    const first = hits[0];
    if (first?.kind !== "field") throw new Error("expected a field hit");
    expect(first.ref.field.slug).toBe("languages/chinese");
    expect(first.alias).toBe("Mandarin");
  });

  test("the user's own subjects rank first and cover their catalog field", () => {
    const subjects = [
      subject({ id: "s-chinese", name: "Chinese", field: "languages/chinese" }),
      subject({
        id: "s-math",
        name: "Math for my test",
        field: "math/algebra",
      }),
    ];
    const chinese = searchStudy("chinese", { catalog, subjects });
    expect(chinese[0]?.kind).toBe("subject");
    expect(
      chinese.some(
        (hit) => hit.kind === "field" && hit.id === "languages/chinese",
      ),
    ).toBe(false);

    const algebra = searchStudy("algebra", { catalog, subjects });
    expect(algebra.map((hit) => hit.id)).toContain("s-math");
    expect(algebra.map((hit) => hit.id)).toContain("math/algebra");
    expect(algebra[0]?.id).toBe("s-math");
    expect(algebra[1]?.id).toBe("math/algebra");
  });

  test("a subject is found through its field's label and aliases", () => {
    const subjects = [
      subject({ id: "s-hsk", name: "HSK prep", field: "languages/chinese" }),
    ];
    const hits = searchStudy("mandarin", { catalog, subjects });
    expect(hits[0]?.id).toBe("s-hsk");
  });

  test("an empty query returns nothing and results are bounded", () => {
    expect(searchStudy("   ", { catalog, subjects: [] })).toEqual([]);
    expect(searchStudy("a", { catalog, subjects: [], limit: 3 })).toHaveLength(
      3,
    );
  });

  test("hitLabel reads the visible label of either kind", () => {
    const [hit] = searchStudy("piano", { catalog, subjects: [] });
    expect(hit && hitLabel(hit)).toBe("Piano");
  });
});

test.describe("recentSubjects / fieldsCoveredBySubjects", () => {
  test("orders by last use and bounds the list", () => {
    const subjects = [
      subject({ id: "old", lastUsedAt: "2026-08-01T00:00:00.000Z" }),
      subject({ id: "new", lastUsedAt: "2026-09-01T00:00:00.000Z" }),
      subject({ id: "mid", lastUsedAt: "2026-08-15T00:00:00.000Z" }),
    ];
    expect(recentSubjects(subjects).map((s) => s.id)).toEqual([
      "new",
      "mid",
      "old",
    ]);
    expect(recentSubjects(subjects, 2).map((s) => s.id)).toEqual([
      "new",
      "mid",
    ]);
  });

  test("only a subject named like its field covers that field", () => {
    const index = catalogFieldIndex(catalog);
    const covered = fieldsCoveredBySubjects(
      [
        subject({ id: "a", name: "chinese", field: "languages/chinese" }),
        subject({ id: "b", name: "Math for my test", field: "math/algebra" }),
        subject({ id: "c", name: "Ghost", field: "nope/missing" }),
      ],
      index,
    );
    expect([...covered]).toEqual(["languages/chinese"]);
  });
});
