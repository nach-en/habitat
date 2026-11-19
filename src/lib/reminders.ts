import type { Habit } from '@/types';
import type { HabitsData, Op } from './ops';
import { toKey } from './dates';

// Lógica pura de recordatorios (HABITAT.md §7). La programación real vive en
// notifications.ts; aquí solo se decide qué programar.

/** Disparo semanal (weekday 1 = domingo … 7 = sábado, como expo-notifications) o diario. */
export type ReminderTrigger = { hour: number; minute: number; weekday?: number };

/** dow propio (0 = lunes … 6 = domingo) → weekday de expo-notifications (1 = domingo). */
export function toExpoWeekday(dow: number): number {
  return ((dow + 1) % 7) + 1;
}

/** 'days': uno por cada día elegido; 'daily' y 'week': uno diario. */
export function reminderTriggers(habit: Habit): ReminderTrigger[] {
  if (!habit.reminderEnabled) return [];
  const [hour = 8, minute = 0] = habit.reminderTime.split(':').map(Number);
  if (habit.frequency === 'days') {
    return [...habit.days].sort((a, b) => a - b).map((d) => ({ hour, minute, weekday: toExpoWeekday(d) }));
  }
  return [{ hour, minute }];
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

/** Huella de lo programado: si no cambia, no hace falta reprogramar. */
export function reminderFingerprint(habit: Habit): string {
  return JSON.stringify([reminderTriggers(habit), reminderContent(habit), reminderCategory(habit) ?? null]);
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
