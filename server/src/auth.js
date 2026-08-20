// 登入 / 首次啟用 / JWT middleware（預建工號名單制）
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { getDb } = require('./db');
const { ah } = require('./util');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('缺少環境變數 JWT_SECRET');
const JWT_EXPIRES = '30d'; // 內部工具、低風險：延長到 30 天，減少同事重複登入

const router = express.Router();

// 防暴力嘗試：每 IP 15 分鐘 30 次「失敗」請求。
// skipSuccessfulRequests 很重要：公司同事共用同一組對外 IP（NAT），
// 若把成功登入也計入，全辦公室很快就會一起被鎖（例如大家同一天啟用帳號）。
router.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  skipSuccessfulRequests: true,
  message: { error: '嘗試次數過多，請稍後再試' },
}));

// POST /api/auth/login { empNo, password }
router.post('/login', ah(async (req, res) => {
  const { empNo, password } = req.body || {};
  if (!empNo || !password) return res.status(400).json({ error: '請輸入工號與密碼' });
  const db = await getDb();
  const user = await db.collection('users').findOne({ empNo: String(empNo).trim() });
  if (!user) return res.status(401).json({ error: '工號或密碼錯誤' });
  if (!user.passwordHash) return res.status(409).json({ error: '此帳號尚未啟用，請先設定密碼', needActivation: true });
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: '工號或密碼錯誤' });
  await db.collection('users').updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  const token = jwt.sign({ sub: user.empNo, role: user.role || 'user' }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
  res.json({ token, name: user.name || '', empNo: user.empNo });
}));

// POST /api/auth/activate { empNo, password }  首次登入設定密碼
router.post('/activate', ah(async (req, res) => {
  const { empNo, password } = req.body || {};
  if (!empNo || !password) return res.status(400).json({ error: '請輸入工號與密碼' });
  // 8-16 字元，至少各含一個英文字母與數字；符號可用但非必要
  if (!/^(?=.*[A-Za-z])(?=.*\d).{8,16}$/.test(password))
    return res.status(400).json({ error: '密碼需 8-16 字元，且至少包含英文與數字' });
  const db = await getDb();
  const user = await db.collection('users').findOne({ empNo: String(empNo).trim() });
  if (!user) return res.status(404).json({ error: '此工號不在名單內，請联系福委會' });
  if (user.passwordHash) return res.status(409).json({ error: '此帳號已啟用過' });
  const passwordHash = await bcrypt.hash(password, 10);
  await db.collection('users').updateOne({ _id: user._id }, { $set: { passwordHash, activatedAt: new Date() } });
  res.json({ ok: true });
}));

// JWT 驗證 middleware
function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: '未登入' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: '登入已過期，請重新登入' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: '權限不足' });
  next();
}

module.exports = { router, requireAuth, requireAdmin };
