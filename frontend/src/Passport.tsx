import { picture, type Course } from './api'

type Props = { course: Course; scene: string; believed: boolean }

// Чужой паспорт в конце сцены. Штамп падает на него с размаху, движение описано в style.css.
export default function Passport({ course, scene, believed }: Props) {
  const { name, job, city, portrait } = course.hero
  return (
    <section className="passport" aria-label="Паспорт">
      <img src={picture(course.id, portrait)} alt="" />
      <div>
        <strong>{name}</strong>
        <span>{job}</span>
        <span>{city}</span>
      </div>
      <p className={believed ? 'stamp' : 'stamp doubt'}>
        <strong>{scene}</strong>
        <span>{believed ? 'Поверили' : 'Под вопросом'}</span>
      </p>
    </section>
  )
}
