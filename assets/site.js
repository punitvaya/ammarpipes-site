// The Supabase project behind the CRM and the website enquiry form.
// Both values are meant to be public (Project Settings > API Keys > Publishable key). NEVER put the secret / service_role key here.
window.CRM = { url: 'https://qbrrrwtsfglmdfgxnoxo.supabase.co', key: 'sb_publishable_aGhjFH9au3Jx6JQy-hPuSA_9M4CPHT_' };
(function(){
var d=document,h=d.documentElement;
var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
// header material on scroll
var hdr=d.querySelector('.hdr');
addEventListener('scroll',function(){hdr.classList.toggle('scrolled',scrollY>8)},{passive:true});
// mobile nav + dropdowns
d.querySelector('.burger').addEventListener('click',function(){var o=d.body.classList.toggle('nav-open');this.setAttribute('aria-expanded',o)});
d.querySelectorAll('.dd>button').forEach(function(b){b.addEventListener('click',function(){var o=b.parentNode.classList.toggle('open');b.setAttribute('aria-expanded',o)})});
// scroll reveal + count-up
function count(el){var t=+el.dataset.count,s=el.dataset.suffix||'',t0=performance.now(),dur=1400;
  if(reduce){el.textContent=t+s;return}
  (function f(n){var p=Math.min((n-t0)/dur,1),e=1-Math.pow(1-p,3);el.textContent=Math.round(t*e)+s;if(p<1)requestAnimationFrame(f)})(t0)}
if('IntersectionObserver' in window){
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;e.target.classList.add('in');
    e.target.querySelectorAll('[data-count]').forEach(count);if(e.target.dataset.count)count(e.target);io.unobserve(e.target)})},{rootMargin:'0px 0px -8% 0px'});
  d.querySelectorAll('.rv,[data-count]').forEach(function(el){io.observe(el)});
}else{d.querySelectorAll('.rv').forEach(function(el){el.classList.add('in')})}
// push-fit showcase: scroll scrubs Blender-rendered frames (phones load every 2nd frame)
var x=d.querySelector('.x3d');
if(x){var cv=x.querySelector('.seq'),g=cv.getContext('2d'),N=+x.dataset.frames,st=innerWidth<700?2:1,im=[],cur=0,want=N,busy=0,tk=0;
  function load(){if(busy)return;busy=1;for(var i=1;i<=N;i+=st)(function(i){var m=new Image();m.decoding='async';
    m.onload=function(){im[i]=m;paint()};m.src='/assets/pushfit/'+i+'.webp?v=3'})(i)}
  function paint(){var i=want;while(i>0&&!im[i])i--;if(!i){i=want;while(i<=N&&!im[i])i++}
    if(!im[i]||i===cur)return;cur=i;g.clearRect(0,0,1280,720);g.drawImage(im[i],0,0);x.classList.add('ready')}
  function upd(){tk=0;var r=x.getBoundingClientRect();if(r.top<innerHeight*2.5&&r.bottom>-innerHeight)load();if(r.bottom<0||r.top>innerHeight)return;
    var p=reduce?1:Math.min(1,Math.max(0,-r.top/(r.height-innerHeight)));want=1+Math.round(p*(N-1));paint();x.dataset.s=p<.28?0:p<.6?1:2}
  addEventListener('scroll',function(){if(!tk)tk=requestAnimationFrame(upd)},{passive:true});addEventListener('resize',upd);upd()}
