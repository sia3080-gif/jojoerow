// 죠죠: 이터널 애로우 서버 (설치할 패키지 없음) — 이름 중복 확인 / 친구·랜덤 배틀 / 오픈월드
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(u=='/version'){r.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});return r.end('server v5')}if(u!='/'&&u!='/index.html'){r.writeHead(404);return r.end('not found')}
 fs.readFile(path.join(__dirname,'index.html'),(e,d)=>{if(e){r.writeHead(500);return r.end('index.html 파일이 없습니다')}r.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});r.end(d)})});
const rooms=new Map(),roomPw=new Map(),all=new Set(),world=new Map();let waitQ=null,nid=1;
const NF=path.join(__dirname,'names.json');let names=new Map();try{names=new Map(Object.entries(JSON.parse(fs.readFileSync(NF,'utf8'))))}catch(e){}
const saveNames=()=>{try{fs.writeFile(NF,JSON.stringify(Object.fromEntries(names)),()=>{})}catch(e){}};
const DAY30=30*864e5;
function taken(nm,tok){const o=names.get(nm.toLowerCase());if(!o)return false;const t=typeof o=='string'?o:o.t,ts=typeof o=='string'?0:o.ts;return t!==tok&&Date.now()-ts<DAY30}
function claim(nm,tok){if(taken(nm,tok))return false;names.set(nm.toLowerCase(),{t:tok,ts:Date.now()});saveNames();return true}
function frame(op,data){const n=data.length,h=n<126?Buffer.from([128|op,n]):Buffer.from([128|op,126,n>>8,n&255]);return Buffer.concat([h,data])}
const send=(c,o)=>{if(!c.dead&&c.s.writableLength<262144)c.s.write(frame(1,Buffer.from(JSON.stringify(o))))};
function pick(m,fs_){const out={};fs_.forEach(f=>{if(typeof m[f]=='number'&&isFinite(m[f]))out[f]=m[f]});return out}
const NUM=['x','y','f','hp','at','d','k','s','q','v','r','e','z'],AP=['hc','oc','g','s','q'];
function ident(c,m){const nm=String(m.nm||'').trim().slice(0,20),tok=String(m.tok||'').slice(0,40);if(!nm||!tok||!claim(nm,tok)){send(c,{t:'namedup'});return false}c.nm=nm;return true}
function leaveWorld(c){if(!c.wid)return;world.delete(c.wid);world.forEach(o=>o.rm===c.rm&&send(o,{t:'oleft',id:c.wid}));c.wid=0}
function drop(c){if(c.dead)return;c.dead=true;all.delete(c);leaveParty(c);if(waitQ===c)waitQ=null;leaveWorld(c);const list=rooms.get(c.room);if(list){const i=list.indexOf(c);if(i>=0)list.splice(i,1);list.forEach(o=>send(o,{t:'left'}));if(!list.length){rooms.delete(c.room);roomPw.delete(c.room)}}c.s.destroy()}
// 관리자: 비밀번호는 환경변수 ADMIN_PASSWORD (공백·이모지 변형 문자는 무시하고 비교)
const norm=v=>String(v||'').normalize('NFC').replace(/[\s\u200B-\u200D\uFE0F]/g,'');
const hash=v=>crypto.createHash('sha256').update(norm(v)).digest();
const muted=new Set();let fails=0,aiMsg='';setInterval(()=>{fails=0},60000);
function onAdmin(c,m){if(m.t=='alogin'){const real=process.env.ADMIN_PASSWORD;
  if(!norm(real))return send(c,{t:'ano',why:'서버에 ADMIN_PASSWORD가 설정되지 않았어요'});
  if(fails>=10)return send(c,{t:'ano',why:'시도가 너무 많아요. 1분 뒤에 다시'});
  if(!crypto.timingSafeEqual(hash(m.pw),hash(real))){fails++;return send(c,{t:'ano',why:'비밀번호가 틀렸어요'})}c.admin=true}
 if(!c.admin)return;
 // 대상: 게임을 켜둔 모든 사람(상시 연결 pn), 예전 화면은 오픈월드·배틀 연결로
 const live=[...all].filter(o=>o!==c&&!o.dead),inGame=o=>(o.wid||o.room)&&o.nm;
 const find=nm=>{if(!nm)return[];const p=live.filter(o=>o.pn===nm);return p.length?p:live.filter(o=>inGame(o)&&o.nm===nm)};
 if(m.t=='awarn'){const msg=String(m.msg||'').trim().slice(0,100),l=find(String(m.to||''));if(msg)l.forEach(o=>send(o,{t:'warn',msg}));return send(c,{t:'asent',n:msg?l.length:0})}
 if(m.t=='aact'){const nm=String(m.to||''),act=String(m.act);if(!['mute','unmute','stands','money','scare','give','chapter','skins'].includes(act))return;const amt=act=='give'?Math.min(1e9,Math.floor(Number(m.amt))):0;if(act=='give'&&!(amt>=1))return send(c,{t:'ano',why:'코인 수가 올바르지 않아요'});const chn=act=='chapter'?Math.floor(Number(m.amt)):0;if(act=='chapter'&&!(chn>=0&&chn<200))return send(c,{t:'ano',why:'장 번호가 올바르지 않아요'});const l=find(nm);
  if(l.length){if(act=='mute')muted.add(nm);if(act=='unmute')muted.delete(nm);l.forEach(o=>send(o,act=='give'?{t:'acmd',act,amt}:act=='chapter'?{t:'acmd',act,amt:chn}:{t:'acmd',act}))}return send(c,{t:'asent',n:l.length})}
 if(m.t=='abcast'){const msg=String(m.msg||'').trim().slice(0,200);if(!msg)return send(c,{t:'asent',n:0});if(/^§AI[01]:\d+$/.test(msg))aiMsg=msg;
  const cov=new Set(live.filter(o=>o.pn).map(o=>o.pn)),tg=live.filter(o=>o.pn||(inGame(o)&&!cov.has(o.nm)));tg.forEach(o=>send(o,{t:'bcast',msg}));return send(c,{t:'asent',n:tg.length})}
 send(c,{t:'alist',v:3,conns:live.length,anon:live.filter(o=>!o.pn&&!inGame(o)).length,list:[...new Set(live.map(o=>o.pn||(inGame(o)?o.nm:'')).filter(Boolean))].slice(0,60)})}
