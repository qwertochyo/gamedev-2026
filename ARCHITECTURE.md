# Архитектура Змейтриса — как есть

Главное меню — HTML в [`index.html`](./index.html), логика в [`menu.ts`](./src/menu.ts). После старта из меню [`main.ts`](./src/main.ts) запускает Phaser. Сцена [`GameScene`](./src/game/game-scene.ts) ведёт партию: игра ⇄ пауза → конец → «Ещё раз». Сама партия со всеми правилами — в [`round.ts`](./src/game/round.ts), без Phaser.

## Схема

Сплошная стрелка — вызывает или меняет состояние. Пунктир — только читает. Схему рисует GitHub прямо в этом файле.

```mermaid
flowchart TD
  menu["index.html + menu.ts<br/>главное меню"]
  main["main.ts → config.ts<br/>Phaser"]

  subgraph SC["game-scene.ts — поток игры"]
    create["create()<br/>new Round · Hud · ввод"]
    update["update() — каждый кадр"]
    flow["Пауза · звук · конец · рестарт<br/>handleKey() · pause() · gameOver() · restart()"]
  end

  input["input.ts<br/>клавиши · свайпы · сворачивание"]
  round["round.ts — партия<br/>stage: draw → morph → place<br/>tick() · steer() · drop() · freeze()<br/>clearLines() · addProgress()"]
  logic["logic.ts<br/>настройки баланса · фигуры · формулы"]
  draw["draw.ts<br/>drawRound(): стакан, мастерская,<br/>превращение, контур падения"]
  hud["hud.ts<br/>панели HTML · надписи мастерской · кнопки"]
  effects["effects.ts<br/>вспышки · «+20» · вибрация"]
  sound["sound.ts<br/>звук без файлов"]
  ui["ui.ts<br/>пауза · конец · подсказка"]
  storage[("storage.ts<br/>рекорд и звук в localStorage")]

  menu -- "старт" --> main
  menu -- "звук вкл/выкл" --> sound
  menu -. "читает рекорд" .-> storage
  main -- "запуск сцены" --> create
  main -- "каждый кадр" --> update
  create -- "new Round()" --> round
  input -- "клавиша, свайп,<br/>свернули вкладку" --> flow
  hud -- "кнопка II" --> flow
  flow -- "steer() · drop(), если игра идёт" --> round
  update -- "tick(dt), если не пауза" --> round
  update -- "drawRound()" --> draw
  update -- "updateFrame()" --> hud
  draw -. "читает поля" .-> round
  round -- "события: заказ собран, застыла,<br/>линии, уровень, фаза, очки, конец" --> flow
  flow --> effects
  effects --> sound
  flow -- "числа" --> hud
  flow -- "экраны" --> ui
  flow -- "рекорд" --> storage
  sound -- "звук вкл/выкл" --> storage
  round -. "формулы и числа" .-> logic
```

## Этапы одной фигуры

```mermaid
stateDiagram-v2
  [*] --> draw: startDrawing()
  draw --> morph: заказ собран, +20 — finishDrawing()
  draw --> [*]: время вышло — gameOver()
  morph --> place: прошло MORPH_MS — startPlacing()
  place --> draw: фигура застыла — freeze(), startDrawing()
  draw --> [*]: фигуре негде появиться — gameOver()
```

- **draw** — мастерская 5 × 5. Клетки `snake` и камни `rocks` (фаза 3) — в координатах мастерской. Идёт таймер `drawMsLeft`, стакан стоит. Правило шага змейки — `canStep()` / `stepSnake()` в `logic.ts`: им же пользуется `canBuild()`, когда проверяет, что при расставленных камнях заказ можно собрать.
- **morph** — переход на `MORPH_MS`: `draw.ts` рисует превращение по `morphMs`, ввод не действует, стакан стоит.
- **place** — клетки `snake` — в координатах стакана. Гравитация, сдвиг, поворот, бросок, пауза на опоре.

