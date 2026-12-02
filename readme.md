<br>
<br>
<p align="center"><img src="./icon.svg" width="150"></p>
<br>
<br>

```bash
> npm i sprut-check
```

> ⚠️ **Внимание:**
> Инструмент тестируется и будет дописываться или переписываться.<br/>
> До версии `1.0.0` интерфейсы некоторых методов могут отличаться от релиза к релизу.
> Прошу понять и простить.

# Sprut-check

Инструмент для тестирования кода, асинхронных событийных цепочек и замеров производительности с визуальным HTML-вьюером хронологии.
Не привязан к конкретному сборщику: позволяет подключать пользовательскую функцию сборки файлов в память, объединять синхронные проверки значений, асинхронные триггеры, тайминги и расширять набор проверок через систему плагинов (`addTool`).

---

<br>

## <span id="contents">Оглавление</span>

- [Быстрое использование](#fast)
- [Регистрация теста - test](#test)
- [Проверка значений - value](#value)
- [Встроенные проверки значений (assertions)](#assertions)
- [События и асинхронные цепочки - event / when](#events)
- [Контроль времени событий (тайминги)](#eventTimings)
- [Контрольные точки группы событий - allEvents / firstEvent](#checkpoints)
- [Запуск наборов тестов и сборка файлов - runTestSuite](#runner)
- [Расширение проверок (аддоны) - addTool](#addons)
- [HTML-вьюер отчётов и хронологии - webContent](#viewer)
- [Утилиты сравнения и проверки типов](#utils)
- [Группировка, история запусков и графики](#future)

<br>

## <span id="fast">Быстрое использование:</span>

- [К оглавлению](#contents)

<br>

Тесты описываются через функцию `test(testName, fn)`, а для запуска набора файлов передаётся конфигурация в `runTestSuite` с вашей функцией сборки `buildFile`:

```ts
// math.test.ts
import { test } from 'sprut-check';

test('Базовая арифметика и асинхронное событие', ({ value, event, when }) => {
  value(
    'Сумма чисел',
    () => 2 + 2,
    (v) => {
      v.mustBeEquals('равно 4', 4).mustBeFasterThan('быстрее 5мс', 5);
    }
  );

  event(
    'asyncStep',
    'Асинхронная операция',
    ({ happend }) => {
      setTimeout(() => {
        happend('ok', { count: 10 });
      }, 20);
    },
    { timeout: 500 }
  );

  when('asyncStep', ({ eventData, value: v }) => {
    v(
      'Данные из события',
      () => eventData.count,
      (t) => {
        t.mustBeEquals('пришло 10', 10);
      }
    );
  });
});
```

Скрипт запуска тестов (`run-tests.mjs`):

```js
import * as esbuild from 'esbuild';
import { runTestSuite } from 'sprut-check';

await runTestSuite({
  rootDir: './src', // найдёт все *.test.ts и *.test.js
  isSync: true, // последовательный прогон для точных замеров времени
  buildFile: async (filePath) => {
    const res = await esbuild.build({
      entryPoints: [filePath],
      bundle: true,
      write: false,
      platform: 'node',
      format: 'cjs',
    });
    return res.outputFiles[0].text;
  },
});
```

<br>

## <span id="test">Регистрация теста - test:</span>

- [К оглавлению](#contents)

<br>

`test(testName, testingFn)` регистрирует сценарий в общую очередь выполнения. В коллбэк передаётся объект инструментов `{ value, event, when, allEvents, firstEvent }`.

При запуске через `runTestSuite` функция `test` также автоматически пробрасывается в область видимости файла через шаблон обёртки (`DEFAULT_WRAPPER_TEMPLATE`), поэтому при наличии глобальной декларации тесты можно писать без явного импорта `test`.

Для ручного запуска зарегистрированных тестов без `runTestSuite` доступны функции:

- `run(callback?)` — запускает все тесты параллельно и дожидается завершения всех событий.
- `runSync(callback?)` — запускает тесты строго по очереди (рекомендуется для бенчмарков, чтобы соседние тесты не нагружали поток друг друга).

<br>

## <span id="value">Проверка значений - value:</span>

- [К оглавлению](#contents)

<br>

`value(name, computeFn, testingFn?, toJsonFn?)` вычисляет переданную функцию `computeFn`, замеряет время её выполнения, перехватывает выброшенные исключения и возвращает вычисленное значение (либо `undefined`, если произошла ошибка).

```ts
test('Проверка вычисления', ({ value }) => {
  const user = value(
    'Получение пользователя',
    () => ({ id: 1, name: 'Alex', secret: new WeakMap() }),
    (v) => {
      v.mustBeContainsEquals('проверка полей', { id: 1, name: 'Alex' });
    },
    // Опциональный сериализатор значения для HTML-вьюера
    (val) => ({ id: val.id, name: val.name })
  );
});
```

<br>

## <span id="assertions">Встроенные проверки значений (assertions):</span>

- [К оглавлению](#contents)

<br>

На объекте `TestingValue`, передаваемом в коллбэк `value(..., (v) => ...)`, доступны цепочечные проверки:

- `mustBeEquals(description, expected | mapperFn, symbols?)` — глубокое строгое сравнение объектов, массивов (с учётом циклических ссылок) и указанных `Symbol`-ключей.
- `mustBeContainsEquals(description, partialExpected | mapperFn, symbols?)` — проверяет, что объект или массив содержит все поля/элементы из образца (допускает лишние поля в проверяемом значении).
- `mustBeCrossedEquals(description, sample | mapperFn, symbols?)` — проверяет равенство только тех ключей/индексов, которые присутствуют одновременно в обоих объектах.
- `mustBeTypeof(description, typesArray | mapperFn, isStrictFields?)` — проверяет соответствие значения списку допустимых типов: примитивов (`'string'`, `'number'`, `'boolean'`), конструкторов классов (`Array`, `Error`, `MyClass`) или структурных шаблонов объектов (`[{ id: 'number', name: 'string' }]`). Флаг `isStrictFields: true` запрещает лишние поля в объекте.
- `mustBeFasterThan(description, milliseconds)` — проверяет, что вычисление `computeFn` заняло не больше указанного количества миллисекунд.
- `mustBeCatched(description, messageOrRegExp?, ErrorClass?, errorName?)` — ожидает, что `computeFn` выбросит исключение, помечает ошибку инициализации как ожидаемую (`initedErrorIgnore`) и валидирует текст, класс или имя ошибки.

```ts
const sym = Symbol('meta');

value(
  'Комплексная проверка',
  () => ({ id: 10, role: 'admin', [sym]: true }),
  (v) => {
    v.mustBeTypeof('Соответствует схеме', [{ id: 'number', role: 'string' }])
      .mustBeContainsEquals('Содержит id и символ', { id: 10, [sym]: true }, [
        sym,
      ])
      .mustBeCrossedEquals('Совпадает по общим ключам', {
        role: 'admin',
        other: 123,
      })
      .mustBeFasterThan('Быстрее 5мс', 5);
  }
);

value(
  'Проверка ошибки',
  () => {
    throw new TypeError('Invalid input');
  },
  (v) => {
    v.mustBeCatched('Пойман TypeError', /Invalid/, TypeError);
  }
);
```

Во все проверки сравнения и типов вместо ожидаемого значения можно передать функцию-маппер `(actual) => [actualMapped, expectedMapped]`, чтобы перед проверкой преобразовать исходное значение.
<br>

## <span id="events">События и асинхронные цепочки - event / when:</span>

- [К оглавлению](#contents)

<br>

Для тестирования асинхронных сценариев используются `event(name, description, actionFn, config?)` и подписчик `when(eventName, handlerFn)`.

- Внутри `actionFn` передаются `{ happend, eventTesting, chainData, value, inEvent }`. Вызов `happend(result?, data?)` фиксирует завершение события, передаёт `data` во все подписчики `when` и запускает следующий шаг цепочки `.event(...)`.
- Вызовы `.event(...)` можно объединять в последовательную цепочку: следующий шаг стартует только после `happend()` предыдущего и получает его `data` в поле `chainData`.
- Внутри `config` передаются `{ timeout?: number, noLogs?: boolean }`. Если `happend()` не вызван за `timeout` мс, событие завершается с ошибкой таймаута.

```ts
test('Цепочка событий', ({ event, when }) => {
  event(
    'auth',
    'Авторизация',
    ({ happend }) => {
      setTimeout(() => {
        happend(true, { token: 'xyz_123' });
      }, 20);
    },
    { timeout: 500 }
  ).event(
    'loadProfile',
    'Загрузка профиля',
    ({ happend, chainData }) => {
      setTimeout(() => {
        happend(true, { user: 'Alex', token: chainData.token });
      }, 15);
    },
    { timeout: 500 }
  );

  when('loadProfile', ({ eventData, value }) => {
    value(
      'Проверка токена в профиле',
      () => eventData.token,
      (v) => {
        v.mustBeEquals('токен передался по цепочке', 'xyz_123');
      }
    );
  });
});
```

<br>

## <span id="eventTimings">Контроль времени событий (тайминги):</span>

- [К оглавлению](#contents)

<br>

Через объект `eventTesting` (доступен внутри `event` и `when`) задаются ограничения по времени наступления события `happendTime`:

- **Относительно старта самого события (`event.startTime`):**
  - `mustBeFasterThan(ms)` — событие должно завершиться не дольше чем за `ms` миллисекунд.
  - `mustBeSlowerThan(ms)` — событие должно длиться не меньше `ms` миллисекунд.
- **Относительно старта всего теста (`test.startTime`):**
  - `mustBeEarlierThan(ms)` — событие должно наступить до `ms`-й миллисекунды с начала теста.
  - `mustBeLaterThan(ms)` — событие должно наступить не раньше `ms`-й миллисекунды с начала теста.

```ts
event('step', 'Замер таймингов', ({ happend, eventTesting }) => {
  eventTesting
    .mustBeFasterThan(100)
    .mustBeSlowerThan(10)
    .mustBeEarlierThan(250)
    .mustBeLaterThan(15);

  setTimeout(() => happend(), 30);
});
```

<br>

## <span id="checkpoints">Контрольные точки группы событий - allEvents / firstEvent:</span>

- [К оглавлению](#contents)

<br>

Для координации нескольких параллельных событий доступны контрольные точки:

- `allEvents(eventNames, callback)` — срабатывает, когда завершатся **все** перечисленные события (аналог `Promise.all`), передавая в коллбэк словарь `{ [eventName]: eventData }`.
- `firstEvent(eventNames, callback)` — срабатывает на **первом** завершившемся событии из списка (аналог `Promise.race`), передавая `{ eventName, eventData }`.

```ts
test('Гонка и ожидание потоков', ({ event, allEvents, firstEvent, value }) => {
  event('fast', 'Быстрый', ({ happend }) =>
    setTimeout(() => happend(true, 1), 10)
  );
  event('slow', 'Медленный', ({ happend }) =>
    setTimeout(() => happend(true, 2), 40)
  );

  firstEvent(['fast', 'slow'], ({ eventName }) => {
    value(
      'Победитель',
      () => eventName,
      (v) => v.mustBeEquals('fast первым', 'fast')
    );
  });

  allEvents(['fast', 'slow'], (dataMap) => {
    value(
      'Все данные',
      () => dataMap,
      (v) => v.mustBeEquals('оба готовы', { fast: 1, slow: 2 })
    );
  });
});
```

<br>

## <span id="runner">Запуск наборов тестов и сборка файлов - runTestSuite:</span>

- [К оглавлению](#contents)

<br>

`runTestSuite(config)` автоматизирует поиск файлов, их сборку пользовательской функцией, изоляцию области видимости через шаблон обёртки и формирование итогового плоского списка отчётов с полями `fileName` и `testIndex`:

- `files?: string[]` — явный список путей к файлам. Если не указан, рекурсивно сканируется `rootDir` на файлы `*.test.ts` и `*.test.js`.
- `rootDir?: string` — корневая директория поиска (по умолчанию `process.cwd()`).
- `buildFile: (filePath: string) => Promise<string> | string` — функция сборки от разработчика: принимает путь к найденному файлу и возвращает скомпилированный JS-код строкой.
- `wrapperTemplate?: string` — шаблон обёртки с плейсхолдером `'@content'` (по умолчанию `DEFAULT_WRAPPER_TEMPLATE`).
- `isSync?: boolean` — последовательный запуск тестов по одному (для точного профилирования).
- `port?: number` / `openBrowser?: boolean` — настройки локального сервера и автооткрытия в браузере (по умолчанию `true`).
- `saveHtmlResultTo?: string | boolean` — сохранить HTML-отчёт на диск (`true` для авто-имени или путь к файлу/папке).
- `saveJsonResultTo?: string | boolean` — сохранить JSON-лог результатов на диск (`true` для авто-имени или путь к файлу/папке).
- `viewerTemplatePath?: string` / `viewerTemplateCode?: string` — кастомный путь или строка кода HTML-шаблона с плейсхолдером `'@content'`.
- `onComplete?: (reports: TestReportItem[]) => void` — колбэк для вывода результатов в консоль или кастомной обработки.

<br>

## <span id="addons">Расширение проверок (аддоны) - addTool:</span>

- [К оглавлению](#contents)

<br>

Функция `addTool(toolName, checkFn, resultDescriptionFn?)` позволяет регистрировать собственные методы проверки на прототипе `TestingValue`.

Внутри `checkFn` через `this` доступен контекст выполнения (`value`, `startTime`, `finishTime`, `error`, `result`, `initedErrorIgnore()`). Для поддержки автокомплита в TypeScript интерфейс `TestingValue` расширяется через `declare module`:

```ts
import { addTool } from 'sprut-check';

declare module 'sprut-check' {
  interface TestingValue<T = any> {
    mustBeInRange(description: string, min: number, max: number): this;
  }
}

addTool(
  'mustBeInRange',
  function (min: number, max: number) {
    if (this.error) {
      return { result: false, error: this.error };
    }
    const ok =
      typeof this.value === 'number' && this.value >= min && this.value <= max;
    return { value: this.value, min, max, result: ok };
  },
  (res, desc) => ({
    shortDescription:
      desc || `${res.value} в диапазоне [${res.min}..${res.max}]`,
    fullDescription: `Получено: ${res.value} | Ожидаемый диапазон: [${res.min}, ${res.max}]`,
  })
);
```

<br>

## <span id="viewer">HTML-вьюер отчётов и хронологии - webContent:</span>

- [К оглавлению](#contents)

<br>

`webContent(reports, { port?, openBrowser?, saveHtmlResultTo?, saveJsonResultTo?, viewerTemplatePath?, viewerTemplateCode? })` поднимает локальный HTTP-сервер (начиная с порта `3001`, с автоподбором свободного порта), подставляет сериализованные результаты в шаблон `testViewer.html` и открывает отчёт в браузере.

Вьюер поддерживает:

- **Хронологию процессов (Граф):** ось X — шкала времени в миллисекундах, ось Y — дорожки теста, событий `event`, цепочек `.event().event()`, обработчиков `when` и контрольных точек `allEvents` / `firstEvent` с SVG-связями и перетаскиванием полотна.
- **Таблицу значений:** карточки всех проверок `value(...)` с детальными описаниями ожидаемых и полученных значений.
- **Нижний инспектор:** просмотр полного JSON-состояния, данных события и стектрейсов ошибок при клике на любую точку графика.

<br>

## <span id="utils">Утилиты сравнения и проверки типов:</span>

- [К оглавлению](#contents)

<br>

Пакет также экспортирует низкоуровневые функции сравнения и сериализации:

- `isEquals(a, b, symbols?)` — глубокое сравнение значений и символов.
- `isContainsEquals(a, b, symbols?)` — проверка включения подмножества полей/элементов.
- `isCrossedEquals(a, b, symbols?)` — сравнение пересекающихся ключей.
- `validateTypes(value, types, isStrictFields?)` — проверка соответствия примитивам, классам и структурным шаблонам.
- `valueToString(val)` / `typesToString(types)` — форматирование значений и типов с поддержкой циклических ссылок.

<br>

## <span id="future">Группировка, история запусков и графики:</span>

- [К оглавлению](#contents)

<br>

> 🚧 Раздел и API в разработке: планируется маркирование и тегирование тестов для произвольной группировки, сохранение и сравнение результатов между несколькими прогонами, а также построение графиков и визуализация массивов данных внутри тестов.

<br>

Описаны не все особенности. Некоторое из неописанного, возможно, будет выпилено.