// pointer 3D tilt + glare on cards and gallery (mouse/trackpad only)
if(!reduce&&matchMedia('(hover:hover) and (pointer:fine)').matches)
  d.querySelectorAll('a.card,.gallery figure').forEach(function(c){
    c.addEventListener('pointermove',function(ev){var r=c.getBoundingClientRect(),px=(ev.clientX-r.left)/r.width,py=(ev.clientY-r.top)/r.height;
      c.style.transition='transform .15s ease-out,box-shadow .5s';
      c.style.transform='perspective(900px) rotateX('+((.5-py)*8).toFixed(2)+'deg) rotateY('+((px-.5)*10).toFixed(2)+'deg) translateY(-6px)';
      c.style.setProperty('--gx',(px*100).toFixed(1)+'%');c.style.setProperty('--gy',(py*100).toFixed(1)+'%')});
    c.addEventListener('pointerleave',function(){c.style.transition='transform .6s cubic-bezier(.2,.8,.2,1),box-shadow .5s';c.style.transform=''})});
// site-wide background: a Blender flythrough of a factory bay, scrubbed by page scroll (3D camera move),
// added after load so it never delays first paint; reduced motion / Save-Data get a still frame
addEventListener('load',function(){var still=reduce||(navigator.connection&&navigator.connection.saveData);
  (window.requestIdleCallback||setTimeout)(function(){var v=d.createElement(still?'img':'video');v.id='bg';v.setAttribute('aria-hidden','true');
    d.body.insertBefore(v,d.body.firstChild);h.classList.add('bgv');
    if(still){v.src='/assets/bg/scroll.webp?v=2';v.alt='';return}
    v.muted=v.playsInline=true;v.setAttribute('muted','');v.setAttribute('playsinline','');v.preload='auto';v.poster='/assets/bg/scroll.webp?v=2';
    // scroll drives the camera; when the page is idle the worker keeps working: the video plays forward and back
    // over one spanner stroke (rest frames every 16 at 24 fps, full pull 8 frames later) next to the scroll point
    var F=24,ST=16/F,HALF=8/F,PER=1.8,cur=0,goal=0,last=0,idle=null;
    function target(){var m=d.documentElement.scrollHeight-innerHeight;goal=m>0?Math.min(scrollY/m,1)*(v.duration-HALF-.05):0}
    function tick(now){if(d.hidden){requestAnimationFrame(tick);return}
      if(now-last<220||(!idle&&Math.abs(goal-cur)>.004)){idle=null;cur+=(goal-cur)*.14}
      else{if(!idle)idle={t0:now,from:cur,a:Math.round(cur/ST)*ST};
        var e=(now-idle.t0)/1000,g=Math.min(e/.35,1),base=idle.from+(idle.a-idle.from)*(g*g*(3-2*g));
        cur=base+(g<1?0:(1-Math.cos(2*Math.PI*(e-.35)/PER))/2*HALF)}
      if(!v.seeking&&Math.abs(v.currentTime-cur)>.012)v.currentTime=cur;
      requestAnimationFrame(tick)}
    function go(){if(!v.duration)return;last=performance.now();target()}
    // whole file in memory as a blob so seeking never waits on the network
    fetch('/assets/bg/scroll.mp4?v=2').then(function(r){return r.blob()}).then(function(b){v.src=URL.createObjectURL(b)});
    v.addEventListener('loadedmetadata',function(){target();cur=goal;v.currentTime=cur;addEventListener('scroll',go,{passive:true});addEventListener('resize',go);requestAnimationFrame(tick)})},{timeout:1500})});
