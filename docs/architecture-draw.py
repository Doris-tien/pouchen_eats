from PIL import Image, ImageDraw, ImageFont

W, H, S = 1600, 1150, 2   # S = 超取樣倍率
img = Image.new('RGB', (W*S, H*S), '#0f1319')
d = ImageDraw.Draw(img)

R = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
B = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
def f(size, bold=False):
    return ImageFont.truetype(B if bold else R, size*S)

FT  = f(30, True)   # 標題
FST = f(15)         # 副標
FH  = f(19, True)   # 方塊標題
FS  = f(14)         # 內文
FXS = f(12)         # 註解
FL  = f(13)         # 線標籤

ACC='#5b9cf8'; GRN='#4cc38a'; ORG='#e8a33d'; PUR='#a78bfa'
CARD='#1a212c'; EDGE='#2c3644'; TXT='#e8edf5'; MUT='#94a3b8'

def box(x,y,w,h,title,lines,color,tag=None,fill=CARD):
    d.rounded_rectangle([x*S,y*S,(x+w)*S,(y+h)*S], radius=14*S, fill=fill, outline=color, width=2*S)
    d.rectangle([x*S,y*S,(x+5)*S,(y+h)*S], fill=color)
    d.rounded_rectangle([x*S,y*S,(x+w)*S,(y+h)*S], radius=14*S, outline=color, width=2*S)
    ty = y+14
    d.text(((x+20)*S, ty*S), title, font=FH, fill=TXT)
    if tag:
        tw = d.textlength(tag, font=FXS)/S
        d.rounded_rectangle([(x+w-tw-22)*S,(y+13)*S,(x+w-8)*S,(y+33)*S], radius=8*S, fill=color)
        d.text(((x+w-tw-15)*S,(y+16)*S), tag, font=FXS, fill='#0f1319')
    ty += 30
    for ln in lines:
        d.text(((x+20)*S, ty*S), ln, font=FS, fill=MUT)
        ty += 23

def arrow(x1,y1,x2,y2,label=None,color=ACC,dashed=False,lift=0):
    if dashed:
        # 手繪虛線
        import math
        dist=math.hypot(x2-x1,y2-y1); n=int(dist/12)
        for i in range(n):
            if i%2: continue
            t1=i/n; t2=(i+0.6)/n
            d.line([ (x1+(x2-x1)*t1)*S,(y1+(y2-y1)*t1)*S,(x1+(x2-x1)*t2)*S,(y1+(y2-y1)*t2)*S ], fill=color, width=2*S)
    else:
        d.line([x1*S,y1*S,x2*S,y2*S], fill=color, width=3*S)
    # 箭頭
    import math
    ang=math.atan2(y2-y1,x2-x1); L=11
    for a in (ang+2.6, ang-2.6):
        d.line([x2*S,y2*S,(x2+L*math.cos(a))*S,(y2+L*math.sin(a))*S], fill=color, width=3*S)
    if label:
        mx,my=(x1+x2)/2,(y1+y2)/2 - 12 - lift
        tw=d.textlength(label,font=FL)/S
        d.rectangle([(mx-tw/2-6)*S,(my-3)*S,(mx+tw/2+6)*S,(my+19)*S], fill='#0f1319')
        d.text(((mx-tw/2)*S, my*S), label, font=FL, fill=color)

# ── 標題 ──
d.text((60*S, 42*S), 'Pouchen Eats — 系統架構', font=FT, fill=TXT)
d.text((60*S, 84*S), '寶成台中特約商店查詢站（817 家 · PWA · 內部使用）', font=FST, fill=MUT)
d.line([60*S,118*S,1540*S,118*S], fill=EDGE, width=2*S)

# ── 使用者 ──
box(60,150,300,110,'使用者',['公司同事（手機為主）','可安裝為 PWA、離線可看','已瀏覽過的內容'],PUR,'前台')

