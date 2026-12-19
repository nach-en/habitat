# Decisiones

Decisiones no especificadas en `HABITAT.md`, por hito.

## Hito 1 · Esqueleto

- **Versiones**: Expo SDK 57, React Native 0.86, React 19.2, TypeScript 6. Se añade `noUncheckedIndexedAccess` además de `strict`.
- **TypeScript 6** ya no incluye `@types/*` automáticamente: `tsconfig.json` declara `"types": ["jest"]`, y `css.d.ts` declara los imports de `.css`.
- **NativeWind 4.2.7** (estable, Tailwind 3). La v5 sigue en release candidate.
- **Modo oscuro**: los colores de tema son variables CSS en `global.css` que cambian con `@media (prefers-color-scheme: dark)`, así que las clases (`bg-bg`, `text-muted`…) siguen al sistema solas. `tailwind.config.js` usa `darkMode: 'class'` porque con `'media'` css-interop lanza un error en web. Para colores que no pasan por clases (Skia, colores por hábito) se usa `useTokens()` de `src/theme/tokens.ts`.
- **Rutas** en `app/` en la raíz (como en la spec), no en `src/app/`. Alias `@/` → `src/`.
- **Iconos**: Ionicons (`@expo/vector-icons`). Las 7 claves guardadas en BD son `water, run, book, leaf, moon, barbell, heart`.
- **Fuente**: `@expo-google-fonts/bricolage-grotesque` (archivos incluidos en el paquete, funciona sin red). La pantalla de bienvenida se mantiene hasta que carga la fuente.
- **Tipos**: el modelo de la app usa camelCase (`createdOn`, `timesPerWeek`…); el mapeo desde/hacia snake_case de Supabase se hará en el hito 5.
- **Identificador de app**: `com.nachen.habitat` (provisional, cámbialo si quieres otro).
- **Datos de ejemplo**: 3 hábitos (uno de cada frecuencia) con registros deterministas, en memoria, en `src/store/habits.ts`.
- **Fondo de tarjeta**: el "color al 6 % sobre la superficie" se calcula como color sólido mezclado (`blend`) en lugar de una capa con transparencia.
- **Verificación**: Xcode 26.3 necesita la plataforma iOS 26.x, que no está instalada (solo hay simuladores de iOS 17). El hito 1 se verificó en web (`expo start --web`).

## Hito 2 · Lógica pura

- Se añade **`src/lib/frequency.ts`** (no estaba en la estructura) con `isScheduled`, `weekCount`, `isDueToday` y `todayCounts`, que usan tanto `streaks.ts` como `grid.ts` y la cabecera.
- `cellState` está en `grid.ts`. Devuelve el estado base; el borde de "hoy" lo decide quien dibuja.
- Los **registros en días no programados** (tipo `days`) se dibujan como `done` pero no suman a la racha ni la rompen.
- Los **registros anteriores a `created_on`** se ignoran (celda `before`, no cuentan en rachas).
- **Semana de creación** (tipo `week`): solo cuentan los días desde `created_on`. Si no llega al objetivo no suma, pero como es la primera semana tampoco "rompe" nada.
- **Contador de cabecera** ("hechos hoy / pendientes hoy"): `daily`/`days` cuentan si hoy está programado; `week` cuenta si ya se hizo hoy o aún no se ha alcanzado el objetivo semanal. Los hábitos creados en el futuro no cuentan.
- **Toques en la cuadrícula**: `cellAt` asigna los toques en el hueco entre celdas a la celda anterior (más fácil de acertar en un canvas denso).
- Los tests usan fechas fijas (hoy = miércoles 2026-10-07) y pasan con distintas zonas horarias (UTC, Los Ángeles, Auckland).

## Hito 3 · Tarjeta y cuadrícula

