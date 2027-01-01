// Рисунок текстом, чтобы вставить его в страницу: до слоёв внутри <img> не дотянуться.
// Файлы только наши, из папки public. Не загрузился - пустая строка.
export async function loadSvg(url: string) {
  try {
    const res = await fetch(url)
    const text = await res.text()
    return res.ok && text.startsWith('<svg') ? text : ''
  } catch {
    return ''
  }
}
