import { useState } from 'react'
import { Keyboard } from 'react-native'
import { deleteAccount } from './api'
import Cover from './Cover'
import { Paper, PaperField } from './Paper'
import { night, Palette } from './theme'
import { Button, Txt } from './ui'
import { useBack } from './useBack'

// Сначала вопрос, потом пароль: случайным нажатием аккаунт не стереть.
export default function DeleteAccount({ onDeleted, onBack }: { onDeleted: () => void; onBack: () => void }) {
  const [sure, setSure] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useBack(onBack)

  async function submit() {
    if (busy) return
    if (!password) return setError('Напиши пароль')
    Keyboard.dismiss()
    setBusy(true)
    setError('')
    try {
      await deleteAccount(password)
      onDeleted()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Palette value={night}>
      <Cover live image="train" part={sure ? 0.5 : 0.64}>
        <Txt kind="title">Удалить паспорт?</Txt>
        <Txt>Пропадут почта, все слова и печати, и здесь, и на сайте. Вернуть их не получится. Из резервных копий данные уйдут примерно через две недели.</Txt>
        {sure && (
          <Paper>
            {/* Enter на клавиатуре не удаляет: только кнопка. */}
            <PaperField
              label="Пароль"
              note="Чтобы никто не удалил паспорт за тебя"
              error={error}
              secureTextEntry
              autoComplete="current-password"
              returnKeyType="done"
              value={password}
              onChangeText={setPassword}
            />
          </Paper>
        )}
        <Button title="Оставить паспорт" disabled={busy} onPress={onBack} />
        <Button kind="dangerLink" title="Удалить навсегда" disabled={busy} onPress={sure ? submit : () => setSure(true)} />
      </Cover>
    </Palette>
  )
}
