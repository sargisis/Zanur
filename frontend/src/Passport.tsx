import { picture, type Course } from './api'

type Props = { course: Course; scene: string; believed: boolean; home: boolean; name?: string }

// Чужой паспорт в конце сцены. Штамп падает на него с размаху, движение описано в style.css.
// В финале человек называет своё имя: чужое зачёркнуто, рядом вписано настоящее.
export default function Passport({ course, scene, believed, home, name }: Props) {
  const { hero } = course
  return (
    <section className="passport" aria-label="Паспорт">
      <img src={picture(course.id, hero.portrait)} alt="" />
      <div>
        {name ? <s>{hero.name}</s> : <strong>{hero.name}</strong>}
        {name ? <strong>{name}</strong> : <span>{hero.job}</span>}
        <span>{!name && hero.city}</span>
      </div>
      <p className={believed ? 'stamp' : 'stamp doubt'}>
        <strong>{scene}</strong>
        <span>{home ? 'Дома' : believed ? 'Поверили' : 'Под вопросом'}</span>
      </p>
    </section>
  )
}
