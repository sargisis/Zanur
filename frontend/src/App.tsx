import { useState } from 'react'
import { getCourses } from './api'
import Home from './Home'
import ReviewScreen from './ReviewScreen'
import SceneScreen from './SceneScreen'
import { useLoad } from './useLoad'
import Problem from './Problem'

type Screen = { name: 'home' } | { name: 'scene'; id: string } | { name: 'review' }

export default function App() {
  const { data: courses, error, reload } = useLoad(getCourses, 'courses')
  const [screen, setScreen] = useState<Screen>({ name: 'home' })

  if (error) return <Problem text={error} onRetry={reload} />
  if (!courses) return null

  const course = courses[0] // выбор курса появится вместе со вторым курсом
  const goHome = () => setScreen({ name: 'home' })

  if (screen.name === 'scene') return <SceneScreen course={course} id={screen.id} onHome={goHome} />
  if (screen.name === 'review') return <ReviewScreen course={course} onHome={goHome} />
  return (
    <Home
      course={course}
      onScene={(id) => setScreen({ name: 'scene', id })}
      onReview={() => setScreen({ name: 'review' })}
    />
  )
}
