import type { ReactNode } from 'react'
import { picture } from './api'

type Props = { image: 'train' | 'station'; title: string; text: string; children: ReactNode }

// Служебный экран: рисунок, заголовок, фраза и кнопки. Устроен как вход, поэтому класс auth общий.
export default function Notice({ image, title, text, children }: Props) {
  return (
    <main className="split auth">
      <img className="picture" src={picture('uk-ru', image)} alt="" />
      <div className="content">
        <div>
          <h1>{title}</h1>
          <p className="muted" role="status">{text}</p>
        </div>
        {children}
      </div>
    </main>
  )
}
