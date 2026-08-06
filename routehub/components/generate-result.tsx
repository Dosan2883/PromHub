import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const TEXTS = {
  back: '‹ 처음으로',
  title: '생성 완료',
  captionLabel: 'AI 생성 문구',
  notReady: '준비 중입니다',
  primaryAction: '자체 피드에 배포하기',
  secondaryAction: '인스타그램용 다운로드',
} as const;

const LANGUAGES = [
  { code: 'ko', label: '한국어', ready: true },
  { code: 'en', label: 'English', ready: false },
  { code: 'zh', label: '中文', ready: false },
  { code: 'ja', label: '日本語', ready: false },
] as const;

type LangCode = (typeof LANGUAGES)[number]['code'];

type Channel = 'instagram_feed' | 'instagram_story' | 'blog_thumbnail';

/** promotion_variants 한 행에 대응. imageUrl이 null이면 placeholder를 그린다. */
type PromotionVariant = {
  channel: Channel;
  lang: LangCode;
  label: string;
  width: number;
  height: number;
  imageUrl: string | null;
};

const VARIANTS: PromotionVariant[] = [
  {
    channel: 'instagram_feed',
    lang: 'ko',
    label: '인스타 피드',
    width: 1080,
    height: 1080,
    imageUrl: null,
  },
  {
    channel: 'instagram_story',
    lang: 'ko',
    label: '인스타 스토리',
    width: 1080,
    height: 1920,
    imageUrl: null,
  },
  {
    channel: 'blog_thumbnail',
    lang: 'ko',
    label: '블로그 썸네일',
    width: 1200,
    height: 628,
    imageUrl: null,
  },
];

const CAPTIONS: Record<LangCode, string> = {
  ko: '☕ 바다 냄새와 원두 향이 같이 부는 계절.\n강릉 커피 축제에서 안목해변을 바라보며 한 잔 어때요?\n올가을, 커피는 강릉에서.',
  en: '',
  zh: '',
  ja: '',
};

/** 카드 영역이 화면을 넘지 않도록 하는 상한. 세로형(9:16)이 기준. */
const CARD_MAX_HEIGHT_RATIO = 0.4;
const CARD_MAX_WIDTH_RATIO = 0.72;

/** 높이가 44pt에 못 미치는 작은 버튼들의 터치 영역 보정값. */
const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

type GenerateResultProps = {
  onBack: () => void;
};

function Header({ onBack }: { onBack: () => void }) {
  return (
    <View className="flex-row items-center justify-between px-5 py-4">
      <Pressable onPress={onBack} hitSlop={HIT_SLOP} className="py-1 pr-3 active:opacity-60">
        <Text className="text-base text-blue-600">{TEXTS.back}</Text>
      </Pressable>
      <Text className="text-lg font-bold text-slate-900">{TEXTS.title}</Text>
    </View>
  );
}

