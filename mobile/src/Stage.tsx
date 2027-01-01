import { StatusBar } from 'expo-status-bar'
import type { ReactNode, Ref } from 'react'
import { KeyboardAvoidingView, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Picture from './Picture'
import { night, Palette, useColors } from './theme'
import { Round, Steps } from './ui'
import { useKeyboard } from './useKeyboard'

type Props = {
  course: string
  image: string
  live?: boolean
  level?: number // лицо персонажа
  done: number
  total: number
  onClose: () => void
  scroll: Ref<ScrollViewInstance>
  children: ReactNode
}

// Сцена и повторение: персонаж сверху, занятие на листе под ним. Лицо всегда на виду,
// прокручивается только лист. Пока открыта клавиатура, рисунок ниже.
export default function Stage({ course, image, live, level, done, total, onClose, scroll, children }: Props) {
  const c = useColors()
  const edge = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const typing = useKeyboard()
  const picture = edge.top + (typing ? 110 : Math.min(300, height * 0.31))
  return (
    <KeyboardAvoidingView behavior="padding" style={[s.screen, { backgroundColor: c.bg }]}>
      <StatusBar style="light" />
      <Picture course={course} image={image} live={live} level={level} shade style={{ height: picture }} />
      <Palette value={night}>
        <View style={[s.bar, { top: edge.top + 5 }]}>
          <Round dim icon="close" label="На главную" onPress={onClose} />
          <Steps done={done} total={total} />
        </View>
      </Palette>
      <View style={[s.sheet, { backgroundColor: c.bg }]}>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[s.content, { paddingBottom: typing ? 12 : edge.bottom + 12 }]}
        >
          {children}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  bar: { position: 'absolute', left: 16, right: 24, flexDirection: 'row', alignItems: 'center', gap: 16 },
  sheet: { flex: 1, marginTop: -22, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  content: { flexGrow: 1, gap: 12, paddingHorizontal: 20, paddingTop: 20 },
})
