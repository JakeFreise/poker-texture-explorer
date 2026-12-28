// Match within each parent. A new warning or an extra marker must not
// displace the scrolling track, another player's row or the time input.
function key(node){
 if(node.nodeType!==1)return node.nodeName;
 for(const attr of ['id','data-lane','data-act','data-field','data-combat']){
  const value=node.getAttribute(attr);
  if(value!==null)return node.nodeName+' '+attr+'='+value;
 }
 return node.nodeName+' '+(node.classList[0]??'');
}

function patchChildren(parent,source,editing){
 const groups=new Map();
 for(const node of parent.childNodes){
  const k=key(node);
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push(node);
 }
 const pairs=Array.from(source.childNodes,node=>[groups.get(key(node))?.shift(),node]);
 // Remove stale siblings first so the retained controls don't have to move.
 for(const remaining of groups.values())for(const node of remaining)node.remove();
 let before=parent.firstChild;
 for(const [live,next] of pairs){
  if(!live){parent.insertBefore(next,before);continue}
  if(live!==before){
   if(parent.moveBefore)parent.moveBefore(live,before);
   else parent.insertBefore(live,before);
  }
  patch(live,next,editing);
  before=live.nextSibling;
 }
}

function patch(live,next,editing){
 if(live.nodeType!==1){
  if(live.nodeValue!==next.nodeValue)live.nodeValue=next.nodeValue;
  return;
 }
 const tag=live.localName;
 // Equal markup can still hide a rejected edit in a control's live value.
 if(live.isEqualNode(next)&&tag!=='input'&&tag!=='select'&&!live.querySelector('input,select'))return;
 const keep=name=>tag==='details'&&name==='open';
 for(const name of live.getAttributeNames()){
  if(!keep(name)&&!next.hasAttribute(name))live.removeAttribute(name);
 }
 for(const name of next.getAttributeNames()){
  const value=next.getAttribute(name);
  if(!keep(name)&&live.getAttribute(name)!==value)live.setAttribute(name,value);
 }
 // During a worker refresh keep the user's unfinished text or native picker.
 if(live===editing&&(tag==='input'||tag==='select'))return;
 if(tag==='input'){
  if(live.value!==next.value)live.value=next.value;
  if(live.checked!==next.checked)live.checked=next.checked;
  return;
 }
 const selected=tag==='select'?next.selectedIndex:null;
 patchChildren(live,next,editing);
 if(tag==='select'&&live.selectedIndex!==selected)live.selectedIndex=selected;
}

export function updateTimeline(main,html,editing=null){
 const template=main.ownerDocument?.createElement?.('template');
 if(!template?.content){main.innerHTML=html;return}
 template.innerHTML=html;
 patchChildren(main,template.content,editing);
}
