/**
 * Notification layer — Capacitor LocalNotifications (native Android/iOS)
 * with Web Notification API fallback for browser.
 *
 * Public API
 * ----------
 * notifications.requestPermission()          → ask POST_NOTIFICATIONS (Android 13+)
 * notifications.syncServiceNotifications()   → post/cancel status-bar notifications
 *                                              to match current due/urgent schedules.
 *                                              Idempotent — safe to call on every
 *                                              storage-updated event.
 * notifications.cancelForSchedule(id)        → immediately cancel one notification
 *                                              (sync handles this automatically too)
 */

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { LocalNotificationSchema } from '@capacitor/local-notifications';
import { Vehicle, ServiceSchedule, AppSettings } from './storage';
import { calcServiceStatus } from './serviceStatus';
import { SERVICE_LABELS } from './constants';

// ─── Constants ───────────────────────────────────────────────────────────────

const CHANNEL_ID = 'jadwal_servis';

/**
 * Maps scheduleId (UUID string) → Capacitor notification ID (integer).
 * Persisted in localStorage so the app can cancel existing notifications
 * across restarts without re-scanning the status bar.
 */
const NOTIF_MAP_KEY = 'jgo_notif_map';

// ─── Helpers ─────────────────────────────────────────────────────────────────

export const isNative = (): boolean => Capacitor.isNativePlatform();

/**
 * Derive a stable, positive 32-bit integer from a UUID string.
 * Uses the first 8 hex characters — collision probability is negligible
 * for the small number of schedules a user will have.
 */
function uuidToInt(uuid: string): number {
  const hex = uuid.replace(/-/g, '').slice(0, 8);
  return (parseInt(hex, 16) >>> 0) || 1; // unsigned 32-bit, never 0
}

function getNotifMap(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(NOTIF_MAP_KEY) || '{}');
  } catch {
    return {};
  }
}

function setNotifMap(map: Record<string, number>): void {
  localStorage.setItem(NOTIF_MAP_KEY, JSON.stringify(map));
}

/** Create (or update) the Android notification channel — idempotent. */
async function ensureChannel(): Promise<void> {
  await LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: 'Jadwal Servis',
    description: 'Notifikasi servis kendaraan yang sudah jatuh tempo',
    importance: 4,   // IMPORTANCE_HIGH — shows heads-up popup
    visibility: 1,   // VISIBILITY_PUBLIC
    vibration: true,
    lights: true,
    lightColor: '#f59e0b',
  });
}

// ─── Public API ───────────────────────────────────────────────────────────────

export const notifications = {
  /**
   * Request POST_NOTIFICATIONS permission (Android 13+) or Web Notification
   * permission. Returns true if granted.
   */
  requestPermission: async (): Promise<boolean> => {
    if (isNative()) {
      const cur = await LocalNotifications.checkPermissions();
      if (cur.display === 'granted') return true;
      const res = await LocalNotifications.requestPermissions();
      return res.display === 'granted';
    }
    if (!('Notification' in window)) return false;
    return (await Notification.requestPermission()) === 'granted';
  },

  /**
   * Synchronise status-bar notifications with the current service state.
   *
   * Rules:
   *   • One notification per schedule with status 'due' or 'urgent'.
   *   • Notifications are marked `ongoing: true` — they persist in the
   *     Android notification shade until the app explicitly cancels them
   *     (i.e. after the user records the service).
   *   • Schedules that return to 'ok' or 'warning' have their notifications
   *     cancelled automatically.
   *   • If notificationsEnabled is false, all outstanding notifications are
   *     cancelled.
   *
   * Safe to call on every storage-updated event — skips schedules that
   * already have a live notification.
   */
  syncServiceNotifications: async (
    vehicles: Vehicle[],
    schedules: ServiceSchedule[],
    settings: AppSettings,
  ): Promise<void> => {
    // ── Notifications disabled → cancel everything ──────────────────────────
    if (!settings.notificationsEnabled) {
      const map = getNotifMap();
      const ids = Object.values(map).map(id => ({ id }));
      if (ids.length > 0) {
        if (isNative()) await LocalNotifications.cancel({ notifications: ids });
        setNotifMap({});
      }
      return;
    }

    // ── Permission check ────────────────────────────────────────────────────
    if (isNative()) {
      await ensureChannel();
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return;
    } else {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
    }

    const map = getNotifMap();

    // ── Compute which schedules are currently due/urgent ────────────────────
    const dueIds = new Set<string>();
    for (const vehicle of vehicles) {
      const vSched = schedules.filter(s => s.vehicleId === vehicle.id && s.isActive);
      for (const s of vSched) {
        const { status } = calcServiceStatus(s, vehicle.currentOdometer, settings);
        if (status === 'due' || status === 'urgent') dueIds.add(s.id);
      }
    }

    // ── Cancel notifications for schedules that are no longer due ───────────
    const cancelList: { id: number }[] = [];
    for (const [sid, nid] of Object.entries(map)) {
      if (!dueIds.has(sid)) {
        cancelList.push({ id: nid });
        delete map[sid];
      }
    }
    if (cancelList.length > 0 && isNative()) {
      await LocalNotifications.cancel({ notifications: cancelList });
    }

    // ── Post notifications for newly due schedules ──────────────────────────
    const toPost: LocalNotificationSchema[] = [];

    for (const scheduleId of dueIds) {
      if (map[scheduleId]) continue; // notification already in status bar

      const schedule = schedules.find(s => s.id === scheduleId);
      const vehicle = vehicles.find(v => v.id === schedule?.vehicleId);
      if (!schedule || !vehicle) continue;

      const notifId = uuidToInt(scheduleId);
      const label =
        schedule.serviceType === 'custom'
          ? (schedule.customName ?? 'Servis')
          : SERVICE_LABELS[schedule.serviceType];

      const { odoDiff } = calcServiceStatus(schedule, vehicle.currentOdometer, settings);
      const body =
        odoDiff <= 0
          ? `${vehicle.name} — terlambat ${Math.abs(odoDiff).toLocaleString('id-ID')} km`
          : `${vehicle.name} — sisa ${odoDiff.toLocaleString('id-ID')} km`;

      toPost.push({
        id: notifId,
        title: `Saatnya Servis: ${label}`,
        body,
        channelId: CHANNEL_ID,
        // Passed back in localNotificationActionPerformed for tap-to-navigate
        extra: { vehicleId: vehicle.id, scheduleId },
        // ongoing: true → stays in the notification shade until the app
        // cancels it. Cannot be swiped away by the user.
        ongoing: true,
        autoCancel: false,
        smallIcon: 'ic_notification',
        iconColor: '#f59e0b',
      });

      map[scheduleId] = notifId;
    }

    if (toPost.length > 0) {
      if (isNative()) {
        await LocalNotifications.schedule({ notifications: toPost });
      } else {
        // Browser fallback — one-shot Web Notification (not persistent)
        for (const n of toPost) {
          new Notification(n.title!, { body: n.body, icon: '/pwa-192x192.png' });
        }
      }
    }

    setNotifMap(map);
  },

  /**
   * Immediately cancel the status-bar notification for a single schedule.
   *
   * This is an optional fast path — syncServiceNotifications() will also
   * cancel it on the next storage-updated event (which fires automatically
   * after recording a service).
   */
  cancelForSchedule: async (scheduleId: string): Promise<void> => {
    const map = getNotifMap();
    const notifId = map[scheduleId];
    if (!notifId) return;
    if (isNative()) {
      await LocalNotifications.cancel({ notifications: [{ id: notifId }] });
    }
    delete map[scheduleId];
    setNotifMap(map);
  },
};
