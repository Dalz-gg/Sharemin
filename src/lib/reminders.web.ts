/** Web ではリマインダー（ローカル通知）を使わないので、何もしません */
export async function requestReminderPermission(): Promise<boolean> {
  return false;
}

export async function syncReminders(): Promise<void> {}