- **Skia en web**: `HabitGrid.web.tsx` carga CanvasKit en diferido (`WithSkiaWeb`) antes de importar `HabitGridCanvas`; en nativo `HabitGrid.tsx` lo reexporta directamente. `npm run web` copia `canvaskit.wasm` a `public/` (ignorado en git).
- **Toques en la cuadrícula**: un `Pressable` envuelve el canvas y la celda se calcula con `cellAt` a partir de la posición del toque (en web, `offsetX/Y` porque el click no trae `locationX/Y`). Sin gesture-handler.
- **"Hoy"**: `useToday()` devuelve la clave del día y se actualiza a medianoche y al volver la app a primer plano.
- **Aspecto de celdas**: `before` es un punto de radio ≈ 8 % de la celda en `cell-faint`; el borde de hoy es de 1,5 pt en blanco/negro al 55 %.
- **Check**: sin marcar, fondo del color al 12 % y borde al 45 %; marcado, relleno del color con el tick en el color de la tarjeta. Animación de escala 0,86 → 1 (muelle), desactivada con "reducir movimiento".
- **Estadísticas**: "Racha N d" / "Mejor N d" (o `sem` en semanales) y "n/N esta semana".
- **Datos de ejemplo**: patrón pseudoaleatorio determinista que respeta los días programados.

## Hito 4 · Formulario

- **Plataforma objetivo**: Android (primero como webapp y después como APK). Por eso todo el formulario usa componentes que funcionan igual en Android y en web.
- **Hoja**: `presentation: 'modal'` con `animation: 'slide_from_bottom'` (en Android sube desde abajo; en web es una página). Barra propia con "Cancelar · título · Guardar".
- **Hora del recordatorio**: dos selectores −/+ (hora de 1 en 1, minutos de 5 en 5) en lugar de un selector nativo de hora, que no existe en web.
- **Validación** (`src/lib/validation.ts`, con tests): nombre obligatorio (máx. 40), descripción opcional (máx. 80), `days` necesita al menos un día, `week` entre 1 y 7 veces. Los errores se muestran al intentar guardar.
- **Confirmación de borrado**: `Alert.alert` en nativo; en web, diálogo propio (`ConfirmDialog`, montado en el layout, con la cola de `src/lib/confirmQueue.ts`), porque en web `Alert` no muestra botones y `window.confirm` no aparece en algunos navegadores o vistas web (se daba por cancelado y "Eliminar hábito" parecía no hacer nada).
- **Editar** no cambia `created_on` ni borra registros; si cambia la frecuencia, rachas y cuadrícula se recalculan con la nueva.
- **IDs** con `expo-crypto` `randomUUID()` (UUID v4, compatible con la columna `uuid` de Supabase).
- **Cerrar la hoja** (`closeSheet`): si no hay historial (URL abierta directamente en web), vuelve a `/`.

## Hito 5 · Supabase

- **Migración** (`supabase/migrations/0001_init.sql`): igual que la spec, más `user_id default auth.uid()`, índices por `user_id`, políticas `to authenticated` y la comprobación de que un registro apunta a un hábito del propio usuario. La app envía `created_on` con la fecha local (el `current_date` del servidor es UTC).
- **Sesión**: `@react-native-async-storage/async-storage` como almacenamiento (en web usa `localStorage`), en lugar de `expo-sqlite/localStorage` de la guía oficial, que en web necesita configuración extra.
- **Autenticación con email y contraseña** (cambio respecto a la spec, que pedía sesión anónima): igual que en Viborapp. Pantalla `app/login.tsx` con "Entrar" / "Crear cuenta" (`signInWithPassword` / `signUp`); sin sesión, el layout redirige a `/login`. Con "Confirm email" activado en Supabase, el registro pide confirmar el correo antes de entrar. Así los datos son los mismos en la webapp y en el APK con solo iniciar sesión.
- **Cuenta** (`app/account.tsx`): muestra el email y permite cerrar sesión (avisa si hay cambios sin sincronizar, que se perderían).
- **Sincronización** (`src/lib/outbox.ts`): cada cambio se aplica al instante en local (`applyOp`, puro y con tests) y se encola. La cola se guarda en AsyncStorage, se envía en orden y, si falla la red, se reintenta con espera exponencial (1 s … 60 s). Los errores de la BD (con código) no se reintentan: se descarta la operación y se muestra el aviso. Todas las operaciones son idempotentes (upsert / delete).
- **Carga inicial**: hábitos no archivados + registros paginados de 1000 en 1000; encima se aplican las operaciones aún pendientes, para no "deshacer" cambios offline.
- **Cambio de usuario** (cerrar sesión y entrar con otra cuenta): se vacía la cola y se cargan los datos del nuevo usuario.
- **Sin caché local de datos**: sin conexión al abrir la app se muestra el error con "Reintentar"; los cambios hechos con la app abierta sí sobreviven a cortes de red.

