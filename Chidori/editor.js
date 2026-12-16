const $ = selector=>document.querySelector(selector)
const groups=[
  ['雷电外观',[
    ['brightness','亮度',.1,2,.05,1],
    ['width','电弧粗细',.2,2.5,.05,1],
    ['frequency','跳动频率',1,40,1,14],
    ['particles','火花数量',0,220,1,110],
    ['glow','光晕强度',0,3,.05,1]
  ]],
  ['蓄力',[
    ['chargeTime','时长 (秒)',.3,3,.01,1.13],
    ['coreSize','雷核大小',.3,2,.05,1],
    ['branches','主电弧数',0,18,1,7],
    ['radius','电弧范围',.25,1.8,.05,1],
    ['swirl','旋转弧光',0,2,.05,1],
    ['floor','地面放电',0,2,.05,1]
  ]],
  ['突进',[
    ['dashTime','时长 (秒)',.12,1.5,.01,.35],
    ['trail','拖尾长度',0,1.6,.05,1],
    ['spread','拖尾宽度',.1,2,.05,1]
  ]],
  ['击中',[
    ['impactTime','时长 (秒)',.2,1,.01,.34],
    ['blast','爆发半径',.2,1.8,.05,1],
    ['spikes','雷刺数量',0,28,1,17],
    ['ring','冲击波',0,2,.05,1],
    ['shake','镜头震动',0,2,.05,1]
  ]],
  ['残留',[
    ['lingerTime','时长 (秒)',.4,4,.01,1.42],
    ['residue','残余电流',0,2,.05,1],
    ['smoke','烟尘浓度',0,3,.05,1]
  ]]
]
const specs=groups.flatMap(([,rows])=>rows)
const defaults={color:'#307bff',...Object.fromEntries(specs.map(row=>[row[0],row.at(-1)]))}
const builtins=[
  {name:'千鸟 · 苍蓝',values:defaults},
  {name:'紫电 · 裂空',values:{...defaults,color:'#a35bff',branches:12,radius:1.3,swirl:1.65,spread:1.4,spikes:23,impactTime:.55}},
  {name:'赤雷 · 闪击',values:{...defaults,color:'#ff4324',width:1.45,branches:4,dashTime:.22,trail:1.3,spread:.5,particles:170,blast:1.26}},
  {name:'青雷 · 流光',values:{...defaults,color:'#00d8a5',width:.65,chargeTime:1.7,dashTime:.65,swirl:2,frequency:9,particles:195,shake:0}}
]
export const settings={...defaults}
for(const preset of builtins){
  if(!valid(preset)) throw Error('内置预设参数超出范围')
}
const storageKey='chidori.presets.v1'
function valid(record){
  if(typeof record?.name!=='string' || !record.name.trim() || record.name.length>32) return false
  const v=record.values
  return typeof v?.color==='string' && /^#[0-9a-f]{6}$/i.test(v.color)
    && specs.every(([key,,min,max,step])=>Number.isFinite(v[key]) && v[key]>=min && v[key]<=max &&
      (step!==1 || Number.isInteger(v[key])))
}
function clean(record){
  return {name:record.name.trim(),values:Object.fromEntries(Object.keys(defaults).map(k=>[k,record.values[k]]))}
}
function notify(text){
  $('#status').textContent=text
  if(document.body.classList.contains('compact')) $('#toggle').click()
}
function download(record){
  const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,...record},null,2)],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url
  link.download=record.name+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}

