// جلورا ميت — اجتماعات فيديو من المتصفح | Cloudflare Worker + D1
function jsonRes(data, status) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
function randToken(len) {
  const c = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let s = ''; const a = new Uint8Array(len || 24); crypto.getRandomValues(a);
  for (let i = 0; i < a.length; i++) s += c[a[i] % c.length];
  return s;
}
function roomCode() {
  const c = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = ''; const a = new Uint8Array(6); crypto.getRandomValues(a);
  for (let i = 0; i < 6; i++) s += c[a[i] % c.length];
  return s;
}
async function hashPw(pw, salt) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pw));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
function getCookie(req, name) {
  const m = (req.headers.get('Cookie') || '').match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : null;
}
function setCookie(name, val) {
  return name + '=' + encodeURIComponent(val) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000';
}
async function getSetting(env, key) {
  const r = await env.DB.prepare('SELECT value FROM settings WHERE key=?').bind(key).first();
  return r ? r.value : null;
}
async function getAdmin(req, env) {
  const t = getCookie(req, 'adm_sess'); if (!t) return null;
  const s = await env.DB.prepare("SELECT token FROM admin_sessions WHERE token=? AND created_at > datetime('now','-7 days')").bind(t).first();
  return s ? t : null;
}
async function getSubscriber(req, env) {
  const t = getCookie(req, 'sub_sess'); if (!t) return null;
  return await env.DB.prepare("SELECT s.* FROM subscriber_sessions ss JOIN subscribers s ON s.id=ss.subscriber_id WHERE ss.token=? AND ss.created_at > datetime('now','-30 days')").bind(t).first();
}
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
// بيانات الإشارات بتتخزن في D1 كنص JSON، فلازم تترجع ككائن للعميل
function safeJson(t) {
  if (t == null) return null;
  if (typeof t !== 'string') return t;
  try { return JSON.parse(t); } catch (e) { return null; }
}

const CSS = '*{box-sizing:border-box;margin:0;padding:0}'
  + 'body{font-family:Cairo,sans-serif;background:linear-gradient(160deg,#1a0b2e 0%,#2d1b4e 55%,#1a0b2e 100%);color:#fff;min-height:100vh}'
  + 'a{color:#e9c46a;text-decoration:none}'
  + '.wrap{max-width:640px;margin:0 auto;padding:24px 16px 60px}'
  + '.brand{text-align:center;padding:26px 0 8px}'
  + '.brand h1{font-size:34px;font-weight:800;background:linear-gradient(90deg,#e9c46a,#f4a261,#e9c46a);-webkit-background-clip:text;background-clip:text;color:transparent}'
  + '.brand p{color:#c9b8e8;margin-top:6px;font-size:15px}'
  + '.card{background:rgba(255,255,255,.06);border:1px solid rgba(233,196,106,.25);border-radius:18px;padding:20px;margin:16px 0}'
  + '.card h2{font-size:19px;margin-bottom:12px;color:#e9c46a}'
  + 'input,textarea,select{width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.3);color:#fff;font-family:inherit;font-size:15px;margin-bottom:10px}'
  + 'input:focus,textarea:focus{outline:none;border-color:#e9c46a}'
  + 'button,.btn{display:inline-block;background:linear-gradient(90deg,#e9c46a,#f4a261);color:#23103f;border:none;padding:12px 22px;border-radius:12px;font-family:inherit;font-size:16px;font-weight:700;cursor:pointer}'
  + 'button:disabled{opacity:.5;cursor:default}'
  + '.btn2{background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.25)}'
  + '.row{display:flex;gap:10px;flex-wrap:wrap}'
  + '.muted{color:#c9b8e8;font-size:13px}'
  + '.msg{padding:12px 14px;border-radius:12px;margin:10px 0;font-size:14px;display:none}'
  + '.msg.ok{display:block;background:rgba(46,160,67,.2);border:1px solid #2ea043}'
  + '.msg.err{display:block;background:rgba(220,60,60,.18);border:1px solid #dc3c3c}'
  + 'footer{text-align:center;color:#9d8bc0;font-size:13px;margin-top:30px;line-height:2}'
  + 'table{width:100%;border-collapse:collapse;font-size:14px}'
  + 'th,td{padding:9px 8px;border-bottom:1px solid rgba(255,255,255,.12);text-align:right;vertical-align:top}'
  + 'th{color:#e9c46a}'
  + '.nav{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}'
  + '.nav a{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);color:#fff;padding:8px 14px;border-radius:10px;font-size:14px}'
  + '.stat{display:inline-block;background:rgba(255,255,255,.07);border:1px solid rgba(233,196,106,.25);border-radius:14px;padding:14px 18px;margin:5px;text-align:center;min-width:100px}'
  + '.stat b{display:block;font-size:24px;color:#e9c46a}'
  + '.badge{display:inline-block;padding:2px 10px;border-radius:20px;font-size:12px}'
  + '.b-pend{background:rgba(244,162,97,.25);color:#f4a261}.b-ok{background:rgba(46,160,67,.25);color:#5fd97e}.b-no{background:rgba(220,60,60,.25);color:#ff7b7b}';

function layout(title, body, opts) {
  opts = opts || {};
  return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
    + '<title>' + esc(title) + '</title>'
    + '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet">'
    + '<style>' + CSS + '</style></head><body><div class="wrap">' + body
    + '<footer>' + (opts.control !== false ? '<a href="/admin">الكنترول</a> · ' : '')
    + 'تصميم وتطوير <b>أسماء كمال الحامدي</b> · 01040621695</footer>'
    + '</div></body></html>';
}

function homePage(siteName, showControl) {
  const body = '<div class="brand"><h1>' + esc(siteName) + '</h1>'
    + '<p>اجتماعات فيديو وصوت من المتصفح، من غير برامج ولا تسجيل — مجانًا حتى ٥ أشخاص 🌍</p></div>'
    + '<div class="card"><h2>🎥 ابدأ اجتماع جديد</h2>'
    + '<div id="subInfo" class="muted" style="margin-bottom:8px;display:none"></div>'
    + '<input id="cname" placeholder="اسمك" maxlength="40">'
    + '<input id="ctitle" placeholder="عنوان الاجتماع (اختياري)" maxlength="80">'
    + '<button onclick="createRoom()" style="width:100%">ابدأ الاجتماع</button>'
    + '<div id="cerr" class="msg"></div></div>'
    + '<div class="card"><h2>🔗 انضم لاجتماع</h2>'
    + '<input id="jcode" placeholder="كود الغرفة (٦ حروف)" maxlength="6" style="text-transform:uppercase">'
    + '<button onclick="joinRoom()" style="width:100%">انضم</button>'
    + '<div id="jerr" class="msg"></div></div>'
    + '<div class="card"><h2>⭐ مميزات إضافية للمشتركين</h2>'
    + '<p class="muted" style="margin-bottom:10px">السبورة التفاعلية، غرف أكتر، وعدد أشخاص أكبر في المكالمة. سجّل طلب اشتراك وبياناتك هتوصل للإدارة للموافقة.</p>'
    + '<div class="row"><a class="btn" href="/register" style="flex:1;text-align:center">طلب اشتراك</a>'
    + '<a class="btn btn2" href="/login" style="flex:1;text-align:center">دخول المشتركين</a></div></div>'
    + '<scr' + 'ipt>'
    + 'fetch("/api/me").then(r=>r.json()).then(d=>{if(d.subscriber){var el=document.getElementById("subInfo");el.style.display="block";'
    + 'el.innerHTML="أهلًا <b>"+d.subscriber.name+"</b> — غرفك: حتى "+d.subscriber.max_participants+" أشخاص"+(d.subscriber.whiteboard?" والسبورة مفعّلة ✅":" والسبورة غير مفعّلة")+" · <a href=\\"/logout\\">خروج</a>";}}).catch(()=>{});'
    + 'function err(id,m){var e=document.getElementById(id);e.textContent=m;e.className="msg err"}'
    + 'function createRoom(){var n=document.getElementById("cname").value.trim();if(!n){err("cerr","اكتب اسمك الأول");return}'
    + 'fetch("/api/rooms",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:n,title:document.getElementById("ctitle").value.trim()})})'
    + '.then(r=>r.json().then(d=>({ok:r.ok,d:d}))).then(x=>{if(!x.ok){err("cerr",x.d.error||"حصل خطأ");return}location.href="/room/"+x.d.code+"?peer="+x.d.peer;}).catch(()=>err("cerr","مفيش اتصال"));}'
    + 'function joinRoom(){var c=document.getElementById("jcode").value.trim().toUpperCase();if(c.length<4){err("jerr","اكتب كود الغرفة");return}location.href="/room/"+c;}'
    + '</scr' + 'ipt>';
  return layout(siteName, body, { control: showControl });
}

