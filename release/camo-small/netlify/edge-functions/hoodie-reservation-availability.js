import handler from './hoodie-reservation-guard.js';
export default handler;
export const config = {path:'/hoodie-reservation-availability',method:'GET',onError:'fail'};
