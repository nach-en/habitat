import { Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  COMPLETE_ACTION,
  COMPLETE_CATEGORY,
  diffReminders,
  planReminders,
  staleReminders,
  type PlannedReminder,
} from './reminders';
import type { HabitsData } from './ops';

// Recordatorios locales (HABITAT.md §7). En web ver notifications.web.ts.

export const remindersSupported = true;

export type PermissionResult = 'granted' | 'denied';

const CHANNEL_ID = 'reminders';
/** Avisos pendientes como mucho: Android admite 500 alarmas por app; iOS, 64 notificaciones. */
const MAX_PENDING = Platform.OS === 'ios' ? 60 : 400;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let channelReady: Promise<void> | null = null;
function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  channelReady ??= Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Recordatorios',
    importance: Notifications.AndroidImportance.HIGH,
  }).then(() => undefined);
  return channelReady;
}

let categoryReady: Promise<void> | null = null;
/** Botón «Completar»: se atiende en segundo plano (reminderActions.ts), sin abrir la app. */
function ensureCategory(): Promise<void> {
  categoryReady ??= Notifications.setNotificationCategoryAsync(COMPLETE_CATEGORY, [
    { identifier: COMPLETE_ACTION, buttonTitle: 'Completar', options: { opensAppToForeground: false } },
  ])
    .then(() => undefined)
    .catch(() => {
      categoryReady = null;
    });
  return categoryReady;
}

async function hasPermission(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Pide permiso si aún no se ha decidido. Se llama al activar un recordatorio, no al abrir la app. */
export async function requestPermission(): Promise<PermissionResult> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  if (!current.canAskAgain) return 'denied';
  await ensureChannel(); // En Android 13+ el diálogo aparece al crear el primer canal.
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted ? 'granted' : 'denied';
}

export function openSystemSettings(): void {
  void Linking.openSettings();
}

async function schedule({ id, habitId, day, at, title, body, category, fingerprint }: PlannedReminder): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title,
      body,
      data: { habitId, day, fingerprint },
      ...(category ? { categoryIdentifier: category } : {}),
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL_ID },
  });
}

/** Como cada día es una notificación distinta, las no atendidas se acumularían. */
async function dismissStale(): Promise<void> {
  const shown = (await Notifications.getPresentedNotificationsAsync()).flatMap(({ request }) => {
    const { habitId, day } = (request.content.data ?? {}) as { habitId?: unknown; day?: unknown };
    return typeof habitId === 'string' && typeof day === 'string' ? [{ id: request.identifier, habitId, day }] : [];
  });
  await Promise.all(staleReminders(shown).map((id) => Notifications.dismissNotificationAsync(id)));
}

// Las operaciones se encadenan para que dos cambios seguidos no se pisen.
let chain: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn);
  chain = next.catch(() => {});
  return next;
}

/** Sincronización en cola sin empezar: si llegan más datos, se usa solo lo último. */
let queued: { data: HabitsData; done: Promise<void> } | null = null;

/**
 * Deja programados exactamente los avisos que tocan según `data` (al marcar,
 * al guardar un hábito, al cargar los datos, al volver a la app y desde el
 * widget). Compara con lo que ya tiene programado el sistema y no toca lo que
 * no ha cambiado; también retira las repeticiones de versiones anteriores.
 */
export function syncReminders(data: HabitsData): Promise<void> {
  if (queued) {
    queued.data = data;
    return queued.done;
  }
  const job = { data, done: Promise.resolve() };
  queued = job;
  job.done = serial(async () => {
    if (queued === job) queued = null;
    const now = new Date();
    const plan = (await hasPermission()) ? planReminders(job.data, now, MAX_PENDING) : [];
    const pending = (await Notifications.getAllScheduledNotificationsAsync()).map(({ identifier, content }) => ({
      id: identifier,
      fingerprint: content.data?.fingerprint,
    }));
    const diff = diffReminders(pending, plan, now);
    await Promise.all(diff.cancel.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
    if (diff.schedule.length > 0) {
      await ensureChannel();
      await ensureCategory();
      await Promise.all(diff.schedule.map(schedule));
    }
    await dismissStale();
  });
  return job.done;
}

/** Cancela todos los recordatorios (al cerrar sesión). */
export function cancelAllReminders(): Promise<void> {
  // Lo que se sincronice después no debe unirse a un trabajo anterior a esta cancelación.
  queued = null;
  return serial(() => Notifications.cancelAllScheduledNotificationsAsync());
}