// ==================== صفحة الغرفة ====================
function roomPage(code, siteName, benefits) {
  const body = `
  <div id="prejoin">
    <div class="brand"><h1>${esc(siteName)}</h1><p>غرفة اجتماع · كود الغرفة: <b>${code}</b></p></div>
    <div class="card"><h2>👋 انضم للاجتماع</h2>
      <input id="jname" placeholder="اسمك" maxlength="40">
      <button onclick="joinBtn()" style="width:100%">دخول الاجتماع</button>
      <div id="jerr" class="msg"></div>
      <p class="muted" style="margin-top:8px">هنطلب إذن الكاميرا والمايك. لو رفضت هتدخل تسمع وتشوف بس من غير ما حد يشوفك.</p>
    </div>
  </div>
  <div id="roomUI" style="display:none">
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0">
      <b id="roomName" style="font-size:18px"></b>
      <span class="muted">كود الغرفة: <b>${code}</b></span>
      <button class="btn2" style="padding:6px 12px;font-size:13px" onclick="copyLink()">📋 نسخ اللينك</button>
      <span id="pcount" class="badge b-ok"></span>
      <span id="timeLeft" class="badge b-pend" style="display:none"></span>
      <span id="mediaWarn" class="badge b-no" style="display:none"></span>
    </div>
    <div id="grid"></div>
    <div id="ctrl">
      <button id="bMic" onclick="toggleMic()">🎙️</button>
      <button id="bCam" onclick="toggleCam()">📷</button>
      <button id="bShare" onclick="toggleShare()">🖥️</button>
      <button id="bWb" onclick="toggleWb()">🖊️ السبورة</button>
      <button id="bCalc" onclick="toggleCalc()">🧮</button>
      <button id="bChat" onclick="toggleChat()">💬 <span id="chatBadge" style="display:none">•</span></button>
      <button id="bEnd" class="btn2" style="display:none;border-color:#dc3c3c;color:#ff7b7b" onclick="endRoom()">⏹️ إنهاء</button>
      <button class="btn2" onclick="leaveRoom()">🚪 خروج</button>
    </div>
    <div id="chatPanel" style="display:none">
      <div id="chatBox"></div>
      <div class="row" style="margin-top:8px">
        <input id="chatIn" placeholder="اكتب رسالة..." style="flex:1;margin:0" onkeydown="if(event.key==='Enter')sendChat()">
        <button onclick="sendChat()" style="padding:10px 16px">إرسال</button>
      </div>
    </div>
    <div id="wbWrap" style="display:none">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0">
        <span class="muted">السبورة</span>
        <input type="color" id="wbColor" value="#ffffff" style="width:40px;height:34px;padding:2px;margin:0">
        <button class="btn2" style="padding:6px 10px;font-size:13px" onclick="wbMode='pen'">✏️ قلم</button>
        <button class="btn2" style="padding:6px 10px;font-size:13px" onclick="wbMode='erase'">🧽 مساحة</button>
        <button class="btn2" style="padding:6px 10px;font-size:13px" onclick="wbClear()">🗑️ مسح الكل</button>
        <span id="wbNote" class="muted"></span>
      </div>
      <canvas id="wb"></canvas>
    </div>
    <div id="ended" style="display:none" class="card"><h2>انتهى الاجتماع</h2><a class="btn" href="/">العودة للرئيسية</a></div>
    <div id="calcWrap" style="display:none">
      <div id="calcBox">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b>🧮 الآلة الحاسبة</b><button class="btn2" style="padding:4px 10px" onclick="toggleCalc()">✕</button></div>
        <input id="calcDisp" readonly style="text-align:left;direction:ltr;font-size:22px;margin-bottom:8px">
        <div id="calcKeys"></div>
      </div>
    </div>
    <div id="upModal" style="display:none">
      <div class="card" style="max-width:420px;margin:80px auto">
        <h2>⭐ ميزة مدفوعة</h2>
        <p class="muted" style="margin-bottom:10px">الميزة دي متاحة للمشتركين بس. مميزات الاشتراك:</p>
        <p id="upBenefits" style="white-space:pre-line;margin-bottom:12px"></p>
        <div class="row"><a class="btn" href="/register" style="flex:1;text-align:center">اطلب اشتراك</a><button class="btn2" style="flex:1" onclick="document.getElementById('upModal').style.display='none'">لاحقًا</button></div>
      </div>
    </div>
  </div>
  <style>
  #grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:8px}
  .tile{position:relative;background:#000;border-radius:14px;overflow:hidden;aspect-ratio:4/3;border:1px solid rgba(233,196,106,.25)}
  .tile video{width:100%;height:100%;object-fit:cover}
  .tile.me video{transform:scaleX(-1)}
  .tile .lbl{position:absolute;bottom:6px;right:8px;background:rgba(0,0,0,.55);padding:2px 10px;border-radius:10px;font-size:12px}
  .tile .tap{position:absolute;bottom:6px;left:8px;background:rgba(233,196,106,.95);color:#23103f;padding:3px 10px;border-radius:10px;font-size:12px;font-weight:700;cursor:pointer}
  .tile .shr{position:absolute;top:6px;right:8px;background:rgba(244,162,97,.85);color:#23103f;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:700}
  #ctrl{position:sticky;bottom:10px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;background:rgba(26,11,46,.92);padding:12px;border-radius:16px;margin-top:14px;border:1px solid rgba(233,196,106,.25)}
  #ctrl button{font-size:18px;padding:10px 14px}
  #ctrl button.off{background:#dc3c3c;color:#fff}
  #chatPanel{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);border-radius:14px;padding:12px;margin-top:12px}
  #chatBox{max-height:260px;overflow-y:auto}
  #chatBox .m{margin:6px 0;font-size:14px}
  #chatBox .m b{color:#e9c46a}
  #wbWrap{background:rgba(255,255,255,.05);border-radius:14px;padding:8px;margin-top:12px}
  #wb{width:100%;height:420px;background:#1e1e2e;border-radius:10px;touch-action:none;cursor:crosshair}
  #chatBadge{color:#ff7b7b;font-size:20px;line-height:0}
  #calcWrap{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:40}
  #calcBox{max-width:300px;margin:100px auto;background:#2d1b4e;border:1px solid rgba(233,196,106,.4);border-radius:16px;padding:14px}
  #calcKeys{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
  #calcKeys button{padding:12px 0;font-size:18px}
  #upModal{position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:50;padding:16px}
  </style>
  <scr` + `ipt>
  const CODE=${JSON.stringify(code)};
  const qp=new URLSearchParams(location.search);
  let myId=qp.get('peer')||null, myName='', isHost=false, wbOn=false;
  let localStream=null, screenStream=null, sharing=false, chatOpen=false, chatUnread=0;
  const pcs={}, names={};
  let sigSince=0, chatSince=0, strkSince=0, pollTimer=null;
  let wbMode='pen', wbQueue=[], wbLast=null, maxMin=0, roomStart=0, calcOn=false;
  const BENEFITS=${JSON.stringify(benefits || '• سبورة تفاعلية\n• مدة اجتماع أطول\n• غرف أكثر\n• عدد أشخاص أكبر في المكالمة')};
  function showUpgrade(){
    document.getElementById('upBenefits').textContent=BENEFITS;
    document.getElementById('upModal').style.display='';
  }
  const CALC_KEYS=['C','(',')','/','7','8','9','*','4','5','6','-','1','2','3','+','0','.','%','='];
  let calcInit=false;
  function calcPress(k){
    const d=document.getElementById('calcDisp');
    if(k==='C'){d.value='';return;}
    if(k==='='){try{const e=d.value;if(/^[0-9+*/.()% -]+$/.test(e))d.value=String(Function('return ('+e+')')());}catch(err){d.value='خطأ';}return;}
    d.value+=k;
  }
  function toggleCalc(){
    if(!calcOn)return showUpgrade();
    const w=document.getElementById('calcWrap');
    w.style.display=w.style.display==='none'?'':'none';
    if(!calcInit){calcInit=true;
      const ks=document.getElementById('calcKeys');
      CALC_KEYS.forEach(k=>{const b=document.createElement('button');b.textContent=k;b.onclick=()=>calcPress(k);ks.appendChild(b);});
    }
  }
  function tickClock(){
    if(!maxMin)return;
    const left=Math.max(0,Math.ceil(maxMin-(Date.now()-roomStart)/60000));
    const el=document.getElementById('timeLeft');
    el.textContent='⏰ متبقي '+left+' دقيقة';
    el.className='badge '+(left<=5?'b-no':'b-pend');
  }

  function jerr(m){var e=document.getElementById('jerr');e.textContent=m;e.className='msg err';}
  async function joinBtn(){
    var n=document.getElementById('jname').value.trim();
    if(!n){jerr('اكتب اسمك الأول');return}
    doJoin(n,null);
  }
  async function doJoin(name,peer){
    try{
      const r=await fetch('/api/room/'+CODE+'/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:name,peer:peer})});
      const d=await r.json();
      if(!r.ok){jerr(d.error||'حصل خطأ');return}
      myId=d.peer;isHost=d.is_host;wbOn=d.whiteboard;calcOn=!!d.calc;myName=d.name;sigSince=d.sig_max||0;
      maxMin=d.max_minutes||0;roomStart=d.created_at?Date.parse(d.created_at.replace(' ','T')+'Z'):Date.now();
      if(maxMin>0){document.getElementById('timeLeft').style.display='';tickClock();setInterval(tickClock,15000);}
      document.getElementById('prejoin').style.display='none';
      document.getElementById('roomUI').style.display='';
      document.getElementById('roomName').textContent=d.title||'اجتماع';
      if(isHost)document.getElementById('bEnd').style.display='';
      if(!wbOn)document.getElementById('bWb').style.opacity='.55';
      if(!calcOn)document.getElementById('bCalc').style.opacity='.55';
      await startMedia();
      startPoll();
    }catch(e){jerr('مفيش اتصال، جرب تاني');}
  }
  async function startMedia(){
    try{localStream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280}},audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});}
    catch(e){
      try{localStream=await navigator.mediaDevices.getUserMedia({audio:true});}
      catch(e2){
        try{localStream=await navigator.mediaDevices.getUserMedia({video:true});}
        catch(e3){localStream=new MediaStream();}
      }
    }
    const hasA=!!localStream.getAudioTracks().length, hasV=!!localStream.getVideoTracks().length;
    addTile('me',myName+' (أنت)'+(hasV?'':' — الكاميرا مقفولة'),localStream,true);
    if(!hasA){
      document.getElementById('bMic').className='off';
      const w=document.getElementById('mediaWarn');
      w.style.display='';w.textContent='🎙️ المايك مش متاح — اسمعي بس';
    }else if(!hasV){
      document.getElementById('bCam').className='off';
    }
  }
  function addTile(id,name,stream,me){
    if(document.getElementById('t-'+id))return;
    const t=document.createElement('div');t.className='tile'+(me?' me':'');t.id='t-'+id;
    const v=document.createElement('video');v.autoplay=true;v.playsInline=true;if(me)v.muted=true;v.srcObject=stream;
    const l=document.createElement('div');l.className='lbl';l.textContent=name||'';
    t.appendChild(v);t.appendChild(l);
    if(!me){const s=document.createElement('div');s.className='shr';s.id='shr-'+id;s.style.display='none';s.textContent='🖥️ يشارك الشاشة';t.appendChild(s);}
    document.getElementById('grid').appendChild(t);
  }
  function removeTile(id){const t=document.getElementById('t-'+id);if(t)t.remove();}
  function copyLink(){
    const u=location.origin+'/room/'+CODE;
    const done=()=>alert('اللينك اتنسخ ✅ ابعته لأي حد عايز يدخل');
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(u).then(done,()=>prompt('انسخ اللينك ده:',u));}
    else prompt('انسخ اللينك ده:',u);
  }

  // ---------- WebRTC ----------
  const RTC_CFG={iceServers:[
    {urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']},
    {urls:'turn:openrelay.metered.ca:80',username:'openrelayproject',credential:'openrelayproject'},
    {urls:'turn:openrelay.metered.ca:443',username:'openrelayproject',credential:'openrelayproject'},
    {urls:'turn:openrelay.metered.ca:443?transport=tcp',username:'openrelayproject',credential:'openrelayproject'}
  ]};
  const remoteStreams={}, present={};
  function cssId(id){return (window.CSS&&CSS.escape)?CSS.escape(String(id)):String(id).replace(/([^\w-])/g,'\\$1');}
  function descOut(d){return d?(d.toJSON?d.toJSON():{type:d.type,sdp:d.sdp}):null;}
  function candOut(c){return c?(c.toJSON?c.toJSON():c):null;}
  function sendSignal(to,type,data){
    fetch('/api/room/'+CODE+'/signal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peer:myId,to:to,type:type,data:data})}).catch(()=>{});
  }
  function peerStream(id){ if(!remoteStreams[id])remoteStreams[id]=new MediaStream(); return remoteStreams[id]; }
  function hideTap(id){
    const t=document.getElementById('t-'+cssId(id)); if(!t)return;
    const b=t.querySelector('.tap'); if(b)b.style.display='none';
  }
  function showTap(id){
    const t=document.getElementById('t-'+cssId(id)); if(!t)return;
    let b=t.querySelector('.tap');
    if(!b){
      b=document.createElement('div');b.className='tap';b.textContent='🔊 اضغطي للصوت';
      b.onclick=(ev)=>{
        ev.stopPropagation();
        const v=t.querySelector('video');
        if(v){v.muted=false;const p=v.play();if(p&&p.catch)p.catch(()=>{});}
        b.style.display='none';
      };
      t.appendChild(b);
    }
    b.style.display='';
  }
  // الصورة تبدأ مكتومة عشان تظهر على طول، وبعدين نحاول نشغل الصوت
  function playRemote(id,v){
    v.muted=true;
    const p=v.play&&v.play();
    if(!p||!p.then){v.muted=false;return;}
    p.then(()=>{
      v.muted=false;
      const p2=v.play&&v.play();
      if(p2&&p2.then){
        p2.then(()=>hideTap(id)).catch(()=>{v.muted=true;const p3=v.play&&v.play();if(p3&&p3.catch)p3.catch(()=>{});showTap(id);});
      }else{hideTap(id);}
    }).catch(()=>{showTap(id);});
  }
  function attachRemote(id,force){
    const v=document.querySelector('#t-'+cssId(id)+' video');
    if(!v)return;
    const s=peerStream(id);
    if(force){v.srcObject=null;}
    if(v.srcObject!==s)v.srcObject=s;
    playRemote(id,v);
  }
  function ensurePeer(remoteId,remoteName){
    if(pcs[remoteId])return pcs[remoteId];
    names[remoteId]=remoteName||names[remoteId]||'';
    // طرف واحد بس هو اللي يبدأ العرض، فمفيش تعارض عروض بين الاتنين
    const polite=String(myId)<String(remoteId);
    const initiator=polite;
    const pc=new RTCPeerConnection(RTC_CFG);
    const st={pc:pc,polite:polite,initiator:initiator,makingOffer:false,ignoreOffer:false,queue:[]};
    pcs[remoteId]=st;
    if(initiator){
      // ممر صوت وممر فيديو دائمين، فالصوت بيتبعت حتى لو الكاميرا اتقفلت
      try{
        st.aTrans=pc.addTransceiver('audio',{direction:'sendrecv'});
        st.vTrans=pc.addTransceiver('video',{direction:'sendrecv'});
        if(localStream){
          const a=localStream.getAudioTracks()[0], v=localStream.getVideoTracks()[0];
          if(a){const p1=st.aTrans.sender.replaceTrack(a);if(p1&&p1.catch)p1.catch(()=>{});}
          if(v){const p2=st.vTrans.sender.replaceTrack(v);if(p2&&p2.catch)p2.catch(()=>{});}
        }
      }catch(e){ if(localStream)localStream.getTracks().forEach(t=>{try{pc.addTrack(t,localStream);}catch(e2){}}); }
    }
    pc.onnegotiationneeded=async()=>{
      try{
        st.makingOffer=true;
        const offer=await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignal(remoteId,'desc',descOut(pc.localDescription));
      }catch(e){console.warn('negotiation',e);}
      finally{st.makingOffer=false;}
    };
    pc.onicecandidate=e=>{if(e.candidate)sendSignal(remoteId,'ice',candOut(e.candidate));};
    pc.ontrack=e=>{
      const s=peerStream(remoteId);
      const isNew=!s.getTracks().some(t=>t.id===e.track.id);
      if(isNew)s.addTrack(e.track);
      e.track.onunmute=()=>attachRemote(remoteId,true);
      attachRemote(remoteId,isNew&&e.track.kind==='audio');
    };
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==='failed'){
        try{pc.restartIce();}catch(e){}
        st.makingOffer=false;
        try{pc.onnegotiationneeded();}catch(e){}
      }
    };
    addTile(remoteId,names[remoteId],null,false);
    return st;
  }
  async function flushIce(st){
    const q=st.queue; st.queue=[];
    for(const c of q){ try{await st.pc.addIceCandidate(c);}catch(e){} }
  }
  async function handleSignal(sig){
    if(sig.to&&sig.to!==myId)return;
    if(sig.from===myId)return;
    if(!present[sig.from])return;             // إشارة من شخص مش موجود في الغرفة
    let data=sig.data;
    if(typeof data==='string'){ try{data=JSON.parse(data);}catch(e){return;} }
    if(!data)return;
    const st=ensurePeer(sig.from,names[sig.from]||'');
    const pc=st.pc;
    if(sig.type==='desc'){
      const desc=data;
      if(!desc.type||!desc.sdp)return;
      const readyForOffer=!st.makingOffer&&(pc.signalingState==='stable'||pc.signalingState==='have-remote-offer');
      const collision=desc.type==='offer'&&!readyForOffer;
      st.ignoreOffer=!st.polite&&collision;
      if(st.ignoreOffer)return;
      if(collision){ try{await pc.setRemoteDescription({type:'rollback'});}catch(e){} }
      try{
        await pc.setRemoteDescription(desc);
        await flushIce(st);
        if(desc.type==='offer'){
          // نحط صوتنا وصورتنا على الممرات اللي جت في العرض قبل ما نرد
          if(localStream){
            pc.getTransceivers().forEach(tr=>{
              const kind=tr.receiver.track.kind;
              const t=localStream.getTracks().find(x=>x.kind===kind);
              if(!t)return;
              try{tr.direction='sendrecv';}catch(e){}
              const pr=tr.sender.replaceTrack(t);
              if(pr&&pr.catch)pr.catch(()=>{});
              if(kind==='video')st.vTrans=tr; else st.aTrans=tr;
            });
          }
          const ans=await pc.createAnswer();
          await pc.setLocalDescription(ans);
          sendSignal(sig.from,'desc',descOut(pc.localDescription));
        }
      }catch(e){console.warn('sdp',desc.type,pc.signalingState,e);}
    }else if(sig.type==='ice'){
      if(!pc.remoteDescription){st.queue.push(data);return;}
      try{await pc.addIceCandidate(data);}catch(e){}
    }
  }
  function dropPeer(id){
    if(pcs[id]){try{pcs[id].pc.close();}catch(e){}delete pcs[id];}
    delete names[id];delete remoteStreams[id];delete present[id];removeTile(id);
  }

  // ---------- الاستطلاع ----------
  async function poll(){
    if(!myId)return;
    try{
      const r=await fetch('/api/room/'+CODE+'/poll?peer='+myId+'&sig='+sigSince+'&chat='+chatSince+'&strk='+strkSince);
      const d=await r.json();
      if(!r.ok){if(d.error==='closed')return showEnded();return}
      if(d.closed)return showEnded();
      document.getElementById('pcount').textContent=d.participants.length+' في الاجتماع';
      const seen={};
      Object.keys(present).forEach(k=>delete present[k]);
      d.participants.forEach(p=>{
        if(p.id===myId)return;
        seen[p.id]=1;present[p.id]=1;
        if(!pcs[p.id])ensurePeer(p.id,p.name);
        const t=document.getElementById('t-'+cssId(p.id));
        if(t){const l=t.querySelector('.lbl');if(l&&p.name)l.textContent=p.name;}
        const s=document.getElementById('shr-'+p.id);
        if(s)s.style.display=p.sharing?'':'none';
      });
      Object.keys(pcs).forEach(id=>{if(!seen[id])dropPeer(id);});
      d.signals.forEach(s=>{sigSince=Math.max(sigSince,s.id);handleSignal(s);});
      d.strokes.forEach(s=>{strkSince=Math.max(strkSince,s.id);wbApply(s.data);});
      d.chat.forEach(m=>{
        chatSince=Math.max(chatSince,m.id);
        const box=document.getElementById('chatBox');
        const div=document.createElement('div');div.className='m';
        const b=document.createElement('b');b.textContent=m.name+': ';
        div.appendChild(b);div.appendChild(document.createTextNode(m.text));
        box.appendChild(div);box.scrollTop=box.scrollHeight;
        if(!chatOpen&&m.peer!==myId){chatUnread++;const cb=document.getElementById('chatBadge');cb.style.display='';cb.textContent=chatUnread;}
      });
      if(d.signals.length||d.chat.length||d.strokes.length)lastChange=Date.now();
    }catch(e){}
    const idle=Date.now()-lastChange>25000;
    pollTimer=setTimeout(poll,idle?3000:1500);
  }
  let lastChange=Date.now();
  function startPoll(){poll();}

  // ---------- الأدوات ----------
  function toggleMic(){
    const t=localStream&&localStream.getAudioTracks()[0];
    if(!t)return alert('المايك مش متاح');
    t.enabled=!t.enabled;
    document.getElementById('bMic').className=t.enabled?'':'off';
  }
  function toggleCam(){
    const t=localStream&&localStream.getVideoTracks()[0];
    if(!t)return alert('الكاميرا مش متاحة');
    t.enabled=!t.enabled;
    document.getElementById('bCam').className=t.enabled?'':'off';
  }
  async function toggleShare(){
    if(sharing){stopShare();return;}
    try{
      screenStream=await navigator.mediaDevices.getDisplayMedia({video:true});
      const track=screenStream.getVideoTracks()[0];
      track.onended=stopShare;
      Object.values(pcs).forEach(st=>{
        const sender=(st.vTrans&&st.vTrans.sender)||st.pc.getSenders().find(s=>s.track&&s.track.kind==='video');
        if(sender){const p=sender.replaceTrack(track);if(p&&p.catch)p.catch(()=>{});}
      });
      const meV=document.querySelector('#t-me video');if(meV)meV.srcObject=screenStream;
      sharing=true;document.getElementById('bShare').className='off';
      fetch('/api/room/'+CODE+'/share',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peer:myId,sharing:1})}).catch(()=>{});
    }catch(e){}
  }
  function stopShare(){
    if(!sharing)return;
    const track=localStream&&localStream.getVideoTracks()[0];
    Object.values(pcs).forEach(st=>{
      const sender=(st.vTrans&&st.vTrans.sender)||st.pc.getSenders().find(s=>s.track&&s.track.kind==='video');
      if(sender&&track){const p=sender.replaceTrack(track);if(p&&p.catch)p.catch(()=>{});}
    });
    if(screenStream)screenStream.getTracks().forEach(t=>t.stop());
    screenStream=null;sharing=false;
    const meV=document.querySelector('#t-me video');if(meV)meV.srcObject=localStream;
    document.getElementById('bShare').className='';
    fetch('/api/room/'+CODE+'/share',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peer:myId,sharing:0})}).catch(()=>{});
  }
  function toggleChat(){
    chatOpen=!chatOpen;
    document.getElementById('chatPanel').style.display=chatOpen?'':'none';
    if(chatOpen){chatUnread=0;document.getElementById('chatBadge').style.display='none';}
  }
  function sendChat(){
    const inp=document.getElementById('chatIn');
    const t=inp.value.trim();if(!t)return;
    inp.value='';
    fetch('/api/room/'+CODE+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peer:myId,text:t})}).catch(()=>{});
  }
  async function endRoom(){
    if(!confirm('متأكد إنك عايز تنهي الاجتماع للكل؟'))return;
    await fetch('/api/room/'+CODE+'/end',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peer:myId})}).catch(()=>{});
    showEnded();
  }
  function leaveRoom(){
    fetch('/api/room/'+CODE+'/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peer:myId})}).catch(()=>{});
    location.href='/';
  }
  function showEnded(){
    if(pollTimer)clearTimeout(pollTimer);
    Object.keys(pcs).forEach(dropPeer);
    if(localStream)localStream.getTracks().forEach(t=>t.stop());
    document.getElementById('grid').innerHTML='';
    document.getElementById('ctrl').style.display='none';
    document.getElementById('wbWrap').style.display='none';
    document.getElementById('chatPanel').style.display='none';
    const eh=document.querySelector('#ended h2');
    if(maxMin>0&&(Date.now()-roomStart)>=maxMin*60000){eh.innerHTML='انتهت مدة الاجتماع المجانية ('+maxMin+' دقيقة) ⏰<br><span style="font-size:14px;color:#c9b8e8">للمدة الأطول يحتاج صاحب الغرفة اشتراك</span><br><a class="btn" href="/register" style="margin-top:10px">اطلب اشتراك</a>';}
    document.getElementById('ended').style.display='';
  }

  // ---------- السبورة ----------
  let wbCtx=null,wbDrawing=false;
  function wbSetup(){
    const c=document.getElementById('wb');
    c.width=c.offsetWidth*2;c.height=840;
    wbCtx=c.getContext('2d');
    wbCtx.lineCap='round';wbCtx.lineJoin='round';
    c.onpointerdown=e=>{if(!isHost)return;wbDrawing=true;wbLast=wbPos(e);c.setPointerCapture(e.pointerId);};
    c.onpointermove=e=>{
      if(!wbDrawing||!isHost)return;
      const p=wbPos(e);
      const seg={c:document.getElementById('wbColor').value,w:wbMode==='erase'?24:4,m:wbMode,pts:[wbLast.x,wbLast.y,p.x,p.y]};
      wbDraw(seg);wbQueue.push(seg);wbLast=p;
    };
    c.onpointerup=()=>{wbDrawing=false;wbLast=null;};
    setInterval(()=>{
      if(!wbQueue.length)return;
      const q=wbQueue;wbQueue=[];
      fetch('/api/room/'+CODE+'/stroke',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peer:myId,data:{t:'segs',segs:q}})}).catch(()=>{wbQueue=q.concat(wbQueue);});
    },400);
  }
  function wbPos(e){
    const c=document.getElementById('wb'),r=c.getBoundingClientRect();
    return{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};
  }
  function wbDraw(seg){
    if(!wbCtx)return;
    const c=document.getElementById('wb');
    wbCtx.strokeStyle=seg.c;wbCtx.lineWidth=seg.w*2;
    wbCtx.globalCompositeOperation=seg.m==='erase'?'destination-out':'source-over';
    wbCtx.beginPath();
    wbCtx.moveTo(seg.pts[0]*c.width,seg.pts[1]*c.height);
    wbCtx.lineTo(seg.pts[2]*c.width,seg.pts[3]*c.height);
    wbCtx.stroke();
    wbCtx.globalCompositeOperation='source-over';
  }
  function wbApply(d){
    if(d.t==='clear'){if(wbCtx)wbCtx.clearRect(0,0,document.getElementById('wb').width,document.getElementById('wb').height);return;}
    if(d.t==='segs'){d.segs.forEach(wbDraw);return;}
    if(d.pts)wbDraw(d);
  }
  function wbClear(){
    if(!isHost)return;
    if(!confirm('تمسح السبورة كلها؟'))return;
    if(wbCtx)wbCtx.clearRect(0,0,document.getElementById('wb').width,document.getElementById('wb').height);
    fetch('/api/room/'+CODE+'/stroke',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peer:myId,data:{t:'clear'}})}).catch(()=>{});
  }
  function toggleWb(){
    if(!wbOn)return showUpgrade();
    const w=document.getElementById('wbWrap');
    const open=w.style.display==='none';
    w.style.display=open?'':'none';
    if(open&&!wbCtx)wbSetup();
    if(open&&!isHost)document.getElementById('wbNote').textContent='المضيف بس اللي يقدر يكتب على السبورة';
  }

  // ---------- البداية ----------
  document.addEventListener('click',function(){
    document.querySelectorAll('#grid .tile:not(.me) video').forEach(function(v){
      if(v.muted){v.muted=false;const p=v.play();if(p&&p.catch)p.catch(function(){v.muted=true;});}
    });
    document.querySelectorAll('#grid .tap').forEach(function(b){b.style.display='none';});
  });
  window.addEventListener('beforeunload',()=>{if(myId)navigator.sendBeacon&&navigator.sendBeacon('/api/room/'+CODE+'/leave',new Blob([JSON.stringify({peer:myId})],{type:'application/json'}));});
  if(myId){doJoin('',myId);}
  </scr` + `ipt>`;
  return layout('اجتماع — ' + siteName, body, { control: false });
}