function LanguageTabs({
  selected,
  onSelect,
}: {
  selected: LangCode;
  onSelect: (code: LangCode) => void;
}) {
  return (
    <View className="flex-row gap-2 px-5">
      {LANGUAGES.map((language) => {
        const active = selected === language.code;
        return (
          <Pressable
            key={language.code}
            onPress={() => onSelect(language.code)}
            hitSlop={{ top: 8, bottom: 8 }}
            className={`rounded-full border px-3 py-2 active:opacity-70 ${
              active ? 'border-blue-600 bg-blue-600' : 'border-slate-300 bg-white'
            }`}>
            <Text className={`text-sm ${active ? 'text-white' : 'text-slate-700'}`}>
              {language.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function VariantCard({ variant, maxHeight, maxWidth }: {
  variant: PromotionVariant;
  maxHeight: number;
  maxWidth: number;
}) {
  const ratio = variant.width / variant.height;
  const boxWidth = Math.min(maxWidth, maxHeight * ratio);
  const boxHeight = boxWidth / ratio;

  return (
    <View className="gap-2">
      <Text className="text-sm font-semibold text-slate-900">{variant.label}</Text>
      <View
        className="items-center justify-center rounded-lg bg-slate-200"
        style={{ width: boxWidth, height: boxHeight }}>
        <Text className="text-xs text-slate-500">이미지 준비 중</Text>
      </View>
      <Text className="text-xs text-slate-500">
        {variant.width} x {variant.height}
      </Text>
    </View>
  );
}

function VariantCarousel({ variants }: { variants: PromotionVariant[] }) {
  const { width, height } = useWindowDimensions();
  const maxHeight = height * CARD_MAX_HEIGHT_RATIO;
  const maxWidth = width * CARD_MAX_WIDTH_RATIO;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // RN ScrollView의 baseHorizontal에는 flexGrow/flexShrink가 1로 박혀 있다.
      // 세로 ScrollView 안에서는 이게 세로 방향으로 먹어서 캐러셀이 남은 높이를
      // 전부 차지해 버리므로, 콘텐츠 높이만 쓰도록 되돌린다.
      className="shrink-0 grow-0"
      contentContainerClassName="gap-4 px-5">
      {variants.map((variant) => (
        <VariantCard
          key={variant.channel}
          variant={variant}
          maxHeight={maxHeight}
          maxWidth={maxWidth}
        />
      ))}
    </ScrollView>
  );
}

function CaptionEditor({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  return (
    <View className="gap-2 px-5">
      <Text className="text-base font-semibold text-slate-900">{TEXTS.captionLabel}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline
        textAlignVertical="top"
        className="min-h-32 rounded-lg border border-slate-300 p-4 text-base leading-6 text-slate-900"
      />
      <Text className="text-right text-xs text-slate-500">{value.length}자</Text>
    </View>
  );
}

function DeployActions({
  onPrimary,
  onSecondary,
}: {
  onPrimary: () => void;
  onSecondary: () => void;
}) {
  return (
    <View className="gap-3 px-5">
      <Pressable
        onPress={onPrimary}
        className="items-center rounded-lg bg-blue-600 py-4 active:bg-blue-800">
        <Text className="text-base font-semibold text-white">{TEXTS.primaryAction}</Text>
      </Pressable>
      <Pressable
        onPress={onSecondary}
        className="items-center rounded-lg border border-blue-600 py-4 active:bg-blue-50">
        <Text className="text-base font-semibold text-blue-600">{TEXTS.secondaryAction}</Text>
      </Pressable>
    </View>
  );
}

function NotReadyNotice() {
  return (
    <View className="items-center px-5 py-16">
      <Text className="text-base text-slate-500">{TEXTS.notReady}</Text>
    </View>
  );
}

export default function GenerateResult({ onBack }: GenerateResultProps) {
  const [lang, setLang] = useState<LangCode>('ko');
  const [captions, setCaptions] = useState<Record<LangCode, string>>(CAPTIONS);

  const language = LANGUAGES.find((item) => item.code === lang) ?? LANGUAGES[0];
  const variants = VARIANTS.filter((variant) => variant.lang === lang);
  const caption = captions[lang];

  const handleChangeCaption = (text: string) => {
    setCaptions((prev) => ({ ...prev, [lang]: text }));
  };

  const handleDeploy = (action: 'self_feed' | 'instagram_download') => {
    console.log('배포 요청', { action, lang, caption });
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-white">
      <ScrollView className="flex-1" contentContainerClassName="gap-6 pb-12">
        <Header onBack={onBack} />
        <LanguageTabs selected={lang} onSelect={setLang} />

        {language.ready ? (
          <>
            <VariantCarousel variants={variants} />
            <CaptionEditor value={caption} onChange={handleChangeCaption} />
            <DeployActions
              onPrimary={() => handleDeploy('self_feed')}
              onSecondary={() => handleDeploy('instagram_download')}
            />
          </>
        ) : (
          <NotReadyNotice />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
