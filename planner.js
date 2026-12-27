'use strict';
/* Папірко: генератор недатованого річного записника.
   Спільні помічники (Draw, line, rect, circle, fillArea, hex, mix, n3, walk, deflate) оголошено в index.html. */

/* ───── Шрифти ───── */
const FONTS={golostext:['Golos Text',1],montserrat:['Montserrat',1],rubik:['Rubik',1],unbounded:['Unbounded',1],oswald:['Oswald',1],
  literata:['Literata',1],alegreya:['Alegreya',1],cormorant:['Cormorant',1],podkova:['Podkova',1],jetbrainsmono:['JetBrains Mono',1],
  caveat:['Caveat',1],badscript:['Bad Script',0],amaticsc:['Amatic SC',1],pacifico:['Pacifico',0]};
/* оптичне вирівнювання: дрібні за малюнком гарнітури трохи збільшуємо */
const FSCALE={unbounded:.82,montserrat:.95,jetbrainsmono:.9,cormorant:1.15,alegreya:1.08,caveat:1.25,amaticsc:1.4,oswald:1.02,badscript:.98,pacifico:.95};
let ownFont=null; // {name, font}

function parseTTF(buf,fam){
  const d=new DataView(buf),tag=d.getUint32(0);
  if(tag!==0x00010000&&tag!==0x74727565)throw Error('Потрібен файл TTF: формати OTF, WOFF і TTC не підходять');
  const T={};for(let i=0,n=d.getUint16(4);i<n;i++){const p=12+i*16;T[String.fromCharCode(d.getUint8(p),d.getUint8(p+1),d.getUint8(p+2),d.getUint8(p+3))]=d.getUint32(p+8)}
  for(const t of['head','hhea','hmtx','cmap','glyf'])if(!T[t])throw Error('У файлі шрифту бракує потрібних даних');
  const em=d.getUint16(T.head+18),nh=d.getUint16(T.hhea+34),s=1000/em;
  const f={buf:new Uint8Array(buf),fam,asc:d.getInt16(T.hhea+4)*s,desc:d.getInt16(T.hhea+6)*s,bbox:[36,38,40,42].map(o=>Math.round(d.getInt16(T.head+o)*s)),used:new Map()};
  let sub=0,best=-1;for(let i=0,n=d.getUint16(T.cmap+2);i<n;i++){const p=T.cmap+4+i*8,pl=d.getUint16(p),en=d.getUint16(p+2),o=T.cmap+d.getUint32(p+4),fm=d.getUint16(o);
    const r=fm===12?3:fm===4&&(pl===0||pl===3&&en===1)?2:-1;if(r>best){best=r;sub=o}}
  if(best<0)throw Error('У шрифті немає таблиці Unicode');
  const look=best===3?c=>{for(let i=0,n=d.getUint32(sub+12);i<n;i++){const p=sub+16+i*12;if(c>=d.getUint32(p)&&c<=d.getUint32(p+4))return d.getUint32(p+8)+c-d.getUint32(p)}return 0}
    :c=>{const n=d.getUint16(sub+6)/2,E=sub+14,St=E+n*2+2,De=St+n*2,Ro=De+n*2;for(let i=0;i<n;i++)if(c<=d.getUint16(E+i*2)){const a=d.getUint16(St+i*2);if(c<a)return 0;
      const ro=d.getUint16(Ro+i*2),dl=d.getUint16(De+i*2);if(!ro)return(c+dl)&65535;const g=d.getUint16(Ro+i*2+ro+(c-a)*2);return g?(g+dl)&65535:0}return 0};
  const cache=new Map();f.gid=c=>{let g=cache.get(c);if(g===undefined)cache.set(c,g=look(c));return g};
  f.adv=g=>d.getUint16(T.hmtx+Math.min(g,nh-1)*4)*s;
  f.width=(t,z)=>{let w=0;for(const ch of t)w+=f.adv(f.gid(ch.codePointAt(0)));return w*z/1000};
  return f}

const fontCache={};
function loadFont(id,w){
  if(id==='own'&&ownFont)return Promise.resolve(ownFont.font);
  if(!FONTS[id])id='golostext';if(!FONTS[id][1])w=400;const k=id+'-'+w;
  return fontCache[k]||(fontCache[k]=(async()=>{const r=await fetch('fonts/'+k+'.ttf');if(!r.ok)throw Error('Шрифт не завантажився');
    const b=await r.arrayBuffer(),fam='pk-'+k,ff=new FontFace(fam,b.slice(0));document.fonts.add(await ff.load());const f=parseTTF(b,fam);f.k=FSCALE[id]||1;return f})().catch(e=>{delete fontCache[k];throw e}))}
let ownN=0;
async function loadOwn(file){const b=await file.arrayBuffer(),fam='pk-own'+(++ownN),f=parseTTF(b,fam);
  const miss=[...'іїєґІЇЄҐщЩ'].filter(c=>!f.gid(c.codePointAt(0)));if(miss.length)throw Error('У шрифті немає літер: '+miss.join(' '));
  document.fonts.add(await new FontFace(fam,b.slice(0)).load());f.k=1;ownFont={name:file.name.replace(/\.ttf$/i,''),font:f}}