// ==================== صفحات الاشتراك والدخول ====================
function registerPage(siteName, extras) {
  extras = extras || {};
  let info = '';
  if (extras.benefits) info += '<div class="card"><h2>⭐ مميزات الاشتراك</h2><p style="white-space:pre-line">' + esc(extras.benefits) + '</p></div>';
  if (extras.prices || extras.payment || extras.contacts) {
    info += '<div class="card"><h2>💰 الأسعار والدفع</h2>'
      + (extras.prices ? '<p style="margin-bottom:8px;white-space:pre-line">' + esc(extras.prices) + '</p>' : '')
      + (extras.payment ? '<p style="margin-bottom:8px" class="muted">طرق الدفع: ' + esc(extras.payment) + '</p>' : '')
      + (extras.contacts ? '<p class="muted">للتواصل: ' + esc(extras.contacts) + '</p>' : '')
      + '</div>';
  }
  const body = '<div class="brand"><h1>' + esc(siteName) + '</h1><p>طلب اشتراك في المميزات الإضافية ⭐</p></div>' + info
    + '<div class="card"><h2>سجّل بياناتك</h2>'
    + '<p class="muted" style="margin-bottom:10px">السبورة التفاعلية، غرف أكتر، وعدد أشخاص أكبر في المكالمة. بياناتك هتوصل للإدارة وهيتم تفعيل اشتراكك بعد الموافقة.</p>'
    + '<input id="rname" placeholder="الاسم" maxlength="60">'
    + '<input id="rphone" placeholder="رقم التواصل (موبايل/واتساب)" maxlength="30">'
    + '<input id="rpass" type="password" placeholder="باسورد لدخول حسابك بعد الموافقة" maxlength="60">'
    + '<textarea id="rdetails" placeholder="بيانات إضافية: بتدرّس إيه؟ محتاج كام غرفة؟ عدد الطلبة؟" rows="4" maxlength="500"></textarea>'
    + '<button onclick="doRegister()" style="width:100%">إرسال الطلب</button>'
    + '<div id="rerr" class="msg"></div></div>'
    + '<p class="muted" style="text-align:center">عندك حساب متفعل؟ <a href="/login">ادخل من هنا</a></p>'
    + '<scr' + 'ipt>function doRegister(){'
    + 'var n=document.getElementById("rname").value.trim(),p=document.getElementById("rphone").value.trim(),pw=document.getElementById("rpass").value,dt=document.getElementById("rdetails").value.trim();'
    + 'var e=document.getElementById("rerr");'
    + 'if(!n||!p||!pw){e.textContent="املأ الاسم ورقم التواصل والباسورد";e.className="msg err";return}'
    + 'fetch("/api/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:n,phone:p,password:pw,details:dt})})'
    + '.then(r=>r.json().then(d=>({ok:r.ok,d:d}))).then(x=>{'
    + 'if(!x.ok){e.textContent=x.d.error||"حصل خطأ";e.className="msg err";return}'
    + 'document.querySelector(".card").innerHTML="<h2>تم ✅</h2><p>طلبك وصل للإدارة. بعد الموافقة هتقدر تدخل برقمك والباسورد من صفحة دخول المشتركين وتستمتع بالمميزات.</p><p style=margin-top:10px><a class=btn href=/>العودة للرئيسية</a></p>";'
    + '}).catch(()=>{e.textContent="مفيش اتصال";e.className="msg err";});'
    + '}</scr' + 'ipt>';
  return layout('طلب اشتراك — ' + siteName, body, {});
}

