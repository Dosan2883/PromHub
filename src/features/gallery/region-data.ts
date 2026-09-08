/**
 * 관광 데이터 화면의 지역 필터 목록.
 *
 * ⚠️ 계정 가입에 쓰는 server/features/auth/region-data.ts 와는 다른 목록이다.
 * 그쪽은 「우리 서비스가 인정하는 소속 지자체」라 실제와 다른 이름도 들어 있고,
 * 이쪽은 「한국관광공사 검색에 실제로 걸리는 말」이라야 한다. 기능 간 직접 import 금지 규칙과도 맞다.
 *
 * query 는 그대로 관광공사 사진 검색어가 된다(tourism-data-provider.ts의 searchKeyword).
 * 검색은 사진의 촬영 위치 문구에 부분 일치로 걸리므로, 정식 행정구역명이 아니라
 * **그 문구에 실제로 적혀 있는 말**을 골라야 한다. 시/도마다 답이 다르다:
 *
 * - 광역시와 경기·제주는 짧은 이름이 낫다. 「서울」은 「서울특별시」를 포함해 더 넓게 잡힌다.
 * - 강원은 반드시 「강원」이다. 자료에 「강원도」와 「강원특별자치도」가 섞여 있는데
 *   짧은 쪽만이 둘 다의 앞부분이라 양쪽을 함께 잡는다(속초시 기준 650건 대 459건).
 * - 충북·충남·전북·전남·경북·경남은 정식 명칭을 써야 한다. 이 약칭들은 줄임말이라
 *   「충청북도」 안에 「충북」이라는 글자가 없다 — 약칭으로 찾으면 대부분 놓친다
 *   (충북+단양군 0건 대 충청북도+단양군 188건).
 *
 * 그래서 label(칩에 보일 말)과 query(검색에 보낼 말)를 나눠 둔다.
 *
 * 목록의 모양(이름 겹침 등)은 `pnpm verify` 의 verify-gallery-regions 가 지킨다.
 * 하지만 **검색이 실제로 몇 장을 물어오는지는 검사하지 않는다** — 그 값은 관광공사 자료에
 * 달려 있어 우리가 고치지 않아도 달라지기 때문이다. query 를 손볼 때는 직접 세어 보고 정한다:
 *   /api/tourism-data/photos?page=1&limit=1&region=<검색어> 의 totalItems 를 후보끼리 견준다.
 */
export type GalleryRegion = {
  /** 칩에 보일 짧은 이름. */
  label: string;
  /** 검색어로 보낼 이름. 시/군/구를 고르면 이 앞에 붙어 어느 지역인지를 가린다. */
  query: string;
  districts: string[];
  /**
   * 행정구역이 합쳐져 이 칩에 함께 담기지만, 검색어는 따로 가져가야 하는 시/도.
   *
   * 관광공사 자료는 합치기 전 이름으로 쌓여 있어 통합 이름으로는 한 장도 찾지 못한다.
   * 그래서 화면에는 한 지역으로 보이더라도, 안의 시/군/구는 저마다 옛 시/도 이름을 달고 찾는다.
   *
   * 검색어는 한 번에 하나만 보낼 수 있어 위쪽 「○○ 전체」는 이 region.query 쪽만 잡는다.
   * 그래서 label 로 「광주 전체」 칩을 따로 세운다 — 그것이 없으면 시 단위로만 적힌 사진이
   * 어느 시/군/구 칩에도 걸리지 않아 화면에서 닿을 길이 사라진다(광주는 665장 중 330장이 그렇다).
   */
  merged?: Array<{ label: string; query: string; districts: string[] }>;
};

