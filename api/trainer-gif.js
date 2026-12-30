// Serves trainer.gif — MY TRAINER 3D animated trainer (gym vest, full body,
// weight lifting, transparent background). Stored as base64 chunks because
// the deploy connector cannot upload a file this large in one call;
// vercel.json rewrites /trainer.gif here. Source video + big GIF:
// workspace/video-projects/2c838028-8b29-5440-8414-d7581c48f007/ and
// workspace/your_files/gym-cell-trainer.gif
import c0 from './_tgif-0.js';
import c1 from './_tgif-1.js';
import c2 from './_tgif-2.js';
import c3 from './_tgif-3.js';
import c4 from './_tgif-4.js';
import c5 from './_tgif-5.js';
import c6 from './_tgif-6.js';
import c7 from './_tgif-7.js';
import c8 from './_tgif-8.js';
import c9 from './_tgif-9.js';
import c10 from './_tgif-10.js';
import c11 from './_tgif-11.js';
const chunks=[c0,c1,c2,c3,c4,c5,c6,c7,c8,c9,c10,c11];
export default function handler(req,res){
  const buf=Buffer.from(chunks.join(''),'base64');
  res.setHeader('Content-Type','image/gif');
  res.setHeader('Content-Length',buf.length);
  res.setHeader('Cache-Control','public, max-age=86400');
  res.status(200).send(buf);
}
