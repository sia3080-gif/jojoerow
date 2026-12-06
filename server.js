// 죠죠: 이터널 애로우 배틀 서버 (설치할 패키지 없음)
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(u!='/'&&u!='/index.html'){r.writeHead(404);return r.end('not found')}
 fs.readFile(path.join(__dirname,'index.html'),(e,d)=>{if(e){r.writeHead(500);return r.end('index.html 파일이 없습니다')}r.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});r.end(d)})});
const rooms=new Map(),all=new Set();
function frame(op,data){const n=data.length,h=n<126?Buffer.from([128|op,n]):Buffer.from([128|op,126,n>>8,n&255]);return Buffer.concat([h,data])}
const send=(c,o)=>{if(!c.dead)c.s.write(frame(1,Buffer.from(JSON.stringify(o))))};
function drop(c){if(c.dead)return;c.dead=true;all.delete(c);const list=rooms.get(c.room);if(list){const i=list.indexOf(c);if(i>=0)list.splice(i,1);list.forEach(o=>send(o,{t:'left'}));if(!list.length)rooms.delete(c.room)}c.s.destroy()}
function onMsg(c,txt){let m;try{m=JSON.parse(txt)}catch(e){return}if(!m)return;if(m.t!='join'){if(c.room&&(m.t=='st'||m.t=='hit'||m.t=='ko'||m.t=='again'||m.t=='fx')){const l=rooms.get(c.room)||[],out={t:m.t};['x','y','f','hp','at','d','k','s','q','v','r','e'].forEach(f=>{if(typeof m[f]=='number')out[f]=m[f]});l.forEach(o=>{if(o!==c)send(o,out)})}return}if(c.room)return;
 const room=String(m.room||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);if(!room)return;const list=rooms.get(room)||[];
 if(list.length>=2){send(c,{t:'full'});return}c.room=room;c.nm=String(m.nm||'플레이어').slice(0,8);list.push(c);rooms.set(room,list);
 if(list.length<2)send(c,{t:'wait'});else list.forEach((p,i)=>send(p,{t:'ready',opp:list[1-i].nm,hp:100,side:i}))}
srv.on('upgrade',(q,s)=>{const k=q.headers['sec-websocket-key'];if(!k)return s.destroy();
 const a=crypto.createHash('sha1').update(k+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
 s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+a+'\r\n\r\n');
 const c={s,room:null,dead:false,seen:Date.now()};all.add(c);let buf=Buffer.alloc(0);
 s.on('data',d=>{c.seen=Date.now();buf=Buffer.concat([buf,d]);while(buf.length>=2){const op=buf[0]&15;let n=buf[1]&127,o=2;if(!(buf[1]&128)||n==127)return drop(c);if(n==126){if(buf.length<4)return;n=buf.readUInt16BE(2);o=4}if(n>4096)return drop(c);if(buf.length<o+4+n)return;
  const mk=buf.subarray(o,o+4),p=Buffer.from(buf.subarray(o+4,o+4+n));for(let i=0;i<n;i++)p[i]^=mk[i%4];buf=buf.subarray(o+4+n);
  if(op==8)return drop(c);if(op==9)s.write(frame(10,p.subarray(0,125)));if(op==1)onMsg(c,p.toString())}});
 s.on('error',()=>drop(c));s.on('close',()=>drop(c));s.on('end',()=>drop(c))});
setInterval(()=>{const n=Date.now();all.forEach(c=>{if(n-c.seen>60000)drop(c);else c.s.write(frame(9,Buffer.alloc(0)))})},20000);
const PORT=process.env.PORT||3000;srv.listen(PORT,'0.0.0.0',()=>console.log('server on '+PORT));
