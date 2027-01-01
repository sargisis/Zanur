// Слова при числе: 1 слово, 2 слова, 5 слов.
export function plural(n: number, one: string, few: string, many: string) {
  const ten = n % 10
  const hundred = n % 100
  if (ten === 1 && hundred !== 11) return one
  return ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? few : many
}

// Когда вернётся карточка. due - секунды Unix. Дни считаем по календарю, а не по 24 часа.
export function when(due: number) {
  const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const days = Math.round((day(new Date(due * 1000)) - day(new Date())) / 86_400_000)
  if (days <= 0) return 'сегодня'
  if (days === 1) return 'завтра'
  return `через ${days} ${plural(days, 'день', 'дня', 'дней')}`
}
