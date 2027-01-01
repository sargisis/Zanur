import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { getHome, type Course, type User } from './api'
import { Problem } from './Cover'
import Home from './Home'
import { Icon, type IconName } from './icons'
import MapTab from './MapTab'
import PassportTab from './PassportTab'
import { useColors } from './theme'
import { Loading, Txt } from './ui'
import { useLoad } from './useLoad'
import WordsTab from './WordsTab'

export type Tab = 'home' | 'map' | 'words' | 'passport'
const tabs: { id: Tab; name: string; icon: IconName }[] = [
  { id: 'home', name: 'Главная', icon: 'home' },
  { id: 'map', name: 'Карта', icon: 'map' },
  { id: 'words', name: 'Слова', icon: 'words' },
  { id: 'passport', name: 'Паспорт', icon: 'passport' },
]

type Props = {
  course: Course
  user: User
  tab: Tab
  passed?: string // сцена, которую закончили только что
  onTab: (tab: Tab) => void
  onScene: (id: string) => void
  onReview: () => void
  onSettings: () => void
}

// Четыре вкладки и меню под ними. Прогресс загружаем один раз на всех: вкладки переключаются сразу.
export default function Tabs({ course, user, tab, passed, onTab, onScene, onReview, onSettings }: Props) {
  const c = useColors()
  const edge = useSafeAreaInsets()
  const { data: home, error, reload } = useLoad(() => getHome(course.id), course.id)

  if (error) return <Problem error={error} onRetry={reload} />
  if (!home) return <Loading />
  return (
    <View style={[s.screen, { backgroundColor: c.bg }]}>
      <View style={s.screen}>
        {tab === 'home' && <Home course={course} home={home} onScene={onScene} onReview={onReview} onMap={() => onTab('map')} />}
        {tab === 'map' && <MapTab course={course} home={home} passed={passed} onScene={onScene} />}
        {tab === 'words' && <WordsTab course={course} home={home} onReview={onReview} onHome={() => onTab('home')} />}
        {tab === 'passport' && <PassportTab course={course} home={home} user={user} onSettings={onSettings} />}
      </View>
      <View style={[s.menu, { backgroundColor: c.surface, paddingBottom: Math.max(edge.bottom - 6, 8) }]} accessibilityRole="tablist">
        {tabs.map(({ id, name, icon }) => {
          const color = id === tab ? 'accent' : 'muted'
          return (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: id === tab }} onPress={() => onTab(id)} style={s.tab}>
              <Icon name={icon} size={26} color={color} />
              <Txt kind={id === tab ? 'bold' : 'text'} color={color} style={s.name}>{name}</Txt>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  menu: { flexDirection: 'row', paddingHorizontal: 10, paddingTop: 9, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  tab: { flex: 1, alignItems: 'center', gap: 3, minHeight: 44 },
  name: { fontSize: 12, lineHeight: 15 },
})
