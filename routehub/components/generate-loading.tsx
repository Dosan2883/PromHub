import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const TEXTS = {
  loadingTitle: 'AI가 홍보물을 제작 중입니다',
  loadingMessage: '잠시만 기다려 주세요',
  errorTitle: '생성에 실패했습니다',
  retryLabel: '다시 시도',
} as const;

export type GenerateStatus = 'loading' | 'error';

type GenerateLoadingProps = {
  status: GenerateStatus;
  message?: string;
  onRetry: () => void;
};

function LoadingView({ message }: { message?: string }) {
  return (
    <View className="items-center gap-4">
      <ActivityIndicator size="large" />
      <Text className="text-lg font-semibold text-slate-900">{TEXTS.loadingTitle}</Text>
      <Text className="text-sm text-slate-500">{message ?? TEXTS.loadingMessage}</Text>
    </View>
  );
}

function ErrorView({ onRetry }: { onRetry: () => void }) {
  return (
    <View className="items-center gap-4">
      <Text className="text-lg font-semibold text-slate-900">{TEXTS.errorTitle}</Text>
      <Pressable onPress={onRetry} className="rounded-lg bg-blue-600 px-6 py-3 active:bg-blue-800">
        <Text className="text-base font-semibold text-white">{TEXTS.retryLabel}</Text>
      </Pressable>
    </View>
  );
}

export default function GenerateLoading({ status, message, onRetry }: GenerateLoadingProps) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-white">
      <View className="flex-1 items-center justify-center p-5">
        {status === 'loading' ? <LoadingView message={message} /> : <ErrorView onRetry={onRetry} />}
      </View>
    </SafeAreaView>
  );
}
