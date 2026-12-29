import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { segments } from "../../src/engine/coach";
import { initials } from "../../src/engine";

test.skip(!process.env.APPROVED_SCRIPTURE_SHA256, "승인된 본문이 필요합니다");
const verse = JSON.parse(
  readFileSync("data/verified/revelation.krv.json", "utf8"),
)[0];
const parts = segments(verse.text, verse.id).map(({ text }) => text);
const topics = [
  "청킹 학습법이란?",
  "왜 청킹이 효과적일까요?",
  "왜 요한계시록 암송에 도움이 될까요?",
  "왜 천국고시로 연습하면 좋을까요?",
  "8단계 청킹 학습 방법",
  "나에게 맞는 학습 방법 찾기",
  "올바른 암송 습관",
];
const click = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
const topic = (p: Page, i: number) =>
  p
    .locator(".chunk-guide")
    .getByRole("button", { name: topics[i], exact: true });
async function open(page: Page, width = 390, dark = false) {
  await page.setViewportSize({ width, height: 850 });
  await page.goto("/");
  if (dark) {
    await click(page, "설정");
    await page.getByText("다크 모드").click();
    await page.getByRole("slider").press("End");
    await expect(page.locator("html")).toHaveClass(/dark/);
  }
  await click(page, "암송");
  await page.getByLabel("훈련 방식").selectOption("1");
  await click(page, "청킹 도우미");
}
for (const width of [319, 390, 1280])
  test("가이드 순서, 그림, 접근성 및 화면 폭 " + width, async ({ page }) => {
    await open(page, width, width === 390);
    const guide = page.locator(".chunk-guide");
    await expect(
      guide.getByRole("heading", {
        name: "긴 말씀도 한 구간씩, 마음에 새기듯",
      }),
    ).toBeVisible();
    await expect(
      guide.getByRole("button", { name: "단계별 청킹 학습 시작" }),
    ).toBeVisible();
    await expect(topic(page, 0)).toHaveCount(0);
    await click(page, "청킹 학습 가이드");
    for (const [i] of topics.entries()) {
      const item = topic(page, i);
      await expect(item).toHaveAttribute("aria-expanded", "false");
      await item.press("Enter");
      await expect(item).toHaveAttribute("aria-expanded", "true");
      if (i)
        await expect(topic(page, i - 1)).toHaveAttribute(
          "aria-expanded",
          "false",
        );
      if (i === 0) {
        expect(await guide.locator(".guide-original").textContent()).toBe(
          verse.text,
        );
        expect(await guide.locator(".guide-piece").allTextContents()).toEqual(
          parts,
        );
      }
      if (i === 1) {
        await expect(guide.locator(".guide-list li")).toHaveCount(5);
        await guide.getByText("학습 원리와 참고 연구").click();
        await expect(guide.getByRole("link")).toHaveCount(6);
      }
      if (i === 6)
        await expect(guide.locator(".guide-habits li")).toHaveCount(8);
      if (i === 3) {
        await expect(guide.locator(".guide-folds details")).toHaveCount(10);
        const fontSize = await guide
          .locator(".guide-body:visible > p")
          .first()
          .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        expect(fontSize).toBeGreaterThanOrEqual(width === 390 ? 24 : 16);
        for (const [dir, rows] of [
          ["forward", ["1", "12", "123", "1234"]],
          ["reverse", ["4", "34", "234", "1234"]],
        ] as const) {
          const numbers = guide.locator(
            '[data-direction="' + dir + '"] [data-round]',
          );
          expect(await numbers.allTextContents()).toEqual(rows);
        }
      }
      if (i === 4) await expect(guide.locator(".guide-step")).toHaveCount(8);
      if (i === 5) await expect(guide.locator(".guide-match")).toHaveCount(7);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(
        await item.evaluate((el) => el.getBoundingClientRect().height),
      ).toBeGreaterThanOrEqual(44);
    }
    await click(page, "읽고 단계별 연습 시작");
    await expect(page.locator(".coach")).toContainText("STEP 1");
  });
