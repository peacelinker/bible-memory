import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
test.skip(!process.env.APPROVED_SCRIPTURE_SHA256, "검토한 해시 필요");
const verses = JSON.parse(
  readFileSync("data/verified/revelation.krv.json", "utf8"),
);
test("404절 원문 표시 및 힌트 없는 암송·오답·IME 입력", async ({ page }) => {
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
  await page.getByText("힌트 없이 다시 암송").click();
  await input.fill(verses[0].text);
  await page.getByText("채점하기").click();
  await expect(page.getByText(/✓ 완전 일치/)).toBeVisible();
  await page.getByRole("button", { name: "오답", exact: true }).click();
  await expect(page.getByText(/아직 교정할 오답/)).toBeVisible();
});
test("훈련 방식은 초성부터 12개만 표시하고 힌트 없이 암송한 결과를 구분한다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 319, height: 820 });
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await btn("암송").click();
  const menu = page.getByLabel("훈련 방식");
  await expect(menu.locator("option")).toHaveText([
    "초성",
    "원문 읽기",
    "청킹 (나누어 암송하기)",
    "조사 집중",
    "어미 집중",
    "빈칸",
    "힌트 없이 암송",
    "오답 집중",
    "주간 모의고사",
    "월간 모의고사",
    "분기별 모의고사",
    "전체 404절 시험",
  ]);
  await expect(menu).toHaveValue("5");
  await expect(menu.locator('option[value="19"]')).toHaveCount(0);
  await menu.selectOption({ label: "원문 읽기" });
  await expect(page.getByLabel("장소와 묵상 메모")).toHaveCount(0);
  await btn("읽기 완료 · 청킹으로").click();
  await expect(menu).toHaveValue("1");
  await expect(btn("청킹 도우미")).toBeVisible();
  await menu.selectOption({ label: "힌트 없이 암송" });
  await expect(menu).toHaveValue("6");
  await expect(page.locator(".verse")).toHaveCount(0);
  await page.getByLabel("암송 답안").fill(verses[0].text);
  await btn("채점하기").click();
  await expect(page.getByText(/✓ 완전 일치/)).toBeVisible();
  await expect(btn("힌트 없이 다시 암송")).toBeVisible();
  await btn("통계").click();
  const metric = page
    .locator(".metrics > div")
    .filter({ hasText: "힌트 없이 성공한 비율" });
  await expect(metric).toContainText(/100(\.0+)?%/);
  await expect(page.locator("main")).not.toContainText(/무단서|모의고시/);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(319);
});
test("장별 통암송과 계획 변경", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "성경", exact: true }).click();
  await page.getByRole("button", { name: "1장", exact: true }).click();
  await page.getByRole("button", { name: "통암송 시험", exact: true }).click();
  await expect(page.getByLabel("훈련 방식")).toHaveValue("");
  await expect(
    page.getByLabel("훈련 방식").locator("option:checked"),
  ).toHaveText("다른 훈련 선택");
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
test("훈련 목록과 절 이동, 별도 통암송 시험의 절 이동 및 답안 보존", async ({
  page,
}) => {
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await btn("암송").click();
  const mode = page.getByLabel("훈련 방식"),
    verse = page.getByLabel("성구 선택");
  await expect(mode.locator("option")).toHaveCount(12);
  for (const title of ["주간", "월간", "분기별"])
    await expect(mode.locator("option")).toContainText([title + " 모의고사"]);
  expect(await mode.textContent()).not.toMatch(
    /유사 성구|장·절 맞히기|순방향 연결|역방향 연결|모의고시|무작위 시험|이어 말하기|장별 통암송|무단서/,
  );
  for (const key of ["0", "1", "2", "3", "4", "5", "6", "8", "14"]) {
    if (key === "14") {
      await btn("성경").click();
      await btn("1장").click();
      await btn("통암송 시험").click();
    } else {
      await mode.selectOption(key);
    }
    await verse.selectOption("1:1");
    const first = await verse.inputValue();
    if (key === "14") await page.getByLabel("암송 답안").fill("가\n나");
    await btn("다음 절").click();
    expect(await verse.inputValue()).not.toBe(first);
    if (key === "14") {
      await expect(page.getByLabel("암송 답안")).toBeFocused();
      await expect(page.getByLabel("암송 답안")).toHaveJSProperty(
        "selectionStart",
        2,
      );
    }
    await btn("이전 절").click();
    await expect(verse).toHaveValue(first);
    await expect(mode).toHaveValue(key === "14" ? "" : key);
    if (key === "14")
      await expect(page.getByLabel("암송 답안")).toHaveValue("가\n나");
  }
  await mode.selectOption("5");
  await expect(mode).toHaveValue("5");
  await expect(btn("힌트")).toBeVisible();
});
test("모의고사 이동 중 미제출 답안 복원과 중복 제출 차단", async ({ page }) => {
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await btn("암송").click();
  await page.getByRole("button", { name: /1차 시험/ }).click();
  const input = page.getByLabel("암송 답안");
  await input.fill("첫 답안");
  await btn("다음 절").click();
  await input.fill("두 번째");
  await btn("이전 절").click();
  await expect(input).toHaveValue("첫 답안");
  await btn("제출").click();
  await expect(input).toHaveValue("두 번째");
  await btn("이전 절").click();
  await expect(btn("제출")).toHaveCount(0);
  await expect(page.getByText("제출 완료", { exact: true })).toBeVisible();
  await expect(page.locator(".verse")).toHaveCount(0);
  await btn("다음 절").click();
  await expect(input).toHaveValue("두 번째");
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
    await expect(button("이전 절")).toBeDisabled();
    await button("힌트").click();
    await expect(cue).toHaveText(verses[0].text);
    await expect(cue.locator("mark").first()).toBeVisible();
    await button("다시 가리기").click();
    await expect(cue).toHaveText(masked!);
    await page.getByLabel("암송 답안").fill("X");
    await button("힌트").click();
    await button("다음 절").click();
    await expect(verse).toHaveValue("1:2");
    await expect(page.getByLabel("암송 답안")).toHaveValue("");
    await expect(cue).toContainText("□");
    await button("이전 절").click();
    await expect(verse).toHaveValue("1:1");
    await verse.selectOption("1:20");
    await button("다음 절").click();
    await expect(verse).toHaveValue("2:1");
    await button("이전 절").click();
    await expect(verse).toHaveValue("1:20");
    await verse.selectOption("22:21");
    await expect(button("다음 절")).toBeDisabled();
    await expect(page.getByLabel("훈련 방식")).toHaveValue(mode);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  });
}
for (const mode of ["15", "16", "17", "18"]) {
  test("시험 범위 내 절 이동과 건너뛴 답안 복원 " + mode, async ({ page }) => {
    await page.goto("/");
    const btn = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await btn("암송").click();
    const select = page.getByLabel("훈련 방식");
    const input = page.getByLabel("암송 답안");
    if (mode === "15" || mode === "16") {
      await select.selectOption("6");
      await input.fill("가");
      await btn("채점하기").click();
      await btn("다음 절").click();
      await input.fill("나");
      await btn("채점하기").click();
    }
    await select.selectOption(mode);
    await expect(btn("이전 절")).toBeDisabled();
    await input.fill("임시 답안");
    await btn("다음 절").click();
    await expect(input).toHaveValue("");
    await btn("이전 절").click();
    await expect(input).toHaveValue("임시 답안");
    await btn("다음 절").click();
    if (mode === "15" || mode === "16") {
      await expect(btn("다음 절")).toBeDisabled();
      await input.fill("두 번째");
      await btn("제출").click();
      await expect(input).toHaveValue("임시 답안");
      await expect(page.locator(".verse")).toHaveCount(0);
      await btn("제출").click();
      await expect(
        page.getByText(/시험 결과 · 0 \/2|시험 결과 · 0 \/ 2/),
      ).toBeVisible();
      await expect(page.locator("details")).toHaveCount(2);
    }
  });
}
