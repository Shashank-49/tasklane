import { useCallback, useState } from 'react'

interface ConfirmState<T> {
  open: boolean
  payload: T | null
}

/**
 * Drives a ConfirmDialog: `ask(payload)` opens it, `payload` tells the dialog
 * what it's confirming, and `close()` dismisses it.
 */
export function useConfirm<T = number>() {
  const [state, setState] = useState<ConfirmState<T>>({
    open: false,
    payload: null,
  })

  const ask = useCallback((payload: T) => setState({ open: true, payload }), [])
  const close = useCallback(() => setState({ open: false, payload: null }), [])

  return { ...state, ask, close }
}
