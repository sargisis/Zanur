import type { ReactNode } from 'react'
import { picture } from './api'

// Страница для гостя. Ссылки #register и #login открывают форму, за это отвечает App.
// Примеры взяты из первого курса: список курсов сервер отдаёт только после входа.
export default function Landing() {
  return (
    <main className="landing">
      <header className="row">
        <span className="logo">Zanur</span>
        <a href="#login">Войти</a>
      </header>

      <section className="half">
        <img src={picture('uk-ru', 'station')} alt="" />
        <div className="half-text">
          <h1>Одно чужое слово - и тебя раскроют</h1>
          <p>
            Zanur учит языкам через истории. Ты приезжаешь в чужую страну под чужим именем и отвечаешь незнакомцам
            так, чтобы тебе поверили.
          </p>
          <Start />
        </div>
      </section>

      <section className="pair white">
        <div>
          <h2>Похожие слова врут</h2>
          <p>
            У каждого языка свои ловушки. В украинском «неділя» - это воскресенье, а не неделя. Программа замечает такие
            слова и сразу объясняет разницу.
          </p>
        </div>
        <div className="panel">
          <p className="npc" lang="uk">І як довго ви тут будете?</p>
          <p className="tiles" lang="uk">
            <span className="tile picked">один</span>
            <span className="tile picked bad">неділю</span>
          </p>
          <div className="result bad">
            <h3>Легенда трещит</h3>
            <p>«Неділя» - это воскресенье. А неделя по-украински - «тиждень».</p>
          </div>
        </div>
      </section>

      <section className="pair">
        <div>
          <h2>Слово вернётся, когда ты начнёшь его забывать</h2>
          <p>Лёгкие слова приходят реже, трудные чаще. Одна сцена и повторение занимают минут десять.</p>
        </div>
        <dl className="facts">
          <Fact name={<span lang="uk">дякую</span>}>через 8 дней</Fact>
          <Fact name={<span lang="uk">валіза</span>}>через 3 дня</Fact>
          <Fact name={<span lang="uk">тиждень</span>}>сегодня</Fact>
        </dl>
      </section>

      <section className="half night">
        <img src={picture('uk-ru', 'train')} alt="" />
        <div className="half-text">
          <h2>Поезд уже идёт. В купе кто-то есть</h2>
          <p>Первая история украинская: ночной поезд во Львов. Другие языки появятся позже.</p>
          <Start />
        </div>
      </section>

      <footer className="muted small">Zanur. Языки через истории</footer>
    </main>
  )
}

const Start = () => <a className="button" href="#register">Начать историю</a>

// Строка «название - значение». Такие же строки в настройках.
export function Fact({ name, children }: { name: ReactNode; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  )
}
