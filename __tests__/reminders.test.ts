import {
  COMPLETE_CATEGORY,
  completeTodayOp,
  diffReminders,
  needsReminder,
  planReminders,
  REMINDER_DAYS,
  reminderCategory,
  reminderContent,
  staleReminders,
} from '@/lib/reminders';
import type { Habit } from '@/types';
import { d, habit, logs } from './helpers';

// 2026-11-16 es lunes. Ahora = jueves 2026-11-19 a las 12:00.
const now = new Date(2026, 10, 19, 12, 0);
const dataOf = (h: Habit, l = logs()) => ({ habits: [h], logs: { [h.id]: l }, subtypeLogs: { [h.id]: {} } });
const reminded = (o: Partial<Habit> = {}) => habit({ reminderEnabled: true, reminderTime: '20:00', ...o });
const days = (h: Habit, l = logs()) => planReminders(dataOf(h, l), now, 400).map((p) => p.day);

describe('needsReminder', () => {
  it('no avisa si está apagado, hecho, no toca o aún no ha empezado', () => {
    const today = d('2026-11-19');
    expect(needsReminder(reminded(), logs(), today)).toBe(true);
    expect(needsReminder(reminded({ reminderEnabled: false }), logs(), today)).toBe(false);
    expect(needsReminder(reminded(), logs('2026-11-19'), today)).toBe(false);
    expect(needsReminder(reminded({ frequency: 'days', days: [0] }), logs(), today)).toBe(false);
    expect(needsReminder(reminded({ createdOn: '2026-11-20' }), logs(), today)).toBe(false);
  });

  it('hábito a dejar: avisa salvo el día de una recaída, también el semanal', () => {
    const h = reminded({ goal: 'quit', frequency: 'week', timesPerWeek: 1 });
    expect(needsReminder(h, logs('2026-11-17'), d('2026-11-19'))).toBe(true);
    expect(needsReminder(h, logs('2026-11-19'), d('2026-11-19'))).toBe(false);
  });
});

describe('planReminders', () => {
  it('diario: los próximos 14 días a su hora; hecho hoy, empieza mañana', () => {
    const plan = planReminders(dataOf(reminded()), now, 400);
    expect(plan).toHaveLength(REMINDER_DAYS);
    expect(plan[0]).toMatchObject({ id: 'h1:2026-11-19', at: new Date(2026, 10, 19, 20, 0).getTime() });
    expect(plan[13]?.day).toBe('2026-12-02');
    expect(days(reminded(), logs('2026-11-19'))[0]).toBe('2026-11-20');
  });

  it("'days': solo los días elegidos", () => {
    expect(days(reminded({ frequency: 'days', days: [0, 3] }))).toEqual([
      '2026-11-19',
      '2026-11-23',
      '2026-11-26',
      '2026-11-30',
    ]);
  });

  it('semanal: con la semana cumplida, no avisa hasta el lunes', () => {
    const h = reminded({ frequency: 'week', timesPerWeek: 2 });
    expect(days(h, logs('2026-11-16'))[0]).toBe('2026-11-19');
    expect(days(h, logs('2026-11-16', '2026-11-18'))[0]).toBe('2026-11-23');
  });

  it('con límite, se queda con los más próximos de todos los hábitos', () => {
    const a = reminded({ id: 'a' });
    const b = reminded({ id: 'b', reminderTime: '21:00' });
    const plan = planReminders({ habits: [b, a], logs: {}, subtypeLogs: {} }, now, 3);
    expect(plan.map((p) => p.id)).toEqual(['a:2026-11-19', 'b:2026-11-19', 'a:2026-11-20']);
  });
});

