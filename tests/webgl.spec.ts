import { expect, type Page, test } from "@playwright/test";
import { openShowcase } from "./showcase";

const canvas = '[data-slot="scene-canvas"] canvas';

async function open(page: Page, theme: "light" | "dark" = "light") {
  await openShowcase(page, "components", theme);
  const demo = page.getByTestId("scene-canvas-demo");
  await demo.scrollIntoViewIfNeeded();
  await expect(demo.locator("canvas")).toHaveAttribute("data-ready", "");
  return demo;
}

/** Counts the frames that reach the canvas. Every one of them ends in a draw call. */
const draws = (page: Page) =>
  page.evaluate(async () => {
    const { drawArrays } = WebGL2RenderingContext.prototype;
    let count = 0;
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      count++;
      drawArrays.apply(this, args);
    };
    await new Promise((resolve) => setTimeout(resolve, 600));
    WebGL2RenderingContext.prototype.drawArrays = drawArrays;
    return count;
  });

test("each look draws a different picture at its own sharpness", async ({
  page,
}) => {
  const demo = await open(page);
  const pictures = new Set<string>();
  for (const label of ["Clean", "TV", "Pixel", "VHS"]) {
    await demo.getByRole("button", { name: label, exact: true }).click();
    await expect(page.locator(canvas)).toHaveAttribute(
      "data-look",
      label.toLowerCase(),
    );
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        }),
    );
    pictures.add((await page.locator(canvas).screenshot()).toString("base64"));
    const { width, shown } = await page
      .locator(canvas)
      .evaluate((element: HTMLCanvasElement) => ({
        width: element.width,
        shown: element.clientWidth,
      }));
    expect(width).toBe(Math.round(shown * (label === "Pixel" ? 0.25 : 1)));
  }
  expect(pictures.size).toBe(4);
});

test("holds one frame under reduced motion and still follows the theme", async ({
  page,
}) => {
  await open(page);
  await expect.poll(() => draws(page)).toBe(0);
  const day = await page.locator(canvas).screenshot();
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await expect
    .poll(async () => day.equals(await page.locator(canvas).screenshot()))
    .toBe(false);
});

test("the camera travels to another place and back", async ({ page }) => {
  const demo = await open(page);
  const picture = async () => {
    const box = await page.locator(canvas).boundingBox();
    if (!box) throw new Error("The canvas is not on the page");
    const height = box.height / 3;
    // Below the text and the button, whose hover and focus styles change too.
    return page.screenshot({
      clip: { ...box, y: box.y + box.height - height, height },
    });
  };
  await expect.poll(() => draws(page)).toBe(0);
  const first = await picture();
  await demo.getByRole("button", { name: "Continue" }).click();
  await expect.poll(async () => first.equals(await picture())).toBe(false);
  await demo.getByRole("button", { name: "Go back" }).click();
  await expect.poll(async () => first.equals(await picture())).toBe(true);
});

test("moves in view and rests out of it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page);
  expect(await draws(page)).toBeGreaterThan(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => draws(page)).toBe(0);
});

test("the page keeps its sky where WebGL is missing", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await openShowcase(page, "components", "light");
  const demo = page.getByTestId("scene-canvas-demo");
  await demo.scrollIntoViewIfNeeded();
  await expect(demo.getByText("Drawn in code")).toBeVisible();
  await expect(demo.locator("canvas")).not.toHaveAttribute("data-ready");
});
