// ⚠️ beginSocialConnection · disconnectSocialAccount 는 social-accounts-panel.ts 로 옮겼다.
import {
  fetchLeaderboard,
  fetchLeaderboardPost,
} from "./leaderboard-api";
import type {
  DeployedPostMetric,
  LeaderboardData,
  LeaderboardMetric,
  SocialAccount,
  SocialPlatform,
  SocialTrend,
} from "./types";
import {
  METRICS,
  PERIOD_OPTIONS,
  PLATFORM_LABELS,
  changeText,
  dailyTotals,
  formatDate,
  fullDateFormatter,
  numberFormatter,
  sumPlatform,
  sumTrend,
  summaryMetricValue,
  trendChange,
} from "./leaderboard-metrics";
// 쪽 넘김은 사진첩(관광 데이터)과 함께 쓰는 한 벌에서 온다(40절).
import { PAGE_WINDOW, clampPageInput, pageWindowStart, pagerMarkup } from "../pager/pager";
import { platformLogoMarkup } from "./platform-icons";
import { bindPostDialog, closePostDialog, openPostDialog } from "./post-dialog";
// 계정 목록과 그 누름 처리는 마이페이지와 **한 벌을 나눠 쓴다**(social-accounts-panel.ts).
import { bindSocialAccountActions, socialAccountsMarkup, socialAccountsNotice } from "./social-accounts-panel";

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function safeMediaUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === "https:" || url.origin === window.location.origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function socialAccounts(value: unknown): SocialAccount[] | undefined {
  return Array.isArray(value)
    && value.every((account) => account && typeof account === "object"
      && ["instagram", "youtube", "facebook", "x"].includes(String((account as { platform?: unknown }).platform)))
    ? value as SocialAccount[]
    : undefined;
}

/*
 * ⚠️ source === "demo" 에 걸린 표시 3종은 현재 화면에 뜨지 않는다.
 *    서버가 source 를 항상 "live" 로 보내기 때문이다
 *    (server/features/leaderboard/leaderboard-routes.ts — "demo" 를 보내는 코드가 없다).
 *    실측: 「예시」 칩 0개, 워터마크 0개.
 *
 *    지어낸 지표를 알리는 **실제 표시**는 다른 곳에 있다.
 *      성과 화면 — 표 위 <caption>
 *      deck     — TOP 3 카드의 .deck-top__estimated 칩 (metricsSource 로 판별)
 *
 *    지우지 않고 두는 이유와 되살리는 법은 결정문 26절에 있다.
 */
function summaryCards(data: LeaderboardData, trends: SocialTrend[]): string {
  const cards: { metric: LeaderboardMetric; label: string; note: string }[] = [
    {
      metric: "views",
      label: "총 조회수",
      note: data.summary.viewTotalBasis === "deployed-posts" ? "동기화된 배포 글 누적 합계" : "선택 기간 합계",
    },
    { metric: "likes", label: "총 좋아요", note: "선택 기간 합계" },
    { metric: "followers", label: "총 구독자", note: "연결 계정 현재값" },
  ];
  return cards.map((card) => {
    const change = trendChange(trends, card.metric);
    return `
        <article class="leaderboard-summary__card" data-metric="${card.metric}">
          <div class="leaderboard-summary__head">
            <span class="leaderboard-summary__label">${card.label}</span>
            <span class="leaderboard-summary__change" data-direction="${change < 0 ? "down" : change > 0 ? "up" : "flat"}">${changeText(change)}</span>
          </div>
          <strong class="leaderboard-summary__value">${numberFormatter.format(summaryMetricValue(data.summary, card.metric))}${data.source === "demo" ? '<span class="leaderboard-summary__demo">예시</span>' : ""}</strong>
          <span class="leaderboard-summary__note">${card.note} · 이전 기간 대비</span>
        </article>`;
  }).join("");
}

function metricTabs(activeMetric: LeaderboardMetric): string {
  return METRICS.map((metric) => `
          <button class="leaderboard-chart__tab" type="button" data-metric="${metric.id}" aria-pressed="${metric.id === activeMetric}">${metric.label}</button>`).join("");
}

/**
 * 구독자는 "흐르는 값"이 아니라 매일의 현재값이라(leaderboard-metrics.ts sumTrend 주석)
 * 날마다 더하면 의미 없는 값이 된다. 그래서 누적 보기는 조회수·좋아요에만 두고,
 * 구독자 탭에서는 버튼을 눌러도 소용없다는 것을 disabled로 미리 알린다.
 */
function viewTabs(activeMetric: LeaderboardMetric, cumulative: boolean): string {
  const disabled = activeMetric === "followers";
  const options: { id: "daily" | "cumulative"; label: string }[] = [
    { id: "daily", label: "일별" },
    { id: "cumulative", label: "누적" },
  ];
  return options.map((option) => `
          <button class="leaderboard-chart__tab" type="button" data-view="${option.id}" aria-pressed="${(option.id === "cumulative") === cumulative}"${disabled && option.id === "cumulative" ? ' disabled title="구독자는 현재값이라 누적 개념이 없습니다."' : ""}>${option.label}</button>`).join("");
}

function cumulativeSum(values: number[]): number[] {
  let running = 0;
  return values.map((value) => (running += value));
}

/**
 * 확대(zoom) 범위 — trends[0].points 의 **포함 양끝 인덱스**다(끝 포함이라
 * `end - start + 1` 이 곧 보이는 날짜 수다). 전체 기간을 볼 때는 {0, 마지막 인덱스}.
 *
 * ⚠️ 누적(cumulative) 값은 이 범위와 무관하게 **항상 전체 기간 기준**으로 먼저
 *    계산한 뒤 이 범위로 잘라 낸다(seriesFor). 확대한 채로 마지막 며칠만 다시
 *    누적하면 그 구간만의 합이 되어 「기간 전체 누적」이라는 뜻이 깨진다.
 */
export type ChartZoom = { start: number; end: number };

/** 확대 범위를 항상 유효한 인덱스로 되돌린다 — 기간을 바꿔 점 수가 줄어도 안전하다. */
export function clampZoom(zoom: ChartZoom, pointCount: number): ChartZoom {
  const last = Math.max(0, pointCount - 1);
  const start = Math.min(Math.max(0, zoom.start), last);
  const end = Math.min(Math.max(start, zoom.end), last);
  return { start, end };
}

/** 확대 없이 전체 기간을 보는 상태. load() 마다, 그리고 새 기간을 고를 때 여기로 되돌린다. */
export function fullZoom(pointCount: number): ChartZoom {
  return { start: 0, end: Math.max(0, pointCount - 1) };
}

/** 스크롤 한 번에 좁히거나 넓히는 배율. 1.2 — 두 번이면 눈에 띄고, 다섯 번에 절반이 된다. */
const ZOOM_FACTOR = 1.2;
/** 더 좁히면 막대·선이 겹쳐 읽을 수 없다 — 최소 사흘. */
const MIN_ZOOM_SPAN = 3;

/** README "날짜별 채널 추이" 절의 플롯 좌표계 — chart()·미니 막대 패널·호버 히트테스트가 함께 쓴다. */
const CHART_WIDTH = 920;
const CHART_HEIGHT = 288;
/** bottom 은 끝점 동그라미(r 5)가 잘리지 않을 만큼만 — 날짜 축은 따로 그린다(118절, axisMarkup). */
const CHART_PADDING = { top: 20, right: 18, bottom: 10, left: 52 };
/** 날짜 축 svg 의 높이(svg 단위) — 위 줄 날짜 숫자, 아래 줄 달(「9월」). 1440 에서 ×1.38 = 44px, 시안의 42px 축 행. */
const CHART_AXIS_HEIGHT = 32;

/** "total" 은 실제 채널이 아니라 activeChartSeries() 가 만드는 합성 계열("전체 합계")이다. */
type ChartSeriesKey = SocialPlatform | "total";

type ChartSeriesEntry = { key: ChartSeriesKey; label: string; values: number[] };

/** "total" 계열의 선·막대·툴팁 점 색 — README 값(#5B2BD9) 그대로. 실제 채널은 --sns-* 를 쓴다(전 화면 공유 토큰, 39절 참조 브랜드 로고와 같은 이유로 여기서 새 값을 만들지 않는다). */
const CHART_TOTAL_COLOR = "#5B2BD9";

function chartSeriesColor(key: ChartSeriesKey): string {
  return key === "total" ? CHART_TOTAL_COLOR : `var(--sns-${key})`;
}

/**
 * 지금 그래프에 실제로 그릴 계열을 고른다 — README "채널 선택 카드" 절.
 * ⚠️ 겹쳐보기 > 채널 선택 > 기본(전체 합계) 순으로 가른다. 고른 채널이 마침
 *    연결이 끊겨 trends 에 없으면(예: 보는 중 SNS 연동 해제) 조용히 전체 합계로
 *    돌아간다 — 별도 리셋 로직 없이 이 한 곳에서 자연히 안전해진다.
 */
function chartActiveSeries(
  trends: SocialTrend[], metric: LeaderboardMetric, cumulative: boolean,
  channel: SocialPlatform | null, overlay: boolean,
): ChartSeriesEntry[] {
  const showCumulative = cumulative && metric !== "followers";
  const toSeries = (raw: number[]): number[] => showCumulative ? cumulativeSum(raw) : raw;
  if (overlay) {
    return trends.map((trend) => ({ key: trend.platform, label: PLATFORM_LABELS[trend.platform], values: toSeries(trend.points.map((point) => point[metric])) }));
  }
  if (channel) {
    const trend = trends.find((item) => item.platform === channel);
    if (trend) return [{ key: trend.platform, label: PLATFORM_LABELS[trend.platform], values: toSeries(trend.points.map((point) => point[metric])) }];
  }
  return [{ key: "total", label: "전체 합계", values: toSeries(dailyTotals(trends, metric)) }];
}

type ChartWindow = {
  windowPoints: SocialTrend["points"];
  count: number;
  isBarMode: boolean;
  series: ChartSeriesEntry[];
  /**
   * 그리기용 계열 — 보이는 창 **양옆에 한 점씩** 덧붙인 것(117절). 드래그로 분수만큼 옮길 때
   * 가장자리가 비지 않게 옆 날짜가 clipPath 안으로 흘러 들어온다. y 눈금·툴팁은 series(보이는 창)만 쓴다.
   * bufferBefore 는 앞에 붙은 점 수(0 또는 1) — drawSeries 의 i 번째는 보이는 창의 i - bufferBefore 번째다.
   */
  drawSeries: ChartSeriesEntry[];
  /** drawSeries 와 같은 범위의 날짜 점 — 날짜 축·달 표시선이 쓴다. */
  drawPoints: SocialTrend["points"];
  bufferBefore: number;
};

/**
 * chart()·미니 막대 패널·마우스 호버 히트테스트가 공통으로 쓰는 계산.
 * ⚠️ 한 곳에 모은 이유 — 이 셋이 각자 따로 계산하면 확대 범위·막대/선 갈래·
 *    x 좌표가 미묘하게 어긋날 수 있다(특히 호버는 DOM 을 다시 그리지 않고 이
 *    계산만 다시 돌려 툴팁을 채우므로, chart() 와 다른 결과를 내면 안 된다).
 */
function buildChartWindow(
  trends: SocialTrend[], metric: LeaderboardMetric, cumulative: boolean,
  channel: SocialPlatform | null, overlay: boolean, zoom: ChartZoom,
): ChartWindow {
  const showCumulative = cumulative && metric !== "followers";
  const pointCount = trends[0]?.points.length ?? 0;
  const { start, end } = clampZoom(zoom, pointCount);
  const windowPoints = (trends[0]?.points ?? []).slice(start, end + 1);
  const count = windowPoints.length;
  const isBarMode = !showCumulative && count > 0 && count <= 7;
  const active = chartActiveSeries(trends, metric, cumulative, channel, overlay);
  const series = active.map((entry) => ({ ...entry, values: entry.values.slice(start, end + 1) }));
  const drawStart = Math.max(0, start - 1);
  const drawEnd = Math.min(pointCount - 1, end + 1);
  const drawSeries = active.map((entry) => ({ ...entry, values: entry.values.slice(drawStart, drawEnd + 1) }));
  const drawPoints = (trends[0]?.points ?? []).slice(drawStart, drawEnd + 1);
  return { windowPoints, count, isBarMode, series, drawSeries, drawPoints, bufferBefore: start - drawStart };
}

/**
 * 하루가 차지하는 svg 폭. ⚠️ 선·막대·미니 막대·호버·드래그가 **전부 이 하나**를 쓴다(117절).
 * 예전엔 선만 「첫 점은 왼쪽 끝, 마지막 점은 오른쪽 끝」(plotWidth/(count-1))이라 밴드 중심을 쓰는
 * 미니 막대와 하루의 절반씩 어긋났고, 드래그 이동량의 눈금도 둘이 달랐다.
 */