describe('diffReminders', () => {
  const plan = planReminders(dataOf(reminded()), now, 400);

  it('sin cambios no hace nada; al marcar hoy cancela solo lo de hoy y al desmarcar vuelve', () => {
    expect(diffReminders(plan, plan, now)).toEqual({ cancel: [], schedule: [] });
    const done = planReminders(dataOf(reminded(), logs('2026-11-19')), now, 400);
    expect(diffReminders(plan, done, now)).toEqual({ cancel: ['h1:2026-11-19'], schedule: [] });
    expect(diffReminders(done, plan, now).schedule.map((p) => p.day)).toEqual(['2026-11-19']);
  });

  it('pasada la hora de hoy: respeta el que sigue pendiente y no programa otro', () => {
    const later = new Date(2026, 10, 19, 20, 1);
    expect(diffReminders(plan, plan, later).cancel).toEqual([]);
    expect(diffReminders(plan.slice(1), plan, later).schedule).toEqual([]);
  });

  it('cambiar la hora o el texto reprograma', () => {
    const moved = planReminders(dataOf(reminded({ reminderTime: '21:00' })), now, 400);
    expect(diffReminders(plan, moved, now).cancel).toHaveLength(REMINDER_DAYS);
    expect(diffReminders(plan, moved, now).schedule).toHaveLength(REMINDER_DAYS);
    const recolored = planReminders(dataOf(reminded({ color: '#000000' })), now, 400);
    expect(diffReminders(plan, recolored, now)).toEqual({ cancel: [], schedule: [] });
  });

  it('cancela las repeticiones de versiones anteriores, sin huella', () => {
    expect(diffReminders([{ id: 'uuid' }], plan, now).cancel).toEqual(['uuid']);
  });
});

describe('staleReminders', () => {
  it('deja la última de cada hábito', () => {
    const shown = [
      { id: '1', habitId: 'a', day: '2026-11-18' },
      { id: '2', habitId: 'a', day: '2026-11-19' },
      { id: '3', habitId: 'b', day: '2026-11-17' },
    ];
    expect(staleReminders(shown)).toEqual(['1']);
  });
});

describe('reminderContent', () => {
  it('título = nombre; cuerpo = descripción o texto por defecto', () => {
    expect(reminderContent(habit({ name: 'Leer', description: '20 páginas' }))).toEqual({
      title: 'Leer',
      body: '20 páginas',
    });
    expect(reminderContent(habit({ name: 'Leer', description: '  ' })).body).toBe('¿Ya has hecho «Leer» hoy?');
  });

  it('sin descripción habla del hábito: subtipos activos u objetivo semanal', () => {
    const subtypes = [
      { id: '1', name: 'Gym' },
      { id: '2', name: 'Pádel' },
      { id: '3', name: 'Natación', archived: true },
      { id: '4', name: 'HIIT' },
    ];
    expect(reminderContent(habit({ name: 'Ejercicio', subtypes })).body).toBe('¿Hoy toca Gym, Pádel o HIIT?');
    expect(reminderContent(habit({ name: 'Ejercicio', subtypes: subtypes.slice(0, 1) })).body).toBe(
      '¿Ya has hecho «Ejercicio» hoy?',
    );
    expect(reminderContent(habit({ name: 'Correr', frequency: 'week', timesPerWeek: 3 })).body).toBe(
      '¿Hoy toca «Correr»? Tu objetivo: 3 veces por semana.',
    );
    expect(reminderContent(habit({ name: 'Correr', frequency: 'week', timesPerWeek: 1 })).body).toBe(
      '¿Hoy toca «Correr»? Tu objetivo: 1 vez por semana.',
    );
  });
});

describe('reminderContent · hábito a dejar', () => {
  it('sin descripción, ánimo con su nombre', () => {
    expect(reminderContent(habit({ goal: 'quit', name: 'Fumar' }))).toEqual({
      title: 'Fumar',
      body: 'Un día más sin «Fumar». ¡Sigue así!',
    });
  });
});

describe('reminderCategory', () => {
  it('«Completar» solo en hábitos a hacer', () => {
    expect(reminderCategory(habit())).toBe(COMPLETE_CATEGORY);
    expect(reminderCategory(habit({ goal: 'quit' }))).toBeUndefined();
  });
});

describe('completeTodayOp', () => {
  const today = d('2026-11-19');

  it('marca hoy', () => {
    expect(completeTodayOp(dataOf(habit({ id: 'a' })), 'a', today)).toEqual({
      kind: 'setLog',
      habitId: 'a',
      day: '2026-11-19',
      done: true,
    });
  });

  it('ya hecho hoy: no desmarca', () => {
    expect(completeTodayOp(dataOf(habit({ id: 'a' }), logs('2026-11-19')), 'a', today)).toBeNull();
  });

  it('hábito a dejar o inexistente: nada', () => {
    expect(completeTodayOp(dataOf(habit({ id: 'a', goal: 'quit' })), 'a', today)).toBeNull();
    expect(completeTodayOp(dataOf(habit({ id: 'a' })), 'b', today)).toBeNull();
  });
});
