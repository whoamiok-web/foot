/* 중흥FC Firebase 로그인 도우미
 * - 관리자 로그인: Firebase Authentication 계정(ADMIN_EMAIL)으로 로그인합니다.
 * - 회원 연락처 보기: 회원 공용 계정(MEMBER_EMAIL)으로 로그인합니다.
 * - 관리자로 로그인돼 있으면 데이터베이스 쓰기 요청에 로그인 토큰을 자동으로 붙입니다.
 * 비밀번호는 이 파일에 적지 않습니다. Firebase 콘솔 > Authentication 에서 관리합니다.
 */
(function(){
  var API_KEY = 'AIzaSyDZjopLNSgnaqMOt4vml-GG-kha2OT8JEU'; // 웹 공개용 키(비밀 아님)
  var DB_ORIGIN = 'https://joonghung-9a14c-default-rtdb.asia-southeast1.firebasedatabase.app/';
  var ACCOUNTS = { admin: 'admin@jhfc.kr', member: 'member@jhfc.kr' };
  var PREFIX = 'jhfc_auth_';

  function save(role, d){
    sessionStorage.setItem(PREFIX + role, JSON.stringify({
      idToken: d.idToken || d.id_token,
      refreshToken: d.refreshToken || d.refresh_token,
      exp: Date.now() + (Number(d.expiresIn || d.expires_in || 3600) - 120) * 1000
    }));
  }
  function load(role){
    try { return JSON.parse(sessionStorage.getItem(PREFIX + role)); } catch(e){ return null; }
  }
  function signOut(role){ sessionStorage.removeItem(PREFIX + role); }
  function signedIn(role){ return !!load(role); }

  var nativeFetch = window.fetch.bind(window);

  function signIn(role, password){
    if(!password) return Promise.resolve(false);
    return nativeFetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + API_KEY, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ email: ACCOUNTS[role], password: password, returnSecureToken: true })
    }).then(function(r){
      if(!r.ok) return false;
      return r.json().then(function(d){ save(role, d); return true; });
    }).catch(function(){ return false; });
  }

  function token(role){
    var s = load(role);
    if(!s) return Promise.resolve(null);
    if(Date.now() < s.exp) return Promise.resolve(s.idToken);
    return nativeFetch('https://securetoken.googleapis.com/v1/token?key=' + API_KEY, {
      method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refreshToken)
    }).then(function(r){
      if(!r.ok){ signOut(role); return null; }
      return r.json().then(function(d){ save(role, d); return load(role).idToken; });
    }).catch(function(){ return null; });
  }

  function withAuth(url, t){
    return url + (url.indexOf('?') > -1 ? '&' : '?') + 'auth=' + encodeURIComponent(t);
  }

  // 데이터베이스 쓰기(POST/PUT/PATCH/DELETE)에 관리자 토큰을 붙입니다.
  window.fetch = function(input, init){
    var method = ((init && init.method) || 'GET').toUpperCase();
    if(typeof input === 'string' && input.indexOf(DB_ORIGIN) === 0 && method !== 'GET' && !/[?&]auth=/.test(input)){
      return token('admin').then(function(t){ return nativeFetch(t ? withAuth(input, t) : input, init); });
    }
    return nativeFetch(input, init);
  };

  window.JHFC_AUTH = { signIn: signIn, signOut: signOut, signedIn: signedIn, token: token, withAuth: withAuth, ADMIN_EMAIL: ACCOUNTS.admin };
})();
