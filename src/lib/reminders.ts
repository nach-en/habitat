import type { DayKey, Habit } from '@/types';
import type { HabitsData, Op } from './ops';
import { addDays, daysBetween, fromKey, startOfDay, toKey } from './dates';
import { isScheduled, weekCount } from './frequency';

// Lógica pura de recordatorios (HABITAT.md §7). La programación real vive en
// notifications.ts; aquí solo se decide qué programar.

/**
 * Días que se dejan programados, hoy incluido. Son avisos sueltos (no una
 * repetición) para poder saltarse los días ya hechos; se rellenan al abrir la
 * app, al marcar y cuando Android redibuja el widget.
 */
export const REMINDER_DAYS = 14;

/** Aviso de un hábito en un día concreto. */
export type PlannedReminder = {
  /** Identificador de la notificación: uno por hábito y día. */
  id: string;
  habitId: string;
  day: DayKey;
  /** Momento del aviso (ms). */
  at: number;
  title: string;
  body: string;
  category: string | undefined;
  /** Huella: si coincide con la de lo programado, no se toca. */
  fingerprint: string;
};

/**
 * ¿Hay que avisar ese día? Solo si toca y no tiene registro (en un hábito a
 * dejar, una recaída); los semanales, hasta cumplir el objetivo de esa semana.
 */
export function needsReminder(habit: Habit, logs: Set<DayKey>, day: Date): boolean {
  if (!habit.reminderEnabled || !isScheduled(habit, day)) return false;
  if (daysBetween(fromKey(habit.createdOn), day) < 0 || logs.has(toKey(day))) return false;
  if (habit.goal === 'build' && habit.frequency === 'week') return weekCount(habit, logs, day) < habit.timesPerWeek;
  return true;
}

/**
 * Avisos desde hoy, por orden, como mucho `limit` (los sistemas limitan los
 * pendientes por app). Incluye los de hoy aunque ya haya pasado su hora.
 */
export function planReminders(data: HabitsData, now: Date, limit: number): PlannedReminder[] {
  const plan: PlannedReminder[] = [];
  for (const habit of data.habits) {
    const logs = data.logs[habit.id] ?? new Set<DayKey>();
    const [hour = 8, minute = 0] = habit.reminderTime.split(':').map(Number);
    const { title, body } = reminderContent(habit);
    const category = reminderCategory(habit);
    for (let i = 0; i < REMINDER_DAYS; i++) {
      const date = addDays(startOfDay(now), i);
      if (!needsReminder(habit, logs, date)) continue;
      const day = toKey(date);
      const at = date.setHours(hour, minute, 0, 0);
      const fingerprint = JSON.stringify([at, title, body, category ?? null]);
      plan.push({ id: `${habit.id}:${day}`, habitId: habit.id, day, at, title, body, category, fingerprint });
    }
  }
  return plan.sort((a, b) => a.at - b.at).slice(0, limit);
}

/**
 * Cambios para pasar de lo programado al plan. No cancela un aviso de hoy cuya
 * hora ya pasó si sigue pendiente (Android puede entregarlo con unos minutos de
 * retraso), ni programa uno que ya no llegaría a tiempo.
 */
export function diffReminders(
  pending: { id: string; fingerprint?: unknown }[],
  plan: PlannedReminder[],
  now: Date,
): { cancel: string[]; schedule: PlannedReminder[] } {
  const wanted = new Map(plan.map((p) => [p.id, p.fingerprint]));
  const kept = new Set(pending.filter((p) => wanted.has(p.id) && wanted.get(p.id) === p.fingerprint).map((p) => p.id));
  return {
    cancel: pending.filter((p) => !kept.has(p.id)).map((p) => p.id),
    schedule: plan.filter((p) => !kept.has(p.id) && p.at > now.getTime()),
  };
}

/** Notificaciones ya mostradas que sobran: de cada hábito solo se deja la del último día. */
export function staleReminders(shown: { id: string; habitId: string; day: DayKey }[]): string[] {
  const last = new Map<string, DayKey>();
  for (const { habitId, day } of shown) {
    if (day > (last.get(habitId) ?? '')) last.set(habitId, day);
  }
  return shown.filter((s) => s.day < (last.get(s.habitId) ?? '')).map((s) => s.id);
}

/** Une nombres: «A», «A o B», «A, B o C». */
function orList(names: string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} o ${names[names.length - 1]}`;
}

/**
 * Cuerpo cuando el hábito no tiene descripción: habla de ese hábito en concreto
 * (su nombre, sus subtipos o su objetivo semanal) en vez de un texto genérico.
 */
export function reminderBody(habit: Habit): string {
  const name = habit.name.trim();
  if (habit.goal === 'quit') return `Un día más sin «${name}». ¡Sigue así!`;
  const subtypes = habit.subtypes.filter((s) => !s.archived).map((s) => s.name.trim());
  if (subtypes.length > 1) return `¿Hoy toca ${orList(subtypes)}?`;
  if (habit.frequency === 'week') {
    const n = habit.timesPerWeek;
    return `¿Hoy toca «${name}»? Tu objetivo: ${n} ${n === 1 ? 'vez' : 'veces'} por semana.`;
  }
  return `¿Ya has hecho «${name}» hoy?`;
}

/** Título = nombre del hábito; cuerpo = su descripción o, si no tiene, `reminderBody`. */
export function reminderContent(habit: Habit): { title: string; body: string } {
  return { title: habit.name, body: habit.description.trim() || reminderBody(habit) };
}

/** Categoría con el botón «Completar» (no en hábitos a dejar: marcar sería una recaída). */
export const COMPLETE_CATEGORY = 'habit_complete';
export const COMPLETE_ACTION = 'complete';

export function reminderCategory(habit: Habit): string | undefined {
  return habit.goal === 'quit' ? undefined : COMPLETE_CATEGORY;
}

/**
 * Operación del botón «Completar»: marca hoy como hecho. Nunca desmarca
 * (pulsarlo dos veces no deshace) y no aplica a hábitos a dejar ni borrados.
 */
export function completeTodayOp(data: HabitsData, habitId: string, today: Date): Op | null {
  const habit = data.habits.find((h) => h.id === habitId);
  if (!habit || habit.goal === 'quit') return null;
  const day = toKey(today);
  if (data.logs[habitId]?.has(day)) return null;
  return { kind: 'setLog', habitId, day, done: true };
}
