import { useState, type ReactNode, type Ref } from 'react'
import { Image, Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance, type TextInputProps, type TextProps } from 'react-native'
import { fileUrl } from './api'
import { Icon } from './icons'
import { font, paper } from './theme'

// Бумажный документ: паспорт и форма входа.
export function Paper({ children }: { children: ReactNode }) {
  return <View style={s.paper}>{children}</View>
}

// Строчка на бумаге.
export function Ink({ kind = 'small', color = 'ink', style, ...rest }: TextProps & { kind?: 'small' | 'bold' | 'name'; color?: keyof typeof paper }) {
  return <Text {...rest} style={[s[kind], { color: paper[color] }, style]} />
}

// Фото и данные владельца.
export function Owner({ course, label, name, note, children }: { course: string; label: string; name: string; note: string; children?: ReactNode }) {
  return (
    <View style={s.owner}>
      <Image source={{ uri: fileUrl(course, 'hero.png') }} style={s.photo} />
      <View style={s.data}>
        <Ink color="muted">{label}</Ink>
        <Ink kind="name" numberOfLines={1}>{name}</Ink>
        <Ink>{note}</Ink>
      </View>
      {children}
    </View>
  )
}

// Оттиск печати. Длинное название печатаем мельче, чтобы влезло.
export function Seal({ text, color, size = 17, turn = -6 }: { text: string; color: string; size?: number; turn?: number }) {
  return (
    <View style={[s.seal, { borderColor: color, transform: [{ rotate: turn + 'deg' }] }]}>
      <Text style={{ fontFamily: font.title, fontSize: size, lineHeight: size * 1.45, color }}>{text.toUpperCase()}</Text>
    </View>
  )
}

type FieldProps = TextInputProps & { label: string; error?: string; note?: string; ref?: Ref<TextInputInstance> }

// Поле документа. У пароля есть глаз: показать, что написал.
export function PaperField({ label, error, note, secureTextEntry, ...rest }: FieldProps) {
  const [seen, setSeen] = useState(false)
  const [focused, setFocused] = useState(false)
  return (
    <View style={s.field}>
      <Ink color="muted">{label}</Ink>
      <View style={[s.input, { borderColor: error ? paper.bad : focused ? paper.ink : paper.line }]}>
        <TextInput
          placeholderTextColor={paper.muted}
          accessibilityLabel={label}
          autoCapitalize="none"
          autoCorrect={false}
          {...rest}
          secureTextEntry={secureTextEntry && !seen}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={s.typed}
        />
        {secureTextEntry && (
          <Pressable accessibilityRole="button" accessibilityLabel={seen ? 'Скрыть пароль' : 'Показать пароль'} hitSlop={12} onPress={() => setSeen(!seen)}>
            <Icon name="eye" size={22} tint={seen ? paper.ink : paper.muted} />
          </Pressable>
        )}
      </View>
      {(error || note) && <Ink color={error ? 'bad' : 'muted'} accessibilityLiveRegion="polite">{error || note}</Ink>}
    </View>
  )
}

const s = StyleSheet.create({
  paper: { gap: 14, padding: 18, backgroundColor: paper.back, borderWidth: 6, borderColor: paper.edge, borderRadius: 20 },
  small: { fontFamily: font.text, fontSize: 15, lineHeight: 21 },
  bold: { fontFamily: font.bold, fontSize: 17, lineHeight: 24 },
  name: { fontFamily: font.heading, fontSize: 26, lineHeight: 36 },
  owner: { flexDirection: 'row', gap: 14 },
  photo: { width: 76, height: 92, borderRadius: 6, backgroundColor: paper.photo },
  data: { flex: 1 },
  seal: { paddingHorizontal: 10, paddingVertical: 4, borderWidth: 2.5, borderRadius: 6 },
  field: { gap: 6 },
  input: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 14, backgroundColor: '#ffffff', borderWidth: 2, borderRadius: 12 },
  typed: { flex: 1, minHeight: 46, fontFamily: font.text, fontSize: 17, color: paper.ink },
})