## Hito 6 · Recordatorios

- **Web**: `expo-notifications` no programa notificaciones locales en web. Allí el recordatorio se guarda en el hábito y el formulario avisa de que "llegan en la app de Android" (`notifications.web.ts` no hace nada). Al instalar el APK empiezan a funcionar sin más.
- **Lógica pura** (`src/lib/reminders.ts`, con tests): qué disparos programar (`days` → uno semanal por día elegido; `daily`/`week` → uno diario), el texto (título = nombre, cuerpo = descripción o "Es hora de tu hábito") y una huella para no reprogramar lo que no ha cambiado. Ojo: expo-notifications numera los días con 1 = domingo.
- **Reconciliación** (`syncReminders`): en lugar de programar/cancelar en cada pantalla, el store llama a `syncReminders(habits)` al crear/editar/borrar y tras cada carga. Compara con lo guardado (habitId → ids + huella, en AsyncStorage), cancela lo que sobra y programa lo que falta. Así también se recogen los cambios hechos desde otro dispositivo. Las llamadas se encadenan para no pisarse.
- **Permiso**: se pide al activar el interruptor por primera vez. Si se deniega, el interruptor vuelve a apagado y aparece un aviso con "Abrir ajustes" (`Linking.openSettings`). Si el permiso se retira después, los recordatorios simplemente no se programan.
- **Android**: canal "Recordatorios" con importancia alta. Al cerrar sesión se cancelan todos.
- **Verificado en Android 14 (emulador)**: permiso pedido al activar el interruptor, notificación recibida a la hora (Android la entregó con ~3 min de margen, por ser alarma inexacta), reprogramada para el día siguiente y cancelada al eliminar el hábito. El icono de la notificación es el genérico hasta el hito 7.

## Hito 7 · Pulido

- **Logo**: cuadrícula 3×3 como la de los hábitos; los siete colores forman una **H** y las dos celdas restantes quedan tenues (días sin marcar). Fondo `#0b0f10`. Fuente en `assets/brand/` (`logo.svg` y `make-icons.js`, que genera todas las variantes con resvg).
- **Variantes**: icono 1024, icono adaptativo Android (primer plano dentro de la zona segura, fondo oscuro y versión monocroma para iconos temáticos), icono de notificación blanco 96 px tintado con `#8b8cf5`, splash solo con la H sobre `#eceff0` / `#0b0f10` según el modo, favicon e iconos PWA (192, 512 y maskable).
- **Webapp instalable**: `public/manifest.json` y `public/index.html` (idioma `es`, `theme-color` por modo, fondo sin destello blanco). En Android, Chrome permite "Añadir a pantalla de inicio" y se abre a pantalla completa. (`+html.tsx` no sirve aquí: solo se usa con exportación estática.)
- **Modo claro/oscuro en Android**: `expo-system-ui`, necesario para que `userInterfaceStyle: automatic` funcione.
- **Accesibilidad de la cuadrícula**: como es un único canvas, se expone como control *ajustable*: el lector de pantalla anuncia "Historial de X, lunes 5 de octubre: hecho"; deslizar arriba/abajo cambia de día (sin salir de `created_on`…hoy) y tocar dos veces marca o desmarca. El check ya anunciaba su estado.
- **Errores de red**: además del aviso de sincronización y del error de carga inicial, si falla una recarga con hábitos ya en pantalla aparece un aviso. Deslizar hacia abajo recarga.
- **EAS**: `eas.json` con perfil `preview` que genera un APK (`buildType: apk`).
- **APK con EAS, no con Gradle local** (elegido por el usuario): compilar en local es demasiado lento en su Mac. `eas build -p android --profile preview` genera un APK instalable directamente en el Pixel (sin Play Store).
- **Variables de Supabase en EAS**: `.env` está en `.gitignore` y EAS no lo sube, así que `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` se dan de alta con `eas env:set` en el entorno de cada perfil (`environment` en `eas.json`: `preview` → `preview`). Sin ellas el APK se cierra al abrirse. La anon key es pública (va dentro del bundle), así que basta con visibilidad *plain text* o *sensitive*.
- Las notificaciones locales no necesitan Firebase (`google-services.json` solo hace falta para *push* remotas).