function chartBandWidth(count: number): number {
  const plotWidth = CHART_WIDTH - CHART_PADDING.left - CHART_PADDING.right;
  return count > 0 ? plotWidth / count : plotWidth;
}

/** 화면 좌표(clientX)를 지금 보이는 구간의 날짜 인덱스로 바꾼다 — 호버·미니 막대 패널이 함께 쓴다. */
function chartIndexForClientX(clientX: number, rect: { left: number; width: number }, win: ChartWindow): number | undefined {
  if (win.count === 0 || rect.width === 0) return undefined;
  const svgX = ((clientX - rect.left) / rect.width) * CHART_WIDTH;
  const plotX = svgX - CHART_PADDING.left;
  return Math.min(win.count - 1, Math.max(0, Math.floor(plotX / chartBandWidth(win.count))));
}

/** 위 chartIndexForClientX 의 역함수 — 인덱스가 주어졌을 때(호버 중인 날짜) svg 안 x 좌표. 밴드 중심이다. */
function chartXForIndex(win: ChartWindow): (index: number) => number {
  const bandWidth = chartBandWidth(win.count);
  return (index: number) => CHART_PADDING.left + (index + 0.5) * bandWidth;
}

type ChartScale = { minimum: number; maximum: number; step: number };

/**
 * y 눈금 — 「깔끔한 눈금」(117절 · 118절). 예전엔 최댓값×1.08 을 넷으로 나눠 13.5 같은 값이 나왔다.
 * 시안은 눈금줄이 **셋**(아래·가운데·위)이라 가운데 값도 깔끔해야 한다 — 간격을 1·2·2.5·5 ×10ⁿ 중에서
 * 고르고 칸 수를 **짝수**(2·4·6)로 맞춘다. 가운데는 그 절반이라 0·10·20 처럼 떨어진다. 후보 중
 * 범위(위−아래)가 가장 좁은 것을 고른다 — 76,016 은 0·50,000·100,000, 16 은 0·10·20.
 * 간격이 1 보다 작아지면 정수 간격만 쓴다 — 조회수·좋아요는 정수라 0.25 같은 눈금은 뜻이 없다.
 * 구독자는 0 에서 시작하지 않는다(요약 카드와 같은 원칙) — 범위의 15% 만큼 위아래 숨구멍을 둔다.
 * ⚠️ 드래그 중에는 이 값을 **고정**해 넘긴다(scale 인자) — 창이 옮겨질 때마다 최댓값이 바뀌면
 *    선이 가로가 아니라 세로로도 뛰어 「갑자기 변한다」로 보인다.
 */
function chartScale(values: number[], metric: LeaderboardMetric): ChartScale {
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const breathing = Math.max(1, (rawMax - rawMin) * 0.15);
  // 구독자 0명이면 아래 숨구멍이 -1 이 된다 — 구독자는 음수가 없으니 0 에서 막는다.
  const low = metric === "followers" ? Math.max(0, rawMin - breathing) : 0;
  const high = metric === "followers" ? rawMax + breathing : Math.max(1, rawMax * 1.06);
  const rough = (high - low) / 4;
  const base = rough < 1 ? 1 : 10 ** Math.floor(Math.log10(rough));
  const candidates = [1, 2, 2.5, 5, 10, 20, 25, 50]
    .map((unit) => unit * base)
    .filter((candidate) => base >= 10 || Number.isInteger(candidate));
  let best: ChartScale | undefined;
  for (const step of candidates) {
    const minimum = Math.floor(low / step) * step;
    let rows = Math.max(2, Math.ceil((high - minimum) / step));
    if (rows % 2 === 1) rows += 1;
    if (rows > 6) continue;
    const candidate = { minimum, maximum: minimum + rows * step, step };
    if (!best || candidate.maximum - candidate.minimum < best.maximum - best.minimum) best = candidate;
  }
  // 후보 중 가장 큰 간격은 칸 둘이면 늘 들어가므로 여기까지 오지 않는다 — 형식상의 안전망.
  return best ?? { minimum: Math.floor(low), maximum: Math.ceil(high), step: Math.max(1, Math.ceil(high) - Math.floor(low)) };
}

/**
 * 날짜 축의 숫자 간격 — 시안 axisTicks 그대로. 한 날의 폭이 플롯의 14% 이상이 되는 가장 작은 걸음.
 * ⚠️ 걸음은 **전체 계열의 인덱스**에 건다(창 안 인덱스가 아니라) — 창을 하루 옮겨도 숫자가 붙은
 *    날이 그대로라 드래그 중 숫자가 이리저리 안 뛴다(시안은 창 기준이라 하루마다 자리가 바뀐다).
 */
function chartAxisStride(count: number): number {
  return [1, 2, 3, 5, 7, 10, 14, 20, 30, 45].find((step) => step / count >= 0.14) ?? 45;
}

function chart(
  trends: SocialTrend[], channel: SocialPlatform | null, overlay: boolean,
  metric: LeaderboardMetric, source: LeaderboardData["source"], cumulative: boolean, zoom: ChartZoom,
  hasConnectedAccount: boolean, scale?: ChartScale,
): string {
  const width = CHART_WIDTH;
  const height = CHART_HEIGHT;
  const padding = CHART_PADDING;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const win = buildChartWindow(trends, metric, cumulative, channel, overlay, zoom);
  const { count, isBarMode, series, drawSeries, drawPoints, bufferBefore } = win;

  const values = series.flatMap((entry) => entry.values);
  if (values.length === 0) {
    return `<div class="leaderboard-chart__empty" role="status">${hasConnectedAccount
      ? "SNS 계정이 연결되어 있습니다. 아직 집계된 성과가 없습니다."
      : "연결된 SNS 계정이 없습니다. 계정을 연결하면 추이가 표시됩니다."}</div>`;
  }

  const { minimum, maximum } = scale ?? chartScale(values, metric);
  const range = maximum - minimum;
  const yFor = (value: number): number => padding.top + plotHeight - ((value - minimum) / range) * plotHeight;
  const baseY = padding.top + plotHeight;
  const xForDate = chartXForIndex(win);
  const bandWidth = chartBandWidth(count);
  // 버퍼 점은 보이는 창 밖 인덱스(-1·count)에 놓인다 — 플롯 밖이라 clipPath 가 가린다.
  const drawCount = drawSeries[0]?.values.length ?? 0;
  const xForDraw = (index: number): number => xForDate(index - bufferBefore);

  // 눈금줄은 셋 — 아래(기준선, 진한 색)·가운데·위. 시안 chartGrid [0, 0.5, 1] 그대로(118절).
  // 가운데 값이 깔끔한 것은 chartScale 이 칸 수를 짝수로 맞추기 때문이다. 숫자는 시안처럼 자릿수 그대로.
  const gridRows = [maximum, minimum + range / 2, minimum].map((value, index) => {
    const y = yFor(value);
    return `<g class="leaderboard-chart__grid${index === 2 ? " leaderboard-chart__grid--base" : ""}"><line x1="${padding.left}" y1="${y.toFixed(1)}" x2="${width - padding.right}" y2="${y.toFixed(1)}" /><text x="${padding.left - 12}" y="${(y + 3).toFixed(1)}" text-anchor="end">${escapeHtml(numberFormatter.format(value))}</text></g>`;
  }).join("");

  // 달이 바뀌는 날(1일)에 세로 표시선 — 시안 axisMajor.markStyle. 날짜 축(axisMarkup)의 「9월」 글자와 짝이다.
  const monthMarks = drawPoints.map((point, index) => {
    if (new Date(point.date).getDate() !== 1) return "";
    const x = xForDraw(index) - bandWidth / 2;
    return `<line class="leaderboard-chart__month-mark" x1="${x.toFixed(1)}" y1="${padding.top}" x2="${x.toFixed(1)}" y2="${baseY}" />`;
  }).join("");

  // 세로도 플롯 안으로 가린다(끝점 동그라미 몫 8 만 남기고) — 드래그 중 눈금을 고정하면 버퍼 점이
  // 눈금 위로 치솟을 수 있는데, 그 선이 제목 줄까지 올라오면 안 된다(118절 실측).
  const defs = `<defs><clipPath id="leaderboard-chart-clip"><rect x="${padding.left}" y="${padding.top - 8}" width="${plotWidth}" height="${plotHeight + 16}" /></clipPath></defs>`;

  let seriesMarkup = "";
  if (isBarMode) {
    // 날짜 칸 안에 계열 수만큼 나란히 — 칸 84% 를 쓰고 나머지는 옆 칸과의 숨구멍이다(시안 chartBars 0.84).
    const groupWidth = bandWidth * 0.84;
    const barGap = 1;
    const barWidth = series.length > 0 ? Math.max(2, (groupWidth - barGap * (series.length - 1)) / series.length) : 0;
    seriesMarkup = Array.from({ length: drawCount }, (_, dateIndex) => {
      const bandLeft = xForDraw(dateIndex) - groupWidth / 2;
      return drawSeries.map((entry, seriesIndex) => {
        const value = entry.values[dateIndex] ?? 0;
        const barX = bandLeft + seriesIndex * (barWidth + barGap);
        const barY = yFor(value);
        const barHeight = Math.max(0, baseY - barY);
        return `<rect class="leaderboard-chart__bar" data-platform="${entry.key}" x="${barX.toFixed(1)}" y="${barY.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="2" />`;
      }).join("");
    }).join("");
  } else {
    // 꺾은선 — 시안 그대로(직선 · 2.8 · 둥근 이음). 117절의 곡선·면은 118절에서 시안대로 되돌렸다.
    seriesMarkup = drawSeries.map((entry) => {
      const points = entry.values.map((value, index) => `${xForDraw(index).toFixed(1)},${yFor(value).toFixed(1)}`).join(" ");
      // 끝점 표시는 **보이는 창의 마지막 날**에 — 버퍼 점(플롯 밖)에 찍으면 잘려서 안 보인다.
      const visibleLast = bufferBefore + count - 1;
      const lastValue = entry.values[visibleLast];
      return `
            <polyline class="leaderboard-chart__line" data-platform="${entry.key}" points="${points}" />
            ${lastValue !== undefined ? `<circle class="leaderboard-chart__dot" data-platform="${entry.key}" cx="${xForDraw(visibleLast).toFixed(1)}" cy="${yFor(lastValue).toFixed(1)}" r="5" />` : ""}`;
    }).join("");
  }

  const metricLabel = METRICS.find((item) => item.id === metric)?.label ?? metric;
  // 워터마크는 SVG 안에 둔다. 화면 위쪽 안내 띠는 그래프만 잘라 캡처하면 따라오지 않는데,
  // 이 글자는 그림의 일부라 어디에 옮겨 붙여도 예시라는 사실이 같이 간다.
  // 읽어 주는 내용은 aria-label이 이미 담고 있어 여기서는 감춘다.
  //
  // 정중앙(0.5, 0.5)에 두지 않는 이유가 둘이다.
  // 가로: 좁은 폭에서 SVG가 720px 고정 + 가로 스크롤이 되는데, 정중앙이면 첫 화면 밖으로
  //   밀려 375px에서 노출률이 0%였다. 그래프만 잘라 캡처하라는 목적이 거기서 무너진다.
  //   왼쪽 1/4로 옮기면 375px 첫 화면에 글자가 통째로 들어온다.
  // 세로: 정중앙은 꺾은선이 가장 많이 지나는 띠다(실측: 선분 6개가 글자를 가로질렀다).
  //   아래쪽 0.76 지점은 지표 세 탭 모두에서 겹침 0이다.
  //   선이 워터마크보다 나중에 그려져 데이터가 가려지지는 않지만, 글자가 선에 끊기면
  //   "예시"가 읽히지 않아 마찬가지로 목적을 잃는다.
  const watermark = source === "demo"
    ? `<text class="leaderboard-chart__demo" x="${padding.left + plotWidth * 0.25}" y="${padding.top + plotHeight * 0.76}" text-anchor="middle" aria-hidden="true">예시 데이터</text>`
    : "";
  // ⚠️ 세로 가이드선(guide) — 처음엔 항상 hidden. mousemove 가 이 요소만 직접
  //    찾아 x1/x2·hidden 을 고쳐 쓴다(=re-render 없이). chart() 를 다시 부르면
  //    (지표·기간·확대 변경) 당연히 새 hidden 상태로 다시 시작한다.
  // ⚠️ 달 표시선과 계열은 이동 그룹(__pan) 안에 — 드래그 중 분수 이동은 이 그룹의 transform 으로만 흘리고
  //    정수 창이 바뀔 때만 다시 그린다(117절). y 눈금·워터마크·가이드선은 그룹 밖이라 안 움직인다.
  //    날짜 글자는 이 svg 에 없다 — 미니 막대 아래의 날짜 축(axisMarkup)이 같은 이동 그룹으로 따라간다.
  return `
        <svg class="leaderboard-chart__svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="SNS별 일자별 ${escapeHtml(metricLabel)}${cumulative && metric !== "followers" ? " 누적" : ""} 추이${source === "demo" ? " (예시 데이터)" : ""}">
          ${defs}
          ${gridRows}${watermark}
          <g class="leaderboard-chart__pan" clip-path="url(#leaderboard-chart-clip)">${monthMarks}${seriesMarkup}</g>
          <line class="leaderboard-chart__guide" x1="0" y1="${padding.top}" x2="0" y2="${height - padding.bottom}" hidden />
        </svg>
        <div class="leaderboard-chart__tooltip" hidden></div>`;
}

