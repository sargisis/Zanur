// Как поставить Zanur на экран «Домой». Открыли уже с иконки или с компьютера - подсказка не нужна.
const installed =
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent)
const android = /Android/.test(navigator.userAgent)

export const installHint = installed
  ? ''
  : iphone
    ? 'Поставь Zanur на экран «Домой»: «Поделиться», потом «На экран Домой».'
    : android
      ? 'Поставь Zanur на главный экран: меню браузера, потом «Установить приложение».'
      : ''