## Hito 8 · Subtipos

- **Qué son**: etiquetas opcionales dentro de un hábito (p. ej. "Gym", "Pádel" en "Ejercicio"). Un día puede tener varios. Las rachas, la cuadrícula y las estadísticas siguen siendo del hábito: un día está hecho si tiene al menos un registro, con o sin subtipo. En `week`, dos subtipos el mismo día cuentan como un día.
- **Almacenamiento** (`0002_subtypes.sql`): los subtipos van en `habits.subtypes` (`jsonb`, lista ordenada `{id, name, archived?}`) en lugar de una tabla aparte. Así viajan con el `upsertHabit` de siempre y añadir campos (p. ej. iconos) no necesita migración. `habit_logs` gana `subtype_id` (sin FK) y la restricción única pasa a `(habit_id, day, subtype_id)` con `nulls not distinct`; `null` = "hecho sin subtipo".
- **Borrar un subtipo** lo archiva: deja de ofrecerse, pero su historial se conserva. Añadir otro con el mismo nombre (sin distinguir mayúsculas) lo recupera. Máximo 12 activos y 20 caracteres.
- **Operaciones**: `setLog` no cambia (desmarcar borra todos los registros del día, con subtipos incluidos) y se añade `setSubtype`. Quitar el último subtipo de un día desmarca el día entero (`setLog false`), para no dejar un "hecho sin subtipo" que no se ve. Las operaciones antiguas del outbox siguen valiendo.
- **Marcar**: en un hábito con subtipos, el check y la cuadrícula abren una hoja (`SubtypePicker`, un `Modal` que funciona igual en web) con un chip por subtipo y "Sin subtipo" (solo si el día no tiene otros).
- **Filtro**: chips "Todos / subtipos" encima de la cuadrícula (estado local de la tarjeta). Con un filtro, solo se pintan como hechos los días de ese subtipo; los hechos con otro quedan neutros, no como fallo. Tocar una celda con filtro marca o quita directamente ese subtipo.
- **Pendiente**: pantalla de detalle del hábito con chips grandes e iconos por subtipo, estadísticas por subtipo y marcado de días pasados.

## Hito 9 · Detalle del hábito y días pasados

- **Rutas**: `/habit/[id]` es ahora el detalle (pantalla normal, no hoja) y el formulario pasa a `/habit/[id]/edit` (hoja). Se llega al detalle tocando el nombre en la tarjeta; al formulario, con el lápiz del detalle. Eliminar desde el formulario vuelve al inicio (`goHome`).
- **Inicio**: la cuadrícula ya no marca días (las celdas son pequeñas y es fácil equivocarse en el móvil). Tocarla abre el detalle en ese día (`?day=yyyy-MM-dd`). En inicio solo se marca hoy, con el check.
- **Detalle**: cuadrícula de 26 semanas (tocarla lleva el calendario a ese día), rachas en píldoras y calendario mensual (`MonthCalendar`, 42 `View`s: la regla de un solo canvas es para la cuadrícula). Siempre 6 filas para que la altura no salte; se navega con ‹ › del mes de `created_on` al actual (`src/lib/calendar.ts`, con tests).
- **Marcar en el calendario**: sin subtipos, tocar un día lo alterna. Con subtipos, tocar un día lo selecciona (borde) y debajo aparecen sus chips grandes (`SubtypeDayChips`, compartido con la hoja de inicio). Los puntos bajo cada día indican cuántos subtipos tiene (máx. 3).

