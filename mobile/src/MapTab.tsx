import { StatusBar } from 'expo-status-bar'
import { StyleSheet, View } from 'react-native'
import type { Course, Home } from './api'
import Map from './Map'
import { night, Palette } from './theme'
import { Button, Txt } from './ui'

type Props = { course: Course; home: Home; passed?: string; onScene: (id: string) => void }

// Карта истории и станция, где человек сейчас. На карте всегда ночь.
export default function MapTab({ course, home, passed, onScene }: Props) {
  const current = home.scenes.find((scene) => scene.open && !scene.finished)
  // Поезд едет, только если новая станция открылась прямо сейчас.
  const before = current && home.scenes[home.scenes.indexOf(current) - 1]
  const ride = !!passed && before?.id === passed && !current?.started
  return (
    <Palette value={night}>
      <StatusBar style="light" />
      <Map course={course} home={home} current={current} ride={ride} onScene={onScene} />
      {current && (
        <View style={s.card}>
          <View style={s.text}>
            <Txt kind="heading" adjustsFontSizeToFit numberOfLines={1}>{current.title}</Txt>
            <Txt kind="small" color="muted">{current.started ? `${current.line - 1} из ${current.total} реплик` : 'Новая станция'}</Txt>
          </View>
          <Button title={current.started ? 'Продолжить' : 'Начать'} onPress={() => onScene(current.id)} />
        </View>
      )}
    </Palette>
  )
}

const s = StyleSheet.create({
  card: { position: 'absolute', left: 20, right: 20, bottom: 14, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 16, paddingRight: 12, borderRadius: 20, backgroundColor: night.bg },
  text: { flex: 1 },
})