export function installEditor(redraw,resize){
  const presets=[...builtins]
  try{
    const stored=JSON.parse(localStorage.getItem(storageKey)||'[]')
    presets.push(...stored.filter(valid).map(clean))
  }catch{notify('本地存储不可用，可导出 JSON')}
  const select=$('#preset')
  const history=[],future=[]
  let selected=0
  const snapshot=()=>({selected,values:{...settings}})
  const current=()=>({name:presets[selected].name,values:{...settings}})
  const differs=(a,b)=>Object.keys(defaults).some(k=>a[k]!==b[k])
  function record(before){
    if(before.selected===selected && !differs(before.values,settings)) return
    history.push(before)
    if(history.length>80) history.shift()
    future.length=0
  }
  function updateList(){
    select.replaceChildren(...presets.map(({name},i)=>new Option(name,String(i))))
  }
  function refresh(){
    const dirty=differs(settings,presets[selected].values)
    select.value=String(selected)
    Array.from(select.options).forEach((o,i)=>o.textContent=presets[i].name+(i===selected && dirty?' *':''))
    $('#undo').disabled=!history.length
    $('#redo').disabled=!future.length
    $('#status').textContent=dirty?'当前修改尚未保存':'当前预设 · '+presets[selected].name
    for(const [key,,min,max] of specs){
      const slider=$('#'+key)
      slider.value=settings[key]
      slider.style.setProperty('--p',100*(settings[key]-min)/(max-min)+'%')
      const number=$('#'+key+'Value')
      if(document.activeElement!==number) number.value=settings[key]
    }
    $('#color').value=settings.color
    for(const b of document.querySelectorAll('#palette button')) b.classList.toggle('active',b.title===settings.color)
    redraw()
  }
  function apply(state){
    selected=state.selected
    Object.assign(settings,state.values)
    refresh()
  }
  function change(values,index=selected){
    const before=snapshot()
    selected=index
    Object.assign(settings,values)
    record(before)
    refresh()
  }
  function undo(from,to){
    if(!from.length) return
    to.push(snapshot())
    apply(from.pop())
  }
  function bind(input,key,min,max,step){
    let before
    input.oninput=()=>{
      before??=snapshot()
      let value=input.value
      if(input.type!=='color'){
        if(value==='' || !Number.isFinite(+value)) return
        value=Math.max(min,Math.min(max,+value))
        value=Number((Math.round(value/step)*step).toFixed(2))
      }
      settings[key]=value
      refresh()
    }
    input.onchange=input.onblur=()=>{
      if(before){
        record(before)
        before=null
        refresh()
      }
      if(input.type==='number') input.value=settings[key]
    }
  }
  for(const [i,[name,rows]] of groups.entries()){
    const group=document.createElement('details')
    group.open=i<=1
    group.innerHTML='<summary>'+name+'<span></span></summary>'
    $('#controls').append(group)
    if(i===0){
      group.insertAdjacentHTML('beforeend','<div class="row"><label for="color">雷电颜色</label><div id="palette"></div><input type="color" id="color" title="自定义颜色"></div>')
      for(const color of ['#307bff','#00d8a5','#a35bff','#ff4324','#ffb124']){
        const b=document.createElement('button')
        b.title=color
        b.setAttribute('aria-label','雷电颜色 '+color)
        b.style.setProperty('--color',color)
        b.onclick=()=>change({color})
        $('#palette').append(b)
      }
      bind($('#color'),'color')
    }
    for(const [key,label,min,max,step] of rows){
      const row=document.createElement('div')
      row.className='row'
      row.innerHTML='<label for="'+key+'">'+label+'</label>'
      for(const type of ['range','number']){
        const input=document.createElement('input')
        Object.assign(input,{type,id:key+(type==='range'?'':'Value'),min,max,step})
        input.setAttribute('aria-label',name+' '+label+(type==='number'?' 数值':''))
        row.append(input)
        bind(input,key,min,max,step)
      }
      group.append(row)
    }
  }
  select.onchange=()=>change(presets[+select.value].values,+select.value)
  $('#reset').onclick=()=>change(presets[selected].values)
  $('#undo').onclick=()=>undo(history,future)
  $('#redo').onclick=()=>undo(future,history)
  $('#toggle').onclick=e=>{
    const hidden=document.body.classList.toggle('compact')
    e.currentTarget.textContent=hidden?'展开参数':'收起参数'
    resize()
  }
  document.addEventListener('keydown',e=>{
    if(!(e.ctrlKey||e.metaKey) || e.target.matches('input[type=number],input[type=text],select') || $('dialog').open) return
    if(e.code==='KeyZ'||e.code==='KeyY'){
      e.preventDefault()
      $(e.shiftKey||e.code==='KeyY'?'#redo':'#undo').click()
    }
  })
  $('#save').onclick=()=>{
    $('#name').value=''
    $('#name').setCustomValidity('')
    $('dialog').showModal()
  }
  $('#cancel').onclick=()=>$('dialog').close()
  $('#name').oninput=e=>e.target.setCustomValidity('')
  $('form').onsubmit=e=>{
    e.preventDefault()
    const name=$('#name').value.trim()
    if(!name || presets.some(p=>p.name===name)){
      $('#name').setCustomValidity('请填写一个未使用的名称')
      $('#name').reportValidity()
      return
    }
    const entry={...current(),name}
    try{
      const local=[...presets.slice(builtins.length),entry]
      localStorage.setItem(storageKey,JSON.stringify(local))
      presets.push(entry)
      updateList()
      change(entry.values,presets.length-1)
      $('dialog').close()
      notify('已保存到当前浏览器 · '+name)
    }catch{
      $('dialog').close()
      notify('保存失败，请使用导出 JSON')
    }
  }
  $('#export').onclick=()=>download(current())
  $('#import').onclick=()=>$('#file').click()
  $('#file').onchange=async e=>{
    const file=e.target.files[0]
    if(!file) return
    e.target.value=''
    try{
      if(file.size>64000) throw Error()
      const data=JSON.parse(await file.text())
      if(data.version!==1 || !valid(data)) throw Error()
      change(clean(data).values)
      notify('已导入 '+data.name+'，可保存为新预设')
    }catch{notify('导入失败，请选择有效的千鸟预设 JSON')}
  }
  updateList()
  refresh()
}
