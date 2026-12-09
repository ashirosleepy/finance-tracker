import { useCallback, useEffect, useRef, useState } from 'react'

// Chạy hàm tải dữ liệu của trang khi vào trang (và khi `deps` đổi), bắt lỗi thay vì để
// trang kẹt ở "Đang tải..." mãi.
//   const { error, loading, reload } = useLoader(load)
//   ...
//   <LoadError error={error} onRetry={reload} />
export function useLoader(loadFn, deps = []) {
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const fnRef = useRef(loadFn)
  fnRef.current = loadFn

  const reload = useCallback(async () => {
    setError(null)
    try {
      await fnRef.current()
    } catch (err) {
      console.error(err)
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload() }, deps)

  return { error, loading, reload }
}
