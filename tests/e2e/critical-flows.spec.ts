import { expect, test } from "@playwright/test";

test("Saheedah’s secret link restores cloud progress on the main page", async ({
  page,
}) => {
  const token = "s".repeat(43);
  const cloudState = {
    version: 1,
    completedLessons: ["lesson-1", "lesson-2", "lesson-3"],
    completedDays: [1, 2, 3, 4, 5, 6],
    studyMinutes: 405,
    attempts: [],
    flashcardReviews: {},
    errors: [],
    bookmarks: [],
    notes: {},
    confidence: 3,
    checkIns: [],
    settings: {
      theme: "system",
      textScale: 1,
      reducedMotion: false,
      notifications: false,
    },
    admin: { questionReviews: {}, uploadReports: [], learnerReports: [] },
  };
  await page.route("**/api/sync/progress", async (route) => {
    if (route.request().method() === "PUT") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          saved: true,
          revision: 8,
          updatedAt: "2026-08-05T18:01:00.000Z",
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        found: true,
        state: cloudState,
        revision: 7,
        updatedAt: "2026-08-05T18:00:00.000Z",
      }),
    });
  });

  await page.goto(`./?sync=${token}#/welcome`);
  await expect(page.getByText("20%")).toBeVisible();
  await expect(page.getByText("6/30")).toBeVisible();
  await expect(page.getByText(/Cloud progress (loaded|saved)/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copy private link" }),
  ).toBeVisible();
});

test("welcome, onboarding, plan, lesson, flashcard, quiz, and persistence", async ({
  page,
}) => {
  await page.goto("./");
  await expect(
    page.getByRole("heading", {
      name: /Welcome to Saheedah’s CPC Success Zone/i,
    }),
  ).toBeVisible();
  await expect(
    page.getByText(/Your husband took his precious time, brainpower, patience/),
  ).toBeVisible();
  const cover = page.getByTestId("love-cover");
  await cover.dispatchEvent("pointerdown", {
    clientX: 320,
    clientY: 420,
    pointerId: 1,
    pointerType: "touch",
  });
  await cover.dispatchEvent("pointerup", {
    clientX: 80,
    clientY: 425,
    pointerId: 1,
    pointerType: "touch",
  });
  await expect(page).toHaveURL(/#\/welcome$/);
  await expect(
    page.getByRole("heading", { name: /learn medical coding/i }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Start your 30-day plan/ }).click();
  await page.getByLabel("Preferred name").fill("Saheedah");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page
    .getByRole("button", { name: /Create my plan/ })
    .click({ force: true });
  await expect(page.getByText(/Good .*Saheedah/)).toBeVisible();
  await page.goto("./#/study-plan");
  await expect(
    page.getByRole("heading", { name: /Thirty days/ }),
  ).toBeVisible();
  await page.goto("./#/lessons");
  await page
    .getByRole("link", { name: /Open lesson/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("./#/flashcards");
  await page.locator(".flashcard").click();
  await page.getByRole("button", { name: /Known/ }).click();
  await page.reload();
  await expect(page.getByText(/1 REVIEWED/)).toBeVisible();
  await page.goto("./#/questions");
  await page.getByRole("button", { name: /Begin quiz/ }).click();
  await page.locator(".options button").first().click();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText(/Key clue/)).toBeVisible();
});
test("keyboard and mobile navigation are operable", async ({
  page,
  isMobile,
}) => {
  await page.goto("./#/dashboard");
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();
  if (isMobile) {
    // The skip link intentionally owns first keyboard focus and can overlap the
    // menu hit target while focused; force isolates the menu handler check.
    await page
      .getByRole("button", { name: "Open navigation" })
      .click({ force: true });
    await expect(page.getByRole("link", { name: "Today" })).toBeVisible();
  }
});
test("upload report and question review work", async ({ page }) => {
  await page.goto("./#/admin/uploads");
  await page.setInputFiles("input[type=file]", {
    name: "historical-notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("ICD-10-CM modifier anatomy"),
  });
  await page.getByRole("button", { name: "Create processing report" }).click();
  await expect(page.getByText(/Detected 3 CPC topic indicators/)).toBeVisible();
  await page.goto("./#/admin/questions");
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.locator(".question-meta")).toContainText("Approved");
});