// 친구: friends.json 에 저장
const FF=path.join(__dirname,'friends.json');let FR={};try{FR=JSON.parse(fs.readFileSync(FF,'utf8'))}catch(e){}
const frec=n=>{const k='_'+n.toLowerCase();return FR[k]||(FR[k]={nm:n,f:[],req:[]})};
function fsend(c,msg){const r=frec(c.fn),on=n=>[...all].some(o=>!o.dead&&(o.fn||o.pn||'').toLowerCase()==n);send(c,{t:'flist',msg:msg||'',req:r.req.map(k=>frec(k).nm),f:r.f.map(k=>({nm:frec(k).nm,on:on(k)?1:0}))})}
function fpush(k,msg){all.forEach(o=>{if(o.fn&&o.fn.toLowerCase()==k)fsend(o,msg)})}
// 파티: 최대 3명, 첫 번째가 방장
function party(c){const l=c.pt||[c];l.forEach(o=>send(o,{t:'fparty',m:l.map(x=>x.fn)}))}
function leaveParty(c){const l=c.pt;if(!l)return;c.pt=null;l.splice(l.indexOf(c),1);if(l.length)party(l[0]);if(l.length==1)l[0].pt=null}
function onFriend(c,m){if(m.t=='fopen'){if(!c.fn){if(!ident(c,m))return;c.fn=c.nm}return fsend(c)}
 if(!c.fn)return;
 if(m.t=='fstart'){if(c.pt&&c.pt[0]!==c)return fsend(c,'방장만 시작할 수 있어요');const room='H'+crypto.randomBytes(4).toString('hex');return (c.pt||[c]).forEach(o=>send(o,{t:'fgo',room}))}
 if(m.t=='fleave'){leaveParty(c);return party(c)}
 if(m.t=='finv'||m.t=='fjoin'){const k=String(m.to||'').toLowerCase(),me=c.fn.toLowerCase();if(!frec(c.fn).f.includes(k))return;const o=[...all].find(x=>!x.dead&&x!==c&&x.fn&&x.fn.toLowerCase()==k);if(!o)return fsend(c,'친구가 로비에 없어요');
  if(m.t=='finv'){if(c.pt&&c.pt.length>=3)return fsend(c,'파티가 가득 찼어요 (최대 3명)');(c.invd||(c.invd=new Set())).add(k);send(o,{t:'finvite',from:c.fn});return fsend(c,'초대를 보냈어요')}
  if(!o.invd||!o.invd.delete(me))return fsend(c,'만료된 초대예요');if(c.pt&&c.pt===o.pt)return;if(o.pt&&o.pt.length>=3)return fsend(c,'파티가 가득 찼어요');leaveParty(c);if(!o.pt)o.pt=[o];o.pt.push(c);c.pt=o.pt;return party(o)}
 const me=c.fn.toLowerCase(),k=String(m.to||'').trim().slice(0,20).toLowerCase(),r=frec(c.fn);if(!k||k==me)return fsend(c,'다른 사람의 이름을 적어 주세요');
 if(m.t=='fadd'){if(!names.has(k))return fsend(c,'그런 이름의 사람이 없어요');if(r.f.includes(k))return fsend(c,'이미 친구예요');if(r.f.length>=50)return fsend(c,'친구가 가득 찼어요');
  if(!r.req.includes(k)){const o=frec(String(m.to).trim().slice(0,20));if(!o.req.includes(me)&&o.req.length<30)o.req.push(me);fpush(k,c.fn+'님이 친구 요청을 보냈어요');fs.writeFile(FF,JSON.stringify(FR),()=>{});return fsend(c,'친구 요청을 보냈어요')}}
 if(!r.req.includes(k))return fsend(c);r.req=r.req.filter(x=>x!=k);const o=frec(k);o.req=o.req.filter(x=>x!=me);
 if(m.t!='fno'){if(!r.f.includes(k))r.f.push(k);if(!o.f.includes(me))o.f.push(me)}fs.writeFile(FF,JSON.stringify(FR),()=>{});fsend(c);fpush(k)}
