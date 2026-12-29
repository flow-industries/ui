import { expect, type Page, test } from "@playwright/test";
import { openShowcase } from "./showcase";

const section = (page: Page) =>
  page.locator("section", {
    has: page.getByRole("heading", { name: "Field", exact: true }),
  });

/** How a field's text looks, and the box it is painted in. */
const text = (element: Element) => {
  const { fontSize, fontWeight, fontFamily } = getComputedStyle(element);
  return { fontSize, fontWeight: Number(fontWeight), fontFamily };
};

const looks = async (page: Page) => {
  await openShowcase(page, "components", "light");
  const fields = section(page);
  const label = await fields.getByText("Display name").evaluate(text);
  const inside = await Promise.all(
    [
      fields.getByLabel("Display name"),
      fields.getByLabel("Region"),
      fields.getByLabel("Slower than"),
      fields.getByText("ms", { exact: true }),
    ].map((control) => control.evaluate(text)),
  );
  return { label, inside };
};

for (const width of [1280, 390]) {
  test(`a label outweighs what is in its field, and every field reads alike at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const { label, inside } = await looks(page);
    expect(label.fontWeight).toBe(500);
    for (const control of inside) {
      expect(control).toEqual({ ...label, fontWeight: 400 });
    }
  });
}

test("an invalid field keeps the person's text in the text color", async ({
  page,
}) => {
  await openShowcase(page, "components", "light");
  const color = (element: Element) => getComputedStyle(element).color;
  const fields = section(page);
  const typed = await fields.getByLabel("Handle").evaluate(color);
  expect(typed).toBe(await fields.getByLabel("Display name").evaluate(color));
  expect(
    await fields.getByText("Handle", { exact: true }).evaluate(color),
  ).toBe(await fields.getByRole("alert").evaluate(color));
});

for (const { name, hasTouch, height } of [
  { name: "a pointer", hasTouch: false, height: 40 },
  { name: "touch", hasTouch: true, height: 44 },
]) {
  test.describe(name, () => {
    test.use({ hasTouch, isMobile: hasTouch });

    test("fields and their button share edges and height", async ({ page }) => {
      await openShowcase(page, "components", "light");
      const fields = section(page);
      const boxes = await Promise.all(
        [
          fields.getByLabel("Display name"),
          fields.getByLabel("Region"),
          fields.locator("[data-slot=input-group]"),
          fields.getByRole("button", { name: "Save changes" }),
        ].map((control) =>
          control.evaluate((element) => {
            const { left, right, height } = element.getBoundingClientRect();
            const paint = getComputedStyle(element).backgroundClip;
            return { left, right, height, paint };
          }),
        ),
      );
      for (const box of boxes) {
        expect(box).toEqual({ ...boxes[0], height, paint: "border-box" });
      }
    });
  });
}

test("a separator between fields is a visible hairline", async ({ page }) => {
  await openShowcase(page, "components", "light");
  const line = section(page).getByRole("separator");
  expect((await line.boundingBox())?.height).toBe(1);
});