/**
 * 날짜 축 — 시안의 42px 축 행(118절). 라인 모드에선 미니 막대 **아래**, 막대 모드에선 플롯 바로 아래.
 * 위 줄은 날짜 숫자(Mono, chartAxisStride 걸음), 아래 줄은 달이 바뀌는 날의 「9월」(굵은 보라).
 * ⚠️ 창 안에 1일이 없으면 첫 숫자 밑에 달을 적는다 — 시안은 이때 숫자만 남는데, 「8 10 12 …」만으로는
 *    몇 월인지 화면에 없다. 요약 줄의 「최근 14일」은 달을 말해 주지 않는다.
 * ⚠️ 글자는 이동 그룹(__pan) 안 — setChartPan 이 본 차트·미니 막대와 같은 transform 을 건다. viewBox 폭이
 *    같아야(CHART_WIDTH) svg 단위의 이동량이 셋에서 같은 화면 거리가 된다.
 */
function axisMarkup(win: ChartWindow, absoluteStart: number): string {
  const width = CHART_WIDTH;
  const height = CHART_AXIS_HEIGHT;
  const padding = CHART_PADDING;
  const plotWidth = width - padding.left - padding.right;
  const xForDate = chartXForIndex(win);
  const stride = chartAxisStride(win.count);
  const hasFirstOfMonth = win.windowPoints.some((point) => new Date(point.date).getDate() === 1);
  let firstLabelled = true;
  const labels = win.drawPoints.map((point, index) => {
    const visibleIndex = index - win.bufferBefore;
    const absolute = absoluteStart + visibleIndex;
    const date = new Date(point.date);
    const x = xForDate(visibleIndex).toFixed(1);
    const parts: string[] = [];
    if (date.getDate() === 1) parts.push(`<text class="leaderboard-chart__month" x="${x}" y="27" text-anchor="middle">${date.getMonth() + 1}월</text>`);
    if (absolute % stride === 0) {
      parts.push(`<text class="leaderboard-chart__date" x="${x}" y="12" text-anchor="middle">${date.getDate()}</text>`);
      if (!hasFirstOfMonth && firstLabelled && visibleIndex >= 0) {
        parts.push(`<text class="leaderboard-chart__month" x="${x}" y="27" text-anchor="middle">${date.getMonth() + 1}월</text>`);
        firstLabelled = false;
      }
    }
    return parts.join("");
  }).join("");
  return `
      <div class="leaderboard-chart__axis" aria-hidden="true">
        <svg class="leaderboard-chart__axissvg" viewBox="0 0 ${width} ${height}">
          <defs><clipPath id="leaderboard-chart-axisclip"><rect x="${padding.left}" y="0" width="${plotWidth}" height="${height}" /></clipPath></defs>
          <g class="leaderboard-chart__pan" clip-path="url(#leaderboard-chart-axisclip)">${labels}</g>
        </svg>
      </div>`;
}

/**
 * 하단 미니 막대 패널 — README "하단 미니 막대 패널" 절. 라인 모드에서만 보인다.
 * ⚠️ 위 chart() 와 **같은 CHART_WIDTH·CHART_PADDING** 을 쓴다 — 라벨도 별도
 *    flex 칸이 아니라 이 svg 안, 같은 왼쪽 여백 자리에 <text> 로 그린다. 좌표계를
 *    둘로 나누면(플렉스 칼럼 vs svg 내부) 폭이 조금만 달라져도 x 축이 어긋난다
 *    (README 경고: "미니 막대 패널을 별도 좌표계로 그리면 위 차트와 x축이 어긋난다").
 * ⚠️ 막대는 "지금 그래프에 그려진 계열들의 합"이다 — 겹쳐보기면 4채널 합, 채널
 *    하나를 골랐으면 그 채널의 값, 기본(전체 합계)이면 이미 합쳐진 값 그대로다.
 */
function miniBarsMarkup(win: ChartWindow): string {
  if (win.isBarMode) return "";
  const width = CHART_WIDTH;
  const height = 48;
  const padding = CHART_PADDING;
  const plotWidth = width - padding.left - padding.right;
  const bandWidth = chartBandWidth(win.count);
  const xForDate = chartXForIndex(win);
  // 막대 높이의 기준(max)은 보이는 창의 합계로 잡고, 그리기는 버퍼 점까지(117절) — 위 chart() 와 같은 짜임.
  const totalAt = (entries: ChartSeriesEntry[], index: number): number => entries.reduce((sum, entry) => sum + (entry.values[index] ?? 0), 0);
  const max = Math.max(1, ...win.windowPoints.map((_point, index) => totalAt(win.series, index)));
  const barWidth = Math.max(1.2, bandWidth * 0.6);
  const drawCount = win.drawSeries[0]?.values.length ?? 0;
  const bars = Array.from({ length: drawCount }, (_, index) => {
    const ratio = Math.min(1, Math.max(0.03, totalAt(win.drawSeries, index) / max));
    const barHeight = ratio * height;
    const x = xForDate(index - win.bufferBefore) - barWidth / 2;
    return `<rect class="leaderboard-chart__minibar" x="${x.toFixed(1)}" y="${(height - barHeight).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="2" />`;
  }).join("");
  return `
      <div class="leaderboard-chart__minipanel" role="img" aria-label="날짜별 합계 막대">
        <svg class="leaderboard-chart__minisvg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
          <defs><clipPath id="leaderboard-chart-miniclip"><rect x="${padding.left}" y="0" width="${plotWidth}" height="${height}" /></clipPath></defs>
          <text class="leaderboard-chart__minilabel" x="${padding.left - 12}" y="11" text-anchor="end">일별 합계</text>
          <g class="leaderboard-chart__pan" clip-path="url(#leaderboard-chart-miniclip)">${bars}</g>
        </svg>
      </div>`;
}

/**
 * 채널 선택 카드 — README "채널 선택 카드" 절. 눌러 하나만 그리거나(다시 누르면
 * 해제 → 전체 합계로) "채널 겹쳐보기"로 넷을 한 번에 볼 수 있다.
 * ⚠️ 연동 안 된 채널도 자리는 지킨다 — 대시보드 성과 요약의 채널별 조회수와
 *    같은 원칙이다. 연결된 채널은 성과가 아직 없어도 0·변화 없음으로 같은 카드 모양을
 *    유지한다. 성과 유무를 연결 상태처럼 보이게 만들면 마이페이지와 다시 모순된다.
 */
function channelCardsMarkup(
  accounts: SocialAccount[], trends: SocialTrend[], metric: LeaderboardMetric,
  channel: SocialPlatform | null, overlay: boolean,
): string {
  const trendByPlatform = new Map(trends.map((trend) => [trend.platform, trend]));
  const totalSelected = !overlay && !channel;
  const totalCard = `
        <button class="leaderboard-chart__chip leaderboard-chart__chip--total" type="button" data-action="pick-total" aria-pressed="${totalSelected}">
          <span class="leaderboard-chart__chip-name">전체 합계 · 기간 합</span>
          <strong class="leaderboard-chart__chip-value">${escapeHtml(numberFormatter.format(sumTrend(trends, metric)))}</strong>
        </button>`;
  const cards = accounts.map((account) => {
    const trend = trendByPlatform.get(account.platform);
    const selected = !overlay && channel === account.platform;
    const badge = platformLogoMarkup(account.platform, 22, "leaderboard-chart__chip-logo");
    const value = trend ? sumPlatform(trend, metric) : 0;
    const change = trend ? trendChange([trend], metric) : 0;
    // ⚠️ 스파크라인은 연결된 채널에만 — 「연동이 필요합니다」 카드와 전체 합계 카드에는 없다(시안 그대로).
    const body = account.connected
      ? `
            <strong class="leaderboard-chart__chip-value">${escapeHtml(numberFormatter.format(value))}</strong>
            <span class="leaderboard-chart__chip-change" data-direction="${change < 0 ? "down" : change > 0 ? "up" : "flat"}">${changeText(change)}</span>${
              trend ? sparklineMarkup(trend, metric, account.platform) : ""}`
      : '<span class="leaderboard-chart__chip-note">연동이 필요합니다</span>';
    return `
        <button class="leaderboard-chart__chip" type="button" data-action="${trend ? "pick-channel" : ""}" data-platform="${account.platform}" aria-pressed="${selected}"${trend ? "" : " disabled"}>
          <span class="leaderboard-chart__chip-head">${badge}<span class="leaderboard-chart__chip-name">${escapeHtml(PLATFORM_LABELS[account.platform])}</span></span>
          ${body}
        </button>`;
  }).join("");
  return `<div class="leaderboard-chart__chips">${totalCard}${cards}</div>`;
}

/**
 * 채널 카드 안 스파크라인 — 시안 실측 viewBox 0 0 100 36 · polyline 1.8 · 채널 브랜드색(115절).
 * ⚠️ 일 단위 값만 그린다 — 「누적」 토글과 무관하다. 시안도 카드에는 일별 추이만 그린다.
 * ⚠️ 색은 chartSeriesColor 로 큰 차트와 **같은 토큰**(--sns-*)을 쓴다 — 카드와 선의 색이 다르면 결함.
 * ⚠️ preserveAspectRatio="none" 이라 가로로 늘어난다 — 선 굵기는 vector-effect 로 고정한다.
 *    점이 하나면 그 높이의 가로선을 긋는다(한 점짜리 polyline 은 안 보인다).
 */
function sparklineMarkup(trend: SocialTrend, metric: LeaderboardMetric, platform: SocialPlatform): string {
  const values = trend.points.map((point) => point[metric]);
  if (values.length === 0) return "";
  const top = 2;
  const bottom = 34;
  const max = Math.max(0, ...values);
  const yFor = (value: number): number => (max === 0 ? bottom : bottom - (value / max) * (bottom - top));
  const line = values.length === 1
    ? `0,${yFor(values[0]).toFixed(2)} 100,${yFor(values[0]).toFixed(2)}`
    : values.map((value, index) => `${((index / (values.length - 1)) * 100).toFixed(2)},${yFor(value).toFixed(2)}`).join(" ");
  return `
            <svg class="leaderboard-chart__spark" viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true"><polyline points="${line}" fill="none" stroke-width="1.8" vector-effect="non-scaling-stroke" style="stroke:${chartSeriesColor(platform)}"/></svg>`;
}

/** "채널 겹쳐보기" 알약 토글 — README 값 그대로(#5B2BD9 켜짐, #DFD6F5 트랙). */
function overlayToggleMarkup(overlay: boolean): string {
  return `
        <button class="leaderboard-chart__overlay" type="button" data-action="toggle-overlay" aria-pressed="${overlay}">
          <span class="leaderboard-chart__overlay-track"><span class="leaderboard-chart__overlay-dot"></span></span>
          채널 겹쳐보기
        </button>`;
}

function postRow(post: DeployedPostMetric): string {
  const imageUrl = safeMediaUrl(post.imageUrl);
  // ⚠️ 실제 로고(platform-icons.ts)로 바꿨다 — IG·YT·FB·X 약자 대신 브랜드 아이콘.
  const badges = post.platforms.map((platform) => `
                <span class="leaderboard-post__platform" data-platform="${platform}" title="${escapeHtml(PLATFORM_LABELS[platform])}">${platformLogoMarkup(platform, 18)}</span>`).join("");
  return `
          <tr>
            <td>
              <button class="leaderboard-post__open" type="button" data-post-id="${escapeHtml(post.id)}" aria-label="${escapeHtml(post.title)} 상세 보기">
                ${imageUrl
                  ? `<img class="leaderboard-post__thumb" src="${escapeHtml(imageUrl)}" alt="" loading="lazy" />`
                  : '<span class="leaderboard-post__thumb leaderboard-post__thumb--empty" aria-hidden="true">TXT</span>'}
                <span class="leaderboard-post__copy">
                  <strong class="leaderboard-post__title">${escapeHtml(post.title)}</strong>
                  <span class="leaderboard-post__source" data-source="${post.metricsSource}">${post.metricsSource === "measured" ? "실측" : "예시"}</span>
                </span>
              </button>
            </td>
            <td><span class="leaderboard-post__platforms" aria-label="배포 채널">${badges}</span></td>
            <td class="leaderboard-post__number">${numberFormatter.format(post.views)}</td>
            <td class="leaderboard-post__number">${numberFormatter.format(post.likes)}</td>
            <!-- ⚠️ 배포일은 제목 밑이 아니라 다섯째 열이다 — 시안 「배포한 글 성과(표)」 5열 그대로(115절). -->
            <td class="leaderboard-post__date-cell">${escapeHtml(formatDate(post.createdAt, fullDateFormatter))}</td>
          </tr>`;
}