function loginPage(siteName, msg) {
  const body = '<div class="brand"><h1>' + esc(siteName) + '</h1><p>دخول المشتركين</p></div>'
    + '<div class="card"><h2>🔑 تسجيل الدخول</h2>'
    + (msg ? '<div class="msg err" style="display:block">' + esc(msg) + '</div>' : '')
    + '<input id="lphone" placeholder="رقم التواصل" maxlength="30">'
    + '<input id="lpass" type="password" placeholder="الباسورد" maxlength="60">'
    + '<button onclick="doLogin()" style="width:100%">دخول</button>'
    + '<div id="lerr" class="msg"></div></div>'
    + '<scr' + 'ipt>function doLogin(){'
    + 'var p=document.getElementById("lphone").value.trim(),pw=document.getElementById("lpass").value;'
    + 'var e=document.getElementById("lerr");'
    + 'fetch("/api/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({phone:p,password:pw})})'
    + '.then(r=>r.json().then(d=>({ok:r.ok,d:d}))).then(x=>{'
    + 'if(!x.ok){e.textContent=x.d.error||"بيانات غلط";e.className="msg err";return}location.href="/";'
    + '}).catch(()=>{e.textContent="مفيش اتصال";e.className="msg err";});'
    + '}</scr' + 'ipt>';
  return layout('دخول المشتركين — ' + siteName, body, {});
}

