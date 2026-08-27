from PIL import Image, ImageDraw, ImageFont

W, H, S = 1600, 1290, 2
img = Image.new('RGB', (W*S, H*S), '#0B0E13')
d = ImageDraw.Draw(img)

R='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
B='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
def f(s_,b=False): return ImageFont.truetype(B if b else R, s_*S)
FT=f(30,True); FST=f(15); FH=f(19,True); FS=f(14); FXS=f(12); FL=f(13)

ACC='#4D9FFF'; GRN='#4cc38a'; ORG='#FFB224'; PUR='#a78bfa'; RED='#FF8787'
CARD='#10141C'; EDGE='#2c3644'; TXT='#E6EBF2'; MUT='#8A94A6'

def box(x,y,w,h,title,lines,color,tag=None):
    d.rounded_rectangle([x*S,y*S,(x+w)*S,(y+h)*S],radius=14*S,fill=CARD,outline=color,width=2*S)
    d.rectangle([x*S,(y)*S,(x+5)*S,(y+h)*S],fill=color)
    d.rounded_rectangle([x*S,y*S,(x+w)*S,(y+h)*S],radius=14*S,outline=color,width=2*S)
    d.text(((x+20)*S,(y+14)*S),title,font=FH,fill=TXT)
    if tag:
        tw=d.textlength(tag,font=FXS)/S
        d.rounded_rectangle([(x+w-tw-22)*S,(y+13)*S,(x+w-8)*S,(y+33)*S],radius=8*S,fill=color)
        d.text(((x+w-tw-15)*S,(y+16)*S),tag,font=FXS,fill='#0B0E13')
    ty=y+44
    for ln in lines:
        d.text(((x+20)*S,ty*S),ln,font=FS,fill=MUT); ty+=23

def arrow(x1,y1,x2,y2,label=None,color=ACC,dashed=False,ly=None):
    import math
    if dashed:
        dist=math.hypot(x2-x1,y2-y1); n=max(int(dist/12),1)
        for i in range(0,n,2):
            t1,t2=i/n,min((i+0.7)/n,1)
            d.line([(x1+(x2-x1)*t1)*S,(y1+(y2-y1)*t1)*S,(x1+(x2-x1)*t2)*S,(y1+(y2-y1)*t2)*S],fill=color,width=2*S)
    else:
        d.line([x1*S,y1*S,x2*S,y2*S],fill=color,width=3*S)
    ang=math.atan2(y2-y1,x2-x1)
    for a in (ang+2.6,ang-2.6):
        d.line([x2*S,y2*S,(x2+11*math.cos(a))*S,(y2+11*math.sin(a))*S],fill=color,width=3*S)
    if label:
        mx,my=(x1+x2)/2,(ly if ly is not None else (y1+y2)/2-12)
        tw=d.textlength(label,font=FL)/S
        d.rectangle([(mx-tw/2-6)*S,(my-3)*S,(mx+tw/2+6)*S,(my+19)*S],fill='#0B0E13')
        d.text(((mx-tw/2)*S,my*S),label,font=FL,fill=color)

d.text((60*S,40*S),'Pouchen Eats — 系統架構（v1.1）',font=FT,fill=TXT)
d.text((60*S,82*S),'寶成台中特約商店查詢站 · 817 家 · PWA · 全免費額度運行',font=FST,fill=MUT)
d.line([60*S,116*S,1540*S,116*S],fill=EDGE,width=2*S)

# ── 正式環境 ──
box(60,146,280,104,'使用者',['公司同事（手機為主）','PWA 可安裝、離線可瀏覽'],PUR,'前台')

box(60,300,340,224,'Firebase Hosting',
 ['GCP 專案：pouchen-eats','pouchen-eats.web.app','','Angular 19 PWA（深色主題）','登入 / 列表·卡片切換 / 明細',
  '優惠附件 dialog / 版本履歷','優惠圖片 WebP 隨前端部署'],ACC,'免費')

