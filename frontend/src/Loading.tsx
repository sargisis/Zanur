// Пока ждём сервер. Виден не сразу: быстрая загрузка не должна мигать. night - дальше будет ночной экран.
export default function Loading({ night }: { night?: boolean }) {
  return (
    <main className={night ? 'wait wait-night' : 'wait'} role="status" aria-label="Загрузка">
      <span className="logo">Zanur</span>
    </main>
  )
}
