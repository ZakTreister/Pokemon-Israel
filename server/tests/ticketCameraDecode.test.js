import test from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import {ticketMatrix} from '../services/ticketQr.js';

test('client QR decoder reads the exact format generated for existing ticket emails',()=>{
 const ticket='CS:0123456789ABCDEF0123456789ABCDEF';
 const matrix=ticketMatrix(ticket),quiet=4,scale=8;
 const width=(matrix.length+quiet*2)*scale;
 const pixels=new Uint8ClampedArray(width*width*4).fill(255);
 for(let y=0;y<width;y++)for(let x=0;x<width;x++){
   if(matrix[Math.floor(y/scale)-quiet]?.[Math.floor(x/scale)-quiet]){
     const i=(y*width+x)*4;
     pixels[i]=pixels[i+1]=pixels[i+2]=0;
   }
 }
 assert.equal(jsQR(pixels,width,width,{inversionAttempts:'attemptBoth'})?.data,ticket);
});
test('blank camera frames are not reported as a QR code',()=>{
 const width=264;
 assert.equal(jsQR(new Uint8ClampedArray(width*width*4).fill(255),width,width,{inversionAttempts:'attemptBoth'}),null);
});
