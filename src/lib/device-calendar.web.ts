/** Web 版：端末のカレンダーは読めないので、何もしません */
import type { DeviceCalendarInfo, DeviceCalendarSupport, DeviceEvent } from './device-calendar';

export type { DeviceCalendarInfo, DeviceCalendarSupport, DeviceEvent } from './device-calendar';

export function deviceCalendarSupport(): DeviceCalendarSupport {
  return 'web';
}

export async function hasDeviceCalendarPermission(): Promise<boolean> {
  return false;
}

export async function requestDeviceCalendarPermission(): Promise<boolean> {
  return false;
}

export async function listDeviceCalendars(): Promise<DeviceCalendarInfo[]> {
  return [];
}

export async function fetchDeviceEvents(): Promise<DeviceEvent[]> {
  return [];
}