## Hito 10 · Marcar días anteriores al inicio

- **Elegido por el usuario**: en lugar de una fecha de inicio editable, marcar (o marcar un subtipo de) un día anterior a `created_on` adelanta `created_on` a ese día. El store encola primero el `upsertHabit` con el nuevo inicio y después el registro.
- **Consecuencia aceptada**: los días programados entre el nuevo inicio y el antiguo sin marcar pasan a contar como fallo y pueden cortar la racha.
- Desmarcar no mueve `created_on` hacia delante (no se sabe cuál era el inicio "real").
- **Límite**: hasta 2 años antes de hoy (`BACKFILL_YEARS`), o desde `created_on` si es anterior. El calendario deja navegar hasta ese mes y la cuadrícula acepta esos días.

## Hito 11 · Hábitos a dejar

- **Modelo**: `habits.goal` (`'build' | 'quit'`, por defecto `'build'`; `0003_goal.sql`). Un registro sigue significando "lo hice ese día"; en un hábito a dejar es una recaída y el éxito es no tener registro. Solo un registro por día (sin cantidades). Los subtipos funcionan igual.
- **El objetivo no se cambia** tras crear el hábito: invertiría el significado del historial. El selector "Quiero empezar / Quiero dejarlo" solo aparece al crear.
- **Frecuencias**: `daily` = ningún día; `days` = esos días no (los demás no se siguen: celda `idle` y no se pueden marcar); `week` = como mucho `times_per_week` (1–6; 7 sería no tener límite).
- **Celdas**: `clean` (sin registro, hoy incluido) en el color del hábito; `slip` en gris (`tokens.slip`); en `week`, los registros hasta el límite son `allowed` (color atenuado) y los siguientes de esa semana, `slip`. Así el color siempre significa éxito y el gris, fallo, como en los hábitos normales.
- **Rachas**: días programados seguidos sin registro; hoy cuenta mientras no se marque una recaída, y marcarla la deja en 0. En `week`, semanas seguidas sin pasar del límite; la semana en curso cuenta, pero se corta en cuanto se pasa. El detalle muestra además "Última recaída: hace N días" (`lastSlip`).
- **Inicio editable** ("Lo dejé el…", elegido por el usuario): en lugar del comportamiento del hito 10, el inicio se elige en el formulario (al crear y al editar, hasta 2 años atrás) y no se pueden marcar recaídas anteriores. Marcar una recaída antigua no adelanta `created_on`: convertiría en limpios todos los días intermedios.
- **Inicio**: el check es un aspa gris (háptico de aviso al marcar). Los hábitos a dejar no cuentan en "hechos · pendientes".
- **Recordatorio**: igual que los demás; sin descripción, el texto es "Un día más sin hacerlo. ¡Sigue así!".
- **Hoja de subtipos sin "Listo"** (pedido por el usuario): tocar un chip lo marca o lo quita y cierra la hoja, así que se marca con dos toques (check + subtipo). Para añadir un segundo subtipo el mismo día se vuelve a abrir. Tocar fuera sigue cerrándola.
- **Detalle con subtipos** (pedido por el usuario): tocar un día del calendario abre esa misma hoja (en lugar de seleccionarlo y mostrar chips debajo), así que también son dos toques. La cuadrícula del detalle solo lleva el calendario al mes de ese día. Los chips grandes (`size="lg"`) desaparecen.
- **Compatibilidad**: `goal` solo se envía si es `'quit'`, así que los hábitos normales se siguen guardando aunque la migración aún no esté aplicada. Las operaciones antiguas del outbox sin `goal` conservan el del hábito (o `'build'`).