## Где что живёт

Стакан и мастерская с текущим заказом рисуются на холсте Phaser. Статистика, фаза, следующая фигура, примеры поворота и отражения и кнопки — HTML в `index.html`; `game.css` ставит их сбоку или сверху и снизу в зависимости от размера окна. `snake-art.ts` задаёт отрисовку змейки для холста и SVG-демонстрации в меню. `theme.ts` читает общие CSS-токены оформления для элементов на холсте.

| Что | Файл | Где именно |
|---|---|---|
| Ввод | `input.ts` → `game-scene.ts` → `round.ts` | `setupInput()` переводит клавиши в намерения (`KeyIntent`), движение пальца — в направления, сворачивание вкладки — в событие. Что с этим делать, решают `handleKey()`, `handleDir()`, `handleTap()` в сцене. Стрелки уходят в `Round.steer()`: в мастерской шагает голова, в стакане двигается или крутится фигура. Кнопка «II» — `hud.ts` |
| Состояние игры | `round.ts` + `game-scene.ts` | партия — поля `Round`: `stage`, `grid`, `snake`, `rocks`, `orders`, `score`, `lines`, `level`, `phase`, таймеры `drawMsLeft`, `morphMs`, `fallTimer`, `restMs`, флаг `isOver`. Сцена — `isPaused`, `canRestart`, `bestScore`. Очки, линии, уровень и фазу меняет только `addProgress()` |
| Результат — конец игры | `round.ts` → `game-scene.ts` | `Round.gameOver()` зовут `tickDrawing()` («Время вышло!») и `finishDrawing()` («Стакан полон!»). Партия сообщает событием `onGameOver`, а `gameOver()` в сцене сохраняет рекорд (`storage.ts`), включает тряску и звук (`effects.ts`) и показывает карточку (`ui.ts`) |
| Перезапуск | `game-scene.ts` | `restart()` → `scene.restart()` → `create()`: новая партия `new Round()` и сброс флагов сцены |
| Сложность, появление, правила | `logic.ts` + `round.ts` | настройки в начале `logic.ts`: скорость падения, время на заказ, мастерская, линии на уровень, очки, длительность превращения, пороги и параметры фаз (в фазе 3 — `workshopRocks`). Формулы — `fallMsForLevel()`, `drawMsForLevel()`, `levelForLines()`, `scoreForLines()`, `phaseForScore()`, `phaseParams()`. Фигуры и их узнавание — `SHAPES`, `shapeOf()`; поворот — `rotateAround()`. Появление фигуры — `pieceAtTop()` в `round.ts` и `spawnLeft()` |

## Время

- **Игровое время** — всё, что считается в `Round.tick(dt)`: таймер заказа (`drawMsLeft`), превращение (`morphMs`), падение фигуры (`fallTimer`), пауза перед застыванием (`restMs`). В главном меню партии ещё нет. Сцена не вызывает `tick()` на паузе и после конца игры.
- **Время браузера** — только украшения: анимации из `ui.ts` и `effects.ts`, мигание красного верха стакана (`this.time.now` в `drawRound()`), задержка перед карточкой конца игры (`this.time.delayedCall`).

## Замечания

- `game-scene.ts` только связывает части. Правила партии живут в `round.ts` без Phaser — их можно менять и проверять отдельно от картинки.
- Одно поле `snake` на этапах `draw` и `morph` хранит клетки в координатах мастерской, а на этапе `place` — в координатах стакана. `draw.ts` выбирает, как их рисовать, по `stage`.
- Поля `Round` открыты для чтения: их читают `draw.ts` и `hud.ts`. Менять их должны только методы `Round` — это договорённость, TypeScript её не проверяет.
- Очки, линии, уровень и фаза меняются только в `addProgress()`. Это окупилось: очки за собранный заказ добавились одним вызовом, а уровень и фаза обновляются сами.
- Пауза хранится в `isPaused` у сцены, конец — в `isOver` у партии.
