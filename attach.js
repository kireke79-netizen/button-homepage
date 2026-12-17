(function(){
  var box=document.querySelector('.photos');if(!box)return;
  var LIMIT=9900000,d=box.dataset,err=box.querySelector('.ph-e'),form=box.closest('form');
  var rows=[].map.call(box.querySelectorAll('.shot'),function(el,i){
    var input=el.querySelector('input'),pick=document.createElement('label'),name=document.createElement('span'),size=document.createElement('span'),del=document.createElement('button');
    pick.className='pick';pick.htmlFor=input.id;pick.textContent=i?d.more:d.pick;
    name.className='ph-n';size.className='ph-s';del.type='button';del.className='ph-x';del.textContent=d.del;
    el.appendChild(pick);el.appendChild(name);el.appendChild(size);el.appendChild(del);
    var row={el:el,input:input,name:name,size:size,del:del};
    input.addEventListener('change',function(){check(row)});
    del.addEventListener('click',function(){input.value='';err.textContent='';draw();input.focus()});
    return row;
  });
  box.classList.add('on');
  function file(r){return r.input.files[0]}
  function total(){return rows.reduce(function(s,r){return s+(file(r)?file(r).size:0)},0)}
  function check(r){
    var f=file(r),m='';
    if(f&&!(f.type?/^(image\/(jpeg|png)|application\/pdf)$/.test(f.type):/\.(jpe?g|png|pdf)$/i.test(f.name)))m=d.type;else if(total()>LIMIT)m=d.size;
    if(m)r.input.value='';
    err.textContent=m;draw();
  }
  function draw(){
    var free=false;
    rows.forEach(function(r){
      var f=file(r);r.el.classList.toggle('has',!!f);
      r.name.textContent=f?f.name:'';r.size.textContent=f?Math.max(.1,f.size/1e6).toFixed(1)+'MB':'';
      r.del.setAttribute('aria-label',f?d.del+' '+f.name:d.del);
      r.el.hidden=!f&&free;if(!f)free=true;
    });
  }
  form.addEventListener('formdata',function(e){
    rows.forEach(function(r){if(!file(r))e.formData.delete(r.input.name)});
  });
  window.addEventListener('pageshow',draw);draw();
})();