## Tarjetas más compactas

- **Pedido por el usuario**, comparando con su prototipo (tarjeta de ~170 pt: cabecera y cuadrícula, casi 4 por pantalla). Antes, ~205 px y apenas 3.
- **Sin fila de estadísticas**: la racha pasa a la línea bajo el nombre ("Racha 12 d · Mejor 23 d", también en `week`: las veces de la semana ya se ven en la cuadrícula; el detalle las sigue mostrando). La descripción ya no se ve en inicio, solo en el detalle.
- **Cuadrícula**: 28 semanas (antes 20) con separación 4 (antes 3), como en el prototipo; las dos columnas más antiguas se desvanecen. Padding de tarjeta 14 (antes 16) y separación interna 10 (antes 14).
- Resultado en un móvil de 390×844: tarjeta de ~167 px.
- **Botón "Nuevo hábito"** (pedido por el usuario): deja de ser flotante abajo; ahora es un botón redondo pequeño (36, zona táctil 44) bajo el icono de cuenta, porque crear hábitos es poco frecuente.

## Reordenar hábitos en inicio

- **Gesto**: mantener pulsada una tarjeta 350 ms y arrastrarla (`ReorderableList`, con `react-native-gesture-handler` + Reanimated). Si el dedo se mueve antes, es scroll normal; los toques cortos (abrir detalle, check, cuadrícula) no cambian. Al empezar, háptico medio; la tarjeta crece un 3 % y las demás se apartan. Cerca de los bordes la lista se desplaza sola.
- **Dependencia**: `react-native-gesture-handler` pasa a ser directa con la versión de Expo SDK 57 (`~2.32.0`; antes llegaba la 3.x como dependencia de `expo-router`). Es nativa: **hace falta un APK nuevo**.
- **Lista sin virtualizar**: `FlatList` se sustituye por un `ScrollView` que pinta todas las tarjetas, porque el arrastre necesita las alturas de todas. Con decenas de hábitos no se nota.
- **Modelo**: `habits.position` (`integer`, nullable; `0004_position.sql`). En local el orden es el del array `habits`; al descargar se ordena por `position` en el cliente y los `null` (nunca reordenados) van al final por `created_at`. Así un hábito nuevo va al final sin tener que calcular su posición.
- **Operación** `reorderHabits { ids }`: guarda el orden completo, no un "mover"; es idempotente y al reaplicarla sobre datos recién descargados da el mismo resultado. En Supabase es un `update position = i` por hábito (no un `upsert`, que exigiría todas las columnas).
- **Compatibilidad**: `upsertHabit` nunca envía `position` (ni la conserva: un editar no cambia el orden), así que los hábitos se siguen guardando aunque la migración no esté aplicada y las operaciones antiguas del outbox valen tal cual. Sin la migración, reordenar falla con error de la BD (se descarta y se avisa) y el orden se pierde al recargar. Tampoco se ordena en la consulta (`.order('position')` fallaría sin la columna).
- **Web**: `touchAction: pan-y` en las tarjetas, para que en móvil por web se pueda hacer scroll empezando sobre ellas.

## Widget Android "Hoy"

