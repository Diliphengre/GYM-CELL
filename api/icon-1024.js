// Serves icon-1024.png (1024x1024 app-store icon). The PNG is stored as base64
// chunks because the deploy connector cannot upload a file this large in one call;
// vercel.json rewrites /icon-1024.png to this function. Regenerate chunks if the icon changes.
import c0 from './_icon1024-0.js';
import c1 from './_icon1024-1.js';
import c2 from './_icon1024-2.js';
import c3 from './_icon1024-3.js';
import c4 from './_icon1024-4.js';
import c5 from './_icon1024-5.js';
import c6 from './_icon1024-6.js';
import c7 from './_icon1024-7.js';
const chunks=[c0,c1,c2,c3,c4,c5,c6,c7];
export default function handler(req,res){
  const buf=Buffer.from(chunks.join(''),'base64');
  res.setHeader('Content-Type','image/png');
  res.setHeader('Content-Length',buf.length);
  res.setHeader('Cache-Control','public, max-age=31536000, immutable');
  res.status(200).send(buf);
}
