import { useSyncExternalStore } from 'react'

// Some browsers, such as Safari on iPhone, can't do this. The exam fills the window either way.
export const canFullScreen = document.fullscreenEnabled

export const enterFullScreen = () => void (canFullScreen && document.documentElement.requestFullscreen().catch(() => {}))
export const leaveFullScreen = () => void (document.fullscreenElement && document.exitFullscreen().catch(() => {}))

function subscribe(listener: () => void) {
  document.addEventListener('fullscreenchange', listener)
  return () => document.removeEventListener('fullscreenchange', listener)
}

export const useIsFullScreen = () => useSyncExternalStore(subscribe, () => !!document.fullscreenElement)