/* ───── Налаштування записника ───── */
const RULE={lines:'Лінійка',grid:'Клітинка',dots:'Крапки',none:'Без ліній'};
const BSIZES={A5:[148,210],A6:[105,148],B6:[125,176],A4:[210,297],Personal:[95,171]};
const BOOK=[
 ['Наповнення',[
  ['title','Назва на титулі','text','Записник'],
  ['cal','Довідковий календар',{0:'Не додавати',1:'На один рік',2:'На два роки'},'1'],
  ['year','Рік довідкового календаря',2024,2060,1,2027,''],
  ['perp','Таблиця «З якого дня починається місяць»',true],
  ['over','Рік на сторінці',true],['goals','Цілі року',true],['wheel','Колесо балансу',true],
  ['pix','Рік у пікселях (настрій)',true],['bday','Дні народження',true],
  ['month','Календар місяця',true],
  ['habit','Трекер звичок, колонок',0,12,1,8,''],
  ['budget','Бюджет місяця',true],['review','Підсумок місяця',true],
  ['week','Планування',{spread:'Тиждень на розвороті',hours:'Тиждень погодинно, розворот',notes:'Тиждень і нотатки поруч',one:'Тиждень на сторінці',day:'День на сторінці',none:'Без тижнів'},'spread'],
  ['wpm','Тижнів у місяці',{445:'4–4–5, разом 52',5:'По 5, із запасом'},'445'],
  ['h1','Години від',0,12,1,8,''],['h2','Години до',13,24,1,20,''],
  ['prov','Прислів’я на кожен тиждень',true],
  ['mnotes','Нотаток після кожного місяця',0,20,1,2,'стор.'],
  ['lists','Списки: книжки, фільми, бажання',true],
  ['notes','Нотаток наприкінці',0,100,2,12,'стор.'],
  ['fill','Розграфлення нотаток',RULE,'dots'],['step','Крок розграфлення',3,12,.5,5,'мм']]],
 ['Формат, томи, зошити',[
  ['size','Формат сторінки',{A5:'A5: 148×210 мм',A6:'A6: 105×148 мм',B6:'B6: 125×176 мм',A4:'A4: 210×297 мм',Personal:'Personal: 95×171 мм',custom:'Власний розмір'},'A5'],
  ['cw','Ширина',70,300,1,130,'мм'],['ch','Висота',100,420,1,190,'мм'],
  ['vol','Поділ року',{1:'Один том',2:'2 томи по пів року',4:'4 томи по кварталу',12:'12 томів по місяцю'},'1'],
  ['bind','Розкладка PDF',{p:'Сторінки по порядку',s:'Зошити для зшивання'},'p'],
  ['sh','Аркушів у зошиті',1,12,1,4,''],
  ['flip','Принтер перевертає аркуш',{s:'По короткому краю',l:'По довгому краю'},'s'],
  ['creep','Зсув внутрішніх аркушів',0,.4,.05,.1,'мм'],
  ['holes','Точок проколу на згині',0,12,1,5,''],
  ['marks','Мітки порядку зошитів на корінці',true],
  ['inn','Поле біля корінця',5,40,1,16,'мм'],['out','Зовнішнє поле',4,30,1,10,'мм'],['top','Верхнє поле',4,40,1,10,'мм'],['bot','Нижнє поле',6,40,1,13,'мм']]],
 ['Шрифти',[['fh','Заголовки','font','unbounded'],['fb','Текст','font','golostext'],['fz','Розмір тексту',80,130,5,100,'%']]],
 ['Кольори та оздоблення',[
  ['acc','Основний колір','color','#1d5a4c'],['acc2','Другий колір','color','#c4233f'],['line','Колір ліній','color','#9aa8b4'],['bg','Колір паперу','color','#ffffff'],
  ['orn','Орнамент на титулі та місяцях',true],['seed','Візерунок №',1,999,1,24,''],
  ['tabs','Бічні закладки місяців',true],['pn','Номери сторінок',true]]]];
const BF=BOOK.flatMap(g=>g[1]);
const bType=f=>typeof f[2]==='string'?f[2]:fType(f);
const bDef=f=>{const t=bType(f);return t==='num'?f[5]:t==='chk'?f[2]:f[3]};
const bookDefs=()=>Object.fromEntries(BF.map(f=>[f[0],bDef(f)]));
function bookSet(b,f,v){const t=bType(f),k=f[0];
  if(t==='text')b[k]=String(v).slice(0,60);
  else if(t==='font')b[k]=FONTS[v]||v==='own'&&ownFont?v:bDef(f);
  else{b[k]=clean(v,bDef(f),t==='num'?[f[2],f[3]]:0,t==='sel'?Object.keys(f[2]):0);if(t==='num'&&Number.isInteger(f[4]))b[k]=Math.round(b[k])}}
const PRESETS={'Класичний':{},
 'Щоденник: день на сторінці':{week:'day',vol:'4',mnotes:0,fill:'lines',step:7},
 'Мінімалізм':{fh:'golostext',acc:'#222222',acc2:'#8b9399',orn:false,tabs:false,pix:false,wheel:false,budget:false,habit:0,prov:false,bday:false,lists:false,week:'notes'},
 'Мандрівний: 12 томиків A6':{size:'A6',vol:'12',bind:'s',sh:5,inn:11,out:8,top:8,bot:11,notes:8,fh:'caveat',fb:'rubik',acc:'#7a4a21',acc2:'#1f6f8b',week:'one',mnotes:0},
 'Теплий паперовий':{fh:'literata',fb:'alegreya',acc:'#7b2d26',acc2:'#c98a1b',line:'#b5a48c',bg:'#fffaf0',fill:'lines',step:7}};

