import { expect, test } from "@playwright/test";

const events = [
    { label: "新年", date: "2099-01-01", mode: "auto" },
    { label: "旅程开始", date: "2000-01-01", mode: "since" },
];

function widgetUrl(rows = events, extra: Record<string, string> = {}) {
    return `/days-counter/?${new URLSearchParams({ events: JSON.stringify(rows), ...extra })}`;
}

test("renders multiple counters safely in a frosted card", async ({ page }) => {
    const label = '<img src=x onerror="alert(1)"> | 纪念日';
    await page.goto(
        widgetUrl([...events, { label, date: "2099-02-01", mode: "auto" }], {
            title: "我的日子",
        }),
    );
    await expect(page.getByRole("heading", { name: "我的日子" })).toBeVisible();
    await expect(page.locator(".days-event")).toHaveCount(3);
    await expect(page.getByText("天已走过", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: label })).toBeVisible();
    await expect(page.locator(".days-glass img")).toHaveCount(0);
    const blur = await page
        .locator(".days-glass")
        .evaluate((el) => getComputedStyle(el).backdropFilter);
    expect(blur).toContain("blur(24px)");
    // Static discovery would replace the configured URL with default examples.
    await expect(
        page.locator('link[type="application/json+oembed"]'),
    ).toHaveCount(0);
});

test("updates at midnight without reloading", async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 11, 1, 23, 59, 30) });
    await page.goto(
        widgetUrl([{ label: "明天", date: "2026-12-02", mode: "auto" }]),
    );
    await expect(page.locator(".days-number")).toHaveText("1");
    await page.clock.fastForward(30_001);
    await expect(page.locator(".days-number")).toHaveText("0");
    await expect(page.getByText("就是今天", { exact: true })).toBeVisible();
});

test("empty and invalid lists do not silently show demo dates", async ({
    page,
}) => {
    await page.goto(widgetUrl([]));
    await expect(page.locator(".days-event")).toHaveCount(0);
    await expect(page.locator(".days-empty")).toBeVisible();
    await expect(page.locator(".days-notice")).toBeHidden();
    await page.goto("/days-counter/?events=invalid");
    await expect(page.locator(".days-notice")).toBeVisible();
    await expect(page.locator(".days-event")).toHaveCount(0);
});

test("dark mode and long names fit a narrow embed", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 600 });
    await page.goto(
        widgetUrl(
            [
                {
                    label: "一个很长很长但需要完整显示的重要纪念日名称",
                    date: "2000-01-01",
                    mode: "auto",
                },
            ],
            { theme: "dark" },
        ),
    );
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator(".days-label")).toBeVisible();
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    expect(
        await page
            .locator(".days-glass")
            .evaluate((el) => getComputedStyle(el).color),
    ).toBe("rgb(240, 241, 243)");
});

test("gallery edits, copies and restores all dates in the URL", async ({
    page,
    context,
}) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    const card = page.locator("#w-days-counter");
    await expect(
        card.getByRole("heading", { name: "Days Counter", exact: true }),
    ).toBeVisible();
    await card.getByRole("button", { name: "添加日子 / Add date" }).click();
    await card
        .getByRole("textbox", { name: "Day 4 name", exact: true })
        .fill("生日 | 旅行, 🎂");
    await card.getByLabel("Day 4 date", { exact: true }).fill("2030-06-15");
    await card.getByLabel("Day 4 mode", { exact: true }).selectOption("until");
    await card
        .getByRole("button", { name: "Remove day 2", exact: true })
        .click();
    await expect(card.locator('input[type="date"]')).toHaveCount(3);
    await card.getByRole("button", { name: "Copy", exact: true }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    const url = new URL(copied);
    const rows = JSON.parse(url.searchParams.get("events") ?? "[]");
    expect(rows).toHaveLength(3);
    expect(rows[2]).toEqual({
        label: "生日 | 旅行, 🎂",
        date: "2030-06-15",
        mode: "until",
    });
    await page.goto(copied);
    await expect(
        page.getByRole("heading", { name: "生日 | 旅行, 🎂" }),
    ).toBeVisible();
    await page.goto("/");
    await page
        .getByRole("textbox", { name: "Paste a widget URL to edit it" })
        .fill(copied);
    await page
        .getByRole("textbox", { name: "Paste a widget URL to edit it" })
        .blur();
    await expect(
        card.getByRole("textbox", { name: "Day 3 name", exact: true }),
    ).toHaveValue("生日 | 旅行, 🎂");
    await expect(card.getByLabel("Day 3 date", { exact: true })).toHaveValue(
        "2030-06-15",
    );
    await expect(card.getByLabel("Day 3 mode", { exact: true })).toHaveValue(
        "until",
    );
    for (let i = 3; i >= 1; i--)
        await card
            .getByRole("button", { name: `Remove day ${i}`, exact: true })
            .click();
    const empty = new URL(await card.locator("code").innerText());
    expect(empty.searchParams.get("events")).toBe("[]");
});
