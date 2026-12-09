/**
 * 定位过程到提示条的映射：请求中常驻显示，拒绝/失败只在落回默认城市（上海）时提示，
 * 用户主动换城后自动清除。动作提示（搜索失败、地平以下）不进这条通道。
 */
import { useCallback, useState } from 'react'
import { useT } from '@/i18n'
import type { LocateStatus, ResolvedObserver } from './useObserver'

const NOTICE_BY_STATUS = {
  locating: 'location.locating',
  denied: 'location.denied',
  unavailable: 'location.unavailable',
} as const

function noticeKeyFor(status: LocateStatus, fellBackToShanghai: boolean) {
  if (status === 'pending') return 'locating'
  if (!fellBackToShanghai) return null
  return status === 'denied' || status === 'unavailable' ? status : null
}

export function useLocationNotice(observer: ResolvedObserver, locateStatus: LocateStatus) {
  const t = useT()
  const [dismissed, setDismissed] = useState<string | null>(null)
  const noticeKey = noticeKeyFor(locateStatus, observer.id === 'shanghai' && !observer.custom)
  const locationNotice = noticeKey && noticeKey !== dismissed
    ? t(NOTICE_BY_STATUS[noticeKey])
    : null
  const dismissLocationNotice = useCallback(() => setDismissed(noticeKey), [noticeKey])

  return { locationNotice, dismissLocationNotice }
}
