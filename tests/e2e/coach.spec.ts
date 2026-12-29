import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { segments } from "../../src/engine/coach";
import { initials } from "../../src/engine";
test.skip(!process.env.APPROVED_SCRIPTURE_SHA256, "검토한 해시 필요");
const v = JSON.parse(
  readFileSync("data/verified/revelation.krv.json", "utf8"),
)[0];
const p = () => segments(v.text, v.id);
async function fillChunks(page: Page, values: string[]) {
  const inputs = page.getByLabel("암송 답안");
  await expect(inputs).toHaveCount(values.length);
  for (const [i, value] of values.entries()) await inputs.nth(i).fill(value);
}
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function setup(page: Page) {
  await page.goto("/");
  await button(page, "암송").click();
  await expect(button(page, "힌트")).toBeVisible();
  await page.getByLabel("훈련 방식").selectOption("1");
  await expect(button(page, "힌트")).toHaveCount(0);
  await expect(button(page, "청킹 도우미")).toBeVisible();
}
for (const width of [320, 1366]) {
  test(`전체 가리기 전후 세로 카드와 도구 위치 유지 (${width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await setup(page);
    await page.evaluate(() => document.fonts.ready);
    const layout = () =>
      page.locator(".part-list .chunk, .coach-actions").evaluateAll((rows) =>
        rows.map((row) => {
          const { x, y, width, height } = row.getBoundingClientRect();
          return [x, y + scrollY, width, height];
        }),
      );
    const before = await layout();
    expect(before).toHaveLength(p().length + 1);
    await button(page, "성구 전체 가리기").click();
    expect(await layout()).toEqual(before);
    const list = page.locator(".part-list");
    await expect(list.getByText("천천히 떠올려 보세요")).toHaveCount(1);
    for (const part of p())
      expect(await list.innerHTML()).not.toContain(part.text.trim());
    await button(page, "성구 다시 보기").click();
    await expect(list).toContainText(p()[0].text.trim());
    expect(await layout()).toEqual(before);
  });
}
test("구간별 답안 이동, 오탈자 교정과 테스트 단서 차단", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await setup(page);
  await button(page, "성구 전체 가리기").click();
  const fields = page.getByLabel("암송 답안");
  await expect(fields).toHaveCount(p().length);
  await fields.first().fill(p()[0].text.trim().slice(0, -1));
  await fields.first().press("Enter");
  await expect(page.getByText("끝부분 미입력")).toBeVisible();
  await expect(fields.nth(1)).toHaveCSS("outline-style", "none");
  await fields.first().fill(p()[0].text.trim());
  await expect(page.getByText("일치 1/" + p().length)).toBeVisible();
  await fields.first().press("Enter");
  await expect(fields.nth(1)).toBeFocused();
  await fields.nth(1).fill("X" + p()[1].text.slice(1));
  await expect(page.locator(".ink .bad")).toHaveText("X");
  await fields.nth(1).fill(p()[1].text);
  await expect(page.locator(".ink .bad")).toHaveCount(0);
  await expect(page.getByText("일치 2/" + p().length)).toBeVisible();
  await button(page, "테스트").click();
  await fields.nth(2).fill("X");
  await expect(page.locator(".ink")).toHaveCount(0);
  await expect(page.getByText("입력 3/" + p().length)).toBeVisible();
  await expect(fields.first()).toHaveValue(p()[0].text.trim());
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
test("도우미 반복과 진행, 장절 변경, 자기평가와 부분 채점", async ({
  page,
}) => {
  await page.setViewportSize({ width: 319, height: 889 });
  await setup(page);
  const click = (s: string) => button(page, s).click();
  await click("청킹 도우미");
  await click("단계별 청킹 학습 시작");
  await click("읽기 완료");
  for (let i = 0; i < 3; i++) await click("소리 내어 읽기");
  await expect(page.locator(".coach")).not.toContainText(p()[0].text.trim());
  await click("암송 성공");
  await click("도우미 닫기");
  await click("청킹 도우미");
  await expect(page.locator(".coach")).toContainText("암송 1/2회");
  await page.getByLabel("암송 답안").fill(p()[0].text);
  await click("직접 입력하여 채점");
  await expect(page.locator(".coach")).toContainText("암송 2/2회");
  await click("다음 학습");
  await expect(page.locator(".coach")).toContainText("구간 2/");
  await page.getByLabel("성구 선택").selectOption("1:2");
  await page.getByLabel("성구 선택").selectOption("1:1");
  await expect(page.locator(".coach")).toContainText("구간 2/");
  await expect(page.getByText(/Lv.0/).first()).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(319);
});
test("입력 초기화는 구간 답안을 비우고 단서 없이 시험을 시작한다", async ({
  page,
}) => {
  await setup(page);
  const fields = page.getByLabel("암송 답안");
  await fields.first().fill("가");
  await fields.last().fill("나");
  await button(page, "테스트").click();
  const reset = button(page, "입력 초기화");
  await expect(reset).toBeVisible();
  await reset.click();
  await expect(fields.first()).toHaveValue("");
  await expect(fields.last()).toHaveValue("");
  await expect(
    page.getByText("단서 없이 테스트", { exact: true }),
  ).toBeVisible();
  await expect(button(page, "성구 다시 보기")).toBeVisible();
});
test("가리기는 모든 단서보다 우선하고 공개 이력은 한 시도 동안 유지", async ({
  page,
}) => {
  await setup(page);
  const click = (s: string) => button(page, s).click();
  await click("청킹 도우미");
  await click("전체 암송 도전");
  await click("성구 다시 보기");
  await click("성구 전체 가리기");
  const panel = page.locator(".coach");
  for (const text of [p()[0].text.trim(), initials(p()[0].text.trim())]) {
    expect(await panel.ariaSnapshot()).not.toContain(text);
    expect(await panel.innerHTML()).not.toContain(text);
  }
  await fillChunks(
    page,
    p().map((part) => part.text),
  );
  await click("채점하기");
  await expect(panel).toContainText("단서 사용 일치");
  await click("전체 성구 암송 재도전");
  await fillChunks(
    page,
    p().map((part) => part.text.replace(/\s/g, "")),
  );
  await click("채점하기");
  await expect(panel).toContainText("힌트 없이 성공");
  await expect(panel).toContainText("다음 복습");
});
test("실시간 부분 오류, 테스트 자동 가림, 오답 이후 취약 구간과 역방향", async ({
  page,
}) => {
  await setup(page);
  const click = (s: string) => button(page, s).click();
  await click("테스트");
  await expect(button(page, "성구 다시 보기")).toBeVisible();
  await click("청킹 도우미");
  await click("역방향 연결 암송");
  await click("실시간 체크");
  const input = page.getByLabel("암송 답안");
  await input.fill(p().at(-1)!.text.slice(0, 2));
  await expect(page.locator(".ink .bad")).toHaveCount(0);
  await input.fill("X");
  await expect(page.locator(".ink .bad")).toHaveText("X");
  await click("직접 입력하여 채점");
  await click("취약 구간 집중 학습");
  await expect(page.locator(".coach")).toContainText(
    "구간 " + p().length + "/",
  );
  await click("전체 암송 도전");
  await fillChunks(
    page,
    p().map((part, j) => (j ? part.text : "X" + part.text.slice(1))),
  );
  await click("채점하기");
  await expect(page.locator(".coach")).toContainText("불일치");
  await expect(page.locator(".coach")).not.toContainText(p()[0].text.trim());
  await expect(page.locator(".coach .ok strong")).toHaveCount(0);
  await click("성구 다시 보기");
  await expect(page.locator(".coach")).toContainText(p()[0].text.trim());
});
for (const reverse of [false, true])
  test(
    "개별부터 전체까지 연결 " + (reverse ? "역방향" : "순방향"),
    async ({ page }) => {
      await setup(page);
      const click = (s: string) => button(page, s).click();
      const fill = async (values: string[]) => {
        await fillChunks(page, values);
        await click("직접 입력하여 채점");
        await expect(page.locator(".coach")).toContainText("부분 입력 일치");
        await click("다음 학습");
      };
      await click("청킹 도우미");
      await click(reverse ? "역방향 연결 암송" : "순방향 연결 암송");
      const parts = p();
      for (let k = 0; k < parts.length; k++) {
        const i = reverse ? parts.length - 1 - k : k;
        await click("성구 전체 가리기");
        await click("암송 성공");
        await fill([parts[i].text]);
        if (k)
          await fill(
            (reverse ? parts.slice(i) : parts.slice(0, i + 1)).map(
              (x) => x.text,
            ),
          );
      }
      for (let j = 0; j < parts.length - 1; j++)
        await fill([
          parts[j].text.trim().split(" ").at(-1)!,
          parts[j + 1].text.split(" ")[0],
        ]);
      await page.getByLabel("단서 표시").selectOption("5");
      await expect(page.locator(".part-list")).toContainText(
        initials(parts[0].text.trim()),
      );
      await click("성구 전체 가리기");
      expect(await page.locator(".coach").ariaSnapshot()).not.toContain(
        initials(parts[0].text.trim()),
      );
      await fill(parts.map((part) => part.text));
      await expect(button(page, "성구 다시 보기")).toBeVisible();
      await expect(page.locator(".coach")).toContainText("STEP 7");
      await expect(page.getByText(/Lv.0/).first()).toBeVisible();
    },
  );
test("한 구간과 빈칸 회귀, 가리기 전환 후 한글 조합", async ({ page }) => {
  await setup(page);
  await page.getByLabel("성구 선택").selectOption("13:9");
  await expect(page.locator(".part-list button")).toHaveCount(1);
  await button(page, "성구 전체 가리기").click();
  await button(page, "청킹 도우미").click();
  await button(page, "도우미 닫기").click();
  await expect(page.locator(".part-list span")).toHaveCount(0);
  const input = page.getByLabel("암송 답안");
  await input.fill("X");
  await input.dispatchEvent("compositionstart");
  await expect(page.locator(".ink .bad")).toHaveCount(0);
  await expect(button(page, "채점하기")).toBeDisabled();
  await input.dispatchEvent("compositionend");
  await expect(page.locator(".ink .bad")).toHaveCount(1);
  await page.getByLabel("훈련 방식").selectOption("4");
  await expect(page.locator(".verse").first()).toContainText("□");
  await expect(button(page, "힌트")).toBeVisible();
});
test("맞춤 청킹 · 오답 재시도와 단서 제거", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await setup(page);
  await button(page, "청킹 도우미").click();
  await page.getByLabel("청킹 난이도").selectOption("fine");
  await button(page, "부분 빈칸").click();
  const boxes = page.getByRole("textbox", { name: /^빈칸 / });
  await boxes.first().fill("X");
  await button(page, "빈칸 채점").click();
  await expect(page.locator(".coach")).toContainText("오답");
  await button(page, "틀린 빈칸만 다시 풀기").click();
  await expect(boxes.first()).toHaveValue("");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await button(page, "성구 전체 가리기").click();
  await expect(boxes).toHaveCount(0);
  await expect(page.locator(".coach")).not.toContainText(p()[0].text.trim());
});
test("복수 표현·빈칸 정답과 IME, 난이도별 복원, 비교 시험", async ({
  page,
}) => {
  await setup(page);
  const click = (s: string) => button(page, s).click();
  await click("청킹 도우미");
  await page.getByLabel("표현 강조").selectOption("복수");
  expect(await page.locator(".part-list mark").count()).toBeGreaterThan(0);
  await click("부분 빈칸");
  await page.getByLabel("빈칸 유형").selectOption("복수");
  const field = page.getByLabel("빈칸 1", { exact: true });
  await field.dispatchEvent("compositionstart");
  await expect(button(page, "빈칸 채점")).toBeDisabled();
  await field.dispatchEvent("compositionend");
  const p = JSON.parse(readFileSync("data/learning/profiles.json", "utf8"))[0];
  let n = 0;
  for (const [a, b, k] of p.focus)
    if (k === "복수")
      await page
        .getByLabel("빈칸 " + ++n, { exact: true })
        .fill(v.text.slice(a, b));
  await click("빈칸 채점");
  await expect(page.locator(".coach")).toContainText(n + "/" + n + " 정답");
  await click("다음 난이도");
  await expect(page.getByLabel("빈칸 유형")).toHaveValue("25%");
  await click("구간으로 돌아가기");
  await page.getByLabel("청킹 난이도").selectOption("wide");
  await page.getByLabel("성구 선택").selectOption("1:13");
  await click("청킹 도우미");
  await click("유사 성구 비교");
  await click("교차 시험");
  await expect(page.getByLabel(/비교 답안/)).toHaveCount(2);
  await click("비교 채점");
  await expect(page.locator(".guide")).toContainText("불일치");
  await click("성구 전체 가리기");
  await expect(page.getByLabel(/비교 답안/)).toHaveCount(0);
  await page.getByLabel("성구 선택").selectOption("1:1");
  await expect(page.getByLabel("청킹 난이도")).toHaveValue("wide");
});
test("앞뒤 절 연결은 절 경계를 보존하고 전체 성적과 분리", async ({ page }) => {
  await setup(page);
  await button(page, "청킹 도우미").click();
  await button(page, "다음 절 연결").click();
  await button(page, "연결 시험").click();
  const b = JSON.parse(
    readFileSync("data/verified/revelation.krv.json", "utf8"),
  )[1];
  await page.getByLabel("1:1 연결 답안").fill(p().at(-1)!.text.trim());
  await page
    .getByLabel("1:2 연결 답안")
    .fill(segments(b.text, b.id)[0].text.trim());
  await button(page, "연결 채점").click();
  await expect(page.locator(".coach")).toContainText("두 구간 일치");
  await expect(page.getByText(/Lv.0/).first()).toBeVisible();
});
