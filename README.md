# Payment System — тестовое задание

Небольшой сервис приёма платежей на Node.js + TypeScript.

## Стек

- **Node.js** + **Express 5** + **TypeScript**
- **MongoDB** / **Mongoose** — хранение счетов и мерчантов
- **Redis** / **ioredis** — хранение nonce для защиты от повторных запросов
- **Jest** + **Supertest** + **mongodb-memory-server** — тесты (без внешних зависимостей)

---

## Быстрый старт

### 1. Зависимости

```bash
npm install
```

### 2. Запуск MongoDB и Redis

```bash
# локально через brew
brew services start mongodb-community
brew services start redis

# или через Docker
docker run -d -p 27017:27017 mongo
docker run -d -p 6379:6379 redis
```

### 3. Переменные окружения (опционально)


| Переменная          | По умолчанию                 | Описание                                       |
| ----------------------------- | --------------------------------------- | ------------------------------------------------------ |
| `MONGO_URI`                   | `mongodb://localhost:27017/payment_sys` | URI MongoDB                                            |
| `REDIS_URL`                   | `redis://localhost:6379`                | URI Redis                                              |
| `PORT`                        | `3000`                                  | Порт сервера                                |
| `WEBHOOK_TIMESTAMP_TOLERANCE` | `300`                                   | Допустимое «окно» X-Timestamp (сек) |

### 4. Сиды (тестовые мерчанты)

```bash
npm run seed
```

Создаёт двух мерчантов:


| merchantId     | feePercent | webhookSecret          |
| -------------- | ---------- | ---------------------- |
| `merchant_001` | 2.5%       | `super-secret-key-001` |
| `merchant_002` | 1.0%       | `super-secret-key-002` |

### 5. Запуск сервера

```bash
npm run dev      # ts-node (разработка)
npm run build && npm start  # скомпилированный JS
```

---

## API

### POST /invoice — создать счёт

```bash
curl -X POST http://localhost:3000/invoice \
  -H "Content-Type: application/json" \
  -d '{"amount": 10000, "currency": "USD", "merchantId": "merchant_001"}'
```

> `amount` — целое число в минорных единицах (центы, копейки). 10000 = 100.00 USD.

**Ответ:**

```json
{
  "invoiceId": "uuid",
  "amount": 10000,
  "fee": 250,
  "amountToReceive": 9750,
  "currency": "USD",
  "status": "pending"
}
```

---

### POST /webhook — обработать статус оплаты

**Заголовки:**


| Заголовок | Описание                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------- |
| `X-Signature`      | HMAC-SHA256 от raw body в hex, ключ —`webhookSecret` мерчанта             |
| `X-Timestamp`      | Unix timestamp в секундах (должен быть в пределах ±5 мин) |
| `Content-Type`     | `application/json`                                                                        |

**Тело:**

```json
{
  "invoiceId": "uuid",
  "status": "paid",
  "nonce": "unique-uuid-per-request"
}
```

Пример подписи (Node.js):

```js
const body = JSON.stringify({ invoiceId, status: 'paid', nonce });
const signature = crypto.createHmac('sha256', webhookSecret).update(body).digest('hex');
```

---

### GET /invoice/:id — статус счёта

```bash
curl http://localhost:3000/invoice/<invoiceId>
```

---

## Тесты

Тесты не требуют запущенных MongoDB/Redis — используются `mongodb-memory-server` и `ioredis-mock`.

```bash
npm test
```

**Покрытие:**


| Файл                 | Что проверяет                                                                                                                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `feeCalculation.test.ts` | Точность расчёта комиссии (целые числа, округление, edge cases)                                                                                               |
| `invoice.test.ts`        | POST /invoice (успех, ошибки валидации, 404), GET /invoice/:id                                                                                                                       |
| `webhook.test.ts`        | Проверка подписи, timestamp, идемпотентность (дубли nonce и повторная доставка на уже терминальный счёт), статус`failed` |

---

## Ключевые архитектурные решения

### Денежные расчёты

Суммы хранятся как **целые числа в минорных единицах** (центы/копейки).
Комиссия вычисляется через `Math.round(amount * feePercent / 100)` — умножение перед делением, чтобы не терять точность.

### Идемпотентность webhook

Два уровня защиты от двойного зачисления:

1. **Nonce в Redis** (`SET nonce:X 1 NX EX ttl`) — атомарно отклоняет повторный запрос с тем же `nonce`.
2. **Атомарный MongoDB update** с условием `status: 'pending'` — даже при новом `nonce` повторный webhook на уже оплаченный счёт не изменяет данные и не вызывает ошибки.

### Защита от replay-атак

- `X-Timestamp` проверяется: допустимое окно ±5 минут (настраивается через `WEBHOOK_TIMESTAMP_TOLERANCE`).
- Nonce хранится в Redis с TTL = 2× tolerance, что гарантирует охват всего допустимого окна.

### Безопасность подписи

- `crypto.timingSafeEqual` для сравнения HMAC — защита от timing-атак.
- HMAC считается от **raw bytes** тела запроса (не от разобранного JSON) — что подписано, то и верифицируется.

---

## Что можно было бы доделать при наличии времени

Не вдавался в подробности, потому что проект сам по себе небольшой: нет отдельной структуры routers → controllers → services, всё реализовано довольно просто.Не довался в подробности потому что проект сам по себе маленький, то есть нету отдельныз routers -> controllers -> services, так скажем все сделано по простому)
