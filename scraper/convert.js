#!/usr/bin/env node
/**
 * 附件轉圖：files/<id>/*.{pdf,jpg,png} → public/assets/img/<id>/*.webp（Angular 19 的 public/ 會原樣複製進 build）
 * 需求：brew install poppler ；npm i sharp（在 scraper/ 目錄）
 * 用法：node convert.js
 * 輸出兩種尺寸：-thumb.webp(400w) 與 .webp(最大1200w)，品質75
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const sharp = require('sharp');

const SRC = path.join(__dirname, '..', 'files');
const OUT = path.join(__dirname, '..', 'public', 'assets', 'img');

async function toWebp(input, outBase) {
  await sharp(input).resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 75 }).toFile(outBase + '.webp');
  await sharp(input).resize({ width: 400, withoutEnlargement: true }).webp({ quality: 70 }).toFile(outBase + '-thumb.webp');
}

(async () => {
  if (!fs.existsSync(SRC)) { console.error('找不到 files/，請先跑 scrape.js'); process.exit(1); }
  const ids = fs.readdirSync(SRC).filter(d => fs.statSync(path.join(SRC, d)).isDirectory());
  let files = 0, pages = 0;
  for (const id of ids) {
    const outDir = path.join(OUT, id);
    fs.mkdirSync(outDir, { recursive: true });
    for (const f of fs.readdirSync(path.join(SRC, id))) {
      const fp = path.join(SRC, id, f);
      const base = f.replace(/\.[^.]+$/, '');
      const ext = (f.split('.').pop() || '').toLowerCase();
      try {
        if (ext === 'pdf') {
          // pdftoppm 逐頁轉 png 到暫存，再轉 webp
          const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pe-'));
          execSync(`pdftoppm -png -r 150 "${fp}" "${path.join(tmp, base)}"`);
          for (const p of fs.readdirSync(tmp).sort()) {
            await toWebp(path.join(tmp, p), path.join(outDir, p.replace(/\.png$/, '')));
            pages++;
          }
          fs.rmSync(tmp, { recursive: true, force: true });
        } else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
          await toWebp(fp, path.join(outDir, base));
          pages++;
        }
        files++;
      } catch (e) { console.error(`轉檔失敗 ${id}/${f}: ${e.message}`); }
    }
  }
  console.log(`完成：${files} 個附件 → ${pages} 頁圖片（輸出至 public/assets/img/）`);
})();