// ==================== صفحات الكنترول ====================
function adminLoginPage(msg) {
  const body = '<div class="brand"><h1>الكنترول</h1></div>'
    + '<div class="card"><h2>🔐 دخول الإدارة</h2>'
    + (msg ? '<div class="msg err" style="display:block">' + esc(msg) + '</div>' : '')
    + '<form method="POST" action="/api/admin/login">'
    + '<input name="u" placeholder="اسم المستخدم" required>'
    + '<input name="p" type="password" placeholder="الرمز" required>'
    + '<button type="submit" style="width:100%">دخول</button></form></div>';
  return layout('الكنترول', body, { control: false });
}
function adminNav() {
  return '<div class="nav"><a href="/admin">الرئيسية</a><a href="/admin/regs">طلبات الاشتراك</a><a href="/admin/subs">المشتركين</a><a href="/admin/rooms">الغرف</a><a href="/admin/settings">الإعدادات</a><a href="/admin/logout">خروج</a></div>';
}
async function adminDash(env) {
  const subs = await env.DB.prepare("SELECT COUNT(*) c FROM subscribers WHERE status='approved'").first();
  const pend = await env.DB.prepare("SELECT COUNT(*) c FROM subscribers WHERE status='pending'").first();
  const rooms = await env.DB.prepare('SELECT COUNT(*) c FROM rooms').first();
  const active = await env.DB.prepare("SELECT COUNT(*) c FROM rooms WHERE closed=0 AND last_active > datetime('now','-2 hours')").first();
  const body = '<div class="brand"><h1>الكنترول</h1></div>' + adminNav()
    + '<div style="text-align:center">'
    + '<div class="stat"><b>' + pend.c + '</b>طلبات منتظرة</div>'
    + '<div class="stat"><b>' + subs.c + '</b>مشترك مفعل</div>'
    + '<div class="stat"><b>' + active.c + '</b>غرفة نشطة دلوقتي</div>'
    + '<div class="stat"><b>' + rooms.c + '</b>إجمالي الغرف</div>'
    + '</div>';
  return layout('الكنترول', body, { control: false });
}
function adminRegs(rows) {
  let tr = '';
  rows.forEach(r => {
    tr += '<tr><td><b>' + esc(r.name) + '</b><br><span class="muted">' + esc(r.phone) + '</span><br><span class="muted">' + esc(r.details || '') + '</span></td>'
      + '<td><form method="POST" action="/api/admin/reg" style="min-width:150px">'
      + '<input type="hidden" name="id" value="' + r.id + '">'
      + '<label class="muted"><input type="checkbox" name="whiteboard" value="1" style="width:auto"> السبورة</label>'
      + '<label class="muted"><input type="checkbox" name="calc" value="1" style="width:auto"> الآلة الحاسبة</label>'
      + '<input name="maxp" type="number" min="1" max="100" value="10" placeholder="عدد الأشخاص">'
      + '<input name="maxr" type="number" min="1" max="100" value="3" placeholder="عدد الغرف">'
      + '<input name="maxm" type="number" min="0" max="5000" value="50" placeholder="مدة الاجتماع بالدقائق (0 = مفتوحة)">'
      + '<div class="row"><button name="action" value="approve" style="padding:8px 14px;font-size:13px">✅ موافقة</button>'
      + '<button name="action" value="reject" class="btn2" style="padding:8px 14px;font-size:13px">❌ رفض</button></div>'
      + '</form></td></tr>';
  });
  const body = '<div class="brand"><h1>طلبات الاشتراك</h1></div>' + adminNav()
    + '<div class="card">' + (rows.length ? '<table><tr><th>البيانات</th><th>الموافقة</th></tr>' + tr + '</table>' : '<p class="muted">مفيش طلبات منتظرة 🎉</p>') + '</div>';
  return layout('طلبات الاشتراك — الكنترول', body, { control: false });
}
function adminSubs(rows) {
  let tr = '';
  rows.forEach(r => {
    const st = r.status === 'approved' ? '<span class="badge b-ok">مفعل</span>' : r.status === 'pending' ? '<span class="badge b-pend">منتظر</span>' : '<span class="badge b-no">' + (r.status === 'stopped' ? 'موقوف' : 'مرفوض') + '</span>';
    tr += '<tr><td><b>' + esc(r.name) + '</b> ' + st + '<br><span class="muted">' + esc(r.phone) + '</span><br><span class="muted">' + esc(r.details || '') + '</span></td>'
      + '<td><form method="POST" action="/api/admin/sub" style="min-width:150px">'
      + '<input type="hidden" name="id" value="' + r.id + '">'
      + '<label class="muted"><input type="checkbox" name="whiteboard" value="1"' + (r.whiteboard ? ' checked' : '') + ' style="width:auto"> السبورة</label>'
      + '<label class="muted"><input type="checkbox" name="calc" value="1"' + (r.calc ? ' checked' : '') + ' style="width:auto"> الآلة الحاسبة</label>'
      + '<input name="maxp" type="number" min="1" max="100" value="' + r.max_participants + '" placeholder="عدد الأشخاص">'
      + '<input name="maxr" type="number" min="1" max="100" value="' + r.max_rooms + '" placeholder="عدد الغرف">'
      + '<input name="maxm" type="number" min="0" max="5000" value="' + (r.max_minutes || 0) + '" placeholder="مدة الاجتماع بالدقائق (0 = مفتوحة)">'
      + '<div class="row">'
      + '<button name="action" value="save" style="padding:8px 12px;font-size:13px">💾 حفظ</button>'
      + '<button name="action" value="stop" class="btn2" style="padding:8px 12px;font-size:13px">⏸️ إيقاف</button>'
      + '<button name="action" value="delete" class="btn2" style="padding:8px 12px;font-size:13px;border-color:#dc3c3c;color:#ff7b7b" onclick="return confirm(\'حذف المشترك نهائيًا؟\')">🗑️</button>'
      + '</div></form></td></tr>';
  });
  const body = '<div class="brand"><h1>المشتركين</h1></div>' + adminNav()
    + '<div class="card">' + (rows.length ? '<table><tr><th>المشترك</th><th>الإعدادات</th></tr>' + tr + '</table>' : '<p class="muted">مفيش مشتركين لسه</p>') + '</div>';
  return layout('المشتركين — الكنترول', body, { control: false });
}
function adminRooms(rows) {
  let tr = '';
  rows.forEach(r => {
    tr += '<tr><td><b>' + esc(r.code) + '</b><br><span class="muted">' + esc(r.title || 'اجتماع') + '</span></td>'
      + '<td>' + r.pcount + '</td><td>' + r.max_participants + '</td><td>' + (r.whiteboard_enabled ? '✅' : '❌') + '</td>'
      + '<td><span class="muted">' + esc(r.owner_name || 'زائر') + '</span></td>'
      + '<td><form method="POST" action="/api/admin/room-close"><input type="hidden" name="code" value="' + esc(r.code) + '"><button class="btn2" style="padding:6px 12px;font-size:13px;border-color:#dc3c3c;color:#ff7b7b">إنهاء</button></form></td></tr>';
  });
  const body = '<div class="brand"><h1>الغرف النشطة</h1></div>' + adminNav()
    + '<div class="card">' + (rows.length ? '<table><tr><th>الغرفة</th><th>موجودين</th><th>الحد</th><th>سبورة</th><th>صاحب الغرفة</th><th></th></tr>' + tr + '</table>' : '<p class="muted">مفيش غرف شغالة دلوقتي</p>') + '</div>';
  return layout('الغرف — الكنترول', body, { control: false });
}
// ==================== API ====================
async function readBody(req) {
  // نقرا الجسم مرة واحدة بس: req.json() لو فشل بيستهلك الجسم فالفورم مايوصلش
  let t = '';
  try { t = await req.text(); } catch (e) { return {}; }
  if (!t) return {};
  try { const o = JSON.parse(t); if (o && typeof o === 'object') return o; } catch (e) {}
  const o = {};
  try { new URLSearchParams(t).forEach((v, k) => o[k] = v); } catch (e2) {}
  return o;
}
const STALE_MS = 60000;

