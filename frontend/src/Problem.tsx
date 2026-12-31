export default function Problem({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <main>
      <p role="alert">{text}</p>
      <button onClick={onRetry}>Попробовать ещё раз</button>
    </main>
  )
}
