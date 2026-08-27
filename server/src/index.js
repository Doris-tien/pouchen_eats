// pouchen_eats API — Cloud Run 進入點
const express = require('express');
const cors = require('cors');
const { router: authRouter, requireAuth } = require('./auth');
const storesRouter = require('./stores');
const favoritesRouter = require('./favorites');
const adminRouter = require('./admin');
const { isDbDown } = require('./util');

const app = express();
app.set('trust proxy', 1); // Cloud Run / Render 前有 proxy
// admin 匯入要吃大 body（整包 480 家 JSON），先掛、用自己的 parser
app.use('/api/admin', express.json({ limit: '5mb' }), adminRouter);
app.use(express.json({ limit: '100kb' }));

// 前端在 Firebase Hosting（pouchen-eats）、後端在 Cloud Run（pouchen-eats-api）＝跨網域
// → 放行 localhost + *.web.app / *.firebaseapp.com + CORS_ORIGINS 自訂白名單
const allowed = (process.env.CORS_ORIGINS || 'http://localhost:4200').split(',').filter(Boolean);
app.use(cors({
  origin: (o, cb) => {
    if (!o) return cb(null, true); // 同源或非瀏覽器請求
    const ok = allowed.includes(o) || /^https:\/\/[a-z0-9-]+\.(web\.app|firebaseapp\.com)$/.test(o);
    cb(null, ok);
  },
}));

// 存活檢查：不碰資料庫，回得快（給前端預熱用）
app.get('/api/health', (req, res) => res.json({ ok: true, ts: Date.now() }));

// 就緒檢查：會實際 ping 資料庫，用來判斷「整條線是否真的通」
app.get('/api/ready', async (req, res) => {
  try {
    const { getDb } = require('./db');
    const db = await getDb();
    await db.command({ ping: 1 });
    res.json({ ok: true, db: 'up' });
  } catch (e) {
    res.status(503).json({ ok: false, db: 'down', error: e.message });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/stores', requireAuth, storesRouter);
app.use('/api/favorites', requireAuth, favoritesRouter);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  if (isDbDown(err)) {
    console.error('[DB unreachable]', err.name, err.message);
    return res.status(503).json({ error: '資料庫暫時連線不上，請稍後再試', code: 'DB_UNAVAILABLE' });
  }
  console.error(err);
  res.status(500).json({ error: '伺服器錯誤，請稍後再試' });
});

// 最後防線：任何漏網的 rejection/exception 只記錄，不讓進程崩潰（否則整站 502）
process.on('unhandledRejection', e => console.error('[unhandledRejection]', e && e.message ? e.message : e));
process.on('uncaughtException', e => console.error('[uncaughtException]', e && e.stack ? e.stack : e));

const port = process.env.PORT || 8080; // Cloud Run 會注入 PORT
const server = app.listen(port, () => console.log('API listening on :' + port));

// Cloud Run 縮容前會送 SIGTERM：先停止收新連線、讓進行中的請求做完再退出
process.on('SIGTERM', () => {
  console.log('SIGTERM received, closing server…');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 10000).unref(); // 逾時保險
});
