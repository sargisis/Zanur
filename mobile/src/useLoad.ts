import { useCallback, useEffect, useState } from 'react'

// Загружает данные при открытии экрана. reload() запрашивает их заново.
// key меняется, когда загружать нужно уже другое.
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<Error>()

  const reload = useCallback(async () => {
    try {
      setData(await load())
      setError(undefined)
    } catch (e) {
      setError(e as Error)
    }
    // load создаётся заново при каждой отрисовке, поэтому следим только за key.
  }, [key])

  useEffect(() => {
    reload()
  }, [reload])

  return { data, error, reload }
}