function onMsg(c,txt){let m;try{m=JSON.parse(txt)}catch(e){return}if(!m)return;const t=m.t;
 if(t=='alogin'||t=='alist'||t=='awarn'||t=='aact'||t=='abcast')return onAdmin(c,m);
 if(t=='hello'){const nm=String(m.nm||'').trim().slice(0,20),tok=String(m.tok||'').slice(0,40);c.pn=nm&&tok?(claim(nm,tok)?nm:nm+' (이름중복)'):'';return}
 if(t=='name'){const nm=String(m.nm||'').trim().slice(0,20),tok=String(m.tok||'').slice(0,40);send(c,{t:nm&&tok&&!taken(nm,tok)?'nameok':'namedup'});return}
 if(t=='claim'){const nm=String(m.nm||'').trim().slice(0,20),tok=String(m.tok||'').slice(0,40);send(c,{t:nm&&tok&&claim(nm,tok)?'nameok':'namedup'});return}
 if(t=='release'){const k=String(m.nm||'').trim().slice(0,20).toLowerCase(),tok=String(m.tok||'').slice(0,40),o=names.get(k);if(o&&(typeof o=='string'?o:o.t)===tok){names.delete(k);saveNames()}return}
 if(t=='rename'){const nm=String(m.nm||'').trim().slice(0,20),old=String(m.old||'').trim().slice(0,20).toLowerCase(),tok=String(m.tok||'').slice(0,40);
  if(!nm||!tok||taken(nm,tok)){send(c,{t:'namedup'});return}const o=names.get(old);if(o&&(typeof o=='string'?o:o.t)===tok)names.delete(old);names.set(nm.toLowerCase(),{t:tok,ts:Date.now()});saveNames();send(c,{t:'nameok'});return}
 if(t[0]=='f'&&/^f(open|add|yes|no|inv|join|leave|start)$/.test(t))return onFriend(c,m);
 if(t=='ow'){if(c.wid||c.room)return;if(!ident(c,m))return;
  world.forEach(o=>{if(o.nm==c.nm){send(o,{t:'dc'});leaveWorld(o)}});if(world.size>=24){send(c,{t:'full'});return}
  c.rm=String(m.hr||'').slice(0,12);c.wid=nid++;c.ap=pick(m,AP);const list=[];world.forEach(o=>o.rm===c.rm&&list.push(Object.assign({id:o.wid,nm:o.nm},o.ap)));
  send(c,{t:'oready',id:c.wid,list});if(aiMsg&&!c.rm)send(c,{t:'bcast',msg:aiMsg});world.forEach(o=>o.rm===c.rm&&send(o,Object.assign({t:'ojoin',id:c.wid,nm:c.nm},c.ap)));world.set(c.wid,c);return}
 if(t=='ofx'&&m.k==99){if(!c.wid)return;const n=Date.now();if(n-(c.lu||0)<3000)return;const o=world.get(m.z|0);if(o&&o!==c){c.lu=n;send(o,Object.assign({t,id:c.wid},pick(m,NUM)))}return}
 if(t=='ost'||t=='ofx'){if(!c.wid)return;if(t=='ofx'&&m.k==88){const n=Date.now();if(n-(c.le||0)<800||!(m.e>=0&&m.e<64))return;if(n-(c.lk||0)>6000)return;c.le=n}const out=Object.assign({t,id:c.wid},pick(m,NUM));world.forEach(o=>{if(o!==c&&o.rm===c.rm)send(o,out)});return}
 // 오픈월드 AI 정보(위치·채팅) 중계: 배열을 그대로 같은 방에 전달
 if(t=='oai'){if(!c.wid||c.rm||(m.k!==150&&m.k!==152)||!Array.isArray(m.s)||m.s.length>12)return;world.forEach(o=>{if(o!==c&&o.rm===c.rm)send(o,{t,id:c.wid,k:m.k,s:m.s})});return}
 if(t=='ochat'){if(!c.wid||Date.now()-(c.lc||0)<700)return;const msg=String(m.msg||'').trim().slice(0,60);if(!msg)return;c.lc=Date.now();if(muted.has(c.nm))return send(c,{t:'ochat',nm:'시스템',msg:'채팅이 금지된 상태예요'});world.forEach(o=>o.rm===c.rm&&send(o,{t:'ochat',nm:c.nm,msg}));return}
 if(t=='ohit'||t=='oko'){if(!c.wid)return;if(t=='oko')c.lk=Date.now();const o=world.get(m.to|0);if(o)send(o,Object.assign({t,from:c.wid},pick(m,NUM)));return}
 if(t=='vfx'){if(!Array.isArray(m.a)||m.a.length>100)return;const a=m.a.map(Number);if(a.some(v=>!isFinite(v)))return;const nw=Date.now();if(nw-(c.lv||0)<40)return;c.lv=nw;
  if(c.room){(rooms.get(c.room)||[]).forEach(o=>{if(o!==c)send(o,{t:'vfx',a})})}else if(c.wid){world.forEach(o=>{if(o!==c&&o.rm===c.rm)send(o,{t:'vfx',id:c.wid,a})})}return}
 if(t=='rand'){if(c.room||c.wid||waitQ===c)return;if(!ident(c,m))return;
  if(waitQ&&!waitQ.dead&&waitQ!==c){const a=waitQ;waitQ=null;const code='#'+crypto.randomBytes(3).toString('hex');a.room=c.room=code;rooms.set(code,[a,c]);[a,c].forEach((p,i)=>send(p,{t:'ready',opp:[a,c][1-i].nm,hp:100,side:i}))}
  else{waitQ=c;send(c,{t:'wait'})}return}
 if(t=='rooms'){const out=[];rooms.forEach((l,k)=>{if(l.length==1&&k[0]!='#'&&!l[0].dead)out.push({code:k,host:l[0].nm,lock:roomPw.has(k)?1:0})});send(c,{t:'rlist',list:out.slice(0,20)});return}
 if(t!='join'){if(c.room&&(t=='st'||t=='hit'||t=='ko'||t=='again'||t=='fx')){const l=rooms.get(c.room)||[],out={t};['x','y','f','hp','at','d','k','s','q','v','r','e'].forEach(f=>{if(typeof m[f]=='number')out[f]=m[f]});l.forEach(o=>{if(o!==c)send(o,out)})}return}
 if(c.room||c.wid)return;const room=String(m.room||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);if(!room)return;if(!ident(c,m))return;
 const list=rooms.get(room)||[],pw=String(m.pw||'').trim().slice(0,8);if(list.length>=2){send(c,{t:'full'});return}
 if(!list.length){if(pw)roomPw.set(room,pw);else roomPw.delete(room)}else if(roomPw.has(room)&&roomPw.get(room)!==pw){send(c,{t:'badpw'});return}
 c.room=room;list.push(c);rooms.set(room,list);
 if(list.length<2)send(c,{t:'wait'});else list.forEach((p,i)=>send(p,{t:'ready',opp:list[1-i].nm,hp:100,side:i}))}
