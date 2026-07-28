// telegramAuth.js — проверка Telegram WebApp initData по алгоритму из документации Telegram:
// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
//
// initData от клиента НЕЛЬЗЯ доверять, пока не проверена подпись (hash) секретным ключом,
// вычисленным из токена бота. Без этой проверки любой мог бы прислать чужое имя/id.

const crypto = require('crypto');

/**
 * @param {string} initData - сырая строка Telegram.WebApp.initData с клиента
 * @param {string} botToken - токен бота (BOT_TOKEN)
 * @returns {{ ok: true, user: object } | { ok: false, reason: string }}
 */
function validateInitData(initData, botToken) {
  if (!initData) return { ok: false, reason: 'initData пустой' };
  if (!botToken) return { ok: false, reason: 'BOT_TOKEN не задан на сервере' };

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return { ok: false, reason: 'нет hash в initData' };
  params.delete('hash');

  // data_check_string: все пары key=value кроме hash, отсортированные по ключу, через \n
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (computedHash !== hash) {
    return { ok: false, reason: 'подпись не совпадает — данные подделаны или не тот бот' };
  }

  // Опционально: не принимать сильно "старые" сессии (защита от replay).
  const authDate = Number(params.get('auth_date'));
  const MAX_AGE_SECONDS = 24 * 60 * 60;
  if (authDate && Date.now() / 1000 - authDate > MAX_AGE_SECONDS) {
    return { ok: false, reason: 'initData устарел, перезапусти Mini App' };
  }

  let user = null;
  try {
    user = JSON.parse(params.get('user'));
  } catch {
    return { ok: false, reason: 'не удалось разобрать поле user' };
  }

  return { ok: true, user };
}

module.exports = { validateInitData };