export const GALLERY_REGIONS: GalleryRegion[] = [
  {
    label: "서울",
    query: "서울",
    districts: [
      "강남구", "강동구", "강북구", "강서구", "관악구", "광진구", "구로구", "금천구",
      "노원구", "도봉구", "동대문구", "동작구", "마포구", "서대문구", "서초구", "성동구",
      "성북구", "송파구", "양천구", "영등포구", "용산구", "은평구", "종로구", "중구", "중랑구",
    ],
  },
  {
    label: "부산",
    query: "부산",
    districts: [
      "강서구", "금정구", "기장군", "남구", "동구", "동래구", "부산진구", "북구",
      "사상구", "사하구", "서구", "수영구", "연제구", "영도구", "중구", "해운대구",
    ],
  },
  {
    label: "대구",
    query: "대구",
    districts: ["남구", "달서구", "달성군", "동구", "북구", "서구", "수성구", "군위군", "중구"],
  },
  {
    label: "인천",
    query: "인천",
    districts: ["강화군", "계양구", "미추홀구", "남동구", "동구", "부평구", "서구", "연수구", "옹진군", "중구"],
  },
  {
    label: "대전",
    query: "대전",
    districts: ["대덕구", "동구", "서구", "유성구", "중구"],
  },
  {
    label: "울산",
    query: "울산",
    districts: ["남구", "동구", "북구", "울주군", "중구"],
  },
  {
    label: "세종",
    query: "세종",
    districts: [],
  },
  {
    label: "경기",
    query: "경기",
    districts: [
      "가평군", "고양시", "과천시", "광명시", "광주시", "구리시", "군포시", "김포시",
      "남양주시", "동두천시", "부천시", "성남시", "수원시", "시흥시", "안산시", "안성시",
      "안양시", "양주시", "양평군", "여주시", "연천군", "오산시", "용인시", "의왕시",
      "의정부시", "이천시", "파주시", "평택시", "포천시", "하남시", "화성시",
    ],
  },
  {
    label: "강원",
    query: "강원",
    districts: [
      "강릉시", "고성군", "동해시", "삼척시", "속초시", "양구군", "양양군", "영월군",
      "원주시", "인제군", "정선군", "철원군", "춘천시", "태백시", "평창군", "홍천군",
      "화천군", "횡성군",
    ],
  },
  {
    label: "충북",
    query: "충청북도",
    districts: [
      "괴산군", "단양군", "보은군", "영동군", "옥천군", "음성군", "제천시",
      "증평군", "진천군", "청주시", "충주시",
    ],
  },
  {
    label: "충남",
    query: "충청남도",
    districts: [
      "계룡시", "공주시", "금산군", "논산시", "당진시", "보령시", "부여군", "서산시",
      "서천군", "아산시", "예산군", "천안시", "청양군", "태안군", "홍성군",
    ],
  },
  {
    label: "전북",
    query: "전라북도",
    districts: [
      "고창군", "군산시", "김제시", "남원시", "무주군", "부안군", "순창군", "완주군",
      "익산시", "임실군", "장수군", "전주시", "정읍시", "진안군",
    ],
  },
  {
    // 광주광역시와 전라남도가 합쳐진 지역. 계정의 소속 지자체 목록과 같은 범위다
    // (server/features/auth/region-data.ts 의 「전남광주통합특별시」).
    label: "전남·광주",
    query: "전라남도",
    districts: [
      "강진군", "고흥군", "곡성군", "광양시", "구례군", "나주시", "담양군", "목포시",
      "무안군", "보성군", "순천시", "신안군", "여수시", "영광군", "영암군", "완도군",
      "장성군", "장흥군", "진도군", "함평군", "해남군", "화순군",
    ],
    merged: [
      { label: "광주", query: "광주", districts: ["광산구", "남구", "동구", "북구", "서구"] },
    ],
  },
  {
    label: "경북",
    query: "경상북도",
    districts: [
      "경산시", "경주시", "고령군", "구미시", "김천시", "문경시", "봉화군", "상주시",
      "성주군", "안동시", "영덕군", "영양군", "영주시", "영천시", "예천군", "울릉군",
      "울진군", "의성군", "청도군", "청송군", "칠곡군", "포항시",
    ],
  },
  {
    label: "경남",
    query: "경상남도",
    districts: [
      "거제시", "거창군", "고성군", "김해시", "남해군", "밀양시", "사천시", "산청군",
      "양산시", "의령군", "진주시", "창녕군", "창원시", "통영시", "하동군", "함안군",
      "함양군", "합천군",
    ],
  },
  {
    label: "제주",
    query: "제주",
    districts: ["제주시", "서귀포시"],
  },
];

