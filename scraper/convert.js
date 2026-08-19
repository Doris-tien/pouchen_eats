#!/usr/bin/env node
/**
 * 附件轉圖：files/<id>/* → public/assets/img/<id>/*.webp
 * v2：用檔頭（magic bytes）判斷型別，不看副檔名——原站的折扣圖是 .php 端點輸出的 PNG
 * 需求：brew install poppler ；scraper/ 內 npm i sharp
 * 用法：node convert.js
 * 輸出兩種尺寸：-thumb.webp(400w) 與 .webp(最大1200w)
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');
const sharp = require('sharp');

const SRC = path.join(__dirname, '..', 'files');
const OUT = path.join(__dirname, '..', 'public', 'assets', 'img');

function sniff(fp) {
  const b = Buffer.alloc(8);
  const fd = fs.openSync(fp, 'r');
  fs.readSync(fd, b, 0, 8, 0);
  fs.closeSync(fd);
  const hex = b.toString('hex');
  if (hex.startsWith('25504446')) return 'pdf';        // %PDF
  if (hex.startsWith('89504e47')) return 'image';       // PNG
  if (hex.startsWith('ffd8')) return 'image';           // JPEG
  if (hex.startsWith('474946')) return 'image';         // GIF
  if (hex.startsWith('52494646')) return 'image';       // WEBP (RIFF)
  return 'skip';
}

async function toWebp(input, outBase) {
  await sharp(input).resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 75 }).toFile(outBase + '.webp');
  await sharp(input).resize({ width: 400, withoutEnlargement: true }).webp({ quality: 70 }).toFile(outBase + '-thumb.webp');
}

(async () => {
  if (!fs.existsSync(SRC)) { console.error('找不到 files/，請先跑 scrape.js'); process.exit(1); }
  try { execSync('pdftoppm -v', { stdio: 'ignore' }); } catch { console.error('找不到 pdftoppm，請先 brew install poppler'); process.exit(1); }

  const ids = fs.readdirSync(SRC).filter(d => fs.statSync(path.join(SRC, d)).isDirectory());
  let files = 0, pages = 0, failed = [], skipped = 0;
  for (const id of ids) {
    const outDir = path.join(OUT, id);
    fs.mkdirSync(outDir, { recursive: true });
    for (const f of fs.readdirSync(path.join(SRC, id))) {
      const fp = path.join(SRC, id, f);
      if (!fs.statSync(fp).isFile()) continue;
      const base = f.replace(/\.[^.]+$/, '');
      const kind = sniff(fp);
      try {
        if (kind === 'pdf') {
          const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pe-'));
          execSync(`pdftoppm -png -r 150 "${fp}" "${path.join(tmp, base)}"`);
          for (const p of fs.readdirSync(tmp).sort()) {
            await toWebp(path.join(tmp, p), path.join(outDir, p.replace(/\.png$/, '')));
            pages++;
          }
          fs.rmSync(tmp, { recursive: true, force: true });
          files++;
        } else if (kind === 'image') {
          await toWebp(fp, path.join(outDir, base));
          pages++; files++;
        } else {
          skipped++;
        }
      } catch (e) { failed.push(`${id}/${f}: ${e.message.split('\n')[0]}`); }
    }
  }
  console.log(`完成：${files} 個附件 → ${pages} 頁圖片（輸出至 public/assets/img/），跳過非圖檔 ${skipped} 個`);
  if (failed.length) {
    console.log(`\n轉檔失敗 ${failed.length} 個：`);
    failed.forEach(x => console.log('  ' + x));
    fs.writeFileSync(path.join(__dirname, 'convert-failed.log'), failed.join('\n'));
    console.log('（已寫入 scraper/convert-failed.log，貼給 Claude 分析）');
  }
})();
