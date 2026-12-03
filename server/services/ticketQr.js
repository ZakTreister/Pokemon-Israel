import {deflateSync} from 'node:zlib';

// Narrow QR encoder for opaque tickets only: version 2-L, alphanumeric, mask 0.
const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const size=25;
function multiply(a,b){
 let out=0;
 while(b){if(b&1)out^=a;b>>=1;a<<=1;if(a&256)a^=285;}
 return out;
}
function parity(data){
 let generator=[1],root=1;
 for(let i=0;i<10;i++){
   const next=Array(generator.length+1).fill(0);
   generator.forEach((v,j)=>{next[j]^=v;next[j+1]^=multiply(v,root);});
   generator=next;root=multiply(root,2);
 }
 const work=[...data,...Array(10).fill(0)];
 for(let i=0;i<data.length;i++){const f=work[i];for(let j=0;j<generator.length;j++)work[i+j]^=multiply(generator[j],f);}
 return work.slice(data.length);
}
export function ticketMatrix(text){
 if(!/^CS:[A-F0-9]{32}$/.test(text))throw new Error('invalid ticket format');
 const bits=[];
 const append=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push((v>>i)&1);};
 append(2,4);append(text.length,9);
 for(let i=0;i<text.length;i+=2){
   const a=alphabet.indexOf(text[i]);
   if(i+1<text.length)append(a*45+alphabet.indexOf(text[i+1]),11);else append(a,6);
 }
 append(0,Math.min(4,272-bits.length));
 while(bits.length%8)bits.push(0);
 const data=[];
 for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));
 for(let i=0;data.length<34;i++)data.push(i%2?0x11:0xec);
 const words=[...data,...parity(data)];
 const modules=Array.from({length:size},()=>Array(size).fill(null));
 const set=(x,y,v)=>{if(x>=0&&x<size&&y>=0&&y<size)modules[y][x]=Number(v);};
 for(const [cx,cy] of [[3,3],[size-4,3],[3,size-4]]){
   for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
     const d=Math.max(Math.abs(dx),Math.abs(dy));set(cx+dx,cy+dy,d!==2&&d!==4);
   }
 }
 for(let i=8;i<size-8;i++){set(i,6,i%2===0);set(6,i,i%2===0);}
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(18+dx,18+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 // Error correction L and mask 0, BCH format word 0x77C4.
 const format=0x77c4,bit=i=>(format>>i)&1;
 for(let i=0;i<6;i++)set(8,i,bit(i));
 set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));
 for(let i=9;i<15;i++)set(14-i,8,bit(i));
 for(let i=0;i<8;i++)set(size-1-i,8,bit(i));
 for(let i=8;i<15;i++)set(8,size-15+i,bit(i));
 set(8,size-8,1);
 let index=0,up=true;
 for(let right=size-1;right>=1;right-=2){
   if(right===6)right=5;
   for(let i=0;i<size;i++){
     const y=up?size-1-i:i;
     for(let x=right;x>=right-1;x--){
       if(modules[y][x]!==null)continue;
       const value=index<words.length*8?(words[index>>3]>>(7-index%8))&1:0;
       modules[y][x]=value^Number((x+y)%2===0);index++;
     }
   }
   up=!up;
 }
 if(index!==359)throw new Error('unexpected QR layout');
 return modules;
}
function crc32(buffer){
 let crc=0xffffffff;
 for(const byte of buffer){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 return (crc^0xffffffff)>>>0;
}
function chunk(type,data){
 const body=Buffer.concat([Buffer.from(type),data]),head=Buffer.alloc(4),tail=Buffer.alloc(4);
 head.writeUInt32BE(data.length);tail.writeUInt32BE(crc32(body));
 return Buffer.concat([head,body,tail]);
}
export function ticketPng(text){
 const matrix=ticketMatrix(text),scale=8,quiet=4,width=(size+quiet*2)*scale;
 const pixels=Buffer.alloc((width+1)*width,255);
 for(let y=0;y<width;y++){
   pixels[y*(width+1)]=0;
   for(let x=0;x<width;x++){
     const a=Math.floor(x/scale)-quiet,b=Math.floor(y/scale)-quiet;
     if(matrix[b]?.[a])pixels[y*(width+1)+1+x]=0;
   }
 }
 const header=Buffer.alloc(13);header.writeUInt32BE(width,0);header.writeUInt32BE(width,4);header[8]=8;header[9]=0;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
