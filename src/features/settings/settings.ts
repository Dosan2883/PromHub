/**
 * 앱 전용 '설정' 탭. AI 모델/키 자체는 홍보물 만들기 화면의 슬롯별 드롭다운과 마이페이지 「AI 키」 탭에서
 * 바뀌므로, 여기서는 그 화면으로 안내만 한다. 탭바에 없는 화면(홈·홍보물 만들기·관광 데이터)은
 * 화면 우상단의 "더 보기" 메뉴(app-menu, main.ts)에 모아 뒀다.
 * ⚠️ 성과 카드가 「준비 중」이었다(116절) — 성과 화면(dashboard)은 이미 있고 홈에도 실데이터로 뜬다.
 *    「노출」 지표도 없다(서버가 주는 것은 조회수·좋아요·구독자 셋). 그 화면으로 보내는 카드로 바꿨다.
 */
export function mountSettings(root: HTMLElement): void {
  root.innerHTML = `
    <section class="settings-page" aria-labelledby="settings-title">
      <header class="settings-head">
        <h1 class="settings-head__title" id="settings-title">설정</h1>
      </header>

      <div class="settings-card">
        <h2 class="settings-card__title">AI 모델 관리</h2>
        <!-- ⚠️ 숏폼을 뺐다(114절). labels.ts 가 「숏폼은 AI 모델 선택 대상이 아니다」를 이미
             검사로 세워 뒀는데(:232~235) 이 문장만 셋이라고 말하고 있었다. -->
        <p class="settings-card__desc">배너 문구·카드뉴스 이미지는 홍보물 만들기 화면의 항목별 "변경" 버튼이나 마이페이지 「AI 키」 탭에서 API 키를 붙여넣어 원하는 AI 모델로 바꿀 수 있습니다. 숏폼 영상은 직접 올리는 것이라 고를 모델이 없습니다.</p>
        <button class="settings-card__cta" type="button" data-screen="studio">홍보물 만들기로 이동</button>
      </div>

      <div class="settings-card">
        <h2 class="settings-card__title">성과</h2>
        <p class="settings-card__desc">내가 배포한 홍보물의 조회수·좋아요·구독자 추이를 채널별·날짜별로 봅니다.</p>
        <button class="settings-card__cta" type="button" data-screen="dashboard">성과 화면으로 이동</button>
      </div>
    </section>`;

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    const screen = target?.closest<HTMLElement>("button[data-screen]")?.dataset.screen;
    if (screen) window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
  });
}
