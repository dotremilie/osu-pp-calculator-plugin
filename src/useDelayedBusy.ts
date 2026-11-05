import { useEffect, useState } from 'react'

function useDelayedBusy(active: boolean, delay = 200): boolean {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!active) {
      setVisible(false)
      return
    }

    const timer = window.setTimeout(() => setVisible(true), delay)
    return () => window.clearTimeout(timer)
  }, [active, delay])

  return active && visible
}

export default useDelayedBusy