/** 한 쪽에 몇 건을 볼지. 사진첩·피드와 같은 성격이라 같은 눈금을 쓴다. */
const POST_PAGE_SIZES = [10, 15, 20, 25, 30];

/**
 * 무엇으로 줄 세울지.
 *
 * ⚠️ 기본은 날짜다. 성과 화면은 「요즘 뭘 올렸나」를 먼저 보는 자리이고,
 *    조회수로 세우면 1년 전 글이 맨 위에 굳어 새로 올린 것이 안 보인다.
 */
export type PostSort = "date" | "likes" | "views";
const POST_SORTS: { id: PostSort; label: string }[] = [
  { id: "date", label: "최신순" },
  { id: "likes", label: "좋아요 높은 순" },
  { id: "views", label: "조회수 높은 순" },
];

export type PostsView = { page: number; size: number; sort: PostSort };

/** 날짜가 비거나 깨져 있어도 목록이 흐트러지지 않게 0 으로 본다. */
function postTime(post: DeployedPostMetric): number {
  const parsed = Date.parse(post.createdAt);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * ⚠️ 원본 배열을 갈지 않는다(`[...posts]`). data.posts 는 다시 그릴 때마다 쓰이는 값이라,
 *    제자리 정렬하면 정렬을 한 번 바꾼 뒤로는 원래 순서로 못 돌아간다.
 *
 * ⚠️ **수가 같으면 나중에 만든 글이 위로 간다** — 세 정렬이 모두 같은 방향이다.
 *    ⚠️ 한 번 「먼저 올린 것이 위」로 뒤집었다가 되돌린 자리다. 최신순과 방향이 반대면
 *       같은 목록 안에서 날짜가 어떤 줄은 내려가고 어떤 줄은 올라가, 읽는 사람이
 *       무엇으로 줄 세운 것인지 알 수 없다. **한 목록 안에서는 한 방향이다.**
 * ⚠️ 동점 기준이 아예 없으면 같은 수끼리 순서가 그때그때 달라져, 쪽을 넘겼다 돌아오면
 *    줄이 바뀌어 있다. 기준이 있어야 목록이 가만히 있는다.
 */
export function sortedPosts(posts: DeployedPostMetric[], sort: PostSort): DeployedPostMetric[] {
  const copy = [...posts];
  const newerFirst = (left: DeployedPostMetric, right: DeployedPostMetric): number => postTime(right) - postTime(left);
  if (sort === "likes") return copy.sort((left, right) => right.likes - left.likes || newerFirst(left, right));
  if (sort === "views") return copy.sort((left, right) => right.views - left.views || newerFirst(left, right));
  return copy.sort(newerFirst);
}

function postsSection(posts: DeployedPostMetric[], view: PostsView): string {
  if (posts.length === 0) {
    return `
      <section class="leaderboard-posts" id="posts-section" aria-labelledby="leaderboard-posts-title">
        <div class="leaderboard-section__head">
          <div><h2 id="leaderboard-posts-title">배포한 글 성과</h2></div>
        </div>
        <div class="leaderboard-posts__empty" role="status">
          <strong>아직 배포한 홍보물이 없습니다</strong>
          <span>홍보물을 만들고 채널을 선택해 배포하면 게시물별 성과가 여기에 쌓입니다.</span>
          <button type="button" data-screen="studio">첫 홍보물 만들기</button>
        </div>
      </section>`;
  }

  const measuredCount = posts.filter((post) => post.metricsSource === "measured").length;
  const caption = measuredCount === posts.length
    ? "배포한 채널·시각과 조회수·좋아요 모두 실제 SNS 기록입니다."
    : measuredCount > 0
      ? `실측 ${measuredCount}건 · 아직 동기화되지 않은 글은 예시 값으로 표시합니다.`
      : "배포한 채널과 시각은 실제 기록입니다. 조회수·좋아요는 동기화 전 예시 값입니다.";

  const totalPages = Math.max(1, Math.ceil(posts.length / view.size));
  // ⚠️ 쪽 수가 줄어드는 일이 잦다 — 한 쪽에 볼 수를 늘리면 마지막 쪽이 사라진다. 매번 당겨 둔다.
  const page = Math.min(Math.max(1, view.page), totalPages);
  const from = (page - 1) * view.size;
  const shown = sortedPosts(posts, view.sort).slice(from, from + view.size);

  return `
      <section class="leaderboard-posts" id="posts-section" aria-labelledby="leaderboard-posts-title">
        <div class="leaderboard-section__head">
          <div><h2 id="leaderboard-posts-title">배포한 글 성과</h2></div>
          <div class="leaderboard-posts__controls">
            <label class="leaderboard-posts__control">정렬
              <select data-posts-sort aria-label="배포한 글 정렬 기준">${POST_SORTS
                .map((option) => `<option value="${option.id}"${option.id === view.sort ? " selected" : ""}>${escapeHtml(option.label)}</option>`)
                .join("")}</select>
            </label>
            <label class="leaderboard-posts__control">쪽당
              <select data-posts-size aria-label="한 쪽에 볼 글 수">${POST_PAGE_SIZES
                .map((size) => `<option value="${size}"${size === view.size ? " selected" : ""}>${size}건</option>`)
                .join("")}</select>
            </label>
            <span class="leaderboard-section__count">${numberFormatter.format(posts.length)}건</span>
            <button class="leaderboard-section__gallery-link" type="button" data-action="open-post-gallery">전체 보기 →</button>
          </div>
        </div>
        <div class="leaderboard-posts__table-wrap">
          <table class="leaderboard-posts__table">
            <caption class="leaderboard-posts__caption">${escapeHtml(caption)}</caption>
            <thead><tr><th scope="col">홍보물</th><th scope="col">채널</th><th scope="col">조회수</th><th scope="col">좋아요</th><th scope="col">배포일</th></tr></thead>
            <tbody>${shown.map(postRow).join("")}
            </tbody>
          </table>
        </div>
        <div class="leaderboard-posts__foot">
          <p class="leaderboard-posts__range" role="status">${numberFormatter.format(from + 1)}~${numberFormatter.format(from + shown.length)} / ${numberFormatter.format(posts.length)}</p>
          <nav class="pager" aria-label="배포한 글 쪽 넘기기">${pagerMarkup(page, totalPages)}</nav>
        </div>
      </section>`;
}

/* ── 배포한 홍보물 모아보기 모달 ──────────────────────────────
 * 시안 design-reference/sian/design_handoff_promhub 「모달 1: 배포한 글 전체」.
 * ⚠️ 이름은 "사진첩"이 아니다 — gallery.ts(관광 사진첩 화면)·deck.ts(사진첩 서랍)와
 *    이미 두 곳이 그 이름을 쓴다. 이 모달은 사진이 아니라 **배포한 글**을 모아 보는
 *    자리라 "배포한 홍보물 모아보기"로 부른다 — "숏폼 모아보기"와 같은 이름 규칙이다.
 * ⚠️ 필터·정렬·검색은 시안처럼 새 드롭다운 메뉴를 만들지 않고, 이 표 위 컨트롤과
 *    같은 <select> 한 벌(.leaderboard-posts__control)을 그대로 쓴다 — 채널별 건수를
 *    보여 주는 메뉴 항목만 못 만들 뿐, 같은 화면 안에 "고르는 방식"이 둘이 되는 쪽이
 *    더 큰 손해다.
 * ⚠️ 타일은 표 행과 같은 data-post-id 버튼이다 — mountLeaderboard 의 기존
 *    `button[data-post-id]` 클릭 처리(글 상세 열기)를 그대로 탄다. 새 처리를 만들지 않는다.
 */

type PostGalleryFilter = "all" | SocialPlatform;

const GALLERY_FILTERS: { id: PostGalleryFilter; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "instagram", label: "인스타그램" },
  { id: "youtube", label: "유튜브" },
  { id: "facebook", label: "페이스북" },
  { id: "x", label: "X" },
];

/** 형식 라벨 — deck.ts 의 postKindLabel 과 같은 규칙(이미지면 카드뉴스, 영상이면 숏폼)이다. */
function postKindLabel(post: DeployedPostMetric): string | undefined {
  if (post.videoUrl) return "숏폼";
  if (post.imageUrl) return "카드뉴스";
  return undefined;
}

/**
 * 채널 필터 → 검색어 순으로 좁힌다. 검색 대상은 시안대로 제목·본문·형식·채널—
 * 넷을 한 문자열로 이어 붙여 한 번에 훑는다(대소문자 무시, 부분 일치).
 */
function filterPosts(posts: DeployedPostMetric[], filter: PostGalleryFilter, query: string): DeployedPostMetric[] {
  const byChannel = filter === "all" ? posts : posts.filter((post) => post.platforms.includes(filter));
  const needle = query.trim().toLowerCase();
  if (!needle) return byChannel;
  return byChannel.filter((post) => {
    const channels = post.platforms.map((platform) => PLATFORM_LABELS[platform]).join(" ");
    const haystack = `${post.title} ${post.content ?? ""} ${postKindLabel(post) ?? ""} ${channels}`.toLowerCase();
    return haystack.includes(needle);
  });
}

function postGalleryTile(post: DeployedPostMetric): string {
  const imageUrl = safeMediaUrl(post.imageUrl);
  const primaryPlatform = post.platforms[0];
  return `
          <button class="post-gallery__tile" type="button" data-post-id="${escapeHtml(post.id)}" aria-label="${escapeHtml(post.title)} 상세 보기">
            ${imageUrl
              ? `<img class="post-gallery__image" src="${escapeHtml(imageUrl)}" alt="" loading="lazy" />`
              : '<span class="post-gallery__fallback" aria-hidden="true">TXT</span>'}
            <span class="post-gallery__badges">
              ${primaryPlatform ? `<span class="post-gallery__platform" data-platform="${primaryPlatform}" aria-hidden="true">${platformLogoMarkup(primaryPlatform, 22)}</span>` : ""}
            </span>
            <span class="post-gallery__overlay">
              <strong class="post-gallery__title">${escapeHtml(post.title)}</strong>
              <span class="post-gallery__meta">
                <span>${escapeHtml(numberFormatter.format(post.views))}회 · ${escapeHtml(numberFormatter.format(post.likes))}♥</span>
                <span class="post-gallery__meta-date">${escapeHtml(formatDate(post.createdAt))}</span>
              </span>
            </span>
          </button>`;
}

function postGalleryMarkup(posts: DeployedPostMetric[], filter: PostGalleryFilter, sort: PostSort, query: string): string {
  const countFor = (id: PostGalleryFilter): number => id === "all" ? posts.length : posts.filter((post) => post.platforms.includes(id)).length;
  const filterOptions = GALLERY_FILTERS.map((option) => `<option value="${option.id}"${option.id === filter ? " selected" : ""}>${escapeHtml(option.label)} (${countFor(option.id)})</option>`).join("");
  const sortOptions = POST_SORTS.map((option) => `<option value="${option.id}"${option.id === sort ? " selected" : ""}>${escapeHtml(option.label)}</option>`).join("");

  const filtered = filterPosts(posts, filter, query);
  const shown = sortedPosts(filtered, sort);
  const filterLabel = GALLERY_FILTERS.find((option) => option.id === filter)?.label ?? "전체";
  const sortLabel = POST_SORTS.find((option) => option.id === sort)?.label ?? "";
  const summary = `${numberFormatter.format(shown.length)}건 · ${filterLabel} · ${sortLabel}${query.trim() ? ` · "${query.trim()}" 검색` : ""}`;

  const body = shown.length === 0
    ? `
        <div class="post-gallery__empty" role="status">
          <strong>검색 결과가 없습니다</strong>
          <span>다른 채널이나 검색어로 다시 찾아보세요.</span>
        </div>`
    : `<div class="post-gallery__grid">${shown.map(postGalleryTile).join("")}</div>`;

  return `
    <dialog class="post-gallery" aria-labelledby="post-gallery-title">
      <div class="post-gallery__body">
        <header class="post-gallery__head">
          <div class="post-gallery__head-copy">
            <h2 id="post-gallery-title">배포한 홍보물 모아보기</h2>
            <p class="post-gallery__summary">${escapeHtml(summary)}</p>
          </div>
          <div class="post-gallery__controls">
            <label class="leaderboard-posts__control">채널
              <select data-gallery-filter aria-label="채널 필터">${filterOptions}</select>
            </label>
            <label class="leaderboard-posts__control">정렬
              <select data-gallery-sort aria-label="정렬 기준">${sortOptions}</select>
            </label>
            <label class="post-gallery__search">
              <span class="post-gallery__search-icon" aria-hidden="true">⌕</span>
              <input type="search" data-gallery-query value="${escapeHtml(query)}" placeholder="제목 · 내용 검색" aria-label="배포한 홍보물 검색" />
            </label>
          </div>
          <button class="post-gallery__close" type="button" data-action="close-gallery" aria-label="닫기">✕</button>
        </header>
        ${body}
        <p class="post-gallery__hint">ESC를 누르거나 바깥 영역을 눌러 닫을 수 있습니다.</p>
      </div>
    </dialog>`;
}

