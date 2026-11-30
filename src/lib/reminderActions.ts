import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { COMPLETE_ACTION } from './reminders';
import { completeToday } from '@/widget';

/**
 * Botón «Completar» de los recordatorios. En Android, con la app en segundo
 * plano o cerrada, el toque llega a una tarea en segundo plano; con la app
 * abierta, al listener de respuestas. Marcar es idempotente, así que no pasa
 * nada si llegan los dos.
 */

const TASK = 'habitat-reminder-action';

async function handle(response: Notifications.NotificationResponse): Promise<void> {
  if (response.actionIdentifier !== COMPLETE_ACTION) return;
  const { identifier, content } = response.notification.request;
  const habitId = (content.data as { habitId?: unknown } | null)?.habitId;
  await Notifications.dismissNotificationAsync(identifier).catch(() => {});
  if (typeof habitId === 'string') await completeToday(habitId);
}

TaskManager.defineTask<Notifications.NotificationTaskPayload>(TASK, async ({ data }) => {
  if (data && 'actionIdentifier' in data) await handle(data);
});

/** Se llama al arrancar el bundle (index.ts), antes que la app. */
export function registerReminderActions(): void {
  void Notifications.registerTaskAsync(TASK).catch(() => {});
  Notifications.addNotificationResponseReceivedListener((response) => {
    void handle(response);
  });
}