- **Pedido por el usuario** (los widgets estaban fuera del MVP en `HABITAT.md`). Solo Android: en web e iOS `registerWidget` no hace nada (`src/widget/index.tsx`) y la librería no entra en el bundle.
- **Librería**: `react-native-android-widget` 0.24 (config plugin; JSX propio que se traduce a vistas nativas). Es nativa: **hace falta un APK nuevo**. Plugin en `app.json`: widget `HabitatToday`, 4×2 celdas, redimensionable, y copia `Ionicons.ttf` y `BricolageGrotesque_500Medium.ttf` a `assets/fonts` del APK.
- **Contenido**: cabecera "Hoy" con hechos/total (igual que el contador de inicio, sin hábitos a dejar) y lista con scroll en el orden de inicio. Salen los hábitos desde su inicio y en sus días (`isScheduled`); los semanales, todos los días aunque ya hayan cumplido la semana, para poder marcar uno más (cambiado tras probarlo, pedido por el usuario: antes desaparecían como en el contador de inicio). Los de días concretos solo salen sus días, también los hábitos a dejar. El contador de la cabecera no cambia: un semanal cumplido y sin hacer hoy no cuenta. Debajo del nombre: "Racha N d", "2/3 esta semana" (semanales) o "N d sin recaídas".
- **Toques** (cambiado tras probarlo en el móvil, pedido por el usuario: antes los hábitos con subtipos y los hábitos a dejar abrían la app): el check marca o desmarca hoy en todos los hábitos. En un hábito a dejar marca o quita la recaída (aspa gris, como en inicio). Con subtipos, el check marca sin subtipo o desmarca el día entero; los subtipos salen como chips bajo el nombre (los activos y los archivados marcados hoy, como en la hoja) y se marcan con un toque, sin abrir la app. Quitar el último desmarca el día (`widgetClick`, igual que `toggleSubtype`). El widget no puede ajustar el texto a la anchura, así que los chips se reparten en líneas según una estimación de su anchura por número de letras (`chipLines`) y la anchura del widget en dp. Tocar la fila abre el hábito en la app (`habitat://habit/<id>`) y la cabecera abre la app. Solo se marca hoy: no hay `withStartOn`.
- **Sin la app abierta**: el toque llega a un task handler en segundo plano, sin el store cargado. El store guarda una copia (`habitat.widget.v1` en AsyncStorage: hábitos, días hechos y subtipos marcados; la copia de la primera versión, sin subtipos, se sigue leyendo) cada vez que cambian sus datos, con 400 ms de espera para agrupar. El handler aplica la operación a la copia, la encola en el outbox de siempre, redibuja y espera a que se envíe, como mucho 10 s. Al abrir la app, `reload` aplica las operaciones pendientes sobre lo descargado. Si el store está cargado (app abierta o en segundo plano en el mismo proceso), el toque usa `toggleLog`.
- **Cerrar sesión** borra la copia: el widget pasa a "Abre Habitat para empezar".
- **Cambio de día**: Android redibuja cada 30 min (el mínimo), y la app también lo hace al volver a primer plano. Justo después de medianoche el widget puede mostrar el día anterior durante un rato; un toque en ese intervalo marca el día real (la fecha se calcula al tocar).
- **Entrada**: `package.json` `main` pasa a `index.ts`, que registra el widget y carga `expo-router/entry`. El handler tiene que registrarse antes de que llegue cualquier tarea.

## Health Connect (Android)