const MON=['Січень','Лютий','Березень','Квітень','Травень','Червень','Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];
const MSH=['Січ','Лют','Бер','Кві','Тра','Чер','Лип','Сер','Вер','Жов','Лис','Гру'];
const MDAYS=[31,29,31,30,31,30,31,31,30,31,30,31];
const DAY=['Понеділок','Вівторок','Середа','Четвер','П’ятниця','Субота','Неділя'],DSH=['Пн','Вт','Ср','Чт','Пт','Сб','Нд'];
const PROV=['Очі бояться, а руки роблять.','Вода камінь точить.','Де згода, там і вигода.','Сім разів відмір, а один раз відріж.','Вік живи — вік учись.','Під лежачий камінь вода не тече.','З миру по нитці — голому сорочка.','Не все те золото, що блищить.','Від теплого слова і лід розмерзає.','Дружба та братство дорожчі за багатство.','Що посієш, те й пожнеш.','Готуй сани влітку, а воза взимку.','Тихіше їдеш — далі будеш.','Пташка красна своїм пір’ям, а людина — знанням.','Краще синиця в руках, ніж журавель у небі.','Не кажи «гоп», поки не перескочиш.','Слово не горобець: вилетить — не спіймаєш.','Усяк кулик своє болото хвалить.','Без труда нема плода.','Як дбаєш, так і маєш.','Козацькому роду нема переводу.','Весняний день рік годує.','Правда у вогні не горить і у воді не тоне.','Праця людину годує, а лінь марнує.','Терпи, козаче, — отаманом будеш.','Усюди добре, а вдома найкраще.','Хто питає, той не блудить.','Хто шукає, той знайде.','Зробив діло — гуляй сміло.','Книга вчить, як на світі жить.','З ким поведешся, від того й наберешся.','Друзі пізнаються в біді.','Не спитавши броду, не лізь у воду.','За двома зайцями поженешся — жодного не впіймаєш.','Маленька праця краща за велике безділля.','Гірко поробиш — солодко з’їси.','На годину спізнишся — за рік не доженеш.','Що літом родиться, зимою згодиться.','Яблуко від яблуні недалеко падає.','Як гукнеш, так і відгукнеться.','Землю красить сонце, а людину — праця.','Не копай іншому яму, бо сам упадеш.','Вовків боятися — в ліс не ходити.','Куй залізо, поки гаряче.','Мудрим ніхто не вродився, а навчився.','Світ не без добрих людей.','Бережи одяг, доки новий, а здоров’я — доки молодий.','Де руки й охота, там спора робота.','Хто рано встає, той багато встигає.','Добре тому жити, хто вміє робити.','Не так склалося, як жадалося.','Гість у дім — радість у дім.','Кінець — ділу вінець.'];

const bookSize=b=>b.size==='custom'?[b.cw,b.ch]:BSIZES[b.size];

/* ───── Сторінка: шари + текст ───── */
class Page{
  constructor(b,pg,F){
    const[W,H]=bookSize(b);Object.assign(this,{b,pg,F,W,H});this.left=pg.num%2===0;this.links=[];this.u=Math.min(1.35,Math.max(.68,Math.min(W/148,H/210)));
    const D=this.D=new Draw(),lw=.16;D.W=W;D.H=H;D.bg=b.bg;D.clip=[0,0,W,H];D.texts=[];
    this.dark=mix('#1b2422',b.bg,.92);this.gray=mix('#1b2422',b.bg,.58);
    this.L={tint:D.layer(mix(b.acc,b.bg,.1),0,{fill:true}),tint2:D.layer(mix(b.acc2,b.bg,.14),0,{fill:true}),min:D.layer(b.line,lw),dot:D.layer(mix(b.line,'#000000',.85),.45,{round:true}),mid:D.layer(b.line,lw*1.6),maj:D.layer(mix(b.line,'#1b2422',.55),.25),
      acc:D.layer(b.acc,.45),fa:D.layer(b.acc,0,{fill:true}),fb:D.layer(b.acc2,0,{fill:true}),fl:D.layer(mix(b.acc,b.bg,.22),0,{fill:true})};
    this.A={x:this.left?b.out:b.inn,y:b.top,w:W-b.inn-b.out,h:H-b.top-b.bot}}
  /* розмір у пунктах, повертає ширину в мм */
  t(s,x,y,pt,o={}){const f=o.h?this.F.h:this.F.b;let z=pt*.3528*this.u*(f.k||1)*(o.h?1:this.b.fz/100);s=String(s);let w=f.width(s,z);
    if(o.max&&w>o.max){z*=o.max/w;w=o.max}
    this.D.texts.push({s,x:o.a==='c'?x-w/2:o.a==='r'?x-w:x,y,z,f,color:o.c||this.dark,rot:o.rot||0});return w}
  h(x,y,x2,l='min'){line(this.L[l],x,y,x2,y)}
  v(x,y,y2,l='min'){line(this.L[l],x,y,x,y2)}
  link(x,y,w,h,key){this.links.push({x,y,w,h,key})}
  /* заголовок сторінки; повертає область під ним */
  head(s,sub,o={}){const{A,u}=this,y=A.y+7*u;const sw=sub?this.t(sub,A.x+A.w,y,8.5,{a:'r',c:this.gray,max:A.w*.5}):0;
    this.t(s,A.x,y,o.pt||15,{h:1,c:this.b.acc,max:A.w-sw-4});this.h(A.x,y+3*u,A.x+A.w,'acc');return{x:A.x,y:y+3*u,w:A.w,h:A.h-10*u}}
  fill(B,k=this.b.fill,s=this.b.step){if(B.h<=0)return;
    if(k==='lines'){for(let y=s;y<=B.h+1e-6;y+=s)this.h(B.x,B.y+y,B.x+B.w);return}
    if(k==='none')return;const nx=whole(B.w,s),ny=whole(B.h,s),x0=B.x+(B.w-nx*s)/2;
    for(let i=0;i<=nx;i++)if(k==='grid')this.v(x0+i*s,B.y,B.y+ny*s);else for(let j=0;j<=ny;j++)dot(this.L.dot,x0+i*s,B.y+j*s);
    if(k==='grid')for(let j=0;j<=ny;j++)this.h(x0,B.y+j*s,x0+nx*s)}
  rows(x,y,w,h,want){const n=Math.max(1,Math.round(h/want)),s=h/n;for(let i=1;i<=n;i++)this.h(x,y+i*s,x+w);return s}
  box(x,y,s){rect(this.L.maj,x,y,s,s)}
  /* вишиваний орнамент: симетрія ромба, клітинки як хрестики */
  orn(x,y,w,rows,seed,o={}){const c=o.c||1.15*this.u,k=8;let r=(seed*2654435761)>>>0;const rnd=()=>{r^=r<<13;r>>>=0;r^=r>>>17;r^=r<<5;r>>>=0;return r/4294967296};for(let i=0;i<6;i++)rnd();
    const ring=[];for(let i=0;i<=2*k;i++){let v=Math.floor(rnd()*3);if(i&&v===ring[i-1])v=(v+1)%3;ring.push(v)}
    const cross=[];for(let i=0;i<=k;i++)cross.push(rnd()<.32);const alt=1+Math.floor(rnd()*2);
    let n=Math.floor(w/c);if(n%2===0)n--;const x0=x+(w-n*c)/2,hm=(rows-1)/2,hn=(n-1)/2;
    const near=a=>Math.abs(((a+k)%(2*k)+2*k)%(2*k)-k);
    for(let j=0;j<rows;j++){let run=0,rs=0;const dy=near(j-hm);
      for(let i=0;i<=n;i++){let v=0;if(i<n){const dx=near(i-hn),s=dx+dy,d=Math.abs(dx-dy);v=s<=k?ring[s]:ring[2*k-s];if(cross[d]&&s>2)v=v?0:alt}
        if(v!==run||i===n){if(run)rect(run===1?this.L.fa:this.L.fb,x0+rs*c,y+j*c,(i-rs)*c,c);run=v;rs=i}}}
    return rows*c}
}

/* ───── Види сторінок ───── */
const P={
title(p,a){const{A,b,u}=p,cx=A.x+A.w/2;let y=A.y;
  if(b.orn){const h=p.orn(A.x,A.y,A.w,17,b.seed);p.orn(A.x,A.y+A.h-h,A.w,17,b.seed);y+=h}
  const m=p.H*.42;p.t(b.title||'Записник',cx,m,30,{h:1,a:'c',c:b.acc,max:A.w*.92});
  if(a.vols>1)p.t(`Том ${a.v+1}. ${a.months.length>1?MON[a.months[0]]+' – '+MON[a.months.at(-1)].toLowerCase():MON[a.months[0]]}`,cx,m+11*u,12,{a:'c',c:p.gray,max:A.w*.9});
  const yy=m+(a.vols>1?24:17)*u;const w=p.t('Рік',cx-17*u,yy,12,{c:p.gray});p.h(cx-17*u+w+2*u,yy+.6,cx+17*u,'maj');
  let f=p.H*.62;for(const s of['Ім’я','Телефон','Пошта']){const w=p.t(s,A.x+A.w*.12,f,9,{c:p.gray});p.h(A.x+A.w*.12+w+2*u,f+.6,A.x+A.w*.88,'maj');f+=9.500*u}
  p.t('Знайшли цей записник? Будь ласка, поверніть його.',cx,f+1*u,8,{a:'c',c:p.gray,max:A.w*.9})},
toc(p,a){const R=p.head('Зміст'),{u}=p,n=a.items.length,s=Math.min(8.500*u,(R.h-2*u)/n);a.items.forEach((q,i)=>{const y=R.y+2*u+s*(i+.72),pt=Math.min(10,s/.3528/u*.62);
    const w=p.t(q.toc,R.x+(q.sub?5*u:0),y,pt,{c:q.sub?p.dark:p.b.acc}),e=p.t(q.num,R.x+R.w,y,pt,{a:'r',c:p.gray});
    for(let x=R.x+(q.sub?5*u:0)+w+2;x<R.x+R.w-e-2;x+=1.6)dot(p.L.dot,x,y-.2);p.link(R.x,y-s*.72,R.w,s,q)})},
calendar(p,a){const R=p.head('Календар '+a.year),{u}=p,g=4*u,w=(R.w-2*g)/3,h=(R.h-4*u-3*g)/4,c=w/7,r=(h-7*u)/7;
  for(let m=0;m<12;m++){const x=R.x+(m%3)*(w+g),y=R.y+4*u+Math.floor(m/3)*(h+g),f=(new Date(a.year,m,1).getDay()+6)%7,n=new Date(a.year,m+1,0).getDate();
    p.t(MON[m],x,y+4*u,9,{h:1,c:p.b.acc,max:w});for(let d=0;d<7;d++)p.t(DSH[d],x+c*(d+.5),y+7*u+r*.7,5.5,{a:'c',c:p.gray});
    for(let d=1;d<=n;d++){const q=f+d-1;p.t(d,x+c*(q%7+.5),y+7*u+r*(Math.floor(q/7)+1.7),7,{a:'c',c:q%7>4?p.b.acc2:p.dark})}p.link(x,y,w,h,'m'+m)}},
perp(p,a){const R=p.head('З якого дня починається місяць'),{u}=p,y0=R.y+13*u;p.t('Знайдіть свій рік і впишіть числа в календар місяця, починаючи з цього дня.',R.x,R.y+5*u,7.5,{c:p.gray,max:R.w});
  const n=28,s=(R.y+R.h-y0)/n,c0=13*u,c=(R.w-c0)/12;MSH.forEach((m,i)=>p.t(m,R.x+c0+c*(i+.5),y0-1.5*u,7,{a:'c',c:p.b.acc,max:c*.9}));
  for(let i=0;i<n;i++){const y=y0+i*s,Y=a.year+i;if(i%2===0)rect(p.L.tint,R.x,y,R.w,s);p.t(Y,R.x+1.5*u,y+s*.7,8);
    for(let m=0;m<12;m++){const d=(new Date(Y,m,1).getDay()+6)%7;p.t(DSH[d],R.x+c0+c*(m+.5),y+s*.7,7.5,{a:'c',c:d>4?p.b.acc2:p.dark})}}},
twelve(p,a){const R=p.head(a.name),{u}=p,g=4*u,cols=3,w=(R.w-2*g)/cols,h=(R.h-4*u-3*g)/4;
  for(let m=0;m<12;m++){const x=R.x+(m%3)*(w+g),y=R.y+4*u+Math.floor(m/3)*(h+g);p.t(MON[m],x,y+4*u,9,{h:1,c:p.b.acc,max:w});p.rows(x,y+6*u,w,h-6*u,6*u);p.link(x,y,w,6*u,'m'+m)}},
goals(p){const R=p.head('Цілі року'),{u}=p,g=6*u,n=4,h=(R.h-5*u-(n-1)*g)/n;for(let i=0;i<n;i++){const y=R.y+5*u+i*(h+g);
    circle(p.L.acc,R.x+4*u,y+4*u,3.6*u);p.t(i+1,R.x+4*u,y+5.500*u,10,{a:'c',c:p.b.acc});p.h(R.x+11*u,y+7*u,R.x+R.w,'maj');
    p.t('Навіщо',R.x+11*u,y+12*u,7,{c:p.gray});p.h(R.x+23*u,y+12.500*u,R.x+R.w);
    const m=Math.max(1,Math.floor((h-14*u)/(6.500*u)));for(let j=0;j<m;j++){const yy=y+15*u+j*6.500*u;p.box(R.x+11*u,yy,3.2*u);p.h(R.x+17*u,yy+3.4*u,R.x+R.w)}}},
wheel(p){const R=p.head('Колесо балансу'),{u}=p,r=Math.min(R.w*.36,R.h*.3),cx=R.x+R.w/2,cy=R.y+r+17*u,L=['Здоров’я','Родина','Друзі','Дозвілля','Дім','Фінанси','Робота','Розвиток'];
  p.t('Оцініть кожну сферу від 1 до 10 і зафарбуйте сектор.',R.x,R.y+5*u,7.5,{c:p.gray,max:R.w});
  for(let i=1;i<=10;i++)circle(i===10?p.L.acc:i===5?p.L.maj:p.L.min,cx,cy,r*i/10);
  L.forEach((s,i)=>{const t=i*Math.PI/4-Math.PI/2,q=t+Math.PI/8,ca=Math.cos(q);line(p.L.maj,cx,cy,cx+r*Math.cos(t),cy+r*Math.sin(t));p.t(s,cx+(r+2.500*u)*ca,cy+(r+3*u)*Math.sin(q)+1.2*u,8.5,{a:ca>0?'l':'r',max:Math.max(8,R.w/2-(r+2.500*u)*Math.abs(ca))})});
  const y=cy+r+13*u;p.t('Що хочу змінити',R.x,y,9,{c:p.b.acc});p.rows(R.x,y+1*u,R.w,R.y+R.h-y-1*u,7.500*u)},
pixels(p){const R=p.head('Рік у пікселях'),{u}=p,lg=17*u,c0=7*u,s=(R.h-lg-9*u)/31,c=(R.w-c0)/12,y0=R.y+9*u;
  MSH.forEach((m,i)=>{p.t(m,R.x+c0+c*(i+.5),y0-1.5*u,7,{a:'c',c:p.b.acc,max:c*.95});p.link(R.x+c0+c*i,y0-6*u,c,6*u,'m'+i)});
  for(let d=0;d<31;d++){p.t(d+1,R.x+c0-1.5*u,y0+s*(d+.72),6,{a:'r',c:p.gray});for(let m=0;m<12;m++)if(d<MDAYS[m])rect(p.L.min,R.x+c0+c*m,y0+s*d,c,s)}
  const y=R.y+R.h-10*u,q=R.w/5;['Чудово','Добре','Спокійно','Втома','Важко'].forEach((t,i)=>{p.box(R.x+q*i,y,4.500*u);p.t(t,R.x+q*i+6*u,y+3.500*u,7.5,{max:q-7*u})});
  p.t('Оберіть колір для кожного настрою й зафарбовуйте один квадрат на день.',R.x,R.y+R.h-.5*u,7,{c:p.gray,max:R.w})},
month(p,a){const{A,b,u}=p;let y=A.y;if(b.orn)y+=p.orn(A.x,y,A.w,9,b.seed+a.m+1,{c:.95*u})+2*u;
  p.t(MON[a.m],A.x,y+10*u,24,{h:1,c:b.acc,max:A.w*.75});const w=20*u;p.h(A.x+A.w-w,y+10*u,A.x+A.w,'maj');p.t('рік',A.x+A.w-w-2*u,y+10*u,8,{a:'r',c:p.gray});y+=15*u;
  const c=A.w/7,B=A.y+A.h,gh=(B-y-6*u)*.7,r=gh/6;DSH.forEach((d,i)=>p.t(d,A.x+c*(i+.5),y+3.500*u,8.5,{a:'c',c:i>4?b.acc2:p.gray}));y+=6*u;
  rect(p.L.tint,A.x+c*5,y,c*2,gh);for(let i=0;i<=6;i++)p.h(A.x,y+i*r,A.x+A.w,'maj');for(let i=0;i<=7;i++)p.v(A.x+i*c,y,y+gh,'maj');
  const q=Math.min(5.500*u,c*.4,r*.42);for(let i=0;i<6;i++)for(let j=0;j<7;j++){p.h(A.x+j*c,y+i*r+q,A.x+j*c+q);p.v(A.x+j*c+q,y+i*r,y+i*r+q)}
  y+=gh+7*u;const g=6*u,hw=(A.w-g)/2;['Головне','Не забути'].forEach((s,i)=>{const x=A.x+i*(hw+g);p.t(s,x,y,9.5,{c:b.acc});p.rows(x,y+1*u,hw,B-y-1*u,6.500*u)})},
habits(p,a){const R=p.head('Трекер звичок',MON[a.m]),{u,b}=p,n=b.habit,c0=9*u,top=24*u,c=(R.w-c0)/n,y0=R.y+top,s=(R.y+R.h-y0)/31;
  for(let i=0;i<=n;i++)p.v(R.x+c0+i*c,R.y+2*u,R.y+R.h,'min');p.t('Звички',R.x,y0-2*u,6.500,{c:p.gray,max:c0-1});
  for(let d=0;d<31;d++){const y=y0+d*s;if(d>=MDAYS[a.m])continue;p.t(d+1,R.x+c0-2*u,y+s*.72,7,{a:'r',c:p.gray});if(d%2===0)rect(p.L.tint,R.x+c0,y,R.w-c0,s);const q=Math.min(s,c)*.3;for(let i=0;i<n;i++)circle(p.L.min,R.x+c0+c*(i+.5),y+s/2,q)}
  p.h(R.x,y0,R.x+R.w,'maj');p.h(R.x+c0,R.y+R.h-(31-MDAYS[a.m])*s,R.x+R.w,'maj')},
budget(p,a){const R=p.head('Бюджет',MON[a.m]),{u,b}=p;let y=R.y+6*u;const s=6.500*u,cs=R.w*.24,table=(x,y,w,n,cols)=>{let q=x;cols.forEach(([t,k],i)=>{p.t(t,q+1,y+4.500*u,7.5,{c:p.gray,max:w*k-1.5});if(i)p.v(q,y+1*u,y+(n+1)*s);q+=w*k});for(let i=1;i<=n+1;i++)p.h(x,y+i*s,x+w,i===1?'maj':'min')};
  p.t('План доходів',R.x,y,9.5,{c:b.acc});table(R.x,y+1*u,R.w,3,[['Джерело',.5],['План',.25],['Факт',.25]]);y+=4*s+8*u;
  p.t('Витрати',R.x,y,9.5,{c:b.acc});const n=Math.floor((R.y+R.h-y-1*u-12*u)/s)-1;table(R.x,y+1*u,R.w,n,[['Дата',.14],['На що',.44],['Категорія',.22],['Сума',.2]]);
  const e=R.y+R.h-1*u;[['Усього витрат',0],['Відкладено',.5]].forEach(([t,k])=>{const x=R.x+R.w*k,w=p.t(t,x,e,9);p.h(x+w+2*u,e+.6,x+R.w*.47,'maj')})},
review(p,a){const R=p.head('Підсумок місяця',MON[a.m]),{u}=p,q=['Що вдалося','За що вдячність','Чого я навчився чи навчилася','Що залишаю позаду','На чому зосереджуся далі'],h=(R.h-14*u)/q.length;
  q.forEach((s,i)=>{const y=R.y+7*u+i*h;p.t(s,R.x,y,9.5,{c:p.b.acc});p.rows(R.x,y+1*u,R.w,h-8*u,7*u)});
  const y=R.y+R.h-1*u,w=p.t('Оцінка місяця',R.x,y,9);for(let i=1;i<=10;i++){const x=R.x+w+i*(R.w-w-4*u)/10;circle(p.L.maj,x,y-1.2*u,2.6*u);p.t(i,x,y-.2*u,6.500,{a:'c',c:p.gray})}},
/* тижні */
dayBox(p,d,x,y,w,h,s,first){const{u}=p;if(!first)p.h(x,y,x+w,d>4?'maj':'acc');p.t(DAY[d],x,y+5*u,9.5,{h:1,c:d>4?p.b.acc2:p.b.acc,max:w-16*u});p.t('.',x+w-7*u,y+5*u,9,{c:p.gray});p.h(x+w-13*u,y+5.500*u,x+w-7.500*u);p.h(x+w-5.500*u,y+5.500*u,x+w);p.rows(x,y+7*u,w,h-9*u,s||6.500*u)},
prov(p,a,x,y,w){if(p.b.prov)p.t(PROV[(a.w-1)%PROV.length],x+w/2,y,8,{a:'c',c:p.gray,max:w})},
wkhead(p,a){return p.head('Тиждень '+a.w,MON[a.m],{pt:13})},
spread(p,a){const{u}=p,R=a.s?p.head('Плани й нотатки',MON[a.m],{pt:13}):P.wkhead(p,a),y=R.y+4*u,g=2*u,e=p.b.prov?6*u:0,h=(R.h-4*u-e)/4;
  if(!a.s){for(let d=0;d<4;d++)P.dayBox(p,d,R.x,y+d*h,R.w,h-g,0,d===0);P.prov(p,a,R.x,R.y+R.h,R.w);return}
  for(let d=4;d<7;d++)P.dayBox(p,d,R.x,y+(d-4)*h,R.w,h-g,0,d===4);const Y=y+3*h;p.t('Завдання тижня',R.x,Y+5*u,9.5,{c:p.b.acc});const n=Math.floor((h+e-8*u)/(6.500*u)),hw=(R.w-6*u)/2;
  for(let i=0;i<n;i++)for(let k=0;k<2;k++){const x=R.x+k*(hw+6*u),yy=Y+8*u+i*6.500*u;p.box(x,yy,3.2*u);p.h(x+5*u,yy+3.4*u,x+hw)}},
notes2(p,a){if(a.s){const R=p.head('Нотатки','Тиждень '+a.w,{pt:13});p.fill({x:R.x,y:R.y+5*p.u,w:R.w,h:R.h-5*p.u});return}P.one(p,a)},
one(p,a){const{u}=p,R=P.wkhead(p,a),e=p.b.prov?6*u:0,y=R.y+4*u,h=(R.h-4*u-e)/7;for(let d=0;d<7;d++)P.dayBox(p,d,R.x,y+d*h,R.w,h-2*u,0,d===0);P.prov(p,a,R.x,R.y+R.h,R.w)},
hours(p,a){const{u,b}=p,R=a.s?p.head('Плани й нотатки',MON[a.m],{pt:13}):P.wkhead(p,a),e=b.prov&&!a.s?6*u:0,c0=a.s?0:8*u,c=(R.w-c0)/4,y0=R.y+13*u,n=b.h2-b.h1,B=R.y+R.h-e,ph=(B-y0)*.2,s=(B-ph-y0)/n;
  for(let i=0;i<4;i++){const d=i+a.s*4,x=R.x+c0+i*c;if(d>4&&d<7)rect(p.L.tint,x,R.y+3*u,c,B-R.y-3*u);p.t(d<7?DAY[d]:'Нотатки',x+c/2,R.y+7*u,8,{h:1,a:'c',c:d>4&&d<7?b.acc2:b.acc,max:c-2});if(d<7)p.h(x+c*.3,R.y+11.500*u,x+c*.7);p.v(x,R.y+3*u,B,'maj')}p.v(R.x+R.w,R.y+3*u,B,'maj');
  for(let i=0;i<=n;i++){const y=y0+i*s;p.h(R.x+c0,y,R.x+R.w,i===0||i===n?'maj':'min');if(!a.s&&i<n)p.t(b.h1+i+':00',R.x+c0-1.2*u,y+3*u,6.500,{a:'r',c:p.gray})}
  p.h(R.x+c0,B,R.x+R.w,'maj');if(!a.s)P.prov(p,a,R.x,R.y+R.h,R.w)},
day(p,a){const{u,b}=p,R=p.head(String(a.d),MON[a.m]),n=b.h2-b.h1+1,w=R.w*.52,g=6*u,x2=R.x+w+g,w2=R.w-w-g;let y=R.y+7*u;
  DSH.forEach((d,i)=>{const x=R.x+R.w*(i+.5)/7;circle(p.L.min,x,y,3.4*u);p.t(d,x,y+1.1*u,7,{a:'c',c:i>4?b.acc2:p.gray})});y+=7*u;const B=R.y+R.h,s=(B-y)/n;
  for(let i=0;i<n;i++){const yy=y+(i+1)*s;p.t(b.h1+i+':00',R.x,yy-1.2*u,7,{c:p.gray});p.h(R.x,yy,R.x+w)}
  p.t('Три головні справи',x2,y+4*u,9,{c:b.acc,max:w2});let q=y+8*u;for(let i=0;i<3;i++){p.box(x2,q,3.4*u);p.h(x2+5.500*u,q+3.600*u,x2+w2,'maj');q+=7.500*u}
  q+=5*u;p.t('Ще зробити',x2,q,9,{c:b.acc});q+=4*u;const m=q+(B-q)*.42;for(;q<m;q+=6.500*u){p.box(x2,q,3*u);p.h(x2+5.500*u,q+3.300*u,x2+w2)}
  q+=5*u;p.t('Вода',x2,q,8,{c:p.gray});for(let i=0;i<8;i++)circle(p.L.maj,x2+w2*.3+i*w2*.7/8+1.5*u,q-1*u,1.5*u);q+=8*u;p.t('Нотатки',x2,q,9,{c:b.acc});p.fill({x:x2,y:q+3*u,w:w2,h:B-q-3*u})},
notes(p,a){const R=p.head(a.name||'Нотатки',a.m!=null?MON[a.m]:'',{pt:12});p.fill({x:R.x,y:R.y+5*p.u,w:R.w,h:R.h-5*p.u})},
list(p,a){const R=p.head(a.name),{u}=p,s=8*u,y0=R.y+7*u,n=Math.floor((R.y+R.h-y0)/s);let x=R.x;const X=a.cols.map(([t,k])=>{const q=x;p.t(t,q+1,y0-1.5*u,7.5,{c:p.gray,max:R.w*k-1});x+=R.w*k;return q});
  for(let i=0;i<=n;i++)p.h(R.x,y0+i*s,R.x+R.w,i?'min':'maj');X.slice(1).forEach(q=>p.v(q,y0,y0+n*s));
  if(a.stars){const q=X.at(-1),w=R.w*a.cols.at(-1)[1]/5.4;for(let i=0;i<n;i++)for(let k=0;k<5;k++){const cx=q+w*(k+.7),cy=y0+i*s+s*.55,r=w*.38;poly(p.L.maj,Array.from({length:10},(_,j)=>{const t=-Math.PI/2+j*Math.PI/5,z=j%2?r*.42:r;return[cx+z*Math.cos(t),cy+z*Math.sin(t)]}))}}}
};

/* ───── План записника: перелік сторінок ───── */
function bookPlan(b){
  const vols=+b.vol,per=12/vols,all=[],wpm=b.wpm==='5'?[5]:[4,4,5];let w=0;const volumes=[];
  for(let v=0;v<vols;v++){
    const pg=[],months=Array.from({length:per},(_,i)=>v*per+i),add=(f,a={},o={})=>{const q={f,a,v,num:pg.length+1,...o};pg.push(q);return q};
    const even=()=>{if(pg.length%2===0)add('notes')};
    add('title',{v,vols,months});const toc=add('toc',{items:[]},{key:'toc'});
    if(+b.cal)for(let i=0;i<+b.cal;i++)add('calendar',{year:b.year+i},{toc:'Календар '+(b.year+i)});
    if(b.perp)add('perp',{year:b.year},{toc:'З якого дня починається місяць'});
    if(v===0){
      if(b.over)add('twelve',{name:'Рік на сторінці'},{toc:'Рік на сторінці'});
      if(b.goals)add('goals',{},{toc:'Цілі року'});if(b.wheel)add('wheel',{},{toc:'Колесо балансу'});
      if(b.pix)add('pixels',{},{toc:'Рік у пікселях'});if(b.bday)add('twelve',{name:'Дні народження'},{toc:'Дні народження'})}
    for(const m of months){const start=pg.length,ma=(f,a={})=>add(f,{m,...a},{m});
      if(b.month)ma('month');if(b.habit)ma('habits');if(b.budget)ma('budget');
      if(b.week==='day')for(let d=1;d<=MDAYS[m];d++)ma('day',{d});
      else if(b.week!=='none')for(let i=0;i<wpm[m%wpm.length];i++){w++;if(b.week==='one')ma('one',{w});
        else{if(pg.length%2===0)ma('notes');const f=b.week==='notes'?'notes2':b.week;ma(f,{w,s:0});ma(f,{w,s:1})}}
      if(b.review)ma('review');for(let i=0;i<b.mnotes;i++)ma('notes');
      if(pg[start]){pg[start].toc=MON[m];pg[start].key='m'+m}}
    if(v===vols-1&&b.lists){add('list',{name:'Книжки',stars:1,cols:[['Назва',.45],['Автор',.3],['Оцінка',.25]]},{toc:'Книжки'});
      add('list',{name:'Фільми та серіали',stars:1,cols:[['Назва',.6],['Рік',.15],['Оцінка',.25]]},{toc:'Фільми та серіали'});
      add('list',{name:'Бажання та ідеї',cols:[['Що',.55],['Навіщо або для кого',.45]]},{toc:'Бажання та ідеї'})}
    for(let i=0;i<b.notes;i++)add('notes',{},i?{}:{toc:'Нотатки'});
    const k=b.bind==='s'?4:2;while(pg.length%k)add('notes');
    toc.a.items=pg.filter(q=>q.toc);volumes.push(pg);all.push(...pg)}
  all.forEach((q,i)=>q.i=i);return{all,volumes}}
const findKey=(plan,from,key)=>typeof key==='object'?key:plan.volumes[from.v].find(q=>q.key===key)||plan.all.find(q=>q.key===key);

function bookPage(b,pg,F){
  const p=new Page(b,pg,F);P[pg.f](p,pg.a);const{u,W,H}=p;
  if(b.tabs&&pg.f!=='title'){const y0=H*.09,h=H*.82/12,w=Math.min(6.500*u,b.out-1.5),x=p.left?0:W-w;
    for(let m=0;m<12;m++){const on=pg.m===m;rect(on?p.L.fa:p.L.fl,x,y0+m*h+.4,w,h-.8);p.t(m+1,x+w/2+(p.left?.6:-.6)*u,y0+(m+.5)*h+1.1*u,6.500,{a:'c',c:on?b.bg:p.dark});p.link(x,y0+m*h,w,h,'m'+m)}}
  if(b.pn&&pg.f!=='title'){const x=p.left?p.A.x:p.A.x+p.A.w,y=H-b.bot*.42;p.t(pg.num,x,y,8,{a:p.left?'l':'r',c:p.gray});p.link(x-(p.left?1:9)*u,y-5*u,10*u,8*u,'toc')}
  p.D.links=p.links;return p.D}

/* зошити: рівномірно ділимо аркуші, щоб останній не вийшов надто тонким */
function signatures(n,sh){const T=n/4,k=Math.ceil(T/sh);return Array.from({length:k},(_,i)=>Math.floor(T/k)+(i<T%k?1:0))}
function bookStats(b,plan){const n=plan.all.length,z=plan.volumes.map(v=>signatures(v.length,b.sh));return{n,sheets:Math.ceil(n/4),sig:z.reduce((s,x)=>s+x.length,0),thick:Math.max(...plan.volumes.map(v=>v.length))/2*.1}}

/* ───── PDF записника ───── */
const u16=s=>'FEFF'+[...s].map(c=>c.codePointAt(0).toString(16).padStart(4,'0')).join('');
async function bookPDF(b,F,progress){
  const plan=bookPlan(b),[W,H]=bookSize(b),enc=new TextEncoder(),out=[],off=[];let len=0,next=1;
  const put=x=>{const d=typeof x==='string'?enc.encode(x):x;out.push(d);len+=d.length},id=()=>next++;
  const obj=(i,...x)=>{off[i]=len;put(i+' 0 obj\n');x.forEach(put);put('\nendobj\n')};
  const stream=async(i,dict,raw)=>{const r=typeof raw==='string'?enc.encode(raw):raw,z=await deflate(r),d=z||r;obj(i,`<<${dict}/Length ${d.length}${z?'/Filter/FlateDecode':''}>>stream\n`,d,'\nendstream')};
  put('%PDF-1.7\n');put(new Uint8Array([37,226,227,207,211,10]));
  const CAT=id(),PAGES=id(),INFO=id(),RES=id(),FH=id(),FB=F.h===F.b?FH:id();
  const fs=[[FH,F.h],...(FB===FH?[]:[[FB,F.b]])];fs.forEach(([,f],i)=>{f.used=new Map();f.res='F'+i});
  /* логічні сторінки як Form XObject */
  const forms=[],links=[];
  for(let i=0;i<plan.all.length;i++){const D=bookPage(b,plan.all[i],F);links.push(D.links);forms.push(id());
    await stream(forms[i],`/Type/XObject/Subtype/Form/BBox[0 0 ${n3(W*K)} ${n3(H*K)}]/Resources ${RES} 0 R`,pdfOps(D));
    if(i%12===0){progress&&progress(i/plan.all.length);await new Promise(r=>setTimeout(r))}}
  obj(RES,`<</Font<<${fs.map(([n,f])=>`/${f.res} ${n} 0 R`).join('')}>>>>`);
  for(const[n,f]of fs){const cid=id(),de=id(),ff=id(),tu=id(),g=[...f.used].sort((a,b)=>a[0]-b[0]),nm='PAPIRK+'+f.fam.replace(/[^A-Za-z0-9-]/g,'');
    obj(n,`<</Type/Font/Subtype/Type0/BaseFont/${nm}/Encoding/Identity-H/DescendantFonts[${cid} 0 R]/ToUnicode ${tu} 0 R>>`);
    obj(cid,`<</Type/Font/Subtype/CIDFontType2/BaseFont/${nm}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${de} 0 R/CIDToGIDMap/Identity/DW 500/W[${g.map(([q])=>`${q}[${n3(f.adv(q))}]`).join('')}]>>`);
    obj(de,`<</Type/FontDescriptor/FontName/${nm}/Flags 4/FontBBox[${f.bbox.join(' ')}]/ItalicAngle 0/Ascent ${Math.round(f.asc)}/Descent ${Math.round(f.desc)}/CapHeight 700/StemV 80/FontFile2 ${ff} 0 R>>`);
    await stream(ff,`/Length1 ${f.buf.length}`,f.buf);
    let m='/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /P def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n';
    for(let i=0;i<g.length;i+=100){const q=g.slice(i,i+100);m+=q.length+' beginbfchar\n'+q.map(([a,c])=>`<${a.toString(16).padStart(4,'0')}> <${c.toString(16).padStart(4,'0')}>`).join('\n')+'\nendbfchar\n'}
    await stream(tu,'',m+'endcmap end end')}
  const kids=[],page=async(w,h,xo,ops,extra='')=>{const c=id(),p=id();await stream(c,'',ops);obj(p,`<</Type/Page/Parent ${PAGES} 0 R/MediaBox[0 0 ${n3(w*K)} ${n3(h*K)}]/Resources<</XObject<<${xo.map(i=>`/P${i} ${forms[i]} 0 R`).join('')}>>>>/Contents ${c} 0 R${extra}>>`);kids.push(p);return p};
  let outline='';
  if(b.bind==='p'){
    /* номери об’єктів сторінок відомі наперед: вміст і сторінка йдуть парами */
    const base=next,pid=i=>base+i*2+1;next=base;
    const ann=[];plan.all.forEach((pg,i)=>ann.push(links[i].map(l=>{const t=findKey(plan,pg,l.key);return t?`<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${[l.x*K,(H-l.y-l.h)*K,(l.x+l.w)*K,(H-l.y)*K].map(n3).join(' ')}]/Dest[${pid(t.i)} 0 R/Fit]>>`:''}).join('')));
    for(let i=0;i<plan.all.length;i++)await page(W,H,[i],`/P${i} Do`,ann[i]?`/Annots[${ann[i]}]`:'');
    const it=plan.all.filter(q=>q.toc),root=id(),ids=it.map(()=>id());
    if(it.length){obj(root,`<</Type/Outlines/First ${ids[0]} 0 R/Last ${ids.at(-1)} 0 R/Count ${ids.length}>>`);
      it.forEach((q,i)=>obj(ids[i],`<</Title<${u16((+b.vol>1?`Том ${q.v+1}: `:'')+q.toc)}>/Parent ${root} 0 R/Dest[${pid(q.i)} 0 R/Fit]${i?`/Prev ${ids[i-1]} 0 R`:''}${i<ids.length-1?`/Next ${ids[i+1]} 0 R`:''}>>`));outline=`/Outlines ${root} 0 R/PageMode/UseOutlines`}else obj(root,'<<>>')
  }else for(const sheet of imposed(b,plan)){
    const cm=(i,x)=>`q 1 0 0 1 ${n3(x*K)} 0 cm /P${i} Do Q\n`,g=[];
    /* мітки на згині: координати в мм від верху */
    if(sheet.mark!=null)g.push(`0 g ${n3((W-1.2)*K)} ${n3((H-H*.1-(sheet.mark%14)*H*.055-H*.045)*K)} ${n3(2.4*K)} ${n3(H*.045*K)} re f`);
    if(sheet.holes)for(let i=0;i<b.holes;i++){const y=b.holes===1?H/2:H*.08+i*H*.84/(b.holes-1);g.push(`.35 G .3 w ${n3((W-1)*K)} ${n3((H-y)*K)} m ${n3((W+1)*K)} ${n3((H-y)*K)} l S`)}
    let ops=cm(sheet.l,sheet.dl)+cm(sheet.r,W+sheet.dr)+g.join('\n');
    if(sheet.back&&b.flip==='l')ops=`q -1 0 0 -1 ${n3(2*W*K)} ${n3(H*K)} cm\n${ops}\nQ`;
    await page(2*W,H,[...new Set([sheet.l,sheet.r])],ops)}
  obj(PAGES,`<</Type/Pages/Count ${kids.length}/Kids[${kids.map(k=>k+' 0 R').join(' ')}]>>`);
  obj(INFO,`<</Title<${u16(b.title||'Записник')}>/Creator<${u16('Папірко')}>>>`);
  obj(CAT,`<</Type/Catalog/Pages ${PAGES} 0 R${outline}/ViewerPreferences<</PrintScaling/None${b.bind==='s'?`/Duplex/${b.flip==='s'?'DuplexFlipShortEdge':'DuplexFlipLongEdge'}`:''}>>>>`);
  const x=len;put(`xref\n0 ${next}\n0000000000 65535 f \n`);for(let i=1;i<next;i++)put(String(off[i]).padStart(10,'0')+' 00000 n \n');
  put(`trailer\n<</Size ${next}/Root ${CAT} 0 R/Info ${INFO} 0 R>>\nstartxref\n${x}\n%%EOF\n`);return new Blob(out,{type:'application/pdf'})}

/* порядок сторінок на аркушах: кожен аркуш дає лицьову та зворотну сторони */
function imposed(b,plan){const r=[];
  for(const v of plan.volumes){let s=v[0].i;signatures(v.length,b.sh).forEach((m,si)=>{const n=4*m;
    for(let j=0;j<m;j++){const c=j*b.creep;
      r.push({l:s+n-1-2*j,r:s+2*j,dl:c,dr:-c,back:false,mark:j===0&&b.marks?si:null});
      r.push({l:s+2*j+1,r:s+n-2-2*j,dl:c,dr:-c,back:true,holes:j===m-1&&b.holes>0})}s+=n})}
  return r}