box(640,300,340,224,'Cloud Run',
 ['GCP 專案：pouchen-eats-api','（跨專案：帳單額度限制）','','Node 20 + Express','JWT 30天 / bcrypt / rate limit',
  '連動計數 / 密碼重設端點','min=0 max=1 · 冷啟 1–3 秒'],GRN,'免費額度')

box(1220,300,320,224,'MongoDB Atlas M0',
 ['stores（817 家）','· 折扣文字 / 附件 / 合約','· placeId / 價位 / 評分','· 營業狀態 / 經緯度','users（工號名單）','','白名單 0.0.0.0/0（永久）'],'#e8a33d','免費')

arrow(210,250,210,300,None,PUR)
arrow(400,380,640,380,'HTTPS + JWT（CORS 跨網域）',ACC)
arrow(980,380,1220,380,'mongodb+srv',GRN)

# ── Google Maps 平台 ──
box(640,570,340,120,'Google Maps 平台',
 ['Maps Embed API（前端 iframe 地圖）','Places API（本機批次腳本）','兩把 key 分離：公開/私密'],ORG,'免費額度')
arrow(400,524,700,570,'地圖 iframe（embed key 公開+referrer 限制）',ORG,dashed=True,ly=545)

# ── 資料管線 ──
d.line([60*S,740*S,1540*S,740*S],fill=EDGE,width=2*S)
d.text((60*S,758*S),'資料管線（本機手動執行，約每月一次；金鑰集中於根目錄 .env）',font=FH,fill=TXT)

box(60,806,270,140,'① 原站爬取',['pouchen.benefit.com.tw','列表 POST 分頁 52 頁','fetch-text.js：明細+附件','（需登入 cookie）'],'#8b95a5','來源')
box(380,806,270,140,'② 加工',['convert.js → WebP','（檔頭判型別，.php=PNG）','places-enrich.js →','價位/評分/營業狀態'],PUR,'Node')
box(700,806,270,140,'③ 驗證',['places-verify.js','路名+門牌離線比對','198/207 自動確認','錯配 --find / --set 修'],'#8b95a5','品管')
box(1020,806,270,140,'④ 上傳',['seed-remote.js','POST /api/admin/seed','bulkWrite → Atlas','（x-seed-key 驗證）'],GRN,'HTTPS 443')

arrow(330,876,380,876,None,MUT); arrow(650,876,700,876,None,MUT); arrow(970,876,1020,876,None,MUT)
arrow(1220,850,1330,530,'寫入',ORG)
arrow(700,806,390,530,'圖片隨 build 部署',ACC,dashed=True,ly=680)
arrow(500,806,780,694,'Places API',ORG,dashed=True,ly=760)

# ── 備註 ──
d.line([60*S,996*S,1540*S,996*S],fill=EDGE,width=2*S)
notes=[
 ('為何前後端在不同 GCP 專案：','帳號「可啟用計費的專案數」達上限，pouchen-eats 綁不了帳單；Hosting rewrite 不支援跨專案 → 前端直打 Cloud Run + CORS。'),
 ('公司網路限制：','辦公室防火牆擋 27017 連不到 Atlas → 本機開發一律走雲端 API（npm run start:cloud）；seed 走 443 打 admin 端點。'),
 ('原站防護（爬蟲注意）：','列表 GET 會被強制登出、快打觸發 429 WAF；折扣文字藏在 text_to_image?data=<base64>，解碼還原。'),
 ('金鑰配置：','本機祕密集中根目錄 .env（一檔全包）；embed key 公開+referrer 限制；正式祕密在 Secret Manager。'),
 ('費用防線：','全部服務在永久免費額度內；max-instances=1 + 預算警示 $1。'),
]
y=1016
for k,v in notes:
    d.text((60*S,y*S),'•',font=FS,fill=ACC)
    d.text((80*S,y*S),k,font=f(14,True),fill=TXT)
    d.text((80*S,(y+22)*S),v,font=FXS,fill=MUT)
    y+=52

img.resize((W,H),Image.LANCZOS).save('/sessions/upbeat-epic-cannon/mnt/outputs/diag2/architecture.png')
print('done')
