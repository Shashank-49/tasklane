import { useCallback, useEffect, useState } from 'react'
import { SIDEBAR_KEY } from '#/lib/constants'

/**
 * Desktop sidebar collapsed/expanded state, remembered across sessions.
 *
 * Starts expanded and only collapses after mount if that's what was stored —
 * the server has no way to know the preference, so rendering the stored value
 * immediately would mismatch during hydration.
 */
export function useSidebar() {
  const [isCollapsed, setIsCollapsed] = useState(false)

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_KEY) === 'true')
        setIsCollapsed(true)
    } catch {
      /* storage unavailable — stay expanded */
    }
  }, [])

  const toggleCollapsed = useCallback(() => {
    setIsCollapsed((current) => {
      const next = !current
      try {
        window.localStorage.setItem(SIDEBAR_KEY, String(next))
      } catch {
        /* storage unavailable — the choice just won't persist */
      }
      return next
    })
  }, [])

  return { isCollapsed, toggleCollapsed }
}
