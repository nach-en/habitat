import { toKey } from '@/lib/dates';
import { completeTodayOp } from '@/lib/reminders';
import { useHabits } from '@/store/habits';

// El widget solo existe en Android (index.android.tsx); aquí no hace nada.

export function registerWidget() {}

/** Fuera de Android no hay copia del widget: solo funciona con los datos ya cargados. */
export async function completeToday(habitId: string): Promise<void> {
  const s = useHabits.getState();
  const today = new Date();
  if (s.status === 'ready' && s.account && completeTodayOp(s, habitId, today)) s.toggleLog(habitId, toKey(today));
}