/** 시/도를 고른 뒤 그 안에서 다시 「전체」를 뜻하는 값. 시/군/구를 좁히지 않고 시/도만 보낸다. */
export const ALL_DISTRICTS = "";

/**
 * 계정 가입에 쓰는 시/도 이름(server/features/auth/region-data.ts) → 위 목록의 지역 라벨.
 * 두 목록은 서로 다른 이름을 쓴다("전북특별자치도" ↔ "전북") — 이 파일 머리말 참고.
 *
 * ⚠️ 이 매핑이 없으면 계정 지역으로 사진을 한 장도 못 찾는다. 실측:
 *    「전남광주통합특별시 화순군」 0장 · 「전라남도 화순군」 166장.
 *    가입 목록에는 실제와 다른 이름(통합 지자체 등)이 들어 있기 때문이다 — 71·73절.
 */
export const HOME_REGION_LABEL: Record<string, string> = {
  "서울특별시": "서울",
  "부산광역시": "부산",
  "대구광역시": "대구",
  "인천광역시": "인천",
  "대전광역시": "대전",
  "울산광역시": "울산",
  "세종특별자치시": "세종",
  "경기도": "경기",
  "강원특별자치도": "강원",
  "충청북도": "충북",
  "충청남도": "충남",
  "전북특별자치도": "전북",
  "전남광주통합특별시": "전남·광주",
  "경상북도": "경북",
  "경상남도": "경남",
  "제주특별자치도": "제주",
};

/**
 * 가입할 때 고른 소속 지자체를 지역·시군구 필터로 옮긴다.
 * 일치하는 시/도가 없으면(목록에 없는 값) undefined — 부르는 쪽이 「전체」로 둔다.
 *
 * ⚠️ 사진첩(gallery.ts)과 로그인 후 홈 히어로(home.ts)가 함께 쓴다. 한 벌이어야 한다 —
 *    두 벌이 되면 한쪽만 고쳐지고 그 상태가 겉으로 안 드러난다(40절 「같아야 하는 두 벌」).
 */
export function homeRegionFilter(province?: string, district?: string): { region: string; district: string } | undefined {
  const label = province ? HOME_REGION_LABEL[province] : undefined;
  const entry = label ? GALLERY_REGIONS.find((item) => item.label === label) : undefined;
  if (!entry) return undefined;
  const districtNames = [...entry.districts, ...(entry.merged?.flatMap((part) => part.districts) ?? [])];
  return { region: entry.label, district: district && districtNames.includes(district) ? district : ALL_DISTRICTS };
}

/**
 * 지역 라벨과 시/군/구로 관광공사 검색어를 만든다. 사진첩의 regionQuery() 와 같은 규칙이다 —
 * 시/군/구를 골랐으면 그 칩이 들고 있는 이름을, 아니면 시/도의 query 를 쓴다.
 *
 * ⚠️ 시/군/구는 저마다 옛 시/도 이름을 달고 찾는다(merged). 통합 이름으로는 한 장도 못 찾는다.
 */
export function regionSearchTerm(region: string, district: string): string | undefined {
  const entry = GALLERY_REGIONS.find((item) => item.label === region);
  if (!entry) return undefined;
  if (!district) return entry.query;
  if (entry.districts.includes(district)) return `${entry.query} ${district}`;
  const merged = entry.merged?.find((part) => part.districts.includes(district));
  return merged ? `${merged.query} ${district}` : entry.query;
}
