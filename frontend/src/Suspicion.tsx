// Шкала подозрения: четыре деления, красные заполнены.
export default function Suspicion({ level }: { level: number }) {
  return (
    <span className={level > 0 ? 'suspicion on' : 'suspicion'} role="img" aria-label={`Подозрение: ${level} из 4`}>
      Подозрение
      {[1, 2, 3, 4].map((n) => (
        <i key={n} className={n <= level ? 'full' : ''} />
      ))}
    </span>
  )
}
