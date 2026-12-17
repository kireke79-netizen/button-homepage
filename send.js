(function(){
  var note=document.querySelector('.send-note');if(!note||!window.fetch||!window.FormData)return;
  var form=note.closest('form'),btn=form.querySelector('.send'),label=btn.textContent,d=note.dataset,busy=false,timers=[];
  var SLOW=15000,LATE=30000;
  function say(m,bad){note.textContent=m;note.classList.toggle('bad',!!bad)}
  function stop(){timers.forEach(clearTimeout);timers=[];busy=false;btn.disabled=false;btn.textContent=label}
  form.addEventListener('submit',function(e){
    e.preventDefault();if(busy)return;
    var data=new FormData(form),next=form.elements._next.value;
    data.delete('_next');
    busy=true;btn.disabled=true;btn.textContent=d.busy;say(d.wait);
    timers=[setTimeout(function(){say(d.slow)},SLOW),setTimeout(function(){say(d.late)},LATE)];
    fetch(form.action.replace('formsubmit.co/','formsubmit.co/ajax/'),{method:'POST',body:data,headers:{Accept:'application/json'}})
      .then(function(r){return r.json().catch(function(){return{}}).then(function(j){return r.ok&&String(j.success)==='true'})},function(){return null})
      .then(function(ok){
        if(ok){timers.forEach(clearTimeout);location.href=next;return}
        stop();say(ok===null?d.net:d.fail,true);
      });
  });
  window.addEventListener('pageshow',function(e){if(e.persisted){stop();say('')}});
})();
