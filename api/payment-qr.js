// Clear theme photo-dot UPI QR (720x720 WebP, equal dots, no logo, center pattern blended). Base64 chunks keep complete asset in GitHub.
import c0 from './_payment-qr-0.js';
import c1 from './_payment-qr-1.js';
import c2 from './_payment-qr-2.js';
import c3 from './_payment-qr-3.js';
import c4 from './_payment-qr-4.js';
import c5 from './_payment-qr-5.js';
import c6 from './_payment-qr-6.js';
import c7 from './_payment-qr-7.js';
import c8 from './_payment-qr-8.js';
import c9 from './_payment-qr-9.js';
import c10 from './_payment-qr-10.js';
import c11 from './_payment-qr-11.js';
const chunks=[c0,c1,c2,c3,c4,c5,c6,c7,c8,c9,c10,c11];
export default function handler(req,res){
  const buf=Buffer.from(chunks.join(''),'base64');
  res.setHeader('Content-Type','image/webp');
  res.setHeader('Content-Length',buf.length);
  res.setHeader('Cache-Control','public, max-age=31536000, immutable');
  res.status(200).send(buf);
}
