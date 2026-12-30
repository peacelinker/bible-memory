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

test("오답 노트는 각 절의 원문에 틀린 글자와 빠뜨린 부분을 표시하고 해당 절을 다시 연습한다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 319, height: 844 });
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("암송");
  await page.getByLabel("훈련 방식").selectOption("6");
  const first: string = verses[0].text;
  const second: string = verses[1].text;
  const word = first.indexOf(" ") + 1;
  const input = page.getByLabel("암송 답안");
  // Record two attempts at the same position, then a different verse.
  await input.fill(first.slice(0, word) + "X" + first.slice(word + 1));
  await click("채점하기");
  await click("힌트 없이 다시 암송");
  await input.fill(first.slice(0, word) + "Y" + first.slice(word + 1, -2));
  await click("채점하기");
  await page.getByLabel("성구 선택").selectOption("1:2");
  await input.fill(second + "Z");
  await click("채점하기");
  await click("오답");
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(2);
  const one = cards.filter({
    has: page.getByRole("heading", { name: "요한계시록 1장 1절", exact: true }),
  });
  const two = cards.filter({
    has: page.getByRole("heading", { name: "요한계시록 1장 2절", exact: true }),
  });
  expect(await one.locator(".verse").textContent()).toBe(first);
  expect((await one.locator(".verse mark").allTextContents()).join("")).toBe(
    first[word] + first.slice(-2),
  );
  await expect(one.locator(".verse mark").first()).toHaveCSS(
    "color",
    "rgb(220, 38, 38)",
  );
  await expect(two.locator(".verse mark")).toHaveCount(0);
  expect(await two.locator(".verse").textContent()).toBe(second);
  await expect(
    two.locator(".verse").getByRole("img", { name: /추가/ }),
  ).toBeVisible();
  await one.locator("summary").click();
  await expect(one).toContainText("X");
  await expect(one).toContainText("Y");
  await expect(one).toContainText("누락");
  await two.locator("summary").click();
  await expect(two).toContainText("Z");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(319);
  await one.getByRole("button", { name: /다시 암송/ }).click();
  await expect(page.getByLabel("성구 선택")).toHaveValue("1:1");
  await expect(page.getByLabel("훈련 방식")).toHaveValue("8");
  await page.getByLabel("훈련 방식").selectOption("6");
  await input.fill(first);
  await click("채점하기");
  await click("오답");
  await expect(cards).toHaveCount(1);
  await expect(two).toBeVisible();
});

test("한 번에 빠뜨린 여러 어절은 원문 띄어쓰기를 살려 한 구절로 보여 준다", async ({
  page,
}) => {
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const text: string = verses[0].text;
  await click("암송");
  await page.getByLabel("암송 답안").fill(text.slice(0, 53) + text.slice(65));
  await click("채점하기");
  await click("오답");
  const card = page.getByRole("article");
  await expect(card.locator("ul")).toBeHidden();
  await card.locator("summary").click();
  await expect(card.locator("li")).toHaveCount(1);
  expect(await card.locator("li b").textContent()).toBe(text.slice(53, 65));
  await click("설정");
  await page.getByLabel("다크 모드").check();
  await page.getByRole("slider").press("End");
  await page.setViewportSize({ width: 319, height: 840 });
  await click("오답");
  await expect(card.locator(".verse")).toHaveCSS("font-size", "30px");
  await expect(card.locator("mark").first()).toHaveCSS(
    "color",
    "rgb(255, 153, 153)",
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(319);
});

test("보고서에서 조사 오답을 연습하고 전체 암송 후 선택한 상세 내역으로 돌아온다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 319, height: 844 });
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const fits = async () =>
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(319);
  const text: string = verses[0].text;
  await btn("설정").click();
  await page.getByLabel("다크 모드").check();
  await page.getByRole("slider").press("End");
  await btn("암송").click();
  await page.getByLabel("훈련 방식").selectOption("6");
  await page.getByLabel("성구 선택").selectOption("1:1");
  await page
    .getByLabel("암송 답안")
    .fill(text.slice(0, 7) + "X" + text.slice(8));
  await btn("채점하기").click();
  await btn("오답").click();
  await expect(page.getByText("절별 오답", { exact: true })).toBeVisible();
  await expect(page.locator("article .verse mark")).toHaveText(text[7]);
  await page.getByText("분석 보고서", { exact: true }).click();
  const days = page.getByLabel("분석 기간");
  const chapter = page.getByLabel("장 선택");
  await expect(days).toHaveValue("30");
  await expect(page.getByLabel("학습 방식")).toHaveValue("test");
  await days.selectOption("7");
  await chapter.selectOption("1");
  await expect(page.getByText("제출 1회", { exact: true })).toBeVisible();
  const bar = page.locator(".er-bar").filter({ hasText: "조사" });
  await expect(bar).toContainText(/1 \/ \d+ · 오답 1일/);
  await bar.click();
  const row = page.getByRole("region", { name: "상세 내역" });
  const disclosure = row.getByRole("button", { name: /1장 1절 · 조사/ });
  await disclosure.click();
  const verse = row.locator(".verse");
  await expect(verse).toHaveText(text);
  await expect(verse).toHaveCSS("font-size", "30px");
  await expect(verse.locator("mark")).toHaveText(text[7]);
  await expect(verse.locator("mark")).toHaveCSS("color", "rgb(255, 153, 153)");
  await expect(row.locator(".er-pair")).toContainText("X");
  await fits();
  await row.getByRole("button", { name: "바로 연습" }).click();
  await expect(page.locator(".error-report")).toHaveCount(0);
  const drill = page.getByRole("region", { name: "약점 집중 훈련" });
  await expect(drill.locator(".verse mark")).toHaveText("□");
  await expect(btn("부분 채점")).toBeDisabled();
  await fits();
  const partial = page.getByLabel("부분 암송 답안");
  await partial.fill("X");
  await partial.dispatchEvent("compositionstart");
  await expect(btn("부분 채점")).toBeDisabled();
  await partial.dispatchEvent("compositionend");
  await btn("부분 채점").click();
  await expect(btn("전체 암송 시작")).toHaveCount(0);
  await btn("다시 입력").click();
  await btn("정답 보기").click();
  await expect(drill.locator(".verse mark")).toHaveText(text[7]);
  await btn("정답 가리기").click();
  await partial.fill(text[7]);
  await btn("부분 채점").click();
  await expect(drill).toContainText("부분 암송 성공");
  await btn("전체 암송 시작").click();
  await expect(page.locator(".error-report, .verse, .er-text")).toHaveCount(0);
  await expect(btn("정답 보기")).toHaveCount(0);
  const prefix = text.slice(0, 12);
  expect(await page.locator("main").textContent()).not.toContain(prefix);
  expect(await page.locator("main").ariaSnapshot()).not.toContain(prefix);
  await fits();
  await page.getByLabel("암송 답안", { exact: true }).fill(text);
  await btn("전체 채점").click();
  await expect(drill).toContainText("완전 일치");
  await expect(drill).toContainText("다음 복습");
  await btn("보고서로 돌아가기").click();
  await expect(days).toHaveValue("7");
  await expect(chapter).toHaveValue("1");
  await expect(bar).toHaveAttribute("aria-pressed", "true");
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("제출 2회", { exact: true })).toBeVisible();
  await expect(row.locator(".er-history")).toContainText("힌트 없음");
  await fits();
});

