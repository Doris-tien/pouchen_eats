// pouchen_eats API — Cloud Run 進入點
const express = require('express');
const cors = require('cors');
const { router: authRouter, requireAuth } = require('./auth');
const storesRouter = require('./stores');
const adminRouter = require('./admin');

const app = express();
app.set('trust proxy', 1); // Cloud Run / Render 前有 proxy
// admin 匯入要吃大 body（整包 480 家 JSON），先掛、用自己的 parser
app.use('/api/admin', express.json({ limit: '5mb' }), adminRouter);
app.use(express.json({ limit: '100kb' }));

// 同網域（Hosting rewrite）其實不需要 CORS；保留白名單供本機開發
const allowed = (process.env.CORS_ORIGINS || 'http://localhost:4200').split(',');
app.use(cors({ origin: (o, cb) => cb(null, !o || allowed.includes(o)) }));

app.get('/api/health', (req, res) => res.json({ ok: true, ts: Date.now() }));
app.use('/api/auth', authRouter);
app.use('/api/stores', requireAuth, storesRouter);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: '伺服器錯誤，請稍後再試' });
});

const port = process.env.PORT || 8080; // Cloud Run 會注入 PORT
app.listen(port, () => console.log('API listening on :' + port));
