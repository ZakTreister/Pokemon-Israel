import { createHash, randomBytes } from 'node:crypto';
export const API_TOKEN_PREFIX = 'cs_live_';
export const isApiToken = token => typeof token === 'string' && token.startsWith(API_TOKEN_PREFIX);
export const validApiToken = token => /^cs_live_[a-f0-9]{64}$/.test(token);
export const hashApiToken = token => createHash('sha256').update(token).digest('hex');
export function generateApiToken(){
 const token=API_TOKEN_PREFIX+randomBytes(32).toString('hex');
 return {token,hash:hashApiToken(token),suffix:token.slice(-4)};
}
