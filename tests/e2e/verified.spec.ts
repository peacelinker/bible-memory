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
test("초성 우선, 누르는 동안만 힌트, 실시간 검사와 공백 없는 테스트", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("footer")).not.toContainText("대한성서공회");
  await page.getByRole("button", { name: "암송", exact: true }).click();
  const mode = page.getByLabel("훈련 방식");
  await expect(mode.locator("option").first()).toHaveText("초성");
  await expect(mode).toHaveValue("5");
  const cue = page.locator(".verse").first(),
    before = await cue.textContent(),
    text = verses[0].text;
  const hint = page.getByRole("button", { name: "힌트", exact: true });
  await hint.hover();
  await page.mouse.down();
  await expect(cue).toHaveText(text);
  await page.mouse.up();
  await expect(cue).toHaveText(before!);
  await hint.dispatchEvent("pointerdown", {
    pointerType: "touch",
    pointerId: 10,
  });
  await expect(cue).toHaveText(text);
  await hint.dispatchEvent("pointercancel", {
    pointerType: "touch",
    pointerId: 10,
  });
  await expect(cue).toHaveText(before!);
  const input = page.getByLabel("암송 답안");
  await page.getByRole("button", { name: "실시간 체크" }).click();
  await input.fill("  " + text[0] + " X");
  await expect(page.locator(".ink .bad")).toHaveText("X");
  await input.dispatchEvent("compositionstart");
  await expect(page.locator(".ink .bad")).toHaveCount(0);
  await input.dispatchEvent("compositionend");
  await page.getByRole("button", { name: "테스트", exact: true }).click();
  await expect(page.locator(".ink .bad")).toHaveCount(0);
  await input.fill(text.replace(/\s/g, ""));
  await page.getByText("채점하기").click();
  await expect(page.getByText(/단서 사용 일치/)).toBeVisible();
  await expect(page.getByText(/띄어쓰기·문장부호 포함/)).toHaveCount(0);
});
for (const [mode, name] of [
  ["2", "조사"],
  ["3", "어미"],
]) {
  test(name + " 집중 빈칸, 힌트 전환과 성구 이동", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("암송").click();
    await page.getByLabel("훈련 방식").selectOption(mode);
    const verse = page.getByLabel("성구 선택");
    await verse.selectOption("1:1");
    const cue = page.locator(".verse").first();
    await expect(cue).toContainText("□");
    const masked = await cue.textContent();
    expect(masked).not.toBe(verses[0].text);
    await expect(button("이전 성구")).toBeDisabled();
    await button("힌트").click();
    await expect(cue).toHaveText(verses[0].text);
    await expect(cue.locator("mark").first()).toBeVisible();
    await button("다시 가리기").click();
    await expect(cue).toHaveText(masked!);
    await page.getByLabel("암송 답안").fill("X");
    await button("힌트").click();
    await button("다음 성구").click();
    await expect(verse).toHaveValue("1:2");
    await expect(page.getByLabel("암송 답안")).toHaveValue("");
    await expect(cue).toContainText("□");
    await button("이전 성구").click();
    await expect(verse).toHaveValue("1:1");
    await verse.selectOption("1:20");
    await button("다음 성구").click();
    await expect(verse).toHaveValue("2:1");
    await button("이전 성구").click();
    await expect(verse).toHaveValue("1:20");
    await verse.selectOption("22:21");
    await expect(button("다음 성구")).toBeDisabled();
    await expect(page.getByLabel("훈련 방식")).toHaveValue(mode);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  });
}
