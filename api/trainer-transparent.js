// Transparent clear Trainer animation (720x880 animated WebP with alpha, no white background). Base64 chunks keep complete asset in GitHub.
import c0 from './_trainer-transparent-0.js';
import c1 from './_trainer-transparent-1.js';
import c2 from './_trainer-transparent-2.js';
import c3 from './_trainer-transparent-3.js';
import c4 from './_trainer-transparent-4.js';
import c5 from './_trainer-transparent-5.js';
import c6 from './_trainer-transparent-6.js';
import c7 from './_trainer-transparent-7.js';
import c8 from './_trainer-transparent-8.js';
import c9 from './_trainer-transparent-9.js';
import c10 from './_trainer-transparent-10.js';
import c11 from './_trainer-transparent-11.js';
import c12 from './_trainer-transparent-12.js';
import c13 from './_trainer-transparent-13.js';
import c14 from './_trainer-transparent-14.js';
import c15 from './_trainer-transparent-15.js';
import c16 from './_trainer-transparent-16.js';
import c17 from './_trainer-transparent-17.js';
import c18 from './_trainer-transparent-18.js';
import c19 from './_trainer-transparent-19.js';
const chunks=[c0,c1,c2,c3,c4,c5,c6,c7,c8,c9,c10,c11,c12,c13,c14,c15,c16,c17,c18,c19];
export default function handler(req,res){
  const buf=Buffer.from(chunks.join(''),'base64');
  res.setHeader('Content-Type','image/webp');
  res.setHeader('Content-Length',buf.length);
  res.setHeader('Cache-Control','public, max-age=31536000, immutable');
  res.status(200).send(buf);
}