- **Pedido por el usuario**: marcar los entrenamientos de Google Health / Health Connect en subtipos de hábito. Solo Android: en web e iOS `src/health/index.ts` no hace nada y la librería no entra en el bundle.
- **Librería**: `react-native-health-connect` 4.1 (TurboModule; desde la v4 trae el soporte de Expo, así que no se usa `expo-health-connect`). Su plugin añade al manifest la pantalla de justificación de permisos (abre la app). En `app.json`: permiso `android.permission.health.READ_EXERCISE` y `minSdkVersion` 26 con `expo-build-properties`. Es nativa: **hace falta un APK nuevo**. Sin publicar en Play no hace falta la declaración de datos de salud.
- **Tipos** (`exerciseType` de `ExerciseSessionRecord`): `STRENGTH_TRAINING` (70) → Fuerza, `HIGH_INTENSITY_INTERVAL_TRAINING` (36) → HIIT. El pádel no tiene tipo propio: cuenta si el título contiene "pádel" (sin tildes ni mayúsculas, con cualquier tipo) o si el tipo es raquetbol, tenis o squash. "Ver sesiones" en Cuenta enseña las sesiones del último mes con su tipo y título, para comprobar cómo llega el pádel y ajustar la regla.
- **Configuración** en Cuenta → Health Connect, guardada en el móvil (AsyncStorage, `habitat.health.v1:<usuario>`): Health Connect es de cada dispositivo, así que no hay migración. Cada tipo (Fuerza, Pádel, HIIT) va a un hábito · subtipo o a "Ninguno". Mientras no se toca, se propone el primer hábito a construir con un subtipo activo llamado Gym, Pádel o HIIT. Solo se ofrecen hábitos a construir y subtipos activos; si el destino deja de ser válido (borrado, archivado), no se marca nada.
- **Qué marca** (`planMarks`, puro): el día local del inicio de la sesión, con su subtipo (`setSubtype` on, que también marca el día). **Solo añade**: nunca desmarca, no toca otros subtipos ni registros sin subtipo, y no marca días antes del `created_on` del hábito (no se usa `withStartOn`, para no crear días fallados ni cambiar rachas) ni futuros.
- **Cuándo**: al terminar cada carga de datos del store y al volver la app a primer plano, si está conectado; también con "Sincronizar". Se lee desde la última sincronización menos 2 días, como mucho 30 días atrás (lo que Health Connect deja sin el permiso de historial). La primera vez se rellena el último mes.
- **Duplicados**: `setSubtype` ya es idempotente (en local y por la restricción única en `habit_logs`), y se guardan los ids de las sesiones ya procesadas (se olvidan pasados ~33 días, cuando ya no se releen). Así un día desmarcado a mano no vuelve a marcarse. Las sesiones de antes del inicio del hábito también cuentan como procesadas.
- **Desconectar** solo deja de sincronizar; el permiso se quita desde Health Connect (la librería no puede revocarlo de forma fiable).
- **Botón «Completar» en los recordatorios** (2026-11-19): los recordatorios de hábitos a hacer llevan un botón que marca hoy sin abrir la app (no en hábitos a dejar: marcar sería una recaída). Nunca desmarca: si hoy ya está hecho, no hace nada. Con la app cerrada se atiende en una tarea en segundo plano (`expo-task-manager`) usando la copia del widget y la cola de escrituras, como los toques del widget. Marca sin subtipo. Los recordatorios ya programados se reprograman solos al abrir la app (cambia su huella).
- **Texto de los recordatorios sin descripción** (2026-11-19): en vez de "Es hora de tu hábito", el cuerpo habla del hábito concreto (`reminderBody`): con 2+ subtipos activos, "¿Hoy toca Gym, Pádel o HIIT?"; semanal, "¿Hoy toca «Correr»? Tu objetivo: 3 veces por semana."; si no, "¿Ya has hecho «Leer» hoy?"; a dejar, "Un día más sin «Fumar». ¡Sigue así!". La descripción, si hay, sigue mandando. El texto es fijo al programar (no puede incluir racha ni progreso del día).
- **Sin aviso si ya está hecho** (2026-12-19): una repetición de Android no permite saltarse un día, así que en lugar de repeticiones se programan avisos sueltos (`DATE`) para los próximos 14 días (`planReminders`), con identificador `hábito:día`. Sustituye a la programación y a la huella guardada del hito 6: ahora se compara con lo que el sistema tiene programado (la huella va en `data`), lo que también retira las repeticiones antiguas.
  - Marcar hoy (app, widget, «Completar» o Health Connect) cancela el aviso de hoy; desmarcar antes de la hora lo devuelve. Los semanales no avisan el resto de la semana una vez cumplido el objetivo. Los hábitos a dejar avisan siempre, salvo el día de una recaída.
  - Los 14 días se rellenan con cada cambio, al cargar los datos, al volver a la app y cada vez que Android redibuja el widget (30 min). Sin widget y sin abrir la app en 14 días, los avisos se acaban hasta que se abra. Lo marcado en otro dispositivo no se sabe hasta abrir la app.
  - Como mucho 400 avisos pendientes (Android admite 500 alarmas por app; en iOS, 60 de 64): si no caben, se quedan los más próximos.
  - Cada día es ya una notificación distinta: al sincronizar se retiran las antiguas del mismo hábito para que no se acumulen.