test("보고서는 힌트를 다시 숨겨도 해당 제출을 연습에서만 집계한다", async ({
  page,
}) => {
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const text: string = verses[0].text;
  await btn("암송").click();
  await page.getByLabel("훈련 방식").selectOption("6");
  await btn("힌트").hover();
  await page.mouse.down();
  await expect(page.locator(".verse")).toHaveText(text);
  await page.mouse.up();
  await expect(page.locator(".verse")).toHaveCount(0);
  await page
    .getByLabel("암송 답안")
    .fill(text.slice(0, 7) + "X" + text.slice(8));
  await btn("채점하기").click();
  await btn("오답").click();
  await page.getByText("분석 보고서", { exact: true }).click();
  await expect(page.getByText("제출 0회", { exact: true })).toBeVisible();
  await expect(page.locator(".er-bar")).toHaveCount(0);
  await page.getByLabel("학습 방식").selectOption("practice");
  await expect(page.getByText("제출 1회", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /1장 1절 · 조사/ }).click();
  await expect(page.locator(".er-history")).toContainText("힌트 사용");
  await page.getByLabel("장 선택").selectOption("2");
  await expect(page.getByText("제출 0회", { exact: true })).toBeVisible();
  await expect(page.locator(".er-history")).toHaveCount(0);
});

test("이전 오답과 새 제출을 백업에서 복원해도 중복 집계하지 않는다", async ({
  page,
}) => {
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const text = verses[0].text;
  const prior = {
    plan: { type: "regular" },
    progress: {},
    notes: { "1:1": "private-note" },
    attempts: [],
    settings: { dark: false, size: 19 },
    errors: [
      {
        verseId: "1:1",
        at: Date.now() - 86400000,
        expectedIndex: 7,
        expected: text[7],
        actual: "X",
        type: "replace",
        count: 11,
        resolved: false,
      },
    ],
  };
  const restore = async (buffer: Buffer) => {
    const dialog = page.waitForEvent("dialog").then(async (d) => {
      expect(d.message()).toMatch(/백업/);
      await d.accept();
    });
    await page
      .locator("input[type=file]")
      .setInputFiles({ name: "qa.json", mimeType: "application/json", buffer });
    await dialog;
  };
  await click("설정");
  await restore(Buffer.from(JSON.stringify(prior)));
  await click("암송");
  await page.getByLabel("훈련 방식").selectOption("6");
  await page
    .getByLabel("암송 답안")
    .fill(text.slice(0, 7) + "X" + text.slice(8));
  await click("채점하기");
  await click("설정");
  const pending = page.waitForEvent("download");
  await click("전체 JSON");
  const backup = readFileSync(await (await pending).path());
  const data = JSON.parse(backup.toString());
  expect(data.notes).toEqual(prior.notes);
  expect(data.errors[0].count).toBe(12);
  expect(data.settings.analysis.events).toHaveLength(1);
  await restore(backup);
  await restore(backup);
  await click("오답");
  await click("분석 보고서");
  await expect(page.getByText("제출 1회", { exact: true })).toBeVisible();
  await expect(
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "이전 누적 기록" }) })
      .last(),
  ).toContainText("11회");
  const csv = page.waitForEvent("download");
  await click("요약 CSV");
  const summary = readFileSync(await (await csv).path(), "utf8");
  expect(summary).toContain("조사");
  expect(summary).not.toMatch(/private-note|X/);
  expect(summary).not.toContain(text);
});
