import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";

const script = execFileSync(
  "bun",
  ["build", "tests/ink-underline.fixture.tsx", "--target", "browser"],
  { encoding: "utf8", maxBuffer: 5_000_000 },
);
const css = readFileSync("dist/index.html", "utf8").match(
  /href="([^"]+\.css)"/,
)?.[1];
const html = `<!doctype html><html lang="en"><link rel="stylesheet" href="${css}"><div id="root"></div><script type="module" src="/ink-underline-fixture.js"></script></html>`;

const DENSITY = 4;
const DRAWN = "data-ink-underline";

test.use({ deviceScaleFactor: DENSITY });

async function open(page: Page, motion: "reduce" | "no-preference" = "reduce") {
  await page.emulateMedia({ reducedMotion: motion });
  await page.route(
    (url) => url.pathname === "/ink-underline-fixture",
    (route) => route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.route("**/ink-underline-fixture.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: script }),
  );
  await page.goto("/ink-underline-fixture");
  await expect(page.getByTestId("wrapped")).toHaveAttribute(DRAWN, "");
  await page.evaluate(() => document.fonts.ready);
  await settled(page);
}

function settled(page: Page) {
  return page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
}

const pathOf = (link: Locator) =>
  link.evaluate((element) => getComputedStyle(element, "::before").clipPath);

/** The clear distance the link should keep, and the one its pixels do, in CSS pixels. */
async function measureRoom(page: Page, link: Locator) {
  const box = await link.boundingBox();
  if (!box) throw new Error("expected the link to be laid out");
  const shot = await page.screenshot({
    clip: {
      x: Math.floor(box.x) - 12,
      y: Math.floor(box.y),
      width: Math.ceil(box.width) + 24,
      height: Math.ceil(box.height) + 6,
    },
  });
  return link.evaluate(
    async (element, { png, density }) => {
      const context = document.createElement("canvas").getContext("2d");
      if (!context) throw new Error("expected a canvas");
      const style = getComputedStyle(element);
      const size = Number.parseFloat(style.fontSize);
      context.font = `${style.fontWeight} 200px ${style.fontFamily}`;
      const dash = context.measureText("–");
      const thickness =
        ((dash.actualBoundingBoxAscent + dash.actualBoundingBoxDescent) *
          size) /
        200;

      const image = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${png}`)).blob(),
      );
      const { width, height } = image;
      context.canvas.width = width;
      context.canvas.height = height;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      const isLine = (index: number) =>
        data[index * 4] > 200 && data[index * 4 + 1] < 128;
      const isInk = (index: number) => data[index * 4] < 128;
      const radius = Math.ceil(thickness * 2 * density);
      let nearest = Number.POSITIVE_INFINITY;
      for (let index = 0; index < width * height; index++) {
        if (!isLine(index)) continue;
        const x = index % width;
        const y = Math.floor(index / width);
        for (let dy = -radius; dy <= radius; dy++) {
          if (y + dy < 0 || y + dy >= height) continue;
          for (let dx = -radius; dx <= radius; dx++) {
            if (x + dx < 0 || x + dx >= width) continue;
            const distance = Math.hypot(dx, dy);
            if (distance < nearest && isInk(index + dy * width + dx)) {
              nearest = distance;
            }
          }
        }
      }
      return { wanted: thickness * 1.1, kept: (nearest - 1) / density };
    },
    { png: shot.toString("base64"), density: DENSITY },
  );
}

for (const id of [
  "wrapped",
  "small",
  "mono",
  "dotted",
  "wavy",
  "under",
  "caps",
]) {
  test(`${id}: the line keeps its room from the ink`, async ({ page }) => {
    await open(page);
    const { wanted, kept } = await measureRoom(page, page.getByTestId(id));
    expect(kept).toBeGreaterThan(wanted - 0.4);
    expect(kept).toBeLessThan(wanted + 0.6);
  });
}

test("lines that can't be drawn stay with the browser", async ({ page }) => {
  await open(page);
  for (const id of ["double", "stretched"]) {
    const link = page.getByTestId(id);
    await expect(link).not.toHaveAttribute(DRAWN);
    await expect(link).toHaveCSS("text-decoration-line", "underline");
  }
  await expect(page.getByTestId("placed")).toHaveCSS("position", "absolute");
});

test("the browser's lines return on paper and in forced colours", async ({
  page,
}) => {
  await open(page);
  const link = page.getByTestId("wrapped");
  await expect(link).toHaveCSS("text-decoration-line", "none");
  await page.emulateMedia({ media: "print" });
  await expect(link).toHaveCSS("text-decoration-line", "underline");
  await page.emulateMedia({ media: "screen", forcedColors: "active" });
  await expect(link).toHaveCSS("text-decoration-line", "underline");
});

test("a line that is only there on hover comes and goes", async ({ page }) => {
  await open(page);
  const link = page.getByTestId("hover");
  await expect(link).not.toHaveAttribute(DRAWN);
  await link.hover();
  await expect(link).toHaveAttribute(DRAWN, "");
  await page.mouse.move(0, 0);
  await expect(link).not.toHaveAttribute(DRAWN);
  await expect(link).not.toHaveAttribute("style");
});

test("hovering writes the line again and moves nothing", async ({ page }) => {
  await open(page, "no-preference");
  const link = page.getByTestId("wrapped");
  const rest = await pathOf(link);
  const boxes = () =>
    page.locator("a").evaluateAll((links) =>
      links.map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return [x, y, width, height];
      }),
    );
  const before = await boxes();
  await link.hover({ position: { x: 100, y: 10 } });
  await expect.poll(() => pathOf(link)).not.toBe(rest);
  expect(await boxes()).toEqual(before);
  await expect.poll(() => pathOf(link)).toBe(rest);
});

test("reduced motion keeps the line still", async ({ page }) => {
  await open(page);
  const link = page.getByTestId("wrapped");
  const rest = await pathOf(link);
  await link.hover({ position: { x: 100, y: 10 } });
  for (let frame = 0; frame < 5; frame++) {
    await settled(page);
    expect(await pathOf(link)).toBe(rest);
  }
});

test("follows its words, its column and its CSS", async ({ page }) => {
  await open(page);
  const link = page.getByTestId("small");
  let last = await pathOf(link);
  const changes: ((element: Element) => void)[] = [
    (element) => {
      if (element.firstChild) element.firstChild.nodeValue = "gone fishing";
    },
    (element) => element.classList.add("decoration-dotted"),
    (element) => element.classList.add("text-2xl"),
    (element) => {
      const column = element.closest<HTMLElement>("[data-slot=ink-underline]");
      if (column) column.style.width = "150px";
    },
  ];
  for (const change of changes) {
    await link.evaluate(change);
    await expect.poll(() => pathOf(link)).not.toBe(last);
    last = await pathOf(link);
  }
  await link.evaluate((element) => {
    element.style.textDecorationColor = "rgb(0, 0, 255)";
  });
  await expect
    .poll(() =>
      link.evaluate((e) => getComputedStyle(e, "::before").backgroundColor),
    )
    .toBe("rgb(0, 0, 255)");
});

test("a change elsewhere measures only the links it can reach", async ({
  page,
}) => {
  await open(page);
  const measured = await page.evaluate(async () => {
    const frame = () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
    const root = document.querySelector("[data-slot=ink-underline]");
    const seen = new Set<Element>();
    const read = window.getComputedStyle;
    window.getComputedStyle = (element, pseudo) => {
      if (pseudo === "::before") seen.add(element);
      return read.call(window, element, pseudo);
    };
    const paragraph = document.createElement("p");
    paragraph.innerHTML = '<a href="#new" class="underline">a new page</a>';
    root?.prepend(paragraph);
    await frame();
    await frame();
    const added = seen.size;
    seen.clear();
    paragraph.append(", and more");
    await frame();
    const besides = seen.size;
    seen.clear();
    window.getComputedStyle = read;
    return {
      added,
      besides,
      drawn: paragraph.firstElementChild?.hasAttribute("data-ink-underline"),
    };
  });
  expect(measured).toEqual({ added: 1, besides: 1, drawn: true });
});

test("nothing runs at rest", async ({ page }) => {
  await open(page);
  await settled(page);
  const frames = await page.evaluate(async () => {
    const request = window.requestAnimationFrame;
    let count = 0;
    window.requestAnimationFrame = (callback) => {
      count++;
      return request.call(window, callback);
    };
    await new Promise((resolve) => setTimeout(resolve, 300));
    window.requestAnimationFrame = request;
    return count;
  });
  expect(frames).toBe(0);
});
