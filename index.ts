// Entrada del bundle: registra el widget de Android y el botón «Completar» de los
// recordatorios antes de arrancar expo-router, para atenderlos sin la app abierta.
import { registerWidget } from './src/widget';
import { registerReminderActions } from './src/lib/reminderActions';
import 'expo-router/entry';

registerWidget();
registerReminderActions();