test("다른 절을 선택해도 검증된 1:1만 예시로 사용하고 단서 가리기를 우선한다", async ({
  page,
}) => {
  await open(page);
  await page.getByLabel("성구 선택").selectOption("1:2");
  await click(page, "청킹 도우미");
  await click(page, "청킹 학습 가이드");
  await topic(page, 0).click();
  const guide = page.locator(".chunk-guide");
  expect(await guide.locator(".guide-piece").allTextContents()).toEqual(parts);
  await page.getByLabel("단서 표시").selectOption("5");
  await expect(guide.locator(".guide-piece")).toHaveCount(0);
  await page.getByLabel("단서 표시").selectOption("0");
  await click(page, "성구 전체 가리기");
  for (const content of [await guide.innerHTML(), await guide.ariaSnapshot()]) {
    expect(content).not.toContain(parts[0].trim());
    expect(content).not.toContain(initials(parts[0].trim()));
  }
  await click(page, "성구 다시 보기");
  await expect(guide.locator(".guide-piece")).toHaveCount(parts.length);
  await click(page, "단계별 청킹 학습 시작");
  await expect(page.getByLabel("성구 선택")).toHaveValue("1:2");
});
test("진행 중 가이드를 읽어도 반복, 가림, 입력, 도우미 유지", async ({
  page,
}) => {
  await open(page);
  await click(page, "단계별 청킹 학습 시작");
  await click(page, "읽기 완료");
  for (let i = 0; i < 3; i++) await click(page, "소리 내어 읽기");
  await click(page, "암송 성공");
  const input = page.getByLabel("암송 답안").first();
  await input.fill("복습");
  await click(page, "청킹 학습 가이드");
  await topic(page, 0).click();
  await expect(page.locator(".guide-original")).toHaveCount(0);
  await topic(page, 4).click();
  await click(page, "연습으로 돌아가기");
  await expect(page.locator(".coach")).toContainText("암송 1/2회");
  await expect(page.locator(".coach")).toContainText("소리 내어 읽기 3/3회");
  await expect(input).toHaveValue("복습");
  await expect(
    page.getByRole("button", { name: "성구 다시 보기" }),
  ).toBeVisible();
});
test("전체 시험에서 가이드가 정답을 노출하거나 단서 사용 판정을 바꾸지 않는다", async ({
  page,
}) => {
  await open(page);
  await click(page, "전체 암송 도전");
  const input = page.getByLabel("암송 답안");
  await input.first().fill(parts[0]);
  await click(page, "청킹 학습 가이드");
  await topic(page, 0).click();
  await expect(page.locator(".guide-original,.guide-piece")).toHaveCount(0);
  await expect(page.locator(".guide-callout")).not.toContainText("실시간 체크");
  expect(await page.locator(".chunk-guide").innerHTML()).not.toContain(
    parts[0].trim(),
  );
  await click(page, "청킹 학습 가이드");
  await expect(input.first()).toHaveValue(parts[0]);
  for (let i = 1; i < parts.length; i++) await input.nth(i).fill(parts[i]);
  await click(page, "채점하기");
  await expect(page.locator(".coach")).toContainText("힌트 없이 전체 암송 성공");
});

test("맞춤 추천으로 역방향 연습을 열면 마지막 구간에서 시작하고 단계 제목에 초점이 간다", async ({
  page,
}) => {
  await open(page);
  await click(page, "청킹 학습 가이드");
  await topic(page, 5).click();
  const match = page.locator(".guide-match").nth(1);
  await match.locator("summary").press("Enter");
  await match
    .getByRole("button", { name: "이 방법으로 연습하기" })
    .press("Enter");
  await expect(page.locator(".coach")).toContainText(
    "구간 " + parts.length + "/" + parts.length,
  );
  await expect(page.locator(".coach")).toContainText("반복 설정 · 역방향");
  await expect(page.getByText(/^STEP 2 ·/).first()).toBeFocused();
});

test("한 구간인 절에서는 불필요한 연결 연습을 제안하지 않는다", async ({
  page,
}) => {
  await open(page);
  await page.getByLabel("성구 선택").selectOption("13:9");
  await click(page, "청킹 도우미");
  await click(page, "청킹 학습 가이드");
  await topic(page, 5).click();
  for (const i of [1, 2]) {
    const item = page.locator(".guide-match").nth(i);
    await item.locator("summary").click();
    await expect(item).toContainText("지금은 한 구간이에요");
    await expect(item.getByRole("button")).toHaveCount(0);
  }
});

