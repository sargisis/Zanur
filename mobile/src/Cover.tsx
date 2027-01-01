import { StatusBar } from 'expo-status-bar'
import type { ReactNode } from 'react'
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, useWindowDimensions, type ImageSourcePropType } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ApiError } from './api'
import Picture from './Picture'
import { night, Palette, useColors } from './theme'
import { Button, Round, Txt } from './ui'
import { useKeyboard } from './useKeyboard'

type Props = {
  course?: string
  image?: string // рисунок курса
  file?: ImageSourcePropType // или картинка из самого приложения: она видна и без связи
  live?: boolean
  part?: number // какую долю высоты занимает рисунок
  menu?: boolean // под экраном есть меню вкладок: отступ от края телефона уже в нём
  onBack?: () => void
  children: ReactNode // встаёт внизу экрана, поверх растворённого края рисунка
}

// Экран с большим рисунком сверху: вход, главная, удаление, обрыв связи.
export default function Cover({ course = 'uk-ru', image, file, live, part = 0.6, menu, onBack, children }: Props) {
  const c = useColors()
  const edge = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const typing = useKeyboard()
  const size = { height: Math.round(height * part) }
  return (
    <KeyboardAvoidingView behavior="padding" style={[s.screen, { backgroundColor: c.bg }]}>
      <StatusBar style="light" />
      {/* Рисунок прячем, а не убираем: иначе после клавиатуры он грузился бы заново. */}
      <View style={[s.picture, size, typing && s.hidden]}>
        {image && <Picture course={course} image={image} live={live} fade style={s.screen} />}
        {file && <Image source={file} resizeMode="cover" style={s.file} />}
      </View>
      {typing && <View style={{ height: edge.top }} />}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        bounces={false}
        contentContainerStyle={[s.content, { paddingTop: typing ? 12 : edge.top + 60, paddingBottom: typing || menu ? 12 : edge.bottom + 12 }]}
      >
        {children}
      </ScrollView>
      {onBack && !typing && (
        <View style={[s.back, { top: edge.top + 5 }]}>
          <Round dim icon="back" label="Назад" onPress={onBack} />
        </View>
      )}
    </KeyboardAvoidingView>
  )
}

// Экран не загрузился. Если дело не в связи, показываем, что ответил сервер.
export function Problem({ error, onRetry, onHome }: { error: Error; onRetry: () => void; onHome?: () => void }) {
  const offline = error instanceof ApiError && error.status === 0
  return (
    <Palette value={night}>
      <Cover file={require('../assets/offline.png')} part={0.64}>
        <Txt kind="title">{offline ? 'Связь пропала' : 'Не получилось'}</Txt>
        <Txt>
          {offline
            ? 'То, что ты уже прошёл, сохранено. ' +
              (Platform.OS === 'web' ? 'Проверь интернет и попробуй ещё раз.' : 'Проверь, что телефон в одной сети Wi-Fi с компьютером, а сервер запущен.')
            : error.message}
        </Txt>
        <Button title="Попробовать снова" onPress={onRetry} />
        {onHome && <Button kind="link" title="На главную" onPress={onHome} />}
      </Cover>
    </Palette>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  picture: { position: 'absolute', top: 0, left: 0, right: 0 },
  hidden: { opacity: 0 },
  file: { width: '100%', height: '100%' },
  content: { flexGrow: 1, justifyContent: 'flex-end', gap: 10, paddingHorizontal: 20 },
  back: { position: 'absolute', left: 16 },
})
