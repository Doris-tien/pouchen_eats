#!/usr/bin/env node
/**
 * 使用者管理小工具（走 HTTPS 打 Cloud Run，不需要直連資料庫）
 *
 * 用法：
 *   SEED_KEY='<JWT_SECRET>' node src/manage-users.js list                # 列出名單與啟用狀態
 *   SEED_KEY='<JWT_SECRET>' node src/manage-users.js reset 10001830      # 重設某人的密碼
 *
 * 可用 SEED_API 覆寫 API 位址（預設為正式站的 Cloud Run）。
 */
// 自動讀取專案根目錄 .env（免手動帶 SEED_KEY；已設定的環境變數優先）
(function loadDotEnv() {
  try {
    const envFile = require('path').join(__dirname, '..', '..', '.env');
    for (const line of require('fs').readFileSync(envFile, 'utf8').split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const i = t.indexOf('=');
      if (i < 1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim().replace(/^["']|["']$/g, '');
      if (!(k in process.env)) process.env[k] = v;
    }
    if (!process.env.SEED_KEY && process.env.JWT_SECRET) process.env.SEED_KEY = process.env.JWT_SECRET;
  } catch { /* 沒有 .env 就照舊要求環境變數 */ }
})();
const API = process.env.SEED_API || 'https://pouchen-eats-api-742235866384.asia-east1.run.app';
const KEY = process.env.SEED_KEY;
const [cmd, arg] = process.argv.slice(2);

if (!KEY) { console.error('請設定 SEED_KEY（= Cloud Run 上的 JWT_SECRET）'); process.exit(1); }

const H = { 'Content-Type': 'application/json', 'x-seed-key': KEY };

async function main() {
  if (cmd === 'list') {
    const r = await fetch(`${API}/api/admin/users`, { headers: H });
    if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
    const d = await r.json();
    console.log(`共 ${d.total} 人，已啟用 ${d.activated} 人\n`);
    console.log('工號'.padEnd(12) + '姓名'.padEnd(14) + '身分'.padEnd(8) + '狀態'.padEnd(10) + '最後登入');
    console.log('-'.repeat(72));
    for (const u of d.users) {
      const last = u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('zh-TW') : '—';
      console.log(
        String(u.empNo).padEnd(12) + (u.name || '—').padEnd(12) +
        (u.role === 'admin' ? 'admin  ' : 'user   ') +
        (u.activated ? '已啟用    ' : '未啟用    ') + last
      );
    }
    return;
  }

  if (cmd === 'reset') {
    if (!arg) { console.error('用法：node src/manage-users.js reset <工號>'); process.exit(1); }
    const r = await fetch(`${API}/api/admin/reset-password`, {
      method: 'POST', headers: H, body: JSON.stringify({ empNo: arg }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { console.error('失敗：', d.error || r.status); process.exit(1); }
    console.log(`✓ 已重設 ${d.empNo} 的密碼`);
    console.log('  請該同事到網站點「首次使用？啟用帳號」，用同一組工號設定新密碼。');
    console.log('  注意：他若已在某台裝置登入，該登入狀態最多還會保留 30 天（JWT 有效期）。');
    console.log('  他若曾勾選「記住密碼」，請提醒取消勾選或清除瀏覽器資料。');
    return;
  }

  console.log('用法：');
  console.log("  SEED_KEY='...' node src/manage-users.js list");
  console.log("  SEED_KEY='...' node src/manage-users.js reset <工號>");
  process.exit(1);
}

main().catch(e => { console.error('錯誤：', e.message); process.exit(1); });
