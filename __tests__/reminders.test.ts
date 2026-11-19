import {
  COMPLETE_CATEGORY,
  completeTodayOp,
  reminderCategory,
  reminderContent,
  reminderFingerprint,
  reminderTriggers,
  toExpoWeekday,
} from '@/lib/reminders';
import type { Habit } from '@/types';
import { d, habit, logs } from './helpers';

describe('toExpoWeekday', () => {
  it('lunes = 2 … sábado = 7, domingo = 1', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(toExpoWeekday)).toEqual([2, 3, 4, 5, 6, 7, 1]);
  });
});

describe('reminderTriggers', () => {
  it('sin recordatorio, nada', () => {
    expect(reminderTriggers(habit({ reminderEnabled: false }))).toEqual([]);
  });

  it("'daily' y 'week': uno diario", () => {
    const t = [{ hour: 7, minute: 15 }];
    expect(reminderTriggers(habit({ reminderEnabled: true, reminderTime: '07:15' }))).toEqual(t);
    expect(
      reminderTriggers(habit({ reminderEnabled: true, reminderTime: '07:15', frequency: 'week' })),
    ).toEqual(t);
  });

  it("'days': uno por día elegido", () => {
    const h = habit({ reminderEnabled: true, reminderTime: '21:00', frequency: 'days', days: [6, 0, 2] });
    expect(reminderTriggers(h)).toEqual([
      { hour: 21, minute: 0, weekday: 2 }, // lunes
      { hour: 21, minute: 0, weekday: 4 }, // miércoles
      { hour: 21, minute: 0, weekday: 1 }, // domingo
    ]);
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

describe('reminderFingerprint', () => {
  it('cambia con la hora pero no con campos irrelevantes', () => {
    const h = habit({ reminderEnabled: true });
    expect(reminderFingerprint({ ...h, color: '#000000' })).toBe(reminderFingerprint(h));
    expect(reminderFingerprint({ ...h, reminderTime: '09:00' })).not.toBe(reminderFingerprint(h));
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

  it('la huella cambia si cambia la categoría', () => {
    const h = habit({ reminderEnabled: true });
    expect(reminderFingerprint(h)).not.toBe(reminderFingerprint({ ...h, goal: 'quit' }));
  });
});

describe('completeTodayOp', () => {
  const today = d('2026-11-19');
  const data = (h: Habit, l = logs()) => ({ habits: [h], logs: { [h.id]: l }, subtypeLogs: { [h.id]: {} } });

  it('marca hoy', () => {
    expect(completeTodayOp(data(habit({ id: 'a' })), 'a', today)).toEqual({
      kind: 'setLog',
      habitId: 'a',
      day: '2026-11-19',
      done: true,
    });
  });

  it('ya hecho hoy: no desmarca', () => {
    expect(completeTodayOp(data(habit({ id: 'a' }), logs('2026-11-19')), 'a', today)).toBeNull();
  });

  it('hábito a dejar o inexistente: nada', () => {
    expect(completeTodayOp(data(habit({ id: 'a', goal: 'quit' })), 'a', today)).toBeNull();
    expect(completeTodayOp(data(habit({ id: 'a' })), 'b', today)).toBeNull();
  });
});
