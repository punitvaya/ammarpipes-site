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
    m.onload=function(){im[i]=m;paint()};m.src='/ammarpipes-site/assets/pushfit/'+i+'.webp?v=2'})(i)}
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
// site-wide background: looping Blender render of a pipe rack, added after load so it never delays first paint
addEventListener('load',function(){var still=reduce||(navigator.connection&&navigator.connection.saveData);
  (window.requestIdleCallback||setTimeout)(function(){var v=d.createElement(still?'img':'video');v.id='bg';v.setAttribute('aria-hidden','true');
    if(still){v.src='/ammarpipes-site/assets/bg/rack.webp?v=3';v.alt=''}else{v.muted=v.loop=v.playsInline=v.autoplay=true;v.setAttribute('muted','');v.setAttribute('playsinline','');v.poster='/ammarpipes-site/assets/bg/rack.webp?v=3';v.src='/ammarpipes-site/assets/bg/rack.mp4?v=3'}
    d.body.insertBefore(v,d.body.firstChild);h.classList.add('bgv')},{timeout:1500})});
// contact form status + WhatsApp send
var q=location.search;
if(/sent=1/.test(q))show('ok','Thank you — your enquiry has been sent. Our engineer will call you within one working day.');
if(/sent=0/.test(q))show('err','Sorry, the message could not be sent. Please call +91 99309 13133 or use WhatsApp.');
function show(c,t){var n=d.getElementById('form-note');if(n){n.className='notice '+c;n.textContent=t;n.hidden=false}}
var wa=d.getElementById('wa-send');
if(wa)wa.addEventListener('click',function(){var f=wa.form,m='Hello Ammar Pipes, I have an enquiry.%0A';
  ['name','company','phone','service','message'].forEach(function(k){if(f[k]&&f[k].value)m+=k[0].toUpperCase()+k.slice(1)+': '+encodeURIComponent(f[k].value)+'%0A'});
  open('https://wa.me/919930913133?text='+m,'_blank','noopener')});
var fm=d.querySelector('form.form');if(fm&&wa)fm.addEventListener('submit',function(e){e.preventDefault();wa.click()});
})();