# ── 前端 ──
box(60,320,300,190,'Firebase Hosting',
    ['專案：pouchen-eats','Angular 19 + PWA','· 登入 / 列表 / 明細','· Service Worker 快取','· 優惠圖片 (WebP)'],ACC,'免費')
d.text((72*S,520*S),'pouchen-eats.web.app',font=FXS,fill=ACC)

# ── 後端 ──
box(650,320,320,190,'Cloud Run',
    ['專案：pouchen-eats-api','Node 20 + Express','· JWT 認證（30 天）','· 商店查詢 / 連動計數','· min=0 max=1（冷啟 1-3 秒）'],GRN,'免費額度')
d.text((662*S,520*S),'asia-east1',font=FXS,fill=GRN)

# ── 資料庫 ──
box(1240,320,300,190,'MongoDB Atlas',
    ['M0 免費叢集','collections：','· stores（817 家）','· users（工號名單）','白名單 0.0.0.0/0'],ORG,'免費')

# 連線箭頭
arrow(360,375,650,375,'HTTPS + JWT（CORS 放行 *.web.app）',ACC)
arrow(970,375,1240,375,'mongodb+srv（TLS）',GRN)
arrow(210,260,210,320,None,PUR)

# ── 資料管線 ──
d.line([60*S,600*S,1540*S,600*S], fill=EDGE, width=2*S)
d.text((60*S,620*S),'資料更新管線（本機手動執行，約每月一次）',font=FH,fill=TXT)

box(60,670,290,150,'① 原站',
    ['pouchen.benefit.com.tw','需登入 Cookie','POST 分頁 52 頁','WAF：節流 ≥1.8s'],'#8b95a5','來源')
box(400,670,290,150,'② scraper/',
    ['fetch-text.js','· 明細＋折扣文字','· 附件即抓即存','convert.js → WebP'],PUR,'Node')
box(740,670,290,150,'③ data / files',
    ['stores.raw.json','files/<id>/ 原檔','public/assets/img/','（皆不進 git）'],'#8b95a5','本機')
box(1080,670,290,150,'④ 上傳',
    ['seed-remote.js','POST /api/admin/seed','x-seed-key 驗證','bulkWrite 一次寫入'],GRN,'HTTPS')

arrow(350,745,400,745,None,MUT)
arrow(690,745,740,745,None,MUT)
arrow(1030,745,1080,745,None,MUT)
arrow(1310,670,1390,512,None,ORG)          # ④ 上傳 → Atlas
d.text((1330*S,600*S),'寫入資料庫',font=FL,fill=ORG)
arrow(770,670,320,515,None,ACC,dashed=True)  # ③ 圖片 → Hosting
d.text((430*S,585*S),'圖片隨前端部署到 Hosting',font=FL,fill=ACC)

# ── 註解 ──
d.line([60*S,880*S,1540*S,880*S], fill=EDGE, width=2*S)
notes=[
 ('為何前後端分兩個 GCP 專案：', 'Google 帳號「可啟用計費的專案數」已達上限，pouchen-eats 無法綁帳單，故後端另建 pouchen-eats-api。'),
 ('為何跨網域而非同網域 rewrite：', 'Firebase Hosting 的 /api rewrite 不支援跨專案，因此前端直接打 Cloud Run 網址，靠 CORS 白名單放行。'),
 ('為何圖片不放 Storage/S3：', '避免產生流量費用；WebP 總量僅約 30 MB，隨前端部署到 Hosting，由 CDN 快取。'),
 ('成本：', 'Hosting／Cloud Run／Atlas M0 全在免費額度內，max-instances=1 + 預算警示 $1 作為防線。'),
]
y=900
for k,v in notes:
    d.text((60*S,y*S),'•',font=FS,fill=ACC)
    d.text((80*S,y*S),k,font=f(14,True),fill=TXT)
    d.text((80*S,(y+22)*S),v,font=FXS,fill=MUT)
    y+=56

img.resize((W,H), Image.LANCZOS).save('/sessions/upbeat-epic-cannon/mnt/outputs/diag/architecture.png')
print('done')
