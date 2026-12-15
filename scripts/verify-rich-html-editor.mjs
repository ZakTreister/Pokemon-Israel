import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let renderer;
try {
  const { default: api } = await vite.ssrLoadModule('/src/services/api.ts');
  assert.equal(api.defaults.baseURL,undefined,'API imports are safe without a browser');
  const { default: Editor } = await vite.ssrLoadModule('/src/components/content/RichHtmlField.tsx');
  const { moveImageStep,moveImageAt,setImageClass,deleteEditorImage } = await vite.ssrLoadModule('/src/components/content/editorImages.ts');
  const { serializeEditor } = await vite.ssrLoadModule('/src/components/content/serializeEditor.ts');
  const text = value => ({nodeType:3,textContent:value});
  const element = (tag, children = [], attributes = {}) => ({
    nodeType:1, tagName:tag.toUpperCase(), childNodes:children,
    children:children.filter(n=>n.nodeType===1),
    getAttribute:name=>attributes[name] ?? null,
    style:{fontWeight:'',fontStyle:'',textDecorationLine:'',textDecoration:'',...attributes.style},
  });
  const root = element('div', [
    element('div',[text('שלום & <עולם>')]),
    element('b',[text('מודגש')]),
    element('span',[text('נטוי')],{style:{fontStyle:'italic'}}),
    element('a',[text('קישור')],{href:'/events/123?x=1&y=2'}),
    element('script',[text('bad')]),
  ]);
  assert.equal(serializeEditor(root), '<p>שלום &amp; &lt;עולם&gt;</p><b>מודגש</b><em>נטוי</em><a href="/events/123?x=1&amp;y=2">קישור</a>');
  assert.throws(()=>serializeEditor(element('div',[element('a',[text('bad')],{href:'javascript:alert(1)'})])));
  assert.equal(serializeEditor(element('div',[element('div',[text('מרכז')],{align:'center'}),element('h2',[text('כותרת')],{style:{textAlign:'center'}})])),'<p style="text-align: center">מרכז</p><h2 style="text-align: center">כותרת</h2>');
  const rich='<div class="mobile-only"><img src="https://example.com/a.jpg" alt="תמונה" class="image-medium align-center"><a href="/events" class="cta-button">אירועים</a></div>';
  assert.equal(serializeEditor(element('div',[element('div',[element('img',[],{src:'https://example.com/a.jpg',alt:'תמונה',class:'image-medium align-center'}),element('a',[text('אירועים')],{href:'/events',class:'cta-button'})],{class:'mobile-only'})])),rich);
  // DOM-shaped fixture: exercise moves on the actual editor helpers, not on HTML strings.
  function dom(tag,attrs={},children=[]){
    const n=element(tag,children,attrs);
    n.attrs={...attrs};
    n.getAttribute=k=>n.attrs[k]??null;
    n.setAttribute=(k,v)=>{n.attrs[k]=v;};
    n.removeAttribute=k=>{delete n.attrs[k];};
    n.classList={remove:(...classes)=>{n.attrs.class=(n.attrs.class||'').split(' ').filter(c=>c&&!classes.includes(c)).join(' ');},add:c=>{n.attrs.class=[...new Set((n.attrs.class||'').split(' ').filter(Boolean).concat(c))].join(' ');}};
    Object.defineProperties(n,{
      textContent:{get:()=>n.childNodes.map(c=>c.textContent??'').join('')},
      children:{get:()=>n.childNodes.filter(c=>c.nodeType===1)},
      nextSibling:{get:()=>{const a=n.parentElement?.childNodes||[];return a[a.indexOf(n)+1]||null;}},
      nextElementSibling:{get:()=>{const a=n.parentElement?.children||[];return a[a.indexOf(n)+1]||null;}},
      previousElementSibling:{get:()=>{const a=n.parentElement?.children||[];return a[a.indexOf(n)-1]||null;}},
      parentNode:{get:()=>n.parentElement||null}
    });
    n.matches=selector=>selector.split(',').some(s=>s.startsWith('.')?(n.attrs.class||'').split(' ').includes(s.slice(1)):n.tagName.toLowerCase()===s);
    n.closest=selector=>n.matches(selector)?n:n.parentElement?.closest(selector)||null;
    n.contains=other=>other===n||n.children.some(c=>c.contains(other));
    n.querySelectorAll=selector=>n.children.flatMap(c=>[...(c.matches(selector)?[c]:[]),...c.querySelectorAll(selector)]);
    n.querySelector=selector=>n.querySelectorAll(selector)[0]||null;
    n.getBoundingClientRect=()=>({top:10,height:40});
    n.remove=()=>{if(n.parentElement){const p=n.parentElement;p.childNodes.splice(p.childNodes.indexOf(n),1);n.parentElement=null;}};
    n.insertBefore=(child,before)=>{child.remove();const at=before===null?n.childNodes.length:n.childNodes.indexOf(before);assert.ok(at>=0);n.childNodes.splice(at,0,child);child.parentElement=n;return child;};
    n.appendChild=child=>n.insertBefore(child,null);
    n.cloneNode=()=>dom(tag,n.attrs);
    for(const child of n.children)child.parentElement=n;
    return n;
  }
  const img=dom('img',{src:'https://example.com/photo.png',alt:'צילום',class:'image-medium align-right'});
  const photo=dom('p',{},[img]);
  const first=dom('p',{},[text('ראשון')]),last=dom('p',{},[text('אחרון')]);
  const imageRoot=dom('div',{},[first,photo,last]);
  assert.equal(moveImageStep(imageRoot,img,'up'),true);
  assert.deepEqual(imageRoot.children,[photo,first,last]);
  assert.equal(moveImageStep(imageRoot,img,'up'),false);
  assert.equal(moveImageAt(imageRoot,img,last,49),true);
  assert.deepEqual(imageRoot.children,[first,last,photo]);
  assert.equal(moveImageAt(imageRoot,img,img,20),false);
  assert.equal(moveImageAt(imageRoot,img,dom('p'),20),false);
  setImageClass(img,'image-full');setImageClass(img,'align-center');
  img.setAttribute('data-editor-selected','true');
  assert.match(serializeEditor(imageRoot),/class="image-full align-center"/);
  assert.doesNotMatch(serializeEditor(imageRoot),/data-editor-selected/);
  assert.equal(deleteEditorImage(imageRoot,img),true);
  assert.deepEqual(imageRoot.children,[first,last]);
  const inline=dom('img',{src:'https://example.com/inline.webp',alt:'תמונה'});
  const anchor=dom('a',{href:'/events'},[text('פרטים'),inline]);
  const mixed=dom('p',{},[anchor]),target=dom('p',{},[text('יעד')]);
  const inlineRoot=dom('div',{},[mixed,target]);
  assert.equal(moveImageAt(inlineRoot,inline,target,11),true);
  assert.equal(serializeEditor(inlineRoot),'<p><a href="/events">פרטים</a></p><a href="/events"><img src="https://example.com/inline.webp" alt="תמונה"></a><p>יעד</p>');
  const gridImage=dom('img',{src:'https://example.com/grid.png',alt:''});
  const col=dom('div',{},[dom('p',{},[text('עמודה')])]);
  const grid=dom('div',{class:'layout-2-col'},[col,gridImage]);
  const gridRoot=dom('div',{},[grid]);
  assert.equal(moveImageStep(gridRoot,gridImage,'up'),true);
  assert.deepEqual(grid.children,[gridImage,col]);
  assert.equal(moveImageAt(gridRoot,gridImage,col,80),true);
  assert.deepEqual(col.children.map(x=>x.tagName),['P','IMG']);
  const el = React.createElement;
  const Harness = () => {
    const [value,setValue] = React.useState('<p>תוכן קיים</p>');
    return el(Editor,{value,onChange:setValue});
  };
  const fake = {innerHTML:'', ownerDocument:{getSelection:()=>null}, focus(){}, contains(){return true;}};
  await act(async()=>{renderer=TestRenderer.create(el(Harness),{createNodeMock:node=>node.props.contentEditable?fake:null});});
  const button = label => renderer.root.findAllByType('button').find(b=>b.props['aria-label']===label || b.children.join('')===label);
  assert.equal(renderer.root.findAllByType('input').filter(i=>i.props.type!=='file').length,0,'no permanent link fields');
  assert.equal(renderer.root.findAllByType('textarea').length,0);
  assert.equal(fake.innerHTML,'<p>תוכן קיים</p>');
  for(const label of ['הדגשה','כתב נטוי','קו תחתון','מרכז טקסט','יישור לימין','הוסף או ערוך קישור','הסר קישור','בטל פעולה','שחזר פעולה']) assert.ok(button(label),label);
  act(()=>button('הוסף או ערוך קישור').props.onClick());
  assert.equal(renderer.root.findAllByType('input').filter(i=>i.props.type!=='file').length,0,'link requires selected text');
  assert.ok(renderer.root.findByProps({role:'alert'}));
  act(()=>button('HTML').props.onClick());
  assert.equal(renderer.root.findByType('textarea').props.value,'<p>תוכן קיים</p>');
  act(()=>renderer.root.findByType('textarea').props.onChange({target:{value:'<script>bad</script>'}}));
  act(()=>button('עריכה ויזואלית').props.onClick());
  assert.equal(renderer.root.findByType('textarea').props.value,'<script>bad</script>');
  assert.ok(renderer.root.findAllByProps({role:'alert'}).length);
  act(()=>renderer.root.findByType('textarea').props.onChange({target:{value:'<h2>כותרת</h2><a href="/events/123">אירוע</a>'}}));
  act(()=>button('עריכה ויזואלית').props.onClick());
  assert.equal(renderer.root.findAllByType('textarea').length,0);
  assert.equal(fake.innerHTML,'<h2>כותרת</h2><a href="/events/123">אירוע</a>');
  assert.equal(renderer.root.findAllByType('input').filter(i=>i.props.type!=='file').length,0);
  assert.ok(button('העתק פרומפט כללי עריכה'));
  act(()=>button('HTML').props.onClick());
  act(()=>renderer.root.findByType('textarea').props.onChange({target:{value:rich}}));
  act(()=>button('עריכה ויזואלית').props.onClick());
  assert.equal(fake.innerHTML,rich);
  assert.ok(button('העלה תמונה'));
  act(()=>renderer.root.findByProps({role:'textbox'}).props.onClick({target:img,preventDefault(){}}));
  for(const label of ['הזז תמונה למעלה','הזז תמונה למטה','יישר תמונה לימין','מרכז תמונה','יישר תמונה לשמאל','גודל תמונה: קטנה','גודל תמונה: בינונית','גודל תמונה: רוחב מלא','מחק תמונה'])assert.ok(button(label),label);
  act(()=>button('סגור עריכת תמונה').props.onClick());
  assert.equal(button('מחק תמונה'),undefined);
  act(()=>renderer.unmount());
  const MobileHarness=()=>{
    const [value,setValue]=React.useState('<p>ראשי</p>');
    const [mobile,setMobile]=React.useState({html:'',enabled:false});
    return el(Editor,{value,onChange:setValue,mobileHtml:mobile.html,mobileEnabled:mobile.enabled,onMobileChange:(html,enabled)=>setMobile({html,enabled})});
  };
  await act(async()=>{renderer=TestRenderer.create(el(MobileHarness),{createNodeMock:node=>node.props.contentEditable?fake:null});});
  act(()=>button('הוסף תוכן מובייל').props.onClick());
  act(()=>button('HTML').props.onClick());
  act(()=>renderer.root.findByType('textarea').props.onChange({target:{value:'<p>מובייל</p>'}}));
  act(()=>button('סגור וחזור לתוכן ראשי').props.onClick());
  assert.equal(fake.innerHTML,'<p>ראשי</p>');
  assert.match(button('הוסף תוכן מובייל').props.className,/bg-blue-500/);
  act(()=>button('הוסף תוכן מובייל').props.onClick());
  assert.equal(fake.innerHTML,'<p>מובייל</p>');
  const toggle=renderer.root.findAllByType('input').find(i=>i.props.type==='checkbox');
  assert.equal(toggle.props.checked,true);
  act(()=>toggle.props.onChange({target:{checked:false}}));
  assert.equal(fake.innerHTML,'<p>מובייל</p>');
  console.log('Rich HTML editor checks passed: safe serialization, visual/source roundtrip, invalid source rejection and no permanent link fields.');
} finally {
  if(renderer) act(()=>renderer.unmount());
  await vite.close();
}
