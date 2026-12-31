import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

const script = execFileSync(
  "bun",
  ["build", "tests/scene.fixture.tsx", "--target", "browser"],
  { encoding: "utf8", maxBuffer: 5_000_000 },
);
const css = readFileSync("dist/index.html", "utf8").match(
  /href="([^"]+\.css)"/,
)?.[1];
const html = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="${css}"><div id="root"></div><script type="module" src="/scene-fixture.js"></script>`;

async function open(page: Page, query = "") {
  await page.route(
    (url) => url.pathname === "/scene-fixture",
    (route) => route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.route("**/scene-fixture.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: script }),
  );
  await page.goto(`/scene-fixture${query}`);
  await expect(page.getByTestId("object")).toBeVisible();
}

const box = (page: Page, slot: string) =>
  page.locator(`[data-slot="${slot}"]`).evaluate((element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return { left, top, right, bottom };
  });

const picture = (page: Page) =>
  page
    .locator('[data-slot="scene"]')
    .evaluate((element) => getComputedStyle(element).backgroundImage);

test("the panel sits 10px in, and an open sidebar takes the gap on its side", async ({
  page,
}) => {
  await open(page);
  const bar = page.locator('[data-slot="scene-bar"]');
  await expect(bar).toBeHidden();
  expect(await box(page, "scene")).toEqual({
    left: 256,
    top: 10,
    right: 1270,
    bottom: 710,
  });

  const trigger = page.getByRole("button", { name: "Toggle Sidebar" });
  await trigger.click();
  await expect(bar).toBeVisible();
  await expect
    .poll(() => box(page, "scene"))
    .toEqual({ left: 10, top: 10, right: 1270, bottom: 710 });
  await expect(page.locator('[data-slot="sidebar-container"]')).toHaveAttribute(
    "inert",
    "",
  );

  await bar.getByRole("button").click();
  await expect(bar).toBeHidden();
  await expect.poll(async () => (await box(page, "scene")).left).toBe(256);
});

test("the panel is a tube until a sidebar opens beside it", async ({
  page,
}) => {
  await open(page);
  const corner = () =>
    page.locator('[data-slot="scene"]').evaluate((element) => {
      const style = getComputedStyle(element);
      return [
        style.borderTopLeftRadius,
        style.getPropertyValue("corner-top-left-shape"),
      ];
    });
  const plain = ["calc(0% + 32px)", "superellipse(1)"];
  const tube = ["50%", "superellipse(5)"];
  await expect.poll(corner).toEqual(plain);

  await page.keyboard.press("Control+b");
  await expect.poll(corner).toEqual(tube);
  await page.keyboard.press("Control+b");
  await expect.poll(corner).toEqual(plain);

  await open(page, "?alone");
  expect(await corner()).toEqual(tube);
});

for (const [width, height] of [
  [768, 1024],
  [844, 390],
  [1280, 720],
  [2560, 1300],
  [3840, 2100],
]) {
  test(`the top row stays inside the tube at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await page.keyboard.press("Control+b");
    const bar = page.locator('[data-slot="scene-bar"]');
    await expect(bar).toBeVisible();
    await expect.poll(async () => (await box(page, "scene")).left).toBe(10);

    const panel = await box(page, "scene");
    const button = await bar.getByRole("button").boundingBox();
    if (!button) throw new Error("The opener has no box");
    const halfWidth = (panel.right - panel.left) / 2;
    const halfHeight = (panel.bottom - panel.top) / 2;
    const exponent = 2 ** 5;
    const across = 1 - (button.x - panel.left) / halfWidth;
    const down = 1 - (button.y - panel.top) / halfHeight;
    expect(across ** exponent + down ** exponent).toBeLessThan(1);
  });
}

test("without a sidebar the panel fills the window", async ({ page }) => {
  await open(page, "?alone");
  expect(await box(page, "scene")).toEqual({
    left: 10,
    top: 10,
    right: 1270,
    bottom: 710,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= window.innerHeight,
    ),
  ).toBe(true);
});

test("a phone gets its own picture, edge to edge, and the sidebar as a drawer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  expect(await box(page, "scene")).toEqual({
    left: 0,
    top: 0,
    right: 390,
    bottom: 844,
  });
  expect(await picture(page)).toContain("/scene-portrait.webp");

  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => picture(page)).toContain("/scene.webp");
});

test("text over the picture is white in both themes, and the page's own in forced colours", async ({
  page,
}) => {
  await open(page, "?alone");
  const colours = () =>
    page
      .locator('[data-slot="scene-title"], [data-slot="header-brand"]')
      .evaluateAll((texts) =>
        texts.map((text) => getComputedStyle(text).color),
      );
  for (const dark of [false, true]) {
    await page.evaluate(
      (on) => document.documentElement.classList.toggle("dark", on),
      dark,
    );
    const [brand, title] = await colours();
    expect(brand).toBe(title);
    expect(title).toMatch(/rgb\(255, 255, 255\)/);
  }
  await page.emulateMedia({ forcedColors: "active" });
  expect(await picture(page)).toBe("none");
});

test("rows show where you are, and hover and focus don't move them", async ({
  page,
}) => {
  await open(page);
  const current = page.getByRole("button", { name: "New post" });
  const other = page.getByRole("button", { name: "History" });
  const fill = (row: typeof current) =>
    row.evaluate((element) => getComputedStyle(element).backgroundColor);
  const none = "rgba(0, 0, 0, 0)";
  expect(await fill(current)).not.toBe(none);
  expect(await fill(other)).toBe(none);

  const text = () => other.locator("span").boundingBox();
  const before = await text();
  await other.hover();
  await expect.poll(() => fill(other)).not.toBe(none);
  expect(await text()).toEqual(before);
  await current.focus();
  await page.keyboard.press("Tab");
  await expect(other).toBeFocused();
  expect(await text()).toEqual(before);
});

test("the shortcut toggles the sidebar unless an editor used the key", async ({
  page,
}) => {
  await open(page);
  const sidebar = page.locator('[data-slot="sidebar"]');
  await page.getByLabel("Editor").evaluate((editor) => {
    const bold = (event: Event) => {
      if (!(event instanceof KeyboardEvent) || event.key !== "b") return;
      event.preventDefault();
      editor.removeEventListener("keydown", bold);
    };
    editor.addEventListener("keydown", bold);
  });
  await page.getByLabel("Editor").focus();
  await page.keyboard.press("Control+b");
  await expect(sidebar).toHaveAttribute("data-state", "expanded");
  await page.keyboard.press("Control+b");
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");
});
