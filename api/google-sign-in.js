// Phones finish Google sign-in as a page change instead of a pop-up: on an
// iPhone the pop-up can lose its way back to the website after a password is
// typed and is left on a blank page. Google posts the signed-in token here, and
// this hands it straight back to the account page in the part of the address
// that never reaches a server. The account page then signs in with it exactly as
// the pop-up did. Supabase checks Google's signature, this website's client ID and
// a one-time code kept only in the customer's own tab, so a token posted from
// anywhere else cannot sign anyone in.
const CLIENT_ID = '732761854674-iu5290u4h316avdc4tcr298ooifmelim.apps.googleusercontent.com';
const TOKEN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function cookie(req, name) {
  const found = String(req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return found ? decodeURIComponent(found.slice(name.length + 1)) : '';
}

function forThisSite(credential) {
  try {
    const claims = JSON.parse(Buffer.from(credential.split('.')[1], 'base64url').toString('utf8'));
    return claims.aud === CLIENT_ID && /^(https:\/\/)?accounts\.google\.com$/.test(claims.iss || '');
  } catch {
    return false;
  }
}

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const back = (fragment) => {
    res.statusCode = 303;
    res.setHeader('Location', `/account${fragment ? `#${fragment}` : ''}`);
    res.end();
  };
  if (req.method !== 'POST') return back('');
  const body = req.body && typeof req.body === 'object'
    ? req.body
    : Object.fromEntries(new URLSearchParams(String(req.body || '')));
  const credential = String(body.credential || '');
  const formToken = String(body.g_csrf_token || '');
  const cookieToken = cookie(req, 'g_csrf_token');
  const origin = String(req.headers.origin || '');
  // Google's double-submit check, where the browser sent the cookie, and only
  // Google's own sign-in page may post here.
  const fromGoogle = !origin || origin === 'null' || origin === 'https://accounts.google.com';
  const sameCheck = !cookieToken || cookieToken === formToken;
  if (!fromGoogle || !sameCheck || credential.length > 8192 || !TOKEN.test(credential) || !forThisSite(credential)) {
    return back('google_error=1');
  }
  return back(`google_credential=${encodeURIComponent(credential)}`);
}
