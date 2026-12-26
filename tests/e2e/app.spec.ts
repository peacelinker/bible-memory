import { test, expect } from "@playwright/test";
test.skip(!!process.env.APPROVED_SCRIPTURE_SHA256, "미승인 상태 검사");
for (const width of [360, 768, 1366])
  test("학습 경로 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "오늘의 학습", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "성경", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "22장", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "22장", exact: true }).click();
    await expect(
      page.getByText("본문 검증 대기", { exact: true }).first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "설정", exact: true }).click();
    await page.getByText("다크 모드").click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.goto("/admin");
    await expect(page.getByText("천국고시 관리자")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  });

test("모바일 하단에 서비스명과 교육부 명칭 표시", async ({ page }) => {
  await page.setViewportSize({ width: 319, height: 889 });
  await page.goto("/");
  const footer = page.locator("footer");
  await expect(footer).toHaveText("천국고시 · 시몬지파 서대문교회 청년회 교육부");
  expect(await footer.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
