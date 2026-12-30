// Serves poster.jpg (full HD A4 print poster, 2480x3508, 300 DPI).
// Stored as base64 chunks because the deploy connector cannot upload a
// file this large in one call; vercel.json rewrites /poster.jpg here.
// Regenerate chunks when the poster changes (poster script does this).
import c0 from './_poster-0.js';
import c1 from './_poster-1.js';
import c2 from './_poster-2.js';
import c3 from './_poster-3.js';
import c4 from './_poster-4.js';
import c5 from './_poster-5.js';
import c6 from './_poster-6.js';
import c7 from './_poster-7.js';
import c8 from './_poster-8.js';
import c9 from './_poster-9.js';
import c10 from './_poster-10.js';
import c11 from './_poster-11.js';
import c12 from './_poster-12.js';
import c13 from './_poster-13.js';
import c14 from './_poster-14.js';
import c15 from './_poster-15.js';
import c16 from './_poster-16.js';
import c17 from './_poster-17.js';
import c18 from './_poster-18.js';
import c19 from './_poster-19.js';
import c20 from './_poster-20.js';
import c21 from './_poster-21.js';
import c22 from './_poster-22.js';
import c23 from './_poster-23.js';
import c24 from './_poster-24.js';
import c25 from './_poster-25.js';
import c26 from './_poster-26.js';
import c27 from './_poster-27.js';
import c28 from './_poster-28.js';
import c29 from './_poster-29.js';
const chunks=[c0,c1,c2,c3,c4,c5,c6,c7,c8,c9,c10,c11,c12,c13,c14,c15,c16,c17,c18,c19,c20,c21,c22,c23,c24,c25,c26,c27,c28,c29];
export default function handler(req,res){
  const buf=Buffer.from(chunks.join(''),'base64');
  res.setHeader('Content-Type','image/jpeg');
  res.setHeader('Content-Length',buf.length);
  res.setHeader('Cache-Control','public, max-age=86400');
  res.status(200).send(buf);
}