// gallery page: open a photo large, arrows / swipe / Esc; without this script the links open the photo itself
var shots=[].slice.call(d.querySelectorAll('.shots a'));
if(shots.length&&window.HTMLDialogElement){
  var v=d.createElement('dialog'),at=0,x0=null;v.className='viewer';v.setAttribute('aria-label','Photo viewer');
  v.innerHTML='<button class="x" aria-label="Close">\u00d7</button><button class="pv" aria-label="Previous photo">\u2039</button><button class="nx" aria-label="Next photo">\u203a</button><img alt=""><p aria-live="polite"></p>';
  d.body.appendChild(v);
  var go2=function(i){at=(i+shots.length)%shots.length;var a=shots[at],t=a.firstElementChild.alt;v.querySelector('img').src=a.href;v.querySelector('img').alt=t;v.querySelector('p').textContent=t+' ('+(at+1)+' of '+shots.length+')'};
  shots.forEach(function(a,i){a.addEventListener('click',function(e){if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();go2(i);v.showModal()})});
  v.addEventListener('click',function(e){var c=e.target.className;if(c=='pv')go2(at-1);else if(c=='nx')go2(at+1);else if(c=='x'||e.target==v)v.close()});
  v.addEventListener('keydown',function(e){if(e.key=='ArrowLeft')go2(at-1);if(e.key=='ArrowRight')go2(at+1)});
  v.addEventListener('touchstart',function(e){x0=e.touches.length==1?e.touches[0].clientX:null},{passive:true});
  v.addEventListener('touchend',function(e){if(x0===null)return;var m=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(m)>50)go2(at+(m<0?1:-1))});
  v.addEventListener('close',function(){if(shots[at].offsetParent)shots[at].focus()});
}
// contact form status + WhatsApp send
var q=location.search;
if(/sent=1/.test(q))show('ok','Thank you — your enquiry has been sent. Our engineer will call you within one working day.');
if(/sent=0/.test(q))show('err','Sorry, the message could not be sent. Please call +91 99309 13133 or use WhatsApp.');
function show(c,t){var n=d.getElementById('form-note');if(n){n.className='notice '+c;n.textContent=t;n.hidden=false}}
var wa=d.getElementById('wa-send');
if(wa)wa.addEventListener('click',function(){var f=wa.form,m='Hello Ammar Pipes, I have an enquiry.%0A';
  ['name','company','phone','service','message'].forEach(function(k){if(f[k]&&f[k].value)m+=k[0].toUpperCase()+k.slice(1)+': '+encodeURIComponent(f[k].value)+'%0A'});
  open('https://wa.me/919930913133?text='+m,'_blank','noopener')});

var fm=d.querySelector('form.form');
if(fm)fm.addEventListener('submit',function(e){e.preventDefault();
  var b=fm.querySelector('[type=submit]'),v={};if(b.disabled)return;
  ['name','company','phone','email','service','message'].forEach(function(k){v[k]=fm.elements[k].value});
  function done(ok){b.disabled=false;if(ok)fm.reset();show(ok?'ok':'err',ok?'Thank you — your enquiry has been sent. Our engineer will call you within one working day.':'Sorry, the message could not be sent. Please call +91 99309 13133 or use WhatsApp.');d.getElementById('form-note').scrollIntoView({block:'center'})}
  if(fm.elements.website.value)return done(true);
  b.disabled=true;
  function post(u,h,o){var c=new AbortController(),t=setTimeout(function(){c.abort()},12000);return fetch(u,{method:'POST',headers:h,body:JSON.stringify(o),signal:c.signal,keepalive:true}).then(function(r){clearTimeout(t);return r},function(){clearTimeout(t);return {ok:false}})}
  // 1. save in the CRM  2. email it; the visitor sees "sent" when at least one of the two worked
  post(CRM.url+'/rest/v1/rpc/submit_enquiry',{apikey:CRM.key,'Content-Type':'application/json'},v).then(function(r){
    var saved=r.ok;if(saved)done(true);if(!'https://script.google.com/macros/s/AKfycbwdJv9IEAQksYqTM3WGC3DEJvYarTxoQI0rA61fyeeYXzcyXYgB4zbGwYV6tIWIUWj8/exec')return saved||done(false);
    v.crm=saved;post('https://script.google.com/macros/s/AKfycbwdJv9IEAQksYqTM3WGC3DEJvYarTxoQI0rA61fyeeYXzcyXYgB4zbGwYV6tIWIUWj8/exec',{'Content-Type':'text/plain'},v).then(function(m){return m.json?m.json():m}).then(function(m){if(!saved)done(!!m.ok)},function(){if(!saved)done(false)})})});
})();
