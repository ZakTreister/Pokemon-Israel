import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode,DragEvent,ClipboardEvent,MouseEvent } from 'react';
import { Bold, Italic, Underline, List, ListOrdered, Link2, Unlink, Quote, Undo2, Redo2, AlignCenter, AlignRight, Copy, Smartphone, X, ImagePlus, ArrowUp, ArrowDown, AlignLeft, Trash2 } from 'lucide-react';
import { escapeRichText, sanitizeRichHtml } from '../../../shared/richHtml.js';
import Button from '../ui/Button';
import SafeHtml from './SafeHtml';
import { richHtmlClassName } from './richHtmlStyles';
import { serializeEditor } from './serializeEditor';
import { imageAlignments,imageSizes,setImageClass,moveImageAt,moveImageStep,deleteEditorImage } from './editorImages';
import { richHtmlPrompt } from './richHtmlPrompt';
import { optimizeInlineImage } from './optimizeInlineImage';
import { uploadImage } from '../../services/media';
import { hasRichContent } from '../../../shared/richHtml.js';

type Props = { value: string; onChange: (value: string) => void; label?: string; mobileHtml?:string; mobileEnabled?:boolean; onMobileChange?:(html:string,enabled:boolean)=>void; onBusyChange?:(busy:boolean)=>void };
type EditorProps = Pick<Props,'value'|'onChange'|'label'|'onBusyChange'> & { deviceControls?:ReactNode };
const actions = [
  { command: 'undo', label: 'בטל פעולה', Icon: Undo2 },
  { command: 'redo', label: 'שחזר פעולה', Icon: Redo2 },
  { command: 'bold', label: 'הדגשה', Icon: Bold },
  { command: 'italic', label: 'כתב נטוי', Icon: Italic },
  { command: 'underline', label: 'קו תחתון', Icon: Underline },
  { command: 'justifyCenter', label: 'מרכז טקסט', Icon: AlignCenter },
  { command: 'justifyRight', label: 'יישור לימין', Icon: AlignRight },
  { command: 'insertUnorderedList', label: 'רשימת תבליטים', Icon: List },
  { command: 'insertOrderedList', label: 'רשימה ממוספרת', Icon: ListOrdered },
  { command: 'unlink', label: 'הסר קישור', Icon: Unlink },
] as const;

