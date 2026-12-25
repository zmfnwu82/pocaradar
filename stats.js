// 방문 통계 (구글 애널리틱스). 동의한 사람만, 공개 주소에서만 셉니다.
// 보내는 것: 어떤 화면을 열었는지와 머문 시간. 담은 이벤트, 구매 기록, 메모, 검색어는 보내지 않습니다.
{
const GA_ID = 'G-SSCCGDR71C';           // 측정 ID (G-로 시작). 비어 있으면 통계 기능 전체가 꺼집니다
const HOST = 'zmfnwu82.github.io', PATH = '/pocaradar/', KEY = 'pocaradar.stats.v1';
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
if (GA_ID && location.hostname === HOST) {
  let choice = get(KEY), started = false, last = '';
  // 직접 추가한 이벤트의 이름이 새 나가지 않게, 공개된 이벤트 id만 보냅니다
  const screen = () => {
    const h = location.hash.slice(1);
    if (h.startsWith('e-')) return POCA.events.some(e => e.id === h.slice(2)) ? 'event/' + h.slice(2) : 'event/other';
    return h === 'checklist' || h === 'channels' ? h : 'home';
  };
  const gtag = function () { dataLayer.push(arguments); };
  const view = () => {
    const s = screen(); if (choice !== 'yes' || s === last) return; last = s;
    const p = { page_location: `https://${HOST}${PATH}${s}`, page_title: s };
    gtag('set', p); gtag('event', 'page_view', p);
  };
  const start = () => {
    if (get('pocaradar.manage.v1') === 'true') return;    // 관리 모드를 켠 기기는 세지 않습니다
    window['ga-disable-' + GA_ID] = false;
    if (!started) {
      started = true; window.dataLayer = window.dataLayer || [];
      gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      // 구글 태그가 첫 화면 조회를 스스로 한 번 보냅니다. 그 전에 주소와 제목을 화면 이름으로 바꿔 두고, 첫 화면은 따로 보내지 않습니다
      last = screen();
      const base = { page_location: `https://${HOST}${PATH}${last}`, page_title: last, allow_google_signals: false, allow_ad_personalization_signals: false, cookie_domain: 'none', cookie_path: PATH, cookie_expires: 180 * 86400 };
      gtag('set', base);
      gtag('js', new Date());
      gtag('config', GA_ID, { ...base, send_page_view: false });
      const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID; document.head.append(s);
    }
    view();
  };
  const stop = () => {
    window['ga-disable-' + GA_ID] = true; last = '';
    for (const c of document.cookie.split('; ')) if (c.startsWith('_ga')) for (const p of ['/', PATH]) for (const d of ['', '; Domain=' + HOST]) document.cookie = `${c.split('=')[0]}=; Max-Age=0; Path=${p}${d}`;
  };
  const label = () => choice === 'yes' ? '방문 통계 끄기' : '방문 통계 허용하기';
  const set = v => {
    choice = v; try { localStorage.setItem(KEY, v); } catch { }
    document.querySelector('#stats-ask')?.remove(); v === 'yes' ? start() : stop();
    const b = document.querySelector('#stats-toggle'); if (b) b.textContent = label();
  };
  // 체크리스트 화면 맨 아래에서 언제든 바꿀 수 있습니다
  window.pocaStats = { row: () => `<section class="sheet"><h2>방문 통계</h2><p class="sub">어떤 화면을 얼마나 봤는지만 구글 애널리틱스로 보내요. 담은 이벤트, 구매 기록, 메모는 보내지 않아요.</p><div class="row"><button id="stats-toggle">${label()}</button></div></section>` };
  document.addEventListener('click', ev => {
    const id = ev.target.id;
    if (id === 'stats-yes') set('yes'); else if (id === 'stats-no') set('no'); else if (id === 'stats-toggle') set(choice === 'yes' ? 'no' : 'yes');
  });
  addEventListener('hashchange', view);
  if (choice === 'yes') start();
  else if (choice !== 'no') document.querySelector('#tabs').insertAdjacentHTML('beforebegin', `<section id="stats-ask" aria-label="방문 통계 안내"><p><b>방문 통계를 수집해도 될까요?</b><br>어떤 화면을 얼마나 봤는지 구글 애널리틱스(쿠키 사용)로 확인해 앱을 고치는 데 써요. 담은 이벤트와 메모는 보내지 않아요. 거절해도 똑같이 쓸 수 있어요. <a href="https://policies.google.com/technologies/partner-sites?hl=ko" target="_blank" rel="noopener">구글의 정보 이용 방식</a></p><div><button id="stats-no">거절</button><button id="stats-yes">동의</button></div></section>`);
}
}
