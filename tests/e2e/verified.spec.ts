import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
test.skip(!process.env.APPROVED_SCRIPTURE_SHA256, "검토한 해시 필요");
const verses = JSON.parse(
  readFileSync("data/verified/revelation.krv.json", "utf8"),
);
test("404절 원문 표시 및 무단서·오답·IME 입력", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "성경", exact: true }).click();
  for (let ch = 1; ch <= 22; ch++) {
    await page.getByRole("button", { name: ch + "장", exact: true }).click();
    const expected = verses
      .filter((v: { chapter: number }) => v.chapter === ch)
      .map((v: { verse: number; text: string }) => v.verse + " " + v.text);
    await expect(page.locator("button.verse")).toHaveCount(expected.length);
    expect(await page.locator("button.verse").allTextContents()).toEqual(
      expected,
    );
    await page.getByText("전체 장", { exact: true }).click();
  }
  await page.getByRole("button", { name: "암송", exact: true }).click();
  const input = page.getByLabel("암송 답안");
  await input.fill(verses[0].text.slice(1));
  await input.dispatchEvent("compositionstart");
  await expect(page.getByText("채점하기")).toBeDisabled();
  await input.dispatchEvent("compositionend");
  await page.getByText("채점하기").click();
  await expect(page.getByText(/✗ 불일치/)).toBeVisible();
  await page.getByText("무단서로 다시 암송").click();
  await input.fill(verses[0].text);
  await page.getByText("채점하기").click();
  await expect(page.getByText(/✓ 완전 일치/)).toBeVisible();
  await page.getByRole("button", { name: "오답", exact: true }).click();
  await expect(page.getByText(/아직 교정할 오답/)).toBeVisible();
});
test("장별 통암송과 계획 변경", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "암송", exact: true }).click();
  await page.getByLabel("훈련 방식").selectOption("14");
  await page.getByLabel("암송 답안").fill(
    verses
      .slice(0, 20)
      .map((v: { text: string }) => v.text)
      .join("\n"),
  );
  await page.getByText("채점하기").click();
  await expect(page.getByText(/✓ 완전 일치/)).toBeVisible();
  await page.getByRole("button", { name: "홈", exact: true }).click();
  await page.getByText("계획 설정").click();
  await page.getByLabel("학습 과정").selectOption("advance");
  await page.getByText("계획 저장").click();
  await expect(page.getByText(/학습 20절/)).toBeVisible();
});
test("장·절 구분자를 생략하면 다른 장절이 될 수 있어 오답 처리한다", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "암송", exact: true }).click();
  await page.getByLabel("훈련 방식").selectOption("10");
  const text = await page.locator(".verse").first().textContent();
  const verse = verses.find((x: { text: string }) => x.text === text);
  await page.getByLabel("암송 답안").fill(verse.id.replace(":", ""));
  await page.getByText("채점하기").click();
  await expect(page.getByText(/✗ 불일치/)).toBeVisible({ timeout: 1000 });
});