export default function RichHtmlField({value,onChange,label='תוכן',mobileHtml='',mobileEnabled=false,onMobileChange,onBusyChange}:Props){
 const [mobile,setMobile]=useState(false);
 const [uploading,setUploading]=useState(false);
 const busyChange=(busy:boolean)=>{setUploading(busy);onBusyChange?.(busy);};
 const hasMobile=hasRichContent(mobileHtml);
 const controls=onMobileChange?(mobile?<>
   <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={mobileEnabled} disabled={uploading} onChange={e=>onMobileChange(mobileHtml,e.target.checked)}/> הצג במובייל</label>
   <Button type="button" size="icon" variant="ghost" disabled={uploading} title="סגור וחזור לתוכן ראשי" aria-label="סגור וחזור לתוכן ראשי" onClick={()=>setMobile(false)}><X size={18}/></Button>
 </>:<Button type="button" size="icon" variant={hasMobile?'secondary':'ghost'} disabled={uploading} title="הוסף תוכן מובייל" aria-label="הוסף תוכן מובייל" onClick={()=>setMobile(true)}><Smartphone size={18}/></Button>):undefined;
 return <RichHtmlEditor key={mobile?'mobile':'main'} label={mobile?label+' — מובייל':label} value={mobile?mobileHtml:value} onChange={mobile?(html=>onMobileChange?.(html,mobileEnabled||!hasMobile&&hasRichContent(html))):onChange} onBusyChange={busyChange} deviceControls={controls}/>;
}
function RichHtmlEditor({ value, onChange, label = 'תוכן', onBusyChange, deviceControls }: EditorProps) {
  const id = useId();
  const editor = useRef<HTMLDivElement>(null);
  const savedRange = useRef<Range | null>(null);
  const source=useRef<HTMLTextAreaElement>(null);
  const filePicker=useRef<HTMLInputElement>(null);
  const [uploading,setUploading]=useState(false);
  const [progress,setProgress]=useState(0);
  const inFlight=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const lastValue = useRef<string | null>(null);
  const [mode, setMode] = useState<'visual' | 'source'>(() => {
    try { sanitizeRichHtml(value); return 'visual'; } catch { return 'source'; }
  });
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [copied,setCopied]=useState(false);
  const [error, setError] = useState('');
  const [selectedImage,setSelectedImage]=useState<HTMLImageElement|null>(null);
  const draggedImage=useRef<HTMLImageElement|null>(null);
  const imageHistory=useRef<{undo:string[];redo:string[]}>({undo:[],redo:[]});
  const selectionImageRef=useRef<HTMLImageElement|null>(null);
  const selectImage=useCallback((image:HTMLImageElement|null)=>{
    selectionImageRef.current?.removeAttribute('data-editor-selected');
    selectionImageRef.current=image;image?.setAttribute('data-editor-selected','true');setSelectedImage(image);
  },[]);
  const clearImageSelection=useCallback(()=>selectImage(null),[selectImage]);

  // Do not overwrite the live DOM on every keystroke: that loses selection and undo history.
  useEffect(() => {
    if (mode !== 'visual' || !editor.current || lastValue.current === value) return;
    try {
      editor.current.innerHTML = sanitizeRichHtml(value);
      clearImageSelection();
      draggedImage.current=null;
      imageHistory.current={undo:[],redo:[]};
      lastValue.current = value;
      savedRange.current = null;
    } catch {
      setMode('source');
      setError('יש לתקן את קוד ה-HTML לפני מעבר לעריכה ויזואלית.');
    }
  }, [value, mode, clearImageSelection]);

  const rememberSelection = () => {
    const selection = editor.current?.ownerDocument.getSelection();
    if (selection?.rangeCount && editor.current?.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      savedRange.current = selection.getRangeAt(0).cloneRange();
    }
  };
  const restoreSelection = () => {
    const node = editor.current;
    if (!node) return false;
    node.focus();
    const selection = node.ownerDocument.getSelection();
    if (selection && savedRange.current && node.contains(savedRange.current.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(savedRange.current);
    }
    return true;
  };
  const publish = ():boolean => {
    const node = editor.current;
    if (!node) return false;
    try {
      const html = serializeEditor(node);
      lastValue.current = html;
      onChange(html);
      setError('');
      rememberSelection();
      return true;
    } catch (e) {
      // Keep the parent value and visible editor consistent if a browser operation exceeds the limit.
      node.innerHTML = sanitizeRichHtml(lastValue.current ?? '');
      savedRange.current = null;
      setSelectedImage(null);
      imageHistory.current={undo:[],redo:[]};
      setError(e instanceof Error ? e.message : 'לא ניתן לעדכן את התוכן');
      return false;
    }
  };
  const editImage=(image:HTMLImageElement,change:()=>boolean,keepSelected=true)=>{
    const node=editor.current;
    if(!node||inFlight.current||!node.contains(image))return;
    let before:string;
    try{before=serializeEditor(node);if(!change())return;}
    catch(e){node.innerHTML=sanitizeRichHtml(lastValue.current??'');clearImageSelection();savedRange.current=null;imageHistory.current={undo:[],redo:[]};setError(e instanceof Error?e.message:'לא ניתן לערוך את התמונה');return;}
    if(!publish())return;
    const after=lastValue.current;
    if(after===before)return;
    imageHistory.current.undo.push(before);
    if(imageHistory.current.undo.length>30)imageHistory.current.undo.shift();
    imageHistory.current.redo=[];
    savedRange.current=null;
    selectImage(keepSelected?image:null);
    // Move/format actions mutate the actual DOM. Focus the editor without
    // scrolling so the selected image remains editable after a move.
    node.focus({preventScroll:true});
    image.scrollIntoView?.({block:'nearest',inline:'nearest'});
  };
  const imageUndoRedo=(direction:'undo'|'redo')=>{
    const node=editor.current,history=imageHistory.current;
    const snapshot=history[direction].pop();
    if(!node||snapshot===undefined)return false;
    const opposite=direction==='undo'?'redo':'undo';
    history[opposite].push(serializeEditor(node));
    node.innerHTML=sanitizeRichHtml(snapshot);
    clearImageSelection();savedRange.current=null;
    publish();
    return true;
  };
  const onEditorInput=()=>{
    imageHistory.current={undo:[],redo:[]};
    if(selectedImage&&!editor.current?.contains(selectedImage))clearImageSelection();
    publish();
  };
  const editSelected=(action:'up'|'down'|'delete'|typeof imageAlignments[number]|typeof imageSizes[number])=>{
    const node=editor.current,image=selectedImage;
    if(!node||!image||!node.contains(image))return;
    editImage(image,()=>{
      if(action==='delete')return deleteEditorImage(node,image);
      if(action==='up'||action==='down')return moveImageStep(node,image,action);
      setImageClass(image,action);return true;
    },action!=='delete');
  };
  const editorClick=(e:MouseEvent<HTMLDivElement>)=>{
    const target=e.target as Element;
    const image=target.closest('img');
    if(image&&editor.current?.contains(image)){e.preventDefault();selectImage(image as HTMLImageElement);return;}
    clearImageSelection();
    if(target.closest('a'))e.preventDefault();
  };
  const dragStart=(e:DragEvent<HTMLDivElement>)=>{
    const image=(e.target as Element).closest('img') as HTMLImageElement|null;
    if(!image||!editor.current?.contains(image)||inFlight.current)return;
    draggedImage.current=image;selectImage(image);
    e.dataTransfer.clearData();e.dataTransfer.setData('application/x-cardschool-editor-image','move');
    e.dataTransfer.effectAllowed='move';
  };
  const dragOver=(e:DragEvent<HTMLElement>)=>{
    if(draggedImage.current){e.preventDefault();e.dataTransfer.dropEffect='move';}
    else if(Array.from(e.dataTransfer.types).includes('Files'))e.preventDefault();
  };
  const command = (name: string, argument?: string) => {
    if ((name==='undo'||name==='redo')&&imageUndoRedo(name))return;
    imageHistory.current={undo:[],redo:[]};clearImageSelection();
    if (!restoreSelection()) return;
    const doc = editor.current!.ownerDocument;
    try {
      doc.execCommand('styleWithCSS', false, 'false');
      doc.execCommand('defaultParagraphSeparator', false, 'p');
      if (!doc.execCommand(name, false, argument)) {
        setError('הפעולה אינה זמינה במיקום זה או בדפדפן הנוכחי.');
        return;
      }
      publish();
    } catch {
      setError('הפעולה אינה נתמכת בדפדפן הנוכחי.');
    }
  };
  const switchMode = (next: 'visual' | 'source') => {
    if (next === mode || inFlight.current) return;
    if (next === 'visual') {
      try {
        const html = sanitizeRichHtml(value);
        onChange(html);
        lastValue.current = null;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'HTML לא תקין');
        return;
      }
    }
    setLinkUrl(null);
    clearImageSelection();draggedImage.current=null;
    savedRange.current = null;
    setError('');
    setMode(next);
  };
  const openLink = () => {
    rememberSelection();
    const range = savedRange.current;
    if (!range || range.collapsed || !editor.current?.contains(range.commonAncestorContainer)) {
      setError('יש לסמן את הטקסט שברצונך להפוך לקישור.');
      return;
    }
    const element = range.startContainer.nodeType === 1 ? range.startContainer as Element : range.startContainer.parentElement;
    const anchor = element?.closest('a');
    setLinkUrl(anchor?.getAttribute('href') ?? '');
    setError('');
  };
  const applyLink = () => {
    if (linkUrl === null) return;
    try {
      const url = linkUrl.trim();
      sanitizeRichHtml('<a href="' + escapeRichText(url) + '">קישור</a>');
      if (!savedRange.current || savedRange.current.collapsed) throw new Error('יש לסמן טקסט לקישור.');
      command('createLink', url);
      setLinkUrl(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'קישור לא תקין');
    }
  };

  const addImage=async(file:File)=>{
    if(inFlight.current)return;
    const range=savedRange.current?.cloneRange();
    const index=source.current?.selectionEnd??value.length;
    inFlight.current=true;setUploading(true);setProgress(0);onBusyChange?.(true);setError('');
    try{
      const optimized=await optimizeInlineImage(file);
      const uploaded=await uploadImage(optimized,{purpose:'rich-content-image'},p=>{if(mounted.current)setProgress(p);});
      if(!mounted.current)return;
      const attr=(v:string)=>escapeRichText(v.replace(/&/g,'&amp;'));
      const imageHtml=sanitizeRichHtml('<img src="'+attr(uploaded.url)+'" alt="">');
      if(mode==='source'){
        const next=value.slice(0,index)+imageHtml+value.slice(index);
        sanitizeRichHtml(next);
        onChange(next);
      }else{
        const node=editor.current;
        if(!node)return;
        const doc=node.ownerDocument;
        const target=range&&node.contains(range.commonAncestorContainer)?range:doc.createRange();
        if(target!==range)target.selectNodeContents(node);
        target.collapse(false);
        const template=doc.createElement('template');template.innerHTML=imageHtml;
        const image=template.content.firstChild!;
        target.insertNode(image);target.setStartAfter(image);target.collapse(true);
        const selection=doc.getSelection();selection?.removeAllRanges();selection?.addRange(target);
        imageHistory.current={undo:[],redo:[]};
        publish();
        if(image.nodeType===1&&(image as Element).tagName==='IMG')selectImage(image as HTMLImageElement);
      }
    }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'העלאת התמונה נכשלה');}
    finally{inFlight.current=false;if(mounted.current){setUploading(false);onBusyChange?.(false);}}
  };
  const openImage=()=>{rememberSelection();filePicker.current?.click();};
  const dropImage=(e:DragEvent<HTMLElement>)=>{
    e.preventDefault();
    if(inFlight.current)return;
    const existing=draggedImage.current;draggedImage.current=null;
    if(existing&&mode==='visual'&&editor.current){
      const node=editor.current,target=e.target as Element;
      editImage(existing,()=>moveImageAt(node,existing,target,e.clientY));
      return;
    }
    if(e.dataTransfer.files.length!==1){if(e.dataTransfer.files.length>1)setError('יש לגרור תמונה אחת בכל פעם');return;}
    if(mode==='visual'&&editor.current){
      const doc=editor.current.ownerDocument;
      const range=doc.caretRangeFromPoint?.(e.clientX,e.clientY);
      if(range&&editor.current.contains(range.commonAncestorContainer))savedRange.current=range;
      else rememberSelection();
    }
    void addImage(e.dataTransfer.files[0]);
  };
  const pasteImage=(e:ClipboardEvent<HTMLElement>)=>{
    const file=Array.from(e.clipboardData.files).find(f=>f.type.startsWith('image/'));
    if(file){e.preventDefault();rememberSelection();void addImage(file);return true;}
    return false;
  };
  const copyRules=async()=>{
    try{await navigator.clipboard.writeText(richHtmlPrompt);setCopied(true);setError('');}
    catch{setError('לא ניתן להעתיק. אפשר לסמן את הכללים ולהעתיק ידנית.');}
  };
  return (
    <fieldset disabled={uploading} className="space-y-2 min-w-0" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={id} className="font-bold">{label}</span>
        <div className="flex flex-wrap gap-1" aria-label="מצב עריכת תוכן">
          {deviceControls}
          <Button type="button" size="icon" variant="ghost" title="העלה תמונה" aria-label="העלה תמונה" onMouseDown={e=>{rememberSelection();e.preventDefault();}} onClick={openImage}><ImagePlus size={18}/></Button>
          <input ref={filePicker} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void addImage(file);}}/>
          <Button type="button" size="sm" variant="outline" aria-label="העתק פרומפט כללי עריכה" onClick={()=>void copyRules()}><Copy size={16}/> {copied?'הפרומפט הועתק':'העתק פרומפט כללי עריכה'}</Button>
          <Button type="button" size="sm" contextual variant={mode === 'visual' ? 'secondary' : 'outline'} aria-pressed={mode === 'visual'} onClick={() => switchMode('visual')}>עריכה ויזואלית</Button>
          <Button type="button" size="sm" contextual variant={mode === 'source' ? 'secondary' : 'outline'} aria-pressed={mode === 'source'} onClick={() => switchMode('source')}>HTML</Button>
        </div>
      </div>
      {mode === 'visual' ? (
        <div className="border rounded-md bg-card">
          <div role="group" aria-label="עיצוב תוכן" className="flex flex-wrap items-center gap-1 p-2 border-b bg-muted/30">
            <select aria-label="סוג פסקה" value="" className="border rounded p-2 bg-card" onChange={e => command('formatBlock', e.target.value)} onMouseDown={rememberSelection}>
              <option value="" disabled>סוג פסקה</option>
              <option value="p">פסקה</option>
              <option value="h2">כותרת 2</option>
              <option value="h3">כותרת 3</option>
              <option value="h4">כותרת 4</option>
            </select>
            {actions.map(({ command: name, label, Icon }) => (
              <Button key={name} type="button" variant="ghost" size="icon" aria-label={label} title={label} onMouseDown={e => e.preventDefault()} onClick={() => command(name)}><Icon size={18}/></Button>
            ))}
            <Button type="button" variant="ghost" size="icon" aria-label="הוסף או ערוך קישור" title="הוסף או ערוך קישור" onMouseDown={e => e.preventDefault()} onClick={openLink}><Link2 size={18}/></Button>
            <Button type="button" variant="ghost" size="icon" aria-label="ציטוט" title="ציטוט" onMouseDown={e => e.preventDefault()} onClick={() => command('formatBlock', 'blockquote')}><Quote size={18}/></Button>
          </div>
          {selectedImage&&<div role="group" aria-label="עריכת תמונה" className="flex flex-wrap items-center gap-1 p-2 border-b bg-muted/30">
            <span className="text-xs font-medium me-1">תמונה</span>
            {([{action:'up',label:'הזז תמונה למעלה',Icon:ArrowUp},{action:'down',label:'הזז תמונה למטה',Icon:ArrowDown},{action:'align-right',label:'יישר תמונה לימין',Icon:AlignRight},{action:'align-center',label:'מרכז תמונה',Icon:AlignCenter},{action:'align-left',label:'יישר תמונה לשמאל',Icon:AlignLeft}] as const).map(({action,label,Icon})=><Button key={action} type="button" variant="ghost" size="icon" aria-label={label} title={label} onMouseDown={e=>e.preventDefault()} onClick={()=>editSelected(action)}><Icon size={18}/></Button>)}
            <span className="text-xs font-medium ms-1">גודל:</span>
            {([{action:'image-small',label:'קטנה'},{action:'image-medium',label:'בינונית'},{action:'image-full',label:'רוחב מלא'}] as const).map(({action,label})=><Button key={action} type="button" size="sm" variant="outline" aria-label={'גודל תמונה: '+label} onMouseDown={e=>e.preventDefault()} onClick={()=>editSelected(action)}>{label}</Button>)}
            <Button type="button" variant="ghost" size="icon" title="מחק תמונה" aria-label="מחק תמונה" onMouseDown={e=>e.preventDefault()} onClick={()=>editSelected('delete')}><Trash2 size={18} className="text-destructive"/></Button>
            <Button type="button" variant="ghost" size="icon" aria-label="סגור עריכת תמונה" title="סגור עריכת תמונה" onClick={clearImageSelection}><X size={18}/></Button>
          </div>}
          {linkUrl !== null && <div className="flex flex-wrap items-end gap-2 p-2 border-b">
            <label className="flex-1 min-w-40">כתובת הקישור<input autoFocus type="text" maxLength={2000} dir="ltr" className="block w-full border rounded p-2 bg-card" value={linkUrl} onChange={e => setLinkUrl(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyLink(); } if (e.key === 'Escape') { e.preventDefault(); setLinkUrl(null); restoreSelection(); } }}/></label>
            <Button type="button" size="sm" onClick={applyLink}>החל</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => { setLinkUrl(null); restoreSelection(); }}>ביטול</Button>
          </div>}
          <div ref={editor} role="textbox" aria-labelledby={id} aria-multiline="true" contentEditable={!uploading} suppressContentEditableWarning dir="rtl" className={richHtmlClassName + ' min-h-48 p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_img]:cursor-grab [&_img[data-editor-selected=true]]:outline [&_img[data-editor-selected=true]]:outline-2 [&_img[data-editor-selected=true]]:outline-blue-500'} onInput={onEditorInput} onKeyUp={rememberSelection} onMouseUp={rememberSelection} onBlur={rememberSelection} onPaste={e => { if(pasteImage(e))return; e.preventDefault(); if(inFlight.current)return; rememberSelection(); command('insertText', e.clipboardData.getData('text/plain')); }} onDragStart={dragStart} onDragEnd={()=>{draggedImage.current=null;}} onDragOver={dragOver} onDrop={dropImage} onClick={editorClick} onKeyDown={e=>{if(e.key==='Escape'){clearImageSelection();return;}if((e.ctrlKey||e.metaKey)&&!e.altKey){const key=e.key.toLowerCase();const direction=key==='z'?(e.shiftKey?'redo':'undo'):key==='y'?'redo':null;if(direction&&imageHistory.current[direction].length){e.preventDefault();imageUndoRedo(direction);}}}}/>
        </div>
      ) : (
        <textarea ref={source} onDragOver={e=>{if(Array.from(e.dataTransfer.types).includes('Files'))e.preventDefault();}} onDrop={dropImage} onPaste={e=>{pasteImage(e);}} aria-labelledby={id} maxLength={50000} rows={10} className="block w-full border rounded-md p-3 bg-card font-mono text-sm" dir="ltr" value={value} onChange={e => { onChange(e.target.value); setError(''); }}/>
      )}
      {uploading&&<p role="status" className="text-sm">מעבד ומעלה תמונה… {progress}%</p>}
      <p className="text-xs text-muted-foreground">אפשר לגרור או להדביק תמונה ישירות בשדה. לחיצה על תמונה קיימת מציגה פעולות הזזה, יישור וגודל; במחשב אפשר גם לגרור אותה בין הפסקאות. ניתן להדביק HTML שנוצר בכלי AI במצב HTML. תמונות מותרות באמצעות HTTPS בפורמט JPEG, PNG או WebP.</p>
      <details className="text-xs"><summary className="cursor-pointer">כללי עריכה</summary><pre dir="rtl" className="whitespace-pre-wrap break-words">{richHtmlPrompt}</pre></details>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {mode === 'source' && value && <details className="border rounded p-3"><summary className="cursor-pointer">תצוגה מקדימה</summary><SafeHtml html={value}/></details>}
    </fieldset>
  );
}