srv.on('upgrade',(q,s)=>{const k=q.headers['sec-websocket-key'];if(!k)return s.destroy();
 const a=crypto.createHash('sha1').update(k+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
 s.setNoDelay(true);s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+a+'\r\n\r\n');
 const c={s,room:null,wid:0,dead:false,seen:Date.now()};all.add(c);let buf=Buffer.alloc(0);
 s.on('data',d=>{c.seen=Date.now();buf=Buffer.concat([buf,d]);while(buf.length>=2){const op=buf[0]&15;let n=buf[1]&127,o=2;if(!(buf[1]&128)||n==127)return drop(c);if(n==126){if(buf.length<4)return;n=buf.readUInt16BE(2);o=4}if(n>4096)return drop(c);if(buf.length<o+4+n)return;
  const mk=buf.subarray(o,o+4),p=Buffer.from(buf.subarray(o+4,o+4+n));for(let i=0;i<n;i++)p[i]^=mk[i%4];buf=buf.subarray(o+4+n);
  if(op==8)return drop(c);if(op==9)s.write(frame(10,p.subarray(0,125)));if(op==1)onMsg(c,p.toString())}});
 s.on('error',()=>drop(c));s.on('close',()=>drop(c));s.on('end',()=>drop(c))});
setInterval(()=>{const n=Date.now();all.forEach(c=>{if(n-c.seen>60000)drop(c);else c.s.write(frame(9,Buffer.alloc(0)))})},20000);
const PORT=process.env.PORT||3000;srv.listen(PORT,'0.0.0.0',()=>console.log('server on '+PORT));