async function apiCreateRoom(req, env) {
  const b = await readBody(req);
  const name = (b.name || '').trim().slice(0, 40);
  if (!name) return jsonRes({ error: 'اكتب اسمك الأول' }, 400);
  const sub = await getSubscriber(req, env);
  let ownerId = null, maxP = 5, wb = 0, maxM = 50, calc = 0;
  if (sub) {
    if (sub.status !== 'approved') return jsonRes({ error: 'اشتراكك مش مفعل. استنى موافقة الإدارة أو ادخل كزائر.' }, 403);
    const act = await env.DB.prepare("SELECT COUNT(*) c FROM rooms WHERE owner_id=? AND closed=0 AND last_active > datetime('now','-2 hours')").bind(sub.id).first();
    if (act.c >= sub.max_rooms) return jsonRes({ error: 'وصلت للحد الأقصى للغرف المفتوحة (' + sub.max_rooms + '). اقفل غرفة قديمة أو اطلب زيادة من الإدارة.' }, 403);
    ownerId = sub.id; maxP = sub.max_participants || 5; wb = sub.whiteboard ? 1 : 0; maxM = sub.max_minutes || 0; calc = sub.calc ? 1 : 0;
  }
  const code = roomCode();
  const peer = randToken(16);
  await env.DB.prepare('INSERT INTO rooms (code, owner_id, title, max_participants, whiteboard_enabled, max_minutes, calc_enabled) VALUES (?,?,?,?,?,?,?)')
    .bind(code, ownerId, (b.title || '').trim().slice(0, 80), maxP, wb, maxM, calc).run();
  await env.DB.prepare('INSERT INTO participants (room_code, peer_id, name, is_host, last_seen) VALUES (?,?,?,1,?)')
    .bind(code, peer, name, Date.now()).run();
  return jsonRes({ code: code, peer: peer });
}
async function apiJoin(req, env, code) {
  const b = await readBody(req);
  const room = await env.DB.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first();
  if (!room) return jsonRes({ error: 'الغرفة دي مش موجودة. اتأكد من الكود.' }, 404);
  if (room.closed) return jsonRes({ error: 'الاجتماع ده انتهى.' }, 410);
  const mxRow = await env.DB.prepare('SELECT COALESCE(MAX(id),0) m FROM signals WHERE room_code=?').bind(code).first();
  const sigMax = mxRow ? (mxRow.m || 0) : 0;
  if (room.max_minutes > 0) {
    const ageMin = (Date.now() - Date.parse(room.created_at.replace(' ', 'T') + 'Z')) / 60000;
    if (ageMin >= room.max_minutes) {
      await env.DB.prepare('UPDATE rooms SET closed=1 WHERE code=?').bind(code).run();
      return jsonRes({ error: 'انتهت مدة الاجتماع المجانية (' + room.max_minutes + ' دقيقة). للمدة الأطول يحتاج صاحب الغرفة اشتراك.' }, 410);
    }
  }
  if (b.peer) {
    const p = await env.DB.prepare('SELECT * FROM participants WHERE room_code=? AND peer_id=?').bind(code, b.peer).first();
    if (p) {
      const nm = (b.name || '').trim().slice(0, 40) || p.name;
      await env.DB.prepare('UPDATE participants SET name=?, last_seen=? WHERE room_code=? AND peer_id=?').bind(nm, Date.now(), code, b.peer).run();
      return jsonRes({ peer: b.peer, name: nm, is_host: !!p.is_host, whiteboard: !!room.whiteboard_enabled, calc: !!room.calc_enabled, title: room.title, max: room.max_participants, max_minutes: room.max_minutes, created_at: room.created_at, sig_max: sigMax });
    }
  }
  const name = (b.name || '').trim().slice(0, 40) || 'ضيف';
  const cnt = await env.DB.prepare('SELECT COUNT(*) c FROM participants WHERE room_code=? AND last_seen>?').bind(code, Date.now() - STALE_MS).first();
  if (cnt.c >= room.max_participants) return jsonRes({ error: 'الغرفة ممتلئة (الحد ' + room.max_participants + ' أشخاص). العدد الأكبر محتاج اشتراك من صاحب الغرفة.' }, 403);
  const peer = randToken(16);
  await env.DB.prepare('INSERT INTO participants (room_code, peer_id, name, is_host, last_seen) VALUES (?,?,?,0,?)')
    .bind(code, peer, name, Date.now()).run();
  return jsonRes({ peer: peer, name: name, is_host: false, whiteboard: !!room.whiteboard_enabled, calc: !!room.calc_enabled, title: room.title, max: room.max_participants, max_minutes: room.max_minutes, created_at: room.created_at, sig_max: sigMax });
}
async function apiSimple(req, env, code, kind) {
  const b = await readBody(req);
  const peer = b.peer || '';
  const me = await env.DB.prepare('SELECT * FROM participants WHERE room_code=? AND peer_id=?').bind(code, peer).first();
  const room = await env.DB.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first();
  if (!room) return jsonRes({ error: 'closed' }, 404);
  if (kind === 'leave') {
    await env.DB.prepare('DELETE FROM participants WHERE room_code=? AND peer_id=?').bind(code, peer).run();
    return jsonRes({ ok: true });
  }
  if (!me) return jsonRes({ error: 'مش موجود في الغرفة' }, 403);
  if (kind === 'signal') {
    await env.DB.prepare('INSERT INTO signals (room_code, from_peer, to_peer, type, data) VALUES (?,?,?,?,?)')
      .bind(code, peer, b.to || '', b.type || '', JSON.stringify(b.data || null)).run();
    return jsonRes({ ok: true });
  }
  if (kind === 'chat') {
    const t = (b.text || '').trim().slice(0, 500);
    if (!t) return jsonRes({ ok: true });
    await env.DB.prepare('INSERT INTO chat (room_code, peer_id, name, text) VALUES (?,?,?,?)').bind(code, peer, me.name, t).run();
    return jsonRes({ ok: true });
  }
  if (kind === 'stroke') {
    if (!room.whiteboard_enabled) return jsonRes({ error: 'السبورة مش مفعلة' }, 403);
    if (!me.is_host) return jsonRes({ error: 'المضيف بس اللي يقدر يكتب' }, 403);
    await env.DB.prepare('INSERT INTO strokes (room_code, peer_id, data) VALUES (?,?,?)').bind(code, peer, JSON.stringify(b.data || {})).run();
    return jsonRes({ ok: true });
  }
  if (kind === 'share') {
    await env.DB.prepare('UPDATE participants SET sharing=? WHERE room_code=? AND peer_id=?').bind(b.sharing ? 1 : 0, code, peer).run();
    return jsonRes({ ok: true });
  }
  if (kind === 'end') {
    if (!me.is_host) return jsonRes({ error: 'المضيف بس اللي يقدر ينهي' }, 403);
    await env.DB.prepare('UPDATE rooms SET closed=1 WHERE code=?').bind(code).run();
    return jsonRes({ ok: true });
  }
  return jsonRes({ error: '؟' }, 400);
}