test("자유 연습에 입력하면 펼친 예시가 사라지고 입력은 유지된다", async ({
  page,
}) => {
  await open(page);
  await click(page, "청킹 학습 가이드");
  await topic(page, 0).click();
  const input = page.getByLabel("암송 답안").first();
  await input.fill("연습");
  await expect(page.locator(".guide-original,.guide-piece")).toHaveCount(0);
  await click(page, "연습으로 돌아가기");
  await expect(input).toHaveValue("연습");
});

test("난이도마다 예시가 실제 연습 화면의 1장 1절 경계와 일치한다", async ({
  page,
}) => {
  await open(page);
  for (const level of ["fine", "wide", "standard"]) {
    await page.getByLabel("청킹 난이도").selectOption(level);
    const actual = await page
      .locator(".part-list .chunk > span")
      .allTextContents();
    expect(actual.join("")).toBe(verse.text);
    await click(page, "청킹 학습 가이드");
    await topic(page, 0).click();
    expect(await page.locator(".guide-piece").allTextContents()).toEqual(
      actual,
    );
    await click(page, "연습으로 돌아가기");
  }
});

test("기능 설명에서 역방향 연습을 시작하고 훈련 설정에 맞는 안내를 본다", async ({
  page,
}) => {
  await open(page, 319);
  await click(page, "청킹 학습 가이드");
  await topic(page, 3).click();
  const features = page.locator(".guide-folds details");
  await expect(features).toHaveCount(10);
  for (let i = 0; i < 10; i++) {
    const feature = features.nth(i);
    await feature.locator("summary").click();
    await expect(feature.getByRole("button")).toHaveCount(1);
    await expect(feature).toContainText("연습 방법");
    if (i !== 4) await feature.locator("summary").click();
  }
  await features.nth(4).getByRole("button").click();
  await expect(page.locator(".coach")).toContainText(
    "구간 " + parts.length + "/" + parts.length,
  );
  await page.locator("summary").filter({ hasText: "반복 설정" }).click();
  await page.getByLabel("읽기 횟수").selectOption({ label: "4" });
  await page.getByLabel("암송 횟수").selectOption({ label: "3" });
  await page.getByLabel("읽기 완료 후 자동 가리기").uncheck();
  await click(page, "청킹 학습 가이드");
  await topic(page, 4).click();
  const step = page.locator(".guide-step[open]");
  await expect(step).toContainText("다시 암송");
  await expect(step).toContainText("4회");
  await expect(step).toContainText("연속 3회");
  await expect(step).toContainText("성구 전체 가리기");
  await expect(page.locator(".guide-route")).toContainText("2 ↔ 4");
  await click(page, "연습으로 돌아가기");
  await expect(page.locator(".coach")).toContainText("소리 내어 읽기 0/4회");
  await expect(page.getByLabel("읽기 완료 후 자동 가리기")).not.toBeChecked();
});

test("한 구간의 경로와 기능 설명에서 연결 훈련을 건너뛴다", async ({
  page,
}) => {
  await open(page);
  await page.getByLabel("성구 선택").selectOption("13:9");
  await click(page, "청킹 도우미");
  await click(page, "청킹 학습 가이드");
  await topic(page, 4).click();
  await expect(page.locator(".guide-route")).toContainText("1 → 2 → 6 → 7 → 8");
  await topic(page, 3).click();
  for (const i of [3, 4, 5]) {
    const item = page.locator(".guide-folds details").nth(i);
    await item.locator("summary").click();
    await expect(item.getByRole("button")).toHaveCount(0);
    await expect(item).toContainText("지금은 한 구간이에요");
  }
});

test("테스트 중 기능과 재시도 설명을 읽어도 연습 전환과 정답 노출이 없다", async ({
  page,
}) => {
  await open(page);
  await click(page, "전체 암송 도전");
  const input = page.getByLabel("암송 답안").first();
  await input.fill("연습");
  await click(page, "청킹 학습 가이드");
  await topic(page, 3).click();
  const section = page.locator(".guide-body:visible");
  for (const summary of await section.locator("summary").all())
    await summary.click();
  await expect(section.getByRole("button")).toHaveCount(0);
  expect(await section.ariaSnapshot()).not.toContain(parts[0].trim());
  await topic(page, 4).click();
  await expect(page.locator(".guide-step[open]")).toContainText("입력 초기화");
  await click(page, "연습으로 돌아가기");
  await expect(input).toHaveValue("연습");
  await expect(page.locator(".coach")).toContainText("단서 없이 테스트");
});
