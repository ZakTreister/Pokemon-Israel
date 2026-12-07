// Image editing operates only on DOM nodes owned by this editor. The existing
// serializer/sanitizer remains the authority for all persisted HTML.
export const imageAlignments=['align-right','align-center','align-left'] as const;
export const imageSizes=['image-small','image-medium','image-full'] as const;
type ImageClass=typeof imageAlignments[number]|typeof imageSizes[number];
export function setImageClass(image:HTMLImageElement,value:ImageClass){
 const group:readonly string[]=(imageAlignments as readonly string[]).includes(value)?imageAlignments:imageSizes;
 image.classList.remove(...group);
 image.classList.add(value);
}
const isLayout=(element:Element)=>element.matches('.layout-2-col,.layout-3-col');
const isContainer=(root:HTMLElement,element:Element)=>element===root||['DIV','BLOCKQUOTE','LI'].includes(element.tagName);
export function imageBlock(root:HTMLElement,element:Element):Element|null{
 if(element===root||!root.contains(element))return null;
 let block=element;
 while(block.parentElement&&!isContainer(root,block.parentElement))block=block.parentElement;
 return block.parentElement&&root.contains(block.parentElement)?block:null;
}
function standalone(block:Element,image:HTMLImageElement){
 return block===image||(!block.textContent?.trim()&&block.querySelectorAll('img').length===1&&!block.querySelector('hr'));
}
function imageUnit(block:Element,image:HTMLImageElement):Element{
 if(standalone(block,image))return block;
 // If the image is part of a link with text, move only the image and preserve
 // its link without moving or duplicating the surrounding text.
 const anchor=image.closest('a');
 if(anchor&&block.contains(anchor)){
  const linked=anchor.cloneNode(false) as HTMLAnchorElement;
  linked.appendChild(image);return linked;
 }
 return image;
}
export function moveImageTo(root:HTMLElement,image:HTMLImageElement,parent:Element,before:Node|null):boolean{
 const block=imageBlock(root,image);
 if(!block||!isContainer(root,parent)||!root.contains(parent)||before&&before.parentNode!==parent)return false;
 if(block.contains(parent))return false;
 // A grid's direct children are columns. Reorder a direct image column only;
 // otherwise drop inside one of its existing columns rather than adding one.
 if(isLayout(parent)&&!(block.parentElement===parent&&standalone(block,image)))return false;
 if(standalone(block,image)&&block.parentElement===parent&&(before===block||before===block.nextSibling))return false;
 if(before===image&&image.parentNode===parent)return false;
 const unit=imageUnit(block,image);
 parent.insertBefore(unit,before);
 return true;
}
export function moveImageStep(root:HTMLElement,image:HTMLImageElement,direction:'up'|'down'):boolean{
 const block=imageBlock(root,image),parent=block?.parentElement;
 if(!block||!parent)return false;
 const sibling=direction==='up'?block.previousElementSibling:block.nextElementSibling;
 if(sibling)return moveImageTo(root,image,parent,direction==='up'?sibling:sibling.nextSibling);
 if(!standalone(block,image))return moveImageTo(root,image,parent,direction==='up'?block:block.nextSibling);
 return false;
}
export function moveImageAt(root:HTMLElement,image:HTMLImageElement,target:Element,clientY:number):boolean{
 if(!root.contains(target)||target===image)return false;
 // Use the drop target's block, and its vertical midpoint. This avoids
 // corrupting text/links or nesting paragraphs through browser drag HTML.
 if(isContainer(root,target)&&!isLayout(target)){
  const children=Array.from(target.children);
  const before=children.find(child=>clientY<child.getBoundingClientRect().top+child.getBoundingClientRect().height/2)||null;
  return moveImageTo(root,image,target,before);
 }
 const block=imageBlock(root,target),parent=block?.parentElement;
 if(!block||!parent)return false;
 // Dropping over a grid itself is ambiguous; choose an actual column.
 if(isLayout(block))return false;
 const rect=block.getBoundingClientRect();
 return moveImageTo(root,image,parent,clientY<rect.top+rect.height/2?block:block.nextSibling);
}

export function deleteEditorImage(root:HTMLElement,image:HTMLImageElement):boolean{
 const block=imageBlock(root,image);
 if(!block)return false;
 // Remove an image-only paragraph or link rather than leave an empty CTA.
 if(standalone(block,image)&&['P','A','IMG'].includes(block.tagName))block.remove();
 else{
  const anchor=image.closest('a');
  if(anchor&&standalone(anchor,image))anchor.remove();
  else image.remove();
 }
 return true;
}
