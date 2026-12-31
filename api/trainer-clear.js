// Maximum-clear Trainer top visual (Dilip, 2026-12-31): 720x880, 20fps,
// white background, denoise + clean chroma-key. Base64 chunks keep the
// complete asset in GitHub and under deploy connector file limits.
import c0 from './_trainer-clear-0.js';
import c1 from './_trainer-clear-1.js';
import c2 from './_trainer-clear-2.js';
import c3 from './_trainer-clear-3.js';
import c4 from './_trainer-clear-4.js';
import c5 from './_trainer-clear-5.js';
import c6 from './_trainer-clear-6.js';
import c7 from './_trainer-clear-7.js';
import c8 from './_trainer-clear-8.js';
import c9 from './_trainer-clear-9.js';
import c10 from './_trainer-clear-10.js';
import c11 from './_trainer-clear-11.js';
import c12 from './_trainer-clear-12.js';
const chunks=[c0,c1,c2,c3,c4,c5,c6,c7,c8,c9,c10,c11,c12];
export default function handler(req,res){
  const buf=Buffer.from(chunks.join(''),'base64');
  res.setHeader('Content-Type','video/mp4');
  res.setHeader('Content-Length',buf.length);
  res.setHeader('Cache-Control','public, max-age=31536000, immutable');
  res.status(200).send(buf);
}