/** 열린 것이 있으면 닫는다. closePostDialog 와 같은 자리, 같은 이유(다시 그리기 전에 부른다). */
function closePostGallery(root: HTMLElement): void {
  root.querySelector<HTMLDialogElement>(".post-gallery[open]")?.close();
}

function accountDialog(accounts: SocialAccount[]): string {
  return `
    <dialog class="leaderboard-connect">
      <div class="leaderboard-connect__body">
        <header class="leaderboard-connect__head">
          <div><h2>SNS 계정 관리</h2></div>
          <button class="leaderboard-connect__close" type="button" data-action="close-accounts" aria-label="닫기">✕</button>
        </header>
        <p class="leaderboard-connect__notice">${escapeHtml(socialAccountsNotice(accounts))}</p>
        ${socialAccountsMarkup(accounts)}
      </div>
    </dialog>`;
}

/**
 * 서버 추이가 하나도 없을 때도 선택 기간의 날짜축을 만든다. 일부 채널의 추이가 있으면
 * 그 날짜를 그대로 써서 모든 채널의 점이 같은 인덱스에서 같은 날을 가리키게 한다.
 */
function zeroTrendDates(data: LeaderboardData): string[] {
  const observedDates = data.trends.find((trend) => trend.points.length > 0)?.points.map((point) => point.date);
  if (observedDates?.length) return observedDates;
  const generatedAt = new Date(data.generatedAt);
  const end = Number.isNaN(generatedAt.valueOf()) ? new Date() : generatedAt;
  end.setUTCHours(0, 0, 0, 0);
  return Array.from({ length: data.periodDays }, (_, index) => {
    const date = new Date(end);
    date.setUTCDate(end.getUTCDate() - (data.periodDays - index - 1));
    return date.toISOString().slice(0, 10);
  });
}

/**
 * 연결된 계정의 추이만 센다. 연결됐지만 아직 성과가 없는 SNS도 선택 기간 내내 0인
 * 추이를 넣는다. 그래야 연결 상태가 사라지지 않고 그래프에서 0이 지속되는 것으로 보인다.
 */
function connectedTrends(data: LeaderboardData): SocialTrend[] {
  const trendByPlatform = new Map(data.trends.map((trend) => [trend.platform, trend]));
  const dates = zeroTrendDates(data);
  return data.accounts.flatMap((account) => {
    if (!account.connected) return [];
    const trend = trendByPlatform.get(account.platform);
    if (trend?.points.length) return [trend];
    return [{
      platform: account.platform,
      points: dates.map((date) => ({ date, views: 0, likes: 0, followers: 0 })),
    }];
  });
}

/**
 * "날짜별 채널 추이" 카드 전체(머리·채널 카드·플롯) — renderSuccess() 의 첫 그림과
 * renderChartSection() 의 다시 그림(지표·보기·채널 선택 변경)이 함께 쓴다.
 * ⚠️ 스크롤 확대·드래그 이동처럼 잦은 변경은 이 함수가 아니라 chartPlotMarkup() +
 *    renderChart() 로 간다 — 그 둘만 바꾸는데 채널 카드까지 통째로 다시 그리면
 *    휠 한 번마다 카드가 깜빡인다(46절과 같은 이유).
 */
function chartSectionMarkup(
  data: LeaderboardData, visibleTrends: SocialTrend[], metric: LeaderboardMetric, cumulative: boolean,
  channel: SocialPlatform | null, overlay: boolean, zoom: ChartZoom,
): string {
  const pointCount = visibleTrends[0]?.points.length ?? 0;
  const zoomed = clampZoom(zoom, pointCount).end - clampZoom(zoom, pointCount).start + 1 < pointCount;
  return `
      <section class="leaderboard-chart" aria-labelledby="leaderboard-chart-title">
        <div class="leaderboard-chart__head">
          <h2 id="leaderboard-chart-title">날짜별 채널 추이</h2>
          <div class="leaderboard-chart__controls">
            <div class="leaderboard-chart__tabs" role="group" aria-label="그래프 지표">${metricTabs(metric)}</div>
            <div class="leaderboard-chart__tabs leaderboard-chart__tabs--view" role="group" aria-label="그래프 보기 방식">${viewTabs(metric, cumulative)}</div>
            ${overlayToggleMarkup(overlay)}
            <button class="leaderboard-chart__zoom-reset" type="button" data-action="reset-zoom"${zoomed ? "" : " hidden"}>전체 기간 보기</button>
          </div>
        </div>
        ${chartTotalMarkup(data, visibleTrends, metric, cumulative, channel, overlay)}
        <div class="leaderboard-chart__plot" data-chart-plot>${chartPlotMarkup(
          visibleTrends,
          channel,
          overlay,
          metric,
          data.source,
          cumulative,
          zoom,
          data.accounts.some((account) => account.connected),
        )}</div>
        ${channelCardsMarkup(data.accounts, visibleTrends, metric, channel, overlay)}
      </section>`;
}

/**
 * 제목 바로 밑의 큰 합계 — 시안 「76,016 · 지난 2주 대비 +101.6% · 4개 채널 합계 · 최근 14일
 * 조회수 합계 · 일 단위」(115절). 채널 카드는 시안대로 **플롯 아래**에 두고, 이 블록이 그 위를 맡는다.
 * ⚠️ 값은 칩·요약 카드와 **같은 함수**(sumTrend / sumPlatform / trendChange)로 낸다 —
 *    한 화면에서 두 자리가 다른 수를 보이면 그것이 결함이다(25절).
 * ⚠️ 라벨은 「이전 기간 대비」다. 시안의 「지난 2주 대비」는 14일 전용이고, trendChange 는
 *    보는 창의 **앞 절반 대 뒤 절반**을 견주므로 「2주」라 적으면 7일·30일에서 거짓이 된다.
 * ⚠️ 겹쳐보기·전체 합계는 연결된 채널의 합, 채널을 골랐으면 그 채널만 — activeChartSeries 와 같은 갈래.
 */
function chartTotalMarkup(
  data: LeaderboardData, visibleTrends: SocialTrend[], metric: LeaderboardMetric, cumulative: boolean,
  channel: SocialPlatform | null, overlay: boolean,
): string {
  if (visibleTrends.length === 0) return "";
  const picked = !overlay && channel ? visibleTrends.find((trend) => trend.platform === channel) : undefined;
  const value = picked ? sumPlatform(picked, metric) : sumTrend(visibleTrends, metric);
  const change = trendChange(picked ? [picked] : visibleTrends, metric);
  const metricLabel = METRICS.find((entry) => entry.id === metric)?.label ?? metric;
  const who = picked ? PLATFORM_LABELS[picked.platform] : `${visibleTrends.length}개 채널 합계`;
  // 구독자는 흐르는 값이 아니라 현재값이다 — sumTrend 도 마지막 점을 쓴다(leaderboard-metrics.ts).
  const how = metric === "followers" ? "현재값" : "합계";
  // 증감은 알약(시안 headDeltaStyle — 초록/붉은 바탕). 조작 힌트는 시안이 비워 둔 오른쪽 자리에 둔다(118절).
  return `
        <div class="leaderboard-chart__total">
          <div class="leaderboard-chart__total-main">
            <div class="leaderboard-chart__total-row">
              <strong class="leaderboard-chart__total-value">${escapeHtml(numberFormatter.format(value))}</strong>
              <span class="leaderboard-chart__total-change" data-direction="${change < 0 ? "down" : change > 0 ? "up" : "flat"}">이전 기간 대비 ${changeText(change)}</span>
            </div>
            <p class="leaderboard-chart__total-note">${escapeHtml(who)} · 최근 ${data.periodDays}일 ${escapeHtml(metricLabel)} ${how} · ${cumulative ? "누적" : "일 단위"}</p>
          </div>
          <p class="leaderboard-chart__hint">스크롤로 확대·축소, 드래그로 이동</p>
        </div>`;
}

/** 캔버스 + 미니 막대 패널 — 같은 확대 범위를 공유하므로 늘 함께 다시 그린다(renderChart()). */
function chartPlotMarkup(
  visibleTrends: SocialTrend[], channel: SocialPlatform | null, overlay: boolean,
  metric: LeaderboardMetric, source: LeaderboardData["source"], cumulative: boolean, zoom: ChartZoom,
  hasConnectedAccount: boolean, scale?: ChartScale,
): string {
  const win = buildChartWindow(visibleTrends, metric, cumulative, channel, overlay, zoom);
  const hasValues = win.series.flatMap((entry) => entry.values).length > 0;
  const absoluteStart = clampZoom(zoom, visibleTrends[0]?.points.length ?? 0).start;
  // 시안 순서 — 라인 모드: 플롯 → 미니 막대 → 날짜 축. 막대 모드: 플롯 → 날짜 축(미니 막대 없음).
  return `
        <div class="leaderboard-chart__canvas">${chart(visibleTrends, channel, overlay, metric, source, cumulative, zoom, hasConnectedAccount, scale)}</div>
        ${hasValues ? miniBarsMarkup(win) : ""}
        ${hasValues ? axisMarkup(win, absoluteStart) : ""}`;
}

function renderSuccess(
  root: HTMLElement, data: LeaderboardData, metric: LeaderboardMetric, cumulative: boolean,
  channel: SocialPlatform | null, overlay: boolean, view: PostsView, zoom: ChartZoom,
): void {
  // ⚠️ 아래 innerHTML 이 열린 상세 다이얼로그를 함께 지운다. render 가 셀으로 갈려 있어
  //    세 자리에 각각 둔다 — load() 에만 넣으면 지표 변경 경로가 빠진다.
  closePostDialog(root);
  // ⚠️ 모아보기 모달도 같은 이유로 같은 자리에서 닫는다 — 열려 있는 동안 배경은
  //    inert 라 탭·새로고침을 눌러 여기 올 수는 없지만, post-published 같은 전역
  //    이벤트로 load() 가 도는 것은 막지 못한다.
  closePostGallery(root);
  const connected = new Set(data.accounts.filter((account) => account.connected).map((account) => account.platform));
  const visibleTrends = connectedTrends(data);
  const liveDataNotice = connected.size > 0
    ? "<strong>SNS 계정이 연결되어 있습니다.</strong> 새로고침하면 각 플랫폼에서 최신 성과를 다시 가져옵니다."
    : "<strong>연결된 SNS 계정이 없습니다.</strong> 마이페이지의 「SNS 연결」에서 계정을 이으면 성과가 표시됩니다.";
  root.innerHTML = `
    <main class="leaderboard" aria-labelledby="leaderboard-title">
      <header class="leaderboard-head">
        <div>
          <h1 id="leaderboard-title">채널 성과를 한눈에</h1>
          <p class="leaderboard-head__lead">SNS 전체 반응과 배포한 글의 성과를 날짜별로 비교합니다.</p>
        </div>
        <div class="leaderboard-head__actions">
          <label class="leaderboard-period">기간
            <select data-period aria-label="조회 기간">${PERIOD_OPTIONS.map((days) => `<option value="${days}"${days === data.periodDays ? " selected" : ""}>최근 ${days}일</option>`).join("")}</select>
          </label>
          <button class="leaderboard-refresh" type="button" data-action="refresh">새로고침</button>
        </div>
      </header>

      <aside class="leaderboard-demo" role="status" data-source="${data.source}">
        <span class="leaderboard-demo__mark" aria-hidden="true">${data.source === "live" ? "L" : "D"}</span>
        <span>${data.source === "live"
          ? liveDataNotice
          : "<strong>예시 데이터로 보는 화면입니다.</strong> 실제 계정 연동 전에도 그래프와 게시물 성과 흐름을 확인할 수 있습니다."}</span>
      </aside>

      <section class="leaderboard-summary" aria-label="성과 요약">${summaryCards(data, visibleTrends)}
      </section>

      ${chartSectionMarkup(data, visibleTrends, metric, cumulative, channel, overlay, zoom)}

      ${postsSection(data.posts, view)}
    </main>`;
}

