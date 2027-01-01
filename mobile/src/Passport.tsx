import { useEffect, useRef } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'
import type { Course } from './api'
import Picture from './Picture'
import { font } from './theme'
import { Txt } from './ui'

type Props = { course: Course; scene: string; believed: boolean; home: boolean; name?: string }

// Чужой паспорт в конце сцены, штамп падает на него с размаху. Это бумага, поэтому цвета свои в обеих темах.
// В финале человек называет своё имя: чужое зачёркнуто, рядом вписано настоящее.
export default function Passport({ course, scene, believed, home, name }: Props) {
  const { hero } = course
  const fall = useRef(new Animated.Value(0)).current

  useEffect(() => {
    Animated.timing(fall, { toValue: 1, duration: 340, delay: 800, easing: Easing.in(Easing.quad), useNativeDriver: true }).start()
  }, [fall])

  const ink = believed ? '#c93f2b' : '#55608a'
  const move = {
    opacity: fall.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 1, 1] }),
    transform: [{ scale: fall.interpolate({ inputRange: [0, 1], outputRange: [2.6, 1] }) }, { rotate: '-11deg' }],
  }
  return (
    <View style={s.passport}>
      <Picture course={course.id} image={hero.portrait} style={s.portrait} />
      <View style={s.text}>
        {name ? <Txt kind="small" style={[s.paper, s.crossed]}>{hero.name}</Txt> : <Txt style={s.name}>{hero.name}</Txt>}
        {name ? <Txt style={s.name} numberOfLines={1}>{name}</Txt> : <Txt kind="small" style={s.paper}>{hero.job}</Txt>}
        {!name && <Txt kind="small" style={s.paper}>{hero.city}</Txt>}
      </View>
      <Animated.View style={[s.stamp, { borderColor: ink }, move]}>
        <Txt style={[s.stampName, { color: ink }]}>{scene.toUpperCase()}</Txt>
        <Txt style={[s.stampNote, { color: ink }]}>{home ? 'ДОМА' : believed ? 'ПОВЕРИЛИ' : 'ПОД ВОПРОСОМ'}</Txt>
      </Animated.View>
    </View>
  )
}

const s = StyleSheet.create({
  passport: { flexDirection: 'row', gap: 16, minHeight: 124, padding: 12, overflow: 'hidden', backgroundColor: '#fff3da', borderWidth: 7, borderColor: '#8e2418', borderRadius: 12 },
  portrait: { width: 70, height: 86, borderRadius: 6 },
  text: { flex: 1 },
  paper: { color: '#55608a' },
  crossed: { textDecorationLine: 'line-through' },
  name: { fontFamily: font.title, fontSize: 26, lineHeight: 36, color: '#1b2340' },
  stamp: { position: 'absolute', right: 8, bottom: 14, paddingHorizontal: 12, paddingVertical: 4, alignItems: 'center', borderWidth: 4, borderRadius: 9 },
  stampName: { fontFamily: font.title, fontSize: 16, lineHeight: 23 },
  stampNote: { fontFamily: font.bold, fontSize: 10, lineHeight: 13 },
})
