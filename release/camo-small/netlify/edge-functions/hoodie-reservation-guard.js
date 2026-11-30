import { getStore } from 'npm:@netlify/blobs@10.5.0';
import { makeGuard } from '../lib/camo-capacity.mjs';
export default makeGuard(() => getStore({name:'ords-camo-20261127-extra-slots-v1',consistency:'strong'}));
export const config = {path:'/*',method:'POST',onError:'fail'};
