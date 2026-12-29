import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

// Headless Chromium hides scrollbars. Shown, they take room on Linux, where CI runs this;
// on a Mac they float over the page and there is nothing to reserve.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

const script = execFileSync(
  "bun",
  ["build", "tests/page-toolbar.fixture.tsx", "--target", "browser"],
  { encoding: "utf8", maxBuffer: 5_000_000 },
);
const css = readFileSync("dist/index.html", "utf8").match(
  /href="([^"]+\.css)"/,
)?.[1];
const html = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="${css}"><div id="root"></div><script type="module" src="/page-toolbar-fixture.js"></script>`;

/** Where every piece of the top row sits, to the pixel. */
function places(page: Page) {
  return page
    .locator(
      '[data-slot="header-brand"], [data-slot="page-toolbar"], [data-slot="page-toolbar"] :is(label, button), .flow-profile-pill',
    )
    .evaluateAll((pieces) =>
      pieces.map((piece) => {
        const { x, y, width, height } = piece.getBoundingClientRect();
        return [piece.getAttribute("data-slot"), x, y, width, height];
      }),
    );
}

for (const [width, height] of [
  [1280, 720],
  [390, 844],
] as const) {
  test(`nothing in the top row moves when its controls change at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.route(
      (url) => url.pathname === "/page-toolbar-fixture",
      (route) => route.fulfill({ contentType: "text/html", body: html }),
    );
    await page.route("**/page-toolbar-fixture.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body: script }),
    );
    await page.goto("/page-toolbar-fixture");
    const range = page.getByRole("combobox", { name: "Time range" });
    await expect(range).toContainText("Today");
    if (process.platform === "linux") {
      expect(
        await page.evaluate(() => document.documentElement.clientWidth),
        "the scrollbar takes room",
      ).toBeLessThan(width);
    }
    await page.evaluate(() => document.fonts.ready);
    const before = await places(page);
    const label = page.locator('[data-slot="stable-text"] > :first-child');
    const labelStart = () =>
      label.evaluate((text) => {
        const range = document.createRange();
        range.selectNodeContents(text);
        return range.getBoundingClientRect().x;
      });
    const start = await labelStart();
    expect(before).toHaveLength(7);

    for (const option of ["Last three months", "Last hour", "Today"]) {
      await range.click();
      await expect(page.getByRole("listbox")).toBeVisible();
      expect(await places(page), "with the menu open").toEqual(before);
      await page.getByRole("option", { name: option }).click();
      await expect(range).toContainText(option);
      await expect(page.getByRole("listbox")).toBeHidden();
      expect(await places(page), option).toEqual(before);
      expect(await labelStart(), `where "${option}" starts`).toBe(start);
    }

    const filters = page.getByRole("button", { name: /^Filters/ });
    for (const count of [6, 12]) {
      await filters.click();
      await expect(filters).toHaveAccessibleName(`Filters ${count} set`);
      expect(await places(page), `${count} filters`).toEqual(before);
    }

    await page.getByRole("searchbox").fill("a search much longer than its box");
    expect(await places(page), "with a search").toEqual(before);

    await page.getByRole("button", { name: "Errors only" }).click();
    await expect(page.getByText("Request 2", { exact: true })).toBeHidden();
    expect(await places(page), "on a short page").toEqual(before);
    await page.screenshot({
      path: test.info().outputPath(`toolbar-${width}.png`),
    });
  });
}

test("the chosen option looks as it does in the menu, and lines up with it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route(
    (url) => url.pathname === "/page-toolbar-fixture",
    (route) => route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.route("**/page-toolbar-fixture.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: script }),
  );
  await page.goto("/page-toolbar-fixture");
  const range = page.getByRole("combobox", { name: "Time range" });
  const icon = '[data-slot="page-toolbar-select-icon"]';
  const look = (at: typeof range) =>
    at.locator(icon).evaluate((slot) => {
      const { x, width } = slot.getBoundingClientRect();
      return { drawing: slot.innerHTML, width, x };
    });

  for (const name of ["Last hour", "Last three months", "Today"]) {
    await range.click();
    await page.getByRole("option", { name }).click();
    await expect(page.getByRole("listbox")).toBeHidden();
    await range.click();
    const option = page.getByRole("option", { name });
    await expect(option).toHaveAttribute("aria-selected", "true");
    await expect(option).toBeInViewport();
    // The menu grows as it opens.
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map(({ finished }) => finished)),
    );
    const [inMenu, chosen] = [await look(option), await look(range)];
    expect(inMenu.drawing).toBe(chosen.drawing);
    expect(inMenu.width).toBe(chosen.width);
    // The menu is placed on whole pixels; the toolbar isn't.
    expect(Math.abs(inMenu.x - chosen.x)).toBeLessThan(1);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toBeHidden();
  }
});
