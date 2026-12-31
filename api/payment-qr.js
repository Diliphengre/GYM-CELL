// Theme photo-dot UPI QR (720x720 WebP, equal dots, no logo). Base64 chunks keep complete asset in GitHub.
import c0 from './_payment-qr-0.js';
import c1 from './_payment-qr-1.js';
import c2 from './_payment-qr-2.js';
import c3 from './_payment-qr-3.js';
import c4 from './_payment-qr-4.js';
import c5 from './_payment-qr-5.js';
const chunks=[c0,c1,c2,c3,c4,c5];
export default function handler(req,res){
  const buf=Buffer.from(chunks.join(''),'base64');
  res.setHeader('Content-Type','image/webp');
  res.setHeader('Content-Length',buf.length);
  res.setHeader('Cache-Control','public, max-age=31536000, immutable');
  res.status(200).send(buf);
}
