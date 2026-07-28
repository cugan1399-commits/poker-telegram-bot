const crypto = require('crypto');
const { validateInitData } = require('./src/telegramAuth');

const BOT_TOKEN = '123456:FAKE-TEST-TOKEN-for-local-check';

// Собираем корректный initData так же, как это делает сам Telegram
function buildValidInitData(user, authDate = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams();
  params.set('user', JSON.stringify(user));
  params.set('auth_date', String(authDate));
  params.set('query_id', 'AAHtest');

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

const user = { id: 555111222, first_name: 'Дима', username: 'dima_test' };

console.log('--- Тест 1: корректная подпись ---');
const good = buildValidInitData(user);
console.log(validateInitData(good, BOT_TOKEN));

console.log('\n--- Тест 2: подделанные данные (изменили id после подписи) ---');
const tampered = good.replace('555111222', '999999999');
console.log(validateInitData(tampered, BOT_TOKEN));

console.log('\n--- Тест 3: неверный токен бота (например, чужой бот) ---');
console.log(validateInitData(good, 'WRONG:TOKEN'));

console.log('\n--- Тест 4: устаревший initData (2 дня назад) ---');
const old = buildValidInitData(user, Math.floor(Date.now()/1000) - 2*24*60*60);
console.log(validateInitData(old, BOT_TOKEN));
