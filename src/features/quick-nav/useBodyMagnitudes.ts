import { useCallback, useEffect, useState, type RefObject } from 'react'
import {
  interpolateBodySnapshots,
  type BodySnapshotWindow,
} from '@/engine/astronomy/bodyInterpolation'
import type { SkySimulation } from '@/shared/types/sky'

/** 播放中刷新导航星等的间隔。星等变化慢，不必跟播放时钟走。 */
const PLAYBACK_REFRESH_MS = 2000

/**
 * 各天体当前视星等。Worker 快照到达或播放中的定时器触发重算；
 * 重算只在回调里读 ref，不在渲染期间读取。
 */
export function useBodyMagnitudes(options: {
  bodySnapshotRef: RefObject<BodySnapshotWindow | null>
  simulationRef: RefObject<SkySimulation>
  isPlaying: boolean
}) {
  const { bodySnapshotRef, simulationRef, isPlaying } = options
  const [bodyMagnitudes, setBodyMagnitudes] = useState<Record<string, number>>({})
  const refresh = useCallback(() => {
    setBodyMagnitudes(Object.fromEntries(
      interpolateBodySnapshots(bodySnapshotRef.current, simulationRef.current.utcMillis, simulationRef.current.observer)
        .map((body) => [body.id, body.magnitude]),
    ))
  }, [bodySnapshotRef, simulationRef])

  useEffect(() => {
    if (!isPlaying) return
    const timer = window.setInterval(refresh, PLAYBACK_REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [isPlaying, refresh])

  return { bodyMagnitudes, refresh }
}
