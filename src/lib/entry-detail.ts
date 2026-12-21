import { router } from 'expo-router';

import type { DeviceEvent } from './device-calendar';
import type { Occurrence } from './events';

/**
 * 予定の詳細画面（entry-detail）を開く
 * 照会カレンダー・端末のカレンダーの予定はサーバーに無いので、開く前にここへ置いて渡す
 */
const externals = new Map<string, DeviceEvent>();

export function getExternalEvent(id: string): DeviceEvent | undefined {
  return externals.get(id);
}

/** スペースの予定（くり返す記念日はその年の 1 回分の開始日時も渡す） */
export function openEventDetail(spaceId: string, occurrence: Occurrence, color?: string) {
  router.push({
    pathname: '/space/[spaceId]/entry-detail',
    params: {
      spaceId,
      eventId: occurrence.event.id,
      start: occurrence.start.toISOString(),
      color: color ?? '',
    },
  });
}

/** 照会カレンダー・端末のカレンダーの予定 */
export function openExternalDetail(spaceId: string, event: DeviceEvent, color?: string) {
  externals.set(event.id, event);
  router.push({
    pathname: '/space/[spaceId]/entry-detail',
    params: {
      spaceId,
      externalId: event.id,
      color: color ?? event.color ?? '',
    },
  });
}
