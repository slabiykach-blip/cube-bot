/*
  Бот «Куб: Последний шаг» на Cloudflare Workers (бесплатно, работает без постоянного сервера).
  Команда /start присылает картинку с описанием и большой кнопкой «ИГРАТЬ».

  Нужны два секрета в настройках Worker (Settings → Variables and Secrets, тип Secret):
    BOT_TOKEN       — токен бота от @BotFather
    WEBHOOK_SECRET  — придуманный вами пароль из латинских букв и цифр (например kub8Xq2Lp9Zr)

  После публикации откройте в браузере:
    https://АДРЕС-ВАШЕГО-WORKER.workers.dev/setup?key=ВАШ_WEBHOOK_SECRET
  Это подключит бота, кнопку меню, описание и команды.
*/

const GAME_URL = 'https://slabiykach-blip.github.io/Cube8/';
// Картинка приветствия лежит в том же репозитории GitHub, что и игра
const IMAGE_URL = GAME_URL + 'Kub-start-picture-640x360.png';
// true — под полем ввода всегда висит большая кнопка «ИГРАТЬ»; false — не показывать
const STICKY_BUTTON = true;

const ABOUT = 'Неоновая 3D-аркада: прыгай по парящим платформам, собирай кристаллы и не упади в бездну!';
const DESCRIPTION =
  '🧊 «Куб: Последний шаг» — неоновая 3D-аркада, которая затягивает с первого прыжка.\n\n' +
  'Твой кубик сам бежит вперёд, а ты прыгаешь по платформам, парящим над бездной: узким, исчезающим и движущимся. ' +
  'Уворачивайся от лазеров, шипов и красных блоков, собирай кристаллы и бей рекорды.\n\n' +
  '💎 Кристаллы — на 8 скинов, от голубого до радужного.\n' +
  '📱 Управление одним пальцем. Играть бесплатно.\n\n' +
  'Нажми «Запустить», а затем «Играть» — и вперёд!';

function welcomeText(name) {
  return (
    'Привет, ' + name + '! 👋\n\n' +
    '🧊 «Куб: Последний шаг» — неоновая 3D-аркада.\n\n' +
    'Прыгай по парящим над бездной платформам, уворачивайся от лазеров и шипов, ' +
    'собирай кристаллы и открывай новые скины для куба.\n\n' +
    '📱 Управление одним пальцем\n' +
    '💎 8 скинов: от голубого до радужного\n' +
    '🏆 Побей свой рекорд и позови друзей!\n\n' +
    'Жми «ИГРАТЬ» 👇'
  );
}

async function tg(env, method, params) {
  const res = await fetch('https://api.telegram.org/bot' + env.BOT_TOKEN + '/' + method, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(method + ': ' + (data.description || res.status));
  return data.result;
}

const playInline = {
  inline_keyboard: [[{ text: '🎮 ИГРАТЬ', web_app: { url: GAME_URL } }]],
};
const playSticky = {
  keyboard: [[{ text: '🎮 ИГРАТЬ', web_app: { url: GAME_URL } }]],
  resize_keyboard: true,
  is_persistent: true,
};

async function handleUpdate(update, env) {
  const m = update && update.message;
  if (!m || !m.chat || m.chat.type !== 'private') return;
  const name = (m.from && m.from.first_name) || 'друг';
  const text = welcomeText(name);
  try {
    await tg(env, 'sendPhoto', {
      chat_id: m.chat.id,
      photo: IMAGE_URL,
      caption: text,
      reply_markup: playInline,
    });
  } catch (e) {
    // Если картинка недоступна, отправляем просто текст с кнопкой
    await tg(env, 'sendMessage', { chat_id: m.chat.id, text: text, reply_markup: playInline });
  }
  if (STICKY_BUTTON) {
    await tg(env, 'sendMessage', {
      chat_id: m.chat.id,
      text: 'Большая кнопка «ИГРАТЬ» теперь всегда внизу 👇',
      reply_markup: playSticky,
    });
  }
}

async function setup(env, origin) {
  const out = {};
  const steps = [
    ['getMe', {}],
    ['setWebhook', { url: origin + '/', secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message'] }],
    ['setChatMenuButton', { menu_button: { type: 'web_app', text: 'Играть', web_app: { url: GAME_URL } } }],
    ['setMyCommands', { commands: [{ command: 'start', description: 'Открыть игру' }] }],
    ['setMyShortDescription', { short_description: ABOUT }],
    ['setMyDescription', { description: DESCRIPTION }],
  ];
  for (const [method, params] of steps) {
    try {
      const r = await tg(env, method, params);
      out[method] = method === 'getMe' ? '@' + r.username : 'ok';
    } catch (e) {
      out[method] = 'ОШИБКА: ' + e.message;
    }
  }
  return new Response(JSON.stringify(out, null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export default {
  async fetch(request, env) {
    if (!env.BOT_TOKEN || !env.WEBHOOK_SECRET) {
      return new Response('Не заданы секреты BOT_TOKEN и WEBHOOK_SECRET', { status: 500 });
    }
    const url = new URL(request.url);
    if (request.method === 'GET') {
      if (url.pathname === '/setup' && url.searchParams.get('key') === env.WEBHOOK_SECRET) {
        return setup(env, url.origin);
      }
      return new Response('Бот работает');
    }
    if (request.method === 'POST') {
      if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) {
        return new Response('forbidden', { status: 403 });
      }
      let update;
      try { update = await request.json(); } catch (e) { return new Response('bad request', { status: 400 }); }
      try { await handleUpdate(update, env); } catch (e) { console.log('Ошибка:', e.message); }
      return new Response('ok');
    }
    return new Response('Бот работает');
  },
};