function renderLoading(root: HTMLElement): void {
  // ⚠️ 아래 innerHTML 이 열린 상세 다이얼로그를 함께 지운다. render 가 셀으로 갈려 있어
  //    세 자리에 각각 둔다 — load() 에만 넣으면 지표 변경 경로가 빠진다.
  closePostDialog(root);
  closePostGallery(root);
  root.innerHTML = `
    <main class="leaderboard leaderboard--loading" aria-busy="true" aria-labelledby="leaderboard-loading-title">
      <h1 id="leaderboard-loading-title">성과 데이터를 모으고 있습니다</h1>
      <div class="leaderboard-skeleton" role="status" aria-live="polite">
        <span></span><span></span><span></span><span class="leaderboard-skeleton__chart"></span>
      </div>
    </main>`;
}

function renderError(root: HTMLElement, error: unknown): void {
  // ⚠️ 아래 innerHTML 이 열린 상세 다이얼로그를 함께 지운다. render 가 셀으로 갈려 있어
  //    세 자리에 각각 둔다 — load() 에만 넣으면 지표 변경 경로가 빠진다.
  closePostDialog(root);
  closePostGallery(root);
  const message = error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
  root.innerHTML = `
    <main class="leaderboard">
      <section class="leaderboard-error" role="alert">
        <h1>성과 데이터를 불러오지 못했습니다</h1>
        <p>${escapeHtml(message)}</p>
        <button type="button" data-action="refresh">다시 시도</button>
      </section>
    </main>`;
}

