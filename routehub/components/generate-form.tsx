import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import GenerateLoading, { type GenerateStatus } from '@/components/generate-loading';
import GenerateResult from '@/components/generate-result';

const FESTIVALS = [
  '강릉 커피 축제',
  '전주 한지문화축제',
  '보령 머드축제',
  '부산 불꽃축제',
  '진해 군항제',
] as const;

const TARGETS = ['2030 대학생', '가족 단위', '외국인 관광객', '커플'] as const;

const TONES = ['감성적인', '정보 전달형', '유머러스한'] as const;

const LOADING_MESSAGE = '문구를 생성하고 있어요';
const FAKE_DELAY_MS = 2000;

/** 높이가 44pt에 못 미치는 작은 버튼들의 터치 영역 보정값. */
const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

type Festival = (typeof FESTIVALS)[number];
type Target = (typeof TARGETS)[number];
type Tone = (typeof TONES)[number];

/** null이면 폼 화면. 'error'는 아직 진입 경로가 없지만 GenerateLoading 쪽 분기와 함께 유지한다. */
type Screen = GenerateStatus | 'result' | null;

export default function GenerateForm() {
  const [query, setQuery] = useState('');
  const [festival, setFestival] = useState<Festival | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [tone, setTone] = useState<Tone | null>(null);
  const [status, setStatus] = useState<Screen>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const keyword = query.trim();
  const results = keyword ? FESTIVALS.filter((name) => name.includes(keyword)) : [];
  const canSubmit = festival !== null && target !== null && tone !== null;

  const handleSelectFestival = (name: Festival) => {
    setFestival(name);
    setQuery('');
  };

  const handleSubmit = () => {
    if (!canSubmit) return;
    console.log('홍보물 생성 요청', { festival, target, tone });

    setStatus('loading');
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setStatus('result'), FAKE_DELAY_MS);
  };

  const handleReset = () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    setStatus(null);
    setQuery('');
    setFestival(null);
    setTarget(null);
    setTone(null);
  };

  if (status === 'loading' || status === 'error') {
    return <GenerateLoading status={status} message={LOADING_MESSAGE} onRetry={handleSubmit} />;
  }

  if (status === 'result') {
    return <GenerateResult onBack={handleReset} />;
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-white">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-8 p-5 pb-12"
        keyboardShouldPersistTaps="handled">
        <Text className="text-2xl font-bold text-slate-900">홍보물 만들기</Text>

        <View className="gap-2">
          <Text className="text-base font-semibold text-slate-900">1. 장소 검색</Text>

          {festival === null ? (
            <View className="gap-2">
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="축제 이름을 입력하세요"
                className="rounded-lg border border-slate-300 px-4 py-3 text-base text-slate-900"
              />

              {keyword.length > 0 && (
                <View className="overflow-hidden rounded-lg border border-slate-200">
                  {results.length > 0 ? (
                    results.map((name, index) => (
                      <Pressable
                        key={name}
                        onPress={() => handleSelectFestival(name)}
                        className={`px-4 py-3 active:bg-slate-100 ${
                          index < results.length - 1 ? 'border-b border-slate-200' : ''
                        }`}>
                        <Text className="text-base text-slate-700">{name}</Text>
                      </Pressable>
                    ))
                  ) : (
                    <Text className="px-4 py-3 text-base text-slate-400">검색 결과가 없습니다</Text>
                  )}
                </View>
              )}
            </View>
          ) : (
            <View className="flex-row items-center justify-between rounded-lg border border-slate-300 px-4 py-3">
              <Text className="text-base text-slate-900">{festival}</Text>
              <Pressable
                onPress={() => setFestival(null)}
                hitSlop={HIT_SLOP}
                className="px-2 py-1 active:opacity-60">
                <Text className="text-sm font-medium text-blue-600">변경</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View className="gap-2">
          <Text className="text-base font-semibold text-slate-900">2. 타깃</Text>
          <View className="flex-row flex-wrap gap-2">
            {TARGETS.map((item) => {
              const selected = target === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => setTarget(item)}
                  hitSlop={HIT_SLOP}
                  className={`rounded-full border px-4 py-2 active:opacity-70 ${
                    selected ? 'border-blue-600 bg-blue-600' : 'border-slate-300 bg-white'
                  }`}>
                  <Text className={`text-sm ${selected ? 'text-white' : 'text-slate-700'}`}>
                    {item}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="gap-2">
          <Text className="text-base font-semibold text-slate-900">3. 톤앤매너</Text>
          <View className="gap-2">
            {TONES.map((item) => {
              const selected = tone === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => setTone(item)}
                  hitSlop={{ top: 6, bottom: 6 }}
                  className="flex-row items-center gap-3 py-2 active:opacity-60">
                  <View
                    className={`h-5 w-5 items-center justify-center rounded-full border-2 ${
                      selected ? 'border-blue-600' : 'border-slate-400'
                    }`}>
                    {selected && <View className="h-2.5 w-2.5 rounded-full bg-blue-600" />}
                  </View>
                  <Text className="text-base text-slate-700">{item}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Pressable
          onPress={handleSubmit}
          disabled={!canSubmit}
          className={`items-center rounded-lg py-4 ${
            canSubmit ? 'bg-blue-600 active:bg-blue-800' : 'bg-slate-300'
          }`}>
          <Text
            className={`text-base font-semibold ${canSubmit ? 'text-white' : 'text-slate-500'}`}>
            홍보물 생성하기
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