// ==================== المشتركين والإدارة API ====================
async function apiRegister(req, env) {
  const b = await readBody(req);
  const name = (b.name || '').trim().slice(0, 60), phone = (b.phone || '').trim().slice(0, 30), pw = String(b.password || '');
  if (!name || !phone || !pw) return jsonRes({ error: 'املأ الاسم ورقم التواصل والباسورد' }, 400);
  if (pw.length < 4) return jsonRes({ error: 'الباسورد لازم ٤ حروف أو أرقام على الأقل' }, 400);
  const ex = await env.DB.prepare('SELECT id, status FROM subscribers WHERE phone=?').bind(phone).first();
  if (ex) return jsonRes({ error: 'الرقم ده مسجل قبل كده' + (ex.status === 'pending' ? ' وطلبه مستني الموافقة' : ' — ادخل من صفحة دخول المشتركين') }, 400);
  const salt = randToken(12);
  const h = await hashPw(pw, salt);
  await env.DB.prepare('INSERT INTO subscribers (name, phone, pass_hash, salt, details) VALUES (?,?,?,?,?)')
    .bind(name, phone, h, salt, (b.details || '').trim().slice(0, 500)).run();
  return jsonRes({ ok: true });
}
async function apiLogin(req, env) {
  const b = await readBody(req);
  const sub = await env.DB.prepare('SELECT * FROM subscribers WHERE phone=?').bind((b.phone || '').trim()).first();
  if (!sub) return jsonRes({ error: 'الرقم ده مش مسجل' }, 401);
  const h = await hashPw(String(b.password || ''), sub.salt);
  if (h !== sub.pass_hash) return jsonRes({ error: 'الباسورد غلط' }, 401);
  if (sub.status === 'pending') return jsonRes({ error: 'طلبك لسه مستني موافقة الإدارة ⏳' }, 403);
  if (sub.status !== 'approved') return jsonRes({ error: 'الاشتراك ده موقوف. كلمي الإدارة.' }, 403);
  const t = randToken(24);
  await env.DB.prepare('INSERT INTO subscriber_sessions (token, subscriber_id) VALUES (?,?)').bind(t, sub.id).run();
  return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Set-Cookie': setCookie('sub_sess', t) } });
}
async function apiAdminLogin(req, env) {
  const b = await readBody(req);
  const adm = await env.DB.prepare('SELECT * FROM admins WHERE username=?').bind((b.u || '').trim()).first();
  const fail = Response.redirect(new URL('/admin?err=1', req.url), 303);
  if (!adm) return fail;
  const h = await hashPw(String(b.p || ''), adm.salt);
  if (h !== adm.pass_hash) return fail;
  const t = randToken(24);
  await env.DB.prepare('INSERT INTO admin_sessions (token) VALUES (?)').bind(t).run();
  return new Response(null, { status: 303, headers: { 'Location': '/admin', 'Set-Cookie': setCookie('adm_sess', t) } });
}
async function apiAdminReg(req, env) {
  const b = await readBody(req);
  const id = Number(b.id);
  if (b.action === 'approve') {
    await env.DB.prepare("UPDATE subscribers SET status='approved', whiteboard=?, calc=?, max_participants=?, max_rooms=?, max_minutes=? WHERE id=?")
      .bind(b.whiteboard ? 1 : 0, b.calc ? 1 : 0, Math.max(1, Math.min(100, Number(b.maxp) || 10)), Math.max(1, Math.min(100, Number(b.maxr) || 3)), Math.max(0, Math.min(5000, Number(b.maxm) || 0)), id).run();
  } else if (b.action === 'reject') {
    await env.DB.prepare("UPDATE subscribers SET status='rejected' WHERE id=?").bind(id).run();
  }
  return Response.redirect(new URL('/admin/regs', req.url), 303);
}
async function apiAdminSub(req, env) {
  const b = await readBody(req);
  const id = Number(b.id);
  if (b.action === 'save') {
    await env.DB.prepare("UPDATE subscribers SET whiteboard=?, calc=?, max_participants=?, max_rooms=?, max_minutes=?, status='approved' WHERE id=?")
      .bind(b.whiteboard ? 1 : 0, b.calc ? 1 : 0, Math.max(1, Math.min(100, Number(b.maxp) || 10)), Math.max(1, Math.min(100, Number(b.maxr) || 3)), Math.max(0, Math.min(5000, Number(b.maxm) || 0)), id).run();
  } else if (b.action === 'stop') {
    await env.DB.prepare("UPDATE subscribers SET status='stopped' WHERE id=?").bind(id).run();
  } else if (b.action === 'delete') {
    await env.DB.prepare('DELETE FROM subscribers WHERE id=?').bind(id).run();
    await env.DB.prepare('DELETE FROM subscriber_sessions WHERE subscriber_id=?').bind(id).run();
  }
  return Response.redirect(new URL('/admin/subs', req.url), 303);
}
async function apiAdminSettings(req, env) {
  const b = await readBody(req);
  if (b.site_name) await env.DB.prepare('INSERT INTO settings (key,value) VALUES (\'site_name\',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(String(b.site_name).slice(0, 60)).run();
  await env.DB.prepare('INSERT INTO settings (key,value) VALUES (\'show_control\',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(b.show_control ? '1' : '0').run();
  const pairs = [['prices', b.prices], ['payment_methods', b.payment], ['contact_numbers', b.contacts], ['benefits', b.benefits]];
  for (const pair of pairs) {
    await env.DB.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(pair[0], String(pair[1] || '').slice(0, 1000)).run();
  }
  return Response.redirect(new URL('/admin/settings?ok=1', req.url), 303);
}
async function apiAdminPassword(req, env) {
  const b = await readBody(req);
  const rows = await env.DB.prepare('SELECT * FROM admins').all();
  const list = rows.results || [];
  const oldPw = String(b.old || '');
  let okRow = null;
  for (const r of list) {
    if ((await hashPw(oldPw, r.salt)) === r.pass_hash) { okRow = r; break; }
  }
  if (!okRow || String(b.newp || '').length < 4) return Response.redirect(new URL('/admin/settings?err=1', req.url), 303);
  const salt = randToken(12);
  // بنغيّر الرمز لكل صفوف الإدارة، فمفيش صف قديم بيفضل برمز قديم
  await env.DB.prepare('UPDATE admins SET pass_hash=?, salt=?').bind(await hashPw(String(b.newp), salt), salt).run();
  return Response.redirect(new URL('/admin/settings?ok=1', req.url), 303);
}

// ==================== الراوتر ====================
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    const m = req.method;
    try {
      if (p === '/' && m === 'GET') {
        const sn = (await getSetting(env, 'site_name')) || 'جلورا ميت';
        const sc = (await getSetting(env, 'show_control')) !== '0';
        return new Response(homePage(sn, sc), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      if (p === '/register' && m === 'GET') {
        const sn0 = (await getSetting(env, 'site_name')) || 'جلورا ميت';
        const extras = { prices: await getSetting(env, 'prices'), payment: await getSetting(env, 'payment_methods'), contacts: await getSetting(env, 'contact_numbers'), benefits: await getSetting(env, 'benefits') };
        return new Response(registerPage(sn0, extras), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      if (p === '/login' && m === 'GET') return new Response(loginPage((await getSetting(env, 'site_name')) || 'جلورا ميت'), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      if (p === '/logout') return new Response(null, { status: 303, headers: { 'Location': '/', 'Set-Cookie': setCookie('sub_sess', '', 0) } });
      if (p === '/api/me') {
        const sub = await getSubscriber(req, env);
        return jsonRes({ subscriber: sub && sub.status === 'approved' ? { name: sub.name, whiteboard: sub.whiteboard, max_participants: sub.max_participants } : null });
      }
      if (p === '/api/rooms' && m === 'POST') return apiCreateRoom(req, env);
      if (p === '/api/register' && m === 'POST') return apiRegister(req, env);
      if (p === '/api/login' && m === 'POST') return apiLogin(req, env);
      const rm = p.match(/^\/room\/([A-Z0-9]{4,8})$/i);
      if (rm && m === 'GET') {
        return new Response(roomPage(rm[1].toUpperCase(), (await getSetting(env, 'site_name')) || 'جلورا ميت', await getSetting(env, 'benefits')), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      const ra = p.match(/^\/api\/room\/([A-Z0-9]{4,8})\/([a-z]+)$/i);
      if (ra) {
        const code = ra[1].toUpperCase(), kind = ra[2].toLowerCase();
        if (kind === 'join' && m === 'POST') return apiJoin(req, env, code);
        if (kind === 'poll' && m === 'GET') return apiSimple_poll(req, env, code);
        if (m === 'POST') return apiSimple(req, env, code, kind);
      }
      if (p === '/admin' && m === 'GET') {
        if (!(await getAdmin(req, env))) return new Response(adminLoginPage(url.searchParams.get('err') ? 'بيانات غلط' : ''), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        return new Response(await adminDash(env), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      if (p === '/api/admin/login' && m === 'POST') return apiAdminLogin(req, env);
      if (p === '/admin/logout') return new Response(null, { status: 303, headers: { 'Location': '/', 'Set-Cookie': setCookie('adm_sess', '', 0) } });
      if (p === '/admin/regs' && m === 'GET') {
        if (!(await getAdmin(req, env))) return Response.redirect(new URL('/admin', req.url), 303);
        const rows = await env.DB.prepare("SELECT * FROM subscribers WHERE status='pending' ORDER BY id DESC").all();
        return new Response(adminRegs(rows.results), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      if (p === '/admin/subs' && m === 'GET') {
        if (!(await getAdmin(req, env))) return Response.redirect(new URL('/admin', req.url), 303);
        const rows = await env.DB.prepare('SELECT * FROM subscribers ORDER BY id DESC').all();
        return new Response(adminSubs(rows.results), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      if (p === '/admin/rooms' && m === 'GET') {
        if (!(await getAdmin(req, env))) return Response.redirect(new URL('/admin', req.url), 303);
        const rows = await env.DB.prepare("SELECT r.*, (SELECT COUNT(*) FROM participants pt WHERE pt.room_code=r.code) pcount, (SELECT name FROM subscribers s WHERE s.id=r.owner_id) owner_name FROM rooms r WHERE r.closed=0 AND r.last_active > datetime('now','-2 hours') ORDER BY r.last_active DESC").all();
        return new Response(adminRooms(rows.results), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      if (p === '/admin/settings' && m === 'GET') {
        if (!(await getAdmin(req, env))) return Response.redirect(new URL('/admin', req.url), 303);
        const sn = (await getSetting(env, 'site_name')) || 'جلورا ميت';
        const sc = (await getSetting(env, 'show_control')) !== '0';
        const ex = { prices: await getSetting(env, 'prices'), payment: await getSetting(env, 'payment_methods'), contacts: await getSetting(env, 'contact_numbers'), benefits: await getSetting(env, 'benefits') };
        return new Response(adminSettingsPage(sn, sc, url.searchParams.get('err'), url.searchParams.get('ok'), ex), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      if (p === '/api/admin/reg' && m === 'POST') { if (!(await getAdmin(req, env))) return jsonRes({ error: 'x' }, 401); return apiAdminReg(req, env); }
      if (p === '/api/admin/sub' && m === 'POST') { if (!(await getAdmin(req, env))) return jsonRes({ error: 'x' }, 401); return apiAdminSub(req, env); }
      if (p === '/api/admin/settings' && m === 'POST') { if (!(await getAdmin(req, env))) return jsonRes({ error: 'x' }, 401); return apiAdminSettings(req, env); }
      if (p === '/api/admin/password' && m === 'POST') { if (!(await getAdmin(req, env))) return jsonRes({ error: 'x' }, 401); return apiAdminPassword(req, env); }
      if (p === '/api/admin/room-close' && m === 'POST') {
        if (!(await getAdmin(req, env))) return jsonRes({ error: 'x' }, 401);
        const b = await readBody(req);
        await env.DB.prepare('UPDATE rooms SET closed=1 WHERE code=?').bind((b.code || '')).run();
        return Response.redirect(new URL('/admin/rooms', req.url), 303);
      }
      return new Response('صفحة مش موجودة — <a href="/">الرئيسية</a>', { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    } catch (e) {
      return jsonRes({ error: 'خطأ في السيرفر', detail: String(e && e.message || e) }, 500);
    }
  }
};
async function apiSimple_poll(req, env, code) { return apiPoll(req, env, code); }

function adminSettingsPage(sn, sc, err, ok, ex) {
  ex = ex || {};
  const body = '<div class="brand"><h1>الإعدادات</h1></div>' + adminNav()
    + (err ? '<div class="msg err" style="display:block">الرمز الحالي غلط أو الجديد قصير</div>' : '')
    + (ok ? '<div class="msg ok" style="display:block">تم الحفظ ✅</div>' : '')
    + '<div class="card"><h2>⚙️ إعدادات الموقع</h2>'
    + '<form method="POST" action="/api/admin/settings">'
    + '<label class="muted">اسم الموقع</label><input name="site_name" value="' + esc(sn) + '" maxlength="60">'
    + '<label class="muted"><input type="checkbox" name="show_control" value="1"' + (sc ? ' checked' : '') + ' style="width:auto"> إظهار زرار الكنترول تحت في الصفحة الرئيسية</label>'
    + '<br><br><label class="muted">الأسعار (تظهر في صفحة طلب الاشتراك)</label>'
    + '<textarea name="prices" rows="3" maxlength="1000" placeholder="مثال: السبورة: ١٠٠ جنيه شهريًا&#10;غرفة إضافية: ٥٠ جنيه&#10;مدة مفتوحة: ٢٠٠ جنيه">' + esc(ex.prices) + '</textarea>'
    + '<label class="muted">طرق الدفع</label>'
    + '<textarea name="payment" rows="2" maxlength="500" placeholder="مثال: فودافون كاش / انستاباي">' + esc(ex.payment) + '</textarea>'
    + '<label class="muted">أرقام التواصل</label>'
    + '<textarea name="contacts" rows="2" maxlength="500" placeholder="مثال: 01040621695 واتساب">' + esc(ex.contacts) + '</textarea>'
    + '<button type="submit">حفظ</button></form></div>'
    + '<div class="card"><h2>🔑 تغيير رمز الإدارة</h2>'
    + '<form method="POST" action="/api/admin/password">'
    + '<input name="old" type="password" placeholder="الرمز الحالي" required>'
    + '<input name="newp" type="password" placeholder="الرمز الجديد" required>'
    + '<button type="submit">تغيير</button></form></div>';
  return layout('الإعدادات — الكنترول', body, { control: false });
}

async function apiPoll(req, env, code) {
  const url = new URL(req.url);
  const peer = url.searchParams.get('peer') || '';
  const sig = Number(url.searchParams.get('sig')) || 0;
  const chat = Number(url.searchParams.get('chat')) || 0;
  const strk = Number(url.searchParams.get('strk')) || 0;
  const room = await env.DB.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first();
  if (!room) return jsonRes({ error: 'closed' }, 404);
  if (!room.closed && room.max_minutes > 0) {
    const ageMin = (Date.now() - Date.parse(room.created_at.replace(' ', 'T') + 'Z')) / 60000;
    if (ageMin >= room.max_minutes) { await env.DB.prepare('UPDATE rooms SET closed=1 WHERE code=?').bind(code).run(); room.closed = 1; }
  }
  const writes = [];
  if (peer) writes.push(env.DB.prepare('UPDATE participants SET last_seen=? WHERE room_code=? AND peer_id=?').bind(Date.now(), code, peer));
  writes.push(env.DB.prepare("UPDATE rooms SET last_active=datetime('now') WHERE code=? AND last_active < datetime('now','-60 seconds')").bind(code));
  writes.push(env.DB.prepare('DELETE FROM participants WHERE room_code=? AND last_seen<?').bind(code, Date.now() - STALE_MS));
  writes.push(env.DB.prepare("DELETE FROM signals WHERE room_code=? AND created_at < datetime('now','-30 minutes')").bind(code));
  await env.DB.batch(writes);
  // الإشارات بتتقرا الأول وبعدها المشاركين: صف المشارك بيتضاف قبل الإشارة دايماً،
  // فالترتيب ده يضمن إن أي إشارة راجعة صاحبها موجود في نفس الرد
  const signals = await env.DB.prepare('SELECT id, from_peer "from", to_peer "to", type, data FROM signals WHERE room_code=? AND id>? AND to_peer=? ORDER BY id LIMIT 200').bind(code, sig, peer).all();
  const sigOut = signals.results.map(s => ({ id: s.id, from: s.from, to: s.to, type: s.type, data: safeJson(s.data) }));
  const parts = await env.DB.prepare('SELECT peer_id id, name, is_host host, sharing FROM participants WHERE room_code=?').bind(code).all();
  const chats = await env.DB.prepare('SELECT id, peer_id peer, name, text FROM chat WHERE room_code=? AND id>? ORDER BY id LIMIT 200').bind(code, chat).all();
  const strokes = await env.DB.prepare('SELECT id, data FROM strokes WHERE room_code=? AND id>? ORDER BY id LIMIT 500').bind(code, strk).all();
  const strkOut = strokes.results.map(s => ({ id: s.id, data: JSON.parse(s.data) }));
  return jsonRes({ participants: parts.results, signals: sigOut, chat: chats.results, strokes: strkOut, closed: !!room.closed, whiteboard: !!room.whiteboard_enabled, calc: !!room.calc_enabled, max_minutes: room.max_minutes, created_at: room.created_at });
}