export function mountLeaderboard(root: HTMLElement): void {
  let periodDays = 14;
  let metric: LeaderboardMetric = "views";
  let cumulative = false;
  /**
   * "날짜별 채널 추이"의 채널 선택 — README "채널 선택 카드" 절. 겹쳐보기가 켜져
   * 있으면 이 선택은 무시된다(chartActiveSeries). 하나를 고른 채 다시 누르면
   * null 로 돌아가 기본값인 "전체 합계"가 된다.
   */
  let chartChannel: SocialPlatform | null = null;
  let chartOverlay = false;
  /**
   * 차트 확대(스크롤)·이동(드래그) 범위. deck 화면의 carouselIndex 와 같은 이유로
   * render()(여기서는 renderSuccess) 의 대상이 아니다 — 휠 한 번마다 본문을 통째로
   * 다시 그리면 지표 탭·표까지 다시 만들어져 깜빡이고, 스크롤도 자연스럽지 않다.
   * renderChart() 가 `.leaderboard-chart__canvas` 만 갈아 끼운다.
   */
  let zoom: ChartZoom = { start: 0, end: 0 };
  /**
   * 배포한 글 목록의 보기 상태 — 쪽·쪽당 건수·정렬.
   * ⚠️ 목록은 한 번에 다 받아 두므로 이 셋은 **화면에서만** 쓴다. 바꿔도 서버에 다시 안 묻는다.
   */
  let postsView: PostsView = { page: 1, size: POST_PAGE_SIZES[0]!, sort: "date" };
  let data: LeaderboardData | undefined;
  let controller: AbortController | undefined;
  let detailController: AbortController | undefined;
  let accountDialogElement: HTMLDialogElement | undefined;
  let accountDialogPending = false;

  /**
   * 배포한 홍보물 모아보기 모달 — 열릴 때마다 처음(전체·최신순·검색어 없음)부터 본다.
   *
   * ⚠️ 상세 다이얼로그(post-dialog.ts)와 같은 방식을 쓴다 — **요소를 변수에 붙들지
   *    않는다.** 그 대신 늘 `root.querySelector(".post-gallery")` 로 그때그때 찾는다.
   *    붙들면 renderLoading/renderSuccess/renderError 의 `root.innerHTML =` 이 모달을
   *    지운 뒤에도 변수는 죽은 노드를 가리켜, 다음 입력에서 죽은 노드를 손보려다 조용히
   *    아무 일도 안 하는 채로 상태만 어긋난다(ChildNode.replaceWith 는 부모 없는 노드에서
   *    아무 일도 하지 않는다).
   */
  let galleryFilter: PostGalleryFilter = "all";
  let gallerySort: PostSort = "date";
  let galleryQuery = "";

  const closeAccountDialog = (): void => {
    accountDialogPending = false;
    const dialog = accountDialogElement;
    accountDialogElement = undefined;
    if (!dialog) return;
    if (dialog.open) dialog.close();
    dialog.remove();
  };

  /**
   * 필터·정렬·검색만 바꿔 다시 그린다 — openPostGallery() 를 다시 부르면 안 된다.
   * 그쪽은 기존 것을 지우고 새로 여는 함수라, 검색칸에 한 글자 칠 때마다 모달이
   * 깜빡이며 다시 열린다. renderPosts() 와 같은 이유의 같은 수법(구역만 갈아 끼우기)이다.
   *
   * ⚠️ 검색칸은 입력할 때마다 이 함수가 돈다(즉시 필터링). 다시 그리며 <input> 이
   *    새 요소가 되면 커서 위치와 포커스를 잃는다 — deck 서랍 검색칸과 같은 문제라
   *    같은 해법(포커스·caret 을 기억했다가 되돌린다)을 쓴다.
   */
  const renderPostGallery = (): void => {
    const current = root.querySelector<HTMLDialogElement>(".post-gallery");
    if (!current || !data) return;
    const live = document.activeElement;
    const hadFocus = live instanceof HTMLInputElement && live.matches("[data-gallery-query]");
    const caret = hadFocus ? live.selectionStart : null;

    const holder = document.createElement("div");
    holder.innerHTML = postGalleryMarkup(data.posts, galleryFilter, gallerySort, galleryQuery);
    const next = holder.firstElementChild;
    if (!(next instanceof HTMLDialogElement)) return;
    // ⚠️ 열린 상태(open 속성)는 통째로 갈아 끼우면 사라진다 — <dialog> 를 새로 만들면
    //    항상 닫힌 채로 시작하기 때문이다. showModal() 을 다시 불러 되살린다.
    current.replaceWith(next);
    next.showModal();

    if (hadFocus) {
      const input = next.querySelector<HTMLInputElement>("[data-gallery-query]");
      input?.focus();
      if (caret !== null) input?.setSelectionRange(caret, caret);
    }
  };

  const openPostGallery = (): void => {
    if (!data) return;
    root.querySelector(".post-gallery")?.remove();
    galleryFilter = "all";
    gallerySort = "date";
    galleryQuery = "";
    const holder = document.createElement("div");
    holder.innerHTML = postGalleryMarkup(data.posts, galleryFilter, gallerySort, galleryQuery);
    const dialog = holder.querySelector<HTMLDialogElement>(".post-gallery");
    if (!dialog) return;
    root.append(dialog);
    dialog.showModal();
  };

  const load = async (): Promise<LeaderboardData | undefined> => {
    controller?.abort();
    const currentController = new AbortController();
    controller = currentController;
    data = undefined;
    renderLoading(root);
    try {
      const fetched = await fetchLeaderboard(periodDays, currentController.signal);
      if (controller !== currentController || currentController.signal.aborted) return undefined;
      data = fetched;
      // 새로 받은 기간이라 처음부터 다시 본다 — deck 캐러셀이 load() 마다
      // carouselIndex 를 0 으로 되돌리는 것과 같은 이유다.
      zoom = fullZoom(fetched.trends[0]?.points.length ?? 0);
      renderSuccess(root, data, metric, cumulative, chartChannel, chartOverlay, postsView, zoom);
      window.dispatchEvent(new CustomEvent("promhub:social-accounts-loaded", {
        detail: { accounts: fetched.accounts, source: "leaderboard" },
      }));
      return fetched;
    } catch (error) {
      if (controller !== currentController || currentController.signal.aborted
        || (error instanceof DOMException && error.name === "AbortError")) return undefined;
      renderError(root, error);
      window.dispatchEvent(new CustomEvent("promhub:social-accounts-failed", {
        detail: {
          message: error instanceof Error && error.message
            ? error.message
            : "SNS 연결 상태를 불러오지 못했습니다.",
          source: "leaderboard",
        },
      }));
      return undefined;
    } finally {
      if (controller === currentController) controller = undefined;
    }
  };

  const showAccountDialog = (accounts: SocialAccount[]): void => {
    closeAccountDialog();
    accountDialogPending = false;
    const holder = document.createElement("div");
    holder.innerHTML = accountDialog(accounts);
    const dialog = holder.querySelector<HTMLDialogElement>(".leaderboard-connect");
    if (!dialog) return;
    accountDialogElement = dialog;
    document.body.append(dialog);

    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        dialog.close();
        return;
      }
      const target = event.target instanceof HTMLElement ? event.target : undefined;
      if (!target) return;
      if (target.closest('[data-action="close-accounts"]')) {
        dialog.close();
        return;
      }

    });
    /**
     * 연결·해제는 **마이페이지와 한 벌을 나눠 쓴다**(social-accounts-panel.ts).
     * ⚠️ 해제한 뒤에는 이 창을 닫고 새 목록을 기다린다 — 끊긴 계정이 그대로 보이면 안 된다.
     */
    bindSocialAccountActions(dialog, () => {
      closeAccountDialog();
      accountDialogPending = true;
      data = undefined;
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (accountDialogElement === dialog) accountDialogElement = undefined;
    });
    dialog.showModal();
  };

  const openAccountDialog = (accounts?: SocialAccount[]): void => {
    if (accounts) {
      showAccountDialog(accounts);
      return;
    }
    if (data) {
      showAccountDialog(data.accounts);
      return;
    }
    // 레일 또는 성과 화면이 이미 가져오는 계정 응답을 기다린다. 여기서 다시 fetch하면
    // 같은 /api/leaderboard 요청이 중복되고 먼저 시작한 요청이 취소된다.
    accountDialogPending = true;
  };

  /**
   * 배포한 글 구역만 다시 그린다.
   *
   * ⚠️⚠️ renderSuccess() 를 부르면 안 된다. 그쪽은 `root.innerHTML` 을 통째로 갈아 끼워
   *    **열려 있던 글 상세 창이 닫히고 화면이 맨 위로 튄다.** 쪽을 넘길 때마다 그러면 못 쓴다.
   *    바뀌는 것은 이 구역뿐이라 이 구역만 바꾼다 — deck 서랍이 같은 이유로 같은 수법을 쓴다.
   * ⚠️ 목록이 없으면(빈 상태) 바꿀 구역도 없다.
   */
  const renderPosts = (): void => {
    const section = root.querySelector<HTMLElement>(".leaderboard-posts");
    if (!section || !data) return;
    const holder = document.createElement("div");
    holder.innerHTML = postsSection(data.posts, postsView);
    const next = holder.firstElementChild;
    if (next) section.replaceWith(next);
  };

  /** 지금 보기 기준으로 몇 쪽까지 있는지. 쪽 단추·입력칸이 모두 이 값을 본다. */
  const postsTotalPages = (): number => Math.max(1, Math.ceil((data?.posts.length ?? 0) / postsView.size));

  const goToPostsPage = (wanted: number): void => {
    const page = Math.min(Math.max(1, wanted), postsTotalPages());
    if (page === postsView.page) return;
    postsView = { ...postsView, page };
    renderPosts();
  };

  /**
   * 캔버스 + 미니 막대 패널만 다시 그리고, 확대 해제 단추의 표시 여부도 맞춘다.
   * ⚠️ renderSuccess() 를 부르면 안 된다 — 휠 한 번마다 본문 전체(요약 카드·표까지)가
   *    다시 그려져 깜빡인다. renderPosts() 와 같은 이유의 같은 수법이다. 채널 카드는
   *    확대·이동으로는 안 바뀌므로(선택 자체는 그대로) 여기서 건드리지 않는다.
   */
  const renderChart = (scale?: ChartScale): void => {
    const plot = root.querySelector<HTMLElement>("[data-chart-plot]");
    if (!plot || !data) return;
    const visibleTrends = connectedTrends(data);
    plot.innerHTML = chartPlotMarkup(
      visibleTrends,
      chartChannel,
      chartOverlay,
      metric,
      data.source,
      cumulative,
      zoom,
      data.accounts.some((account) => account.connected),
      scale,
    );
    const pointCount = visibleTrends[0]?.points.length ?? 0;
    const { start, end } = clampZoom(zoom, pointCount);
    const resetButton = root.querySelector<HTMLElement>('[data-action="reset-zoom"]');
    if (resetButton) resetButton.hidden = end - start + 1 >= pointCount;
  };

  /**
   * 채널 카드 + 플롯을 함께 다시 그린다 — 지표·보기(일별/누적)·채널 선택·겹쳐보기가
   * 바뀔 때 쓴다. 확대 범위(zoom)는 그대로 둔다: "무엇을 보는가"를 바꾸는 것이지
   * "어느 기간을 보는가"가 아니다(위 renderChart 주석과 같은 원칙).
   */
  const renderChartSection = (): void => {
    if (!data) return;
    const visibleTrends = connectedTrends(data);
    const section = root.querySelector<HTMLElement>(".leaderboard-chart");
    if (section) section.outerHTML = chartSectionMarkup(data, visibleTrends, metric, cumulative, chartChannel, chartOverlay, zoom);
  };

  /**
   * 드래그 한 번의 상태(117절). 누른 순간의 창(startZoom)·y 눈금(scale)·svg 한 날의 폭(dayWidth)을
   * 잡아 두고, 움직일 때마다 「누른 곳에서 며칠 옮겼나」(shift)를 **분수까지** 센다.
   * - 정수 부분만큼은 창을 옮겨 다시 그리고, 나머지 분수는 __pan 그룹의 transform 으로 흘린다.
   *   → 한 날 폭을 지날 때만 다시 그리고, 그 사이는 픽셀 단위로 따라온다.
   * - y 눈금은 누른 순간 것으로 **고정**한다 — 옮길 때마다 최댓값이 바뀌면 선이 세로로도 뛴다.
   * - 놓으면 가장 가까운 날로 짧게 정착(settle)한 뒤 그 창의 눈금으로 한 번 다시 그린다.
   * ⚠️ 예전엔 pointermove 마다 Math.round 로 하루 단위 스냅 + 플롯 통째 다시 그리기였다 — 3px 만
   *    움직여도 4번, 60px 에 14번 다시 그렸다(실측). 그것이 「드래그하면 갑자기 변한다」였다.
   */
  let chartDrag: {
    pointerId: number; startX: number; startZoom: ChartZoom; svgWidth: number;
    scale: ChartScale; dayWidth: number; total: number; span: number; shift: number;
  } | undefined;
  let chartSettleTimer: number | undefined;

  const chartPanGroups = (): SVGGElement[] =>
    Array.from(root.querySelectorAll<SVGGElement>("[data-chart-plot] .leaderboard-chart__pan"));

  const setChartPan = (offsetSvg: number, settling: boolean): void => {
    for (const group of chartPanGroups()) {
      group.classList.toggle("is-settling", settling);
      group.style.transform = offsetSvg === 0 ? "" : `translate(${offsetSvg.toFixed(2)}px, 0)`;
    }
  };

  /** 정착 전환이 아직 도는 중이면 바로 끝내고 제자리에 그린다 — 그 위에 새 드래그·휠이 겹치지 않게. */
  const finishChartSettle = (): void => {
    if (chartSettleTimer === undefined) return;
    window.clearTimeout(chartSettleTimer);
    chartSettleTimer = undefined;
    renderChart();
  };

  /**
   * 스크롤로 확대·축소(커서 지점 기준), 드래그로 이동 — 시안 「날짜별 채널 추이」.
   * ⚠️ passive: false + preventDefault — 아니면 차트 위에서 휠을 굴릴 때 페이지
   *    전체가 스크롤된다. 차트에 커서를 올린 동안만 걸리므로 본문 스크롤은 그대로다.
   */
  root.addEventListener("wheel", (event) => {
    const canvas = (event.target instanceof Element ? event.target : undefined)?.closest<HTMLElement>(".leaderboard-chart__canvas");
    if (!canvas || !data || chartDrag) return;
    const total = connectedTrends(data)[0]?.points.length ?? 0;
    if (total <= MIN_ZOOM_SPAN) return;
    event.preventDefault();
    finishChartSettle();
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return;
    // 커서 x 위치(0~1)를 확대 기준점으로 삼는다 — 지도 확대와 같은 감각이다.
    const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const span = zoom.end - zoom.start + 1;
    const factor = event.deltaY > 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR;
    const nextSpan = Math.min(total, Math.max(MIN_ZOOM_SPAN, Math.round(span * factor)));
    if (nextSpan === span) return;
    const anchorIndex = zoom.start + fraction * (span - 1);
    const nextStart = Math.min(Math.max(0, Math.round(anchorIndex - fraction * (nextSpan - 1))), total - nextSpan);
    zoom = { start: nextStart, end: nextStart + nextSpan - 1 };
    renderChart();
  }, { passive: false });

  root.addEventListener("pointerdown", (event) => {
    const canvas = (event.target instanceof Element ? event.target : undefined)?.closest<HTMLElement>(".leaderboard-chart__canvas");
    if (!canvas || !data || chartDrag) return;
    if (event.button !== 0) return; // 오른쪽·가운데 단추는 끌기가 아니다
    const visibleTrends = connectedTrends(data);
    const total = visibleTrends[0]?.points.length ?? 0;
    const span = zoom.end - zoom.start + 1;
    if (span >= total) return; // 전체를 보고 있으면 옮길 곳이 없다
    finishChartSettle();
    // ⚠️ 캔버스가 아니라 svg 의 폭을 잰다 — 좁은 화면에선 svg 가 720px 로 캔버스보다 넓고(가로 스크롤),
    //    그때 캔버스 폭으로 나누면 손보다 그래프가 빨리 간다.
    const svg = canvas.querySelector<SVGSVGElement>(".leaderboard-chart__svg");
    const rect = svg?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const win = buildChartWindow(visibleTrends, metric, cumulative, chartChannel, chartOverlay, zoom);
    const values = win.series.flatMap((entry) => entry.values);
    if (values.length === 0) return;
    chartDrag = {
      pointerId: event.pointerId, startX: event.clientX, startZoom: zoom, svgWidth: rect.width,
      scale: chartScale(values, metric), dayWidth: chartBandWidth(span), total, span, shift: 0,
    };
    updateChartHover(undefined);
    canvas.setPointerCapture(event.pointerId);
  });

  root.addEventListener("pointermove", (event) => {
    if (!chartDrag || event.pointerId !== chartDrag.pointerId || !data) return;
    const { startZoom, svgWidth, dayWidth, total, span, scale } = chartDrag;
    const deltaX = event.clientX - chartDrag.startX;
    // 오른쪽으로 끌면(deltaX > 0) 더 이른 날짜가 보여야 한다 — 지도를 끄는 것과 같은 방향.
    const wanted = -((deltaX / svgWidth) * CHART_WIDTH) / dayWidth;
    // 양 끝에서는 더 못 간다 — 첫날보다 앞, 마지막 날보다 뒤로는 분수만큼도 안 흘린다.
    const shift = Math.min(Math.max(wanted, -startZoom.start), Math.max(0, total - span) - startZoom.start);
    chartDrag.shift = shift;
    const whole = Math.trunc(shift);
    const fraction = shift - whole;
    const nextStart = startZoom.start + whole;
    if (nextStart !== zoom.start) {
      zoom = { start: nextStart, end: nextStart + span - 1 };
      renderChart(scale);
    }
    setChartPan(-fraction * dayWidth, false);
  });

  const endChartDrag = (event: PointerEvent): void => {
    if (!chartDrag || event.pointerId !== chartDrag.pointerId) return;
    const { startZoom, dayWidth, shift, span } = chartDrag;
    chartDrag = undefined;
    if (shift === 0) return; // 눌렀다 뗀 것 — 그린 것도 없고 옮긴 것도 없다
    // 가장 가까운 날로 정착한다. 지금 그려진 창(zoom.start)에서 얼마나 더 가야 하는지를 transform 으로 보내고,
    // 전환이 끝나면 그 창의 눈금으로 한 번 다시 그린다(transform 0). 전환 시간은 --duration-sm(150ms)과 같다.
    const snapStart = Math.round(startZoom.start + shift);
    const settled = { start: snapStart, end: snapStart + span - 1 };
    const settle = (): void => {
      chartSettleTimer = undefined;
      zoom = settled;
      renderChart();
    };
    const remaining = -(snapStart - zoom.start) * dayWidth;
    const current = -((startZoom.start + shift) - zoom.start) * dayWidth;
    if (Math.abs(remaining - current) < 0.5) { settle(); return; }
    setChartPan(remaining, true);
    chartSettleTimer = window.setTimeout(settle, 170);
  };
  root.addEventListener("pointerup", endChartDrag);
  root.addEventListener("pointercancel", endChartDrag);

  /** 더블클릭으로도 전체 기간으로 돌아간다 — 리셋 단추를 못 봤어도 빠져나갈 길이 있다. */
  root.addEventListener("dblclick", (event) => {
    const canvas = (event.target instanceof Element ? event.target : undefined)?.closest<HTMLElement>(".leaderboard-chart__canvas");
    if (!canvas || !data) return;
    finishChartSettle();
    const full = fullZoom(connectedTrends(data)[0]?.points.length ?? 0);
    if (zoom.start === full.start && zoom.end === full.end) return;
    zoom = full;
    renderChart();
  });

  /**
   * 세로 가이드선 + 툴팁 — README "호버 툴팁" 절. ⚠️ chart() 를 다시 부르지 않는다
   * (re-render 없이) — 마우스가 움직일 때마다 svg 를 통째로 새로 그리면(특히
   * 막대 200여 개) 버벅인다. 이미 그려진 guide·tooltip 요소만 찾아 값을 고쳐 쓴다
   * (renderChart()·renderPostGallery() 와 같은 "구역만 갈아 끼우기" 수법의 사촌 —
   * 여기서는 갈아 끼우지도 않고 속성만 고친다는 점이 다르다).
   */
  const updateChartHover = (index: number | undefined): void => {
    const plot = root.querySelector<HTMLElement>("[data-chart-plot]");
    const guide = plot?.querySelector<SVGLineElement>(".leaderboard-chart__guide");
    const tooltip = plot?.querySelector<HTMLElement>(".leaderboard-chart__tooltip");
    if (!plot || !guide || !tooltip || !data) return;
    if (index === undefined) {
      guide.setAttribute("hidden", "");
      tooltip.hidden = true;
      return;
    }
    const visibleTrends = connectedTrends(data);
    const win = buildChartWindow(visibleTrends, metric, cumulative, chartChannel, chartOverlay, zoom);
    const point = win.windowPoints[index];
    if (!point) return;
    const svgX = chartXForIndex(win)(index);
    guide.setAttribute("x1", svgX.toFixed(1));
    guide.setAttribute("x2", svgX.toFixed(1));
    guide.removeAttribute("hidden");
    // 오른쪽 끝에 가까우면 %를 94 로 눌러 둔다 — translateX(-50%) 와 합쳐지면
    // 툴팁 오른쪽 끝이 카드 밖으로 안 나간다("뒤집는다"의 실제 효과, 시안 그대로).
    const fraction = Math.min(0.94, Math.max(0.06, svgX / CHART_WIDTH));
    tooltip.style.left = `${(fraction * 100).toFixed(2)}%`;
    const rows = win.series.map((entry) => {
      const value = entry.values[index] ?? 0;
      // ⚠️ X 는 브랜드색이 거의 검정이라(--sns-x) 어두운 툴팁 배경 위에서 점이 안
      //    보인다 — 시안도 이 채널만 흰 점으로 바꾼다(README 그대로).
      const dotColor = entry.key === "x" ? "#fff" : chartSeriesColor(entry.key);
      return `
            <div class="leaderboard-chart__tooltip-row">
              <span class="leaderboard-chart__tooltip-dot" style="background:${dotColor}"></span>
              <span class="leaderboard-chart__tooltip-name">${escapeHtml(entry.label)}</span>
              <strong class="leaderboard-chart__tooltip-value">${escapeHtml(numberFormatter.format(Math.round(value)))}</strong>
            </div>`;
    }).join("");
    tooltip.innerHTML = `<div class="leaderboard-chart__tooltip-date">${escapeHtml(formatDate(point.date, fullDateFormatter))}</div>${rows}`;
    tooltip.hidden = false;
  };

  root.addEventListener("mousemove", (event) => {
    // ⚠️ 드래그 중엔 호버를 안 잡는다 — 끌고 있는 손 밑에서 툴팁이 따라오면 산만하고, 가이드선은
    //    보이는 창 기준 x 라 분수만큼 옮겨진 선과 어긋나 보인다(117절).
    if (!data || chartDrag) return;
    const target = event.target instanceof Element ? event.target : undefined;
    const hit = target?.closest<HTMLElement>(".leaderboard-chart__canvas, .leaderboard-chart__minipanel");
    if (!hit) return;
    const visibleTrends = connectedTrends(data);
    const win = buildChartWindow(visibleTrends, metric, cumulative, chartChannel, chartOverlay, zoom);
    // svg 의 폭으로 잰다(좁은 화면에선 캔버스보다 넓다) — 위 pointerdown 과 같은 까닭.
    const rect = (hit.querySelector("svg") ?? hit).getBoundingClientRect();
    updateChartHover(chartIndexForClientX(event.clientX, rect, win));
  });
  // ⚠️ mouseleave 는 버블링하지 않는다 — capture(true)로 걸어야 하위 요소(캔버스·
  //    미니 패널)를 떠날 때도 root 에서 잡힌다(pointer-capture 함정과는 다른,
  //    이벤트 자체의 성질 문제).
  root.addEventListener("mouseleave", (event) => {
    const target = event.target instanceof Element ? event.target : undefined;
    if (target?.closest(".leaderboard-chart__canvas, .leaderboard-chart__minipanel")) updateChartHover(undefined);
  }, true);

  root.addEventListener("change", (event) => {
    const target = event.target instanceof HTMLSelectElement ? event.target : undefined;
    if (!target) return;

    if (target.matches("[data-posts-sort]")) {
      const sort = target.value;
      if (sort !== "date" && sort !== "likes" && sort !== "views") return;
      // ⚠️ 줄 세우는 기준이 바뀌면 첫 쪽으로 돌아간다. 3쪽에 머물면 방금 고른 1위가 안 보인다.
      postsView = { ...postsView, sort, page: 1 };
      renderPosts();
      return;
    }

    if (target.matches("[data-posts-size]")) {
      const size = Number(target.value);
      if (!POST_PAGE_SIZES.includes(size)) return;
      postsView = { ...postsView, size, page: 1 };
      renderPosts();
      return;
    }

    if (target.matches("[data-gallery-filter]")) {
      const value = target.value;
      const known = GALLERY_FILTERS.some((option) => option.id === value);
      if (!known) return;
      galleryFilter = value as PostGalleryFilter;
      renderPostGallery();
      return;
    }

    if (target.matches("[data-gallery-sort]")) {
      const value = target.value;
      if (value !== "date" && value !== "likes" && value !== "views") return;
      gallerySort = value;
      renderPostGallery();
      return;
    }

    if (!target.matches("[data-period]")) return;
    const nextPeriod = Number(target.value);
    if (!PERIOD_OPTIONS.includes(nextPeriod as typeof PERIOD_OPTIONS[number])) return;
    periodDays = nextPeriod;
    void load();
  });

  /**
   * 모아보기 검색칸 — 시안대로 즉시 필터링한다(엔터 없이 입력할 때마다).
   * ⚠️ 한글 입력 중(조합 중)에는 다시 그리지 않는다 — renderPostGallery() 는
   *    입력칸을 통째로 새 요소로 갈아 끼우는데, 자모가 아직 한 글자로 합쳐지는
   *    중(예: "ㅇ"+"ㅏ"+"ㄴ" → "안")에 DOM 이 바뀌면 브라우저의 IME 조합이
   *    끊겨 자모가 완성된 글자로 안 합쳐지고 낱개로 찍힌다("ㅇㅏㄴㄷㅗㅇ" 버그).
   *    한 글자 조합이 끝날 때(isComposing:false 로 바뀌는 input, 그리고 혹시
   *    몰라 compositionend 도 같이)만 걸러서 다시 그린다.
   */
  root.addEventListener("input", (event) => {
    const target = event.target instanceof HTMLInputElement ? event.target : undefined;
    if (!target?.matches("[data-gallery-query]")) return;
    if ((event as InputEvent).isComposing) return;
    galleryQuery = target.value;
    renderPostGallery();
  });
  root.addEventListener("compositionend", (event) => {
    const target = event.target instanceof HTMLInputElement ? event.target : undefined;
    if (!target?.matches("[data-gallery-query]")) return;
    galleryQuery = target.value;
    renderPostGallery();
  });

  /**
   * 쪽 번호 입력칸. ⚠️ `root` 가 아니라 **구역 안에서** 받는다고 착각하기 쉬운데,
   * 구역은 renderPosts() 가 통째로 갈아 끼우므로 거기 단 리스너는 한 번 쓰고 사라진다.
   * root 에 위임해 두면 몇 번을 다시 그려도 계속 산다.
   */
  root.addEventListener("keydown", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.matches("[data-page-input]")) return;
    if (event.key !== "Enter") return;
    event.preventDefault();
    const wanted = clampPageInput(target.value, postsTotalPages());
    // 갈 곳이 같으면 칸만 지금 쪽으로 되돌린다 — 「999」가 남으면 그 쪽에 있는 줄로 읽힌다.
    if (wanted === postsView.page) target.value = String(postsView.page);
    else goToPostsPage(wanted);
  });

  /**
   * 모아보기 모달의 ESC. <dialog> 의 기본 ESC 닫기가 없는 웹뷰를 위한 보완이다
   * (post-dialog.ts 의 bindPostDialog 와 같은 이유).
   * ⚠️ 상세가 모아보기 위에 열려 있으면 여기서는 아무 일도 하지 않는다 — 그 경우는
   *    bindPostDialog 의 ESC 처리 몫이다(상세 → 모아보기 순서로 한 단계씩 닫는다, 시안).
   */
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (root.querySelector(".leaderboard-post-dialog[open]")) return;
    closePostGallery(root);
  });

  // 배포 글 상세 다이얼로그의 닫는 길 셋(ESC · 배경 · ✕)은 post-dialog.ts 가 들고 있다.
  // 작업 홈도 같은 다이얼로그를 열기 때문에 여는 함수 옆에 배선을 두었다.
  bindPostDialog(root);

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    // <html data-screen="dashboard">까지 올라가 일반 버튼 클릭을 화면 이동으로 오인하지 않도록
    // 실제 이동 버튼으로 탐색 범위를 제한한다.
    const navigation = target.closest<HTMLElement>("button[data-screen]");
    if (navigation?.dataset.screen) {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: navigation.dataset.screen } }));
      return;
    }

    // 쪽 단추. ⚠️ data-screen 분기보다 **뒤**에 둔다 — 그쪽이 button 을 먼저 훑는다.
    const pageButton = target.closest<HTMLElement>("button[data-page]");
    if (pageButton?.dataset.page) {
      goToPostsPage(Number(pageButton.dataset.page));
      return;
    }
    const jump = target.closest<HTMLElement>("button[data-page-jump]")?.dataset.pageJump;
    if (jump) {
      // « » 는 한 칸이 아니라 **묶음째** 건너뛴다. 1~10 을 보고 있으면 » 가 11쪽으로 간다.
      const start = pageWindowStart(postsView.page);
      goToPostsPage(jump === "forward" ? start + PAGE_WINDOW : start - PAGE_WINDOW);
      return;
    }

    const metricButton = target.closest<HTMLButtonElement>("[data-metric]");
    const selectedMetric = metricButton?.dataset.metric;
    if (selectedMetric === "views" || selectedMetric === "likes" || selectedMetric === "followers") {
      metric = selectedMetric;
      // ⚠️ 확대 범위는 유지한다 — 지표를 바꾸는 것은 "무엇을 보는가"이지 "어느 기간을
      //    보는가"가 아니다. 조회수를 6일로 좁혀 보던 중 좋아요로 바꿔도 그 6일 그대로다.
      // ⚠️ renderSuccess() 가 아니라 renderChartSection() 이다 — 지표는 차트 카드
      //    안의 일이지 요약 카드·표까지 다시 그릴 이유가 아니다.
      if (data) renderChartSection();
      return;
    }

    const viewButton = target.closest<HTMLButtonElement>("[data-view]:not(:disabled)");
    const selectedView = viewButton?.dataset.view;
    if (selectedView === "daily" || selectedView === "cumulative") {
      cumulative = selectedView === "cumulative";
      if (data) renderChartSection();
      return;
    }

    const chipButton = target.closest<HTMLButtonElement>("button.leaderboard-chart__chip:not(:disabled)");
    if (chipButton?.dataset.action === "pick-total") {
      chartChannel = null;
      chartOverlay = false;
      if (data) renderChartSection();
      return;
    }
    if (chipButton?.dataset.action === "pick-channel") {
      const platform = chipButton.dataset.platform as SocialPlatform;
      // ⚠️ 이미 고른 채널을 다시 누르면 해제(null) — README miniCards.pick() 과 같다.
      chartChannel = chartChannel === platform ? null : platform;
      chartOverlay = false;
      if (data) renderChartSection();
      return;
    }

    const overlayButton = target.closest<HTMLButtonElement>('button[data-action="toggle-overlay"]');
    if (overlayButton) {
      chartOverlay = !chartOverlay;
      if (data) renderChartSection();
      return;
    }

    const zoomResetButton = target.closest<HTMLButtonElement>('button[data-action="reset-zoom"]');
    if (zoomResetButton) {
      zoom = fullZoom(data?.trends[0]?.points.length ?? 0);
      renderChart();
      return;
    }

    const postButton = target.closest<HTMLButtonElement>("button[data-post-id]");
    const post = data?.posts.find((item) => item.id === postButton?.dataset.postId);
    if (post && postButton) {
      detailController?.abort();
      detailController = new AbortController();
      postButton.disabled = true;
      void fetchLeaderboardPost(post.id, detailController.signal)
        .then((detail) => {
          if (data) {
            data = { ...data, posts: data.posts.map((item) => item.id === detail.id ? detail : item) };
          }
          openPostDialog(root, detail);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          openPostDialog(root, {
            ...post,
            content: post.content?.trim() || "본문을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
          });
        })
        .finally(() => {
          if (postButton.isConnected) postButton.disabled = false;
        });
      return;
    }

    // 모아보기 모달의 바깥(스크림) 클릭 — post-dialog.ts 와 같은 이유로 matches 다.
    // closest 면 타일이나 검색칸을 눌러도 닫힌다(11절 함정 (7)).
    if (target.matches(".post-gallery")) {
      target.closest<HTMLDialogElement>("dialog")?.close();
      return;
    }

    const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
    if (action === "refresh") void load();
    else if (action === "open-post-gallery") openPostGallery();
    else if (action === "close-gallery") closePostGallery(root);
  });

  window.addEventListener("promhub:post-published", () => void load());
  window.addEventListener("promhub:manage-social-accounts", (event) => {
    if (event.defaultPrevented) return;
    const candidate = (event as CustomEvent<{ accounts?: unknown }>).detail?.accounts;
    const accounts = socialAccounts(candidate);
    openAccountDialog(accounts);
    /**
     * 계정 목록을 못 받은 채로 열렸으면 이 화면이 받아 온다.
     * 이미 요청 중이면 그 결과 이벤트를 기다려 중복 호출하지 않는다.
     *
     * ⚠️ 예전에는 **성과 화면일 때만** 받아 왔다. 마이페이지의 「SNS 연결」 탭이
     *    같은 창을 열게 되면서(my-page.ts), 거기서 열면 목록이 영영 안 채워졌다 —
     *    그쪽은 계정을 받아 오는 길이 없어 이 창에 맡긴다.
     */
    const screen = document.documentElement.dataset.screen;
    if (!accounts && !data && !controller && (screen === "dashboard" || screen === "my-page")) {
      void load();
    }
  });
  /**
   * 마이페이지의 「SNS 연결」 탭이 목록을 부탁한다.
   *
   * ⚠️ 계정만 주는 서버 자리가 없어 이 화면이 받는 묶음 안에 들어 있다. 그래서 저쪽이
   *    직접 못 받고 여기에 맡긴다 — 받으면 `promhub:social-accounts-loaded` 로 함께 알린다.
   * ⚠️ 이미 받아 둔 것이 있으면 다시 부르지 않고 그것을 그대로 알린다.
   */
  window.addEventListener("promhub:social-accounts-request", () => {
    if (data) {
      window.dispatchEvent(new CustomEvent("promhub:social-accounts-loaded", {
        detail: { accounts: data.accounts, source: "leaderboard" },
      }));
      return;
    }
    if (!controller) void load();
  });
  window.addEventListener("promhub:social-accounts-loaded", (event) => {
    if (!accountDialogPending) return;
    const candidate = (event as CustomEvent<{ accounts?: unknown }>).detail?.accounts;
    const accounts = socialAccounts(candidate);
    if (accounts) showAccountDialog(accounts);
  });
  window.addEventListener("promhub:social-accounts-failed", (event) => {
    if (!accountDialogPending) return;
    accountDialogPending = false;
    const message = (event as CustomEvent<{ message?: unknown }>).detail?.message;
    window.dispatchEvent(new CustomEvent("promhub:notice", {
      detail: {
        message: typeof message === "string" && message
          ? message
          : "SNS 계정 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      },
    }));
  });
  window.addEventListener("promhub:social-accounts-changed", () => {
    data = undefined;
    if (document.documentElement.dataset.screen === "dashboard") void load();
  });
  window.addEventListener("promhub:auth-changed", () => {
    controller?.abort();
    controller = undefined;
    detailController?.abort();
    detailController = undefined;
    data = undefined;
    closeAccountDialog();
    closePostGallery(root);
  });
  window.addEventListener("promhub:navigate", (event) => {
    const { screen } = (event as CustomEvent<{ screen?: unknown }>).detail ?? {};
    closeAccountDialog();
    if (screen === "dashboard") {
      queueMicrotask(() => {
        if (document.documentElement.dataset.screen === "dashboard") void load();
      });
    }
  });
}
