{
const D = window.POCA, $ = s => document.querySelector(s), app = $('#app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const safeUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };

// ---------- 저장소: 이 기기의 브라우저에만 저장됩니다 ----------
let storeOk = true;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('pocaradar.' + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem('pocaradar.' + k, JSON.stringify(v)); storeOk = true; } catch { storeOk = false; toast('이 브라우저에서는 저장할 수 없어요'); } };
let mine = load('checks.v1', {});      // 이벤트별 내 기록
let edits = load('events.v1', {});     // 직접 입력하거나 수정한 이벤트
let manage = load('manage.v1', false) === true; // 관리 모드(#manage): 켠 기기에서만 입력·수정 화면과 수정본이 보입니다
let filt = { gender: '', team: '', type: '', status: 'open', ...load('filter.v1', {}) };

// ---------- 날짜 (모두 한국 시간 기준) ----------
const kstNow = () => new Date(Date.now() + 9 * 3600e3);
const today = () => kstNow().toISOString().slice(0, 10);
const days = (a, b) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 864e5);
const day = s => { const d = new Date(s.slice(0, 10) + 'T00:00:00Z'); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${'일월화수목금토'[d.getUTCDay()]})${s.length > 10 ? ' ' + s.slice(11, 16) : ''}`; };
const won = n => n.toLocaleString('ko-KR') + '원';

// ---------- 이벤트 ----------
// 한 줄 주의사항이 생기기 전에 저장한 수정본은, 주의사항 원문이 그대로일 때만 기본 요약을 씁니다
const withShort = e => {
  const b = D.events.find(x => x.id === e.id), o = { ...e };
  if (!('warn_short' in e)) o.warn_short = b && b.warn_note === e.warn_note ? b.warn_short : null;
  if (!('photo_short' in e)) o.photo_short = b && b.perk_summary === e.perk_summary ? b.photo_short : null;
  for (const k of ['exclude_reason', 'check_reason', 'group', 'source_label', 'show_period']) if (b?.[k] && !(k in e)) o[k] = b[k];
  return o;
};
const events = () => { const m = new Map(D.events.map(e => [e.id, e])); if (manage) for (const e of Object.values(edits)) m.set(e.id, withShort(e)); return [...m.values()]; };
const find = id => events().find(e => e.id === id);
const team = id => D.artists.find(a => a.id === id) || { name: id, color: '#555', ink: '#fff' };
const isOpen = e => {
  if (e.status === 'closed') return false;
  if (!e.end_at) return true;
  return e.end_at.length > 10 ? kstNow().toISOString().slice(0, 16) <= e.end_at.slice(0, 16) : today() <= e.end_at;
};
// 시작 시각이 아직 안 된 이벤트. 시각이 없으면 그날 0시부터 시작한 것으로 봅니다
const early = e => isOpen(e) && !!e.start_at && kstNow().toISOString().slice(0, 16) < (e.start_at.length > 10 ? e.start_at.slice(0, 16) : e.start_at + 'T00:00');
const from = e => `${day(e.start_at).replace(/\(.\)/, '')}부터 ${e.event_type === '팬싸' || /응모/.test(e.price_label || '') ? '응모' : '구매'} 가능`;
// 날짜가 없으면 "소진 시 종료"인 것만 표시하고 나머지는 비워 둡니다
const dday = e => !isOpen(e) ? '마감' : !e.end_at ? (/소진/.test(e.end_label || '') ? '소진 시' : /품절/.test(e.end_label || '') ? '품절 시' : '') : (n => n ? 'D-' + n : '오늘')(days(today(), e.end_at));
const SOON = 7;                         // 마감 임박: 오늘부터 7일 안
const soon = e => isOpen(e) && !!e.end_at && days(today(), e.end_at) <= SOON;
// 종료일도 "소진 시" 안내도 없는 이벤트
const noEnd = e => isOpen(e) && !e.end_at && !/소진|품절/.test(e.end_label || '');
// 확인 필요: 판매 여부를 다시 봐야 하는 이벤트. 종료일이 없으면 마지막 확인 후 30일이 지났을 때 자동으로 들어갑니다
const STALE = 30;
const stale = e => isOpen(e) && (!!e.check_reason || !e.end_at && !!e.last_verified_at && days(e.last_verified_at.slice(0, 10), today()) > STALE);
const staleWhy = e => e.check_reason || `마지막 확인(${day(e.last_verified_at)}) 후 ${STALE}일이 지났어요`;
const urgent = e => isOpen(e) && e.end_at && days(today(), e.end_at) <= 1;
const order = (a, b) => isOpen(b) - isOpen(a) || (isOpen(a) ? (a.end_at || '9999').localeCompare(b.end_at || '9999') : (b.end_at || b.announce_at || '').localeCompare(a.end_at || a.announce_at || ''));
const price = e => e.unit_price_krw === 0 ? '무료' : e.price_label || (e.unit_price_krw ? won(e.unit_price_krw) : '');
// price_currency가 있으면 확인된 외화 가격입니다. 확인된 원화 금액이거나 "매장별로 다름" 같은 안내 문구면 그대로, 그 밖의 금액 표기는 미확인으로 봅니다
const hasNum = t => /(^|[^가-힣A-Za-z\d])\d/.test(t);   // "폴드8" 같은 제품 이름 속 숫자는 금액으로 보지 않음
const priceOk = e => e.unit_price_krw != null || !!e.price_currency && !!e.price_label || !!e.price_label && !/미확인/.test(e.price_label) && (!hasNum(e.price_label) || /\d\s*원/.test(e.price_label) && !/[$¥€]/.test(e.price_label));
const askPrice = '<span class="ask">가격 확인 필요</span>';
const deadline = e => e.end_at ? day(e.end_at) + (e.end_at.length > 10 ? '' : ', 마감 시각 미확인') : e.end_label || '';

const rec = id => mine[id] || {};
const setRec = (id, p) => { mine[id] = { ...rec(id), ...p }; save('checks.v1', mine); badge(); };
// 같은 상품을 파는 판매처 묶음. 구매 기록은 판매처별로 따로 남습니다
const sellers = e => e.group ? events().filter(x => x.group === e.group && isOpen(x) === isOpen(e) && !x.exclude_reason).sort((a, b) => (a.unit_price_krw ?? 1e9) - (b.unit_price_krw ?? 1e9)) : [e];
const kept = e => !!(rec(e.id).saved || rec(e.id).bought);
const listed = () => events().filter(e => rec(e.id).saved || rec(e.id).bought);

// ---------- 카드 그림: 사진 대신 팀 컬러, 팀 이니셜, 유형 도형 ----------
const ART = {
  '럭드': '<g transform="translate(8 -9) rotate(-12 66 74) scale(.94)"><path d="M26 50h82v14a9 9 0 0 0 0 18v14H26V82a9 9 0 0 0 0-18z" fill="#fff"/><path d="M84 54v40" stroke="#2b0f1c" stroke-width="3" stroke-dasharray="5 5"/><path d="M58 57l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z" fill="#2b0f1c"/></g>',
  '미공포': '<rect x="42" y="36" width="44" height="66" rx="5" fill="#fff" opacity=".45" transform="rotate(12 64 69)"/><rect x="36" y="38" width="44" height="66" rx="5" fill="#fff" opacity=".92" transform="rotate(-7 58 71)"/><path d="M58 55l5 11 12 1-9 8 3 12-11-6-10 6 2-12-9-8 12-1z" fill="#2b0f1c"/>',
  '팬싸': '<rect x="44" y="30" width="46" height="82" rx="9" fill="#2b0f1c"/><rect x="49" y="37" width="36" height="62" rx="3" fill="#fff"/><circle cx="67" cy="61" r="10" fill="#2b0f1c" opacity=".35"/><path d="M50 98c0-24 34-24 34 0z" fill="#2b0f1c" opacity=".35"/>',
  '시즌그리팅': '<rect x="32" y="42" width="64" height="58" rx="6" fill="#fff"/><path d="M32 58V48a6 6 0 0 1 6-6h52a6 6 0 0 1 6 6v10z" fill="#2b0f1c"/><g stroke="#2b0f1c" stroke-width="4" stroke-linecap="round"><path d="M46 36v11M64 36v11M82 36v11"/></g><g fill="#2b0f1c" opacity=".4"><circle cx="46" cy="70" r="4"/><circle cx="64" cy="70" r="4"/><circle cx="82" cy="70" r="4"/><circle cx="46" cy="86" r="4"/><circle cx="64" cy="86" r="4"/></g>',
  '팝업': '<path d="M34 66h62v38H34z" fill="#fff"/><path d="M30 46h70l6 22H24z" fill="#2b0f1c"/><rect x="56" y="78" width="20" height="26" fill="#2b0f1c" opacity=".4"/>',
  '기타 특전': '<rect x="36" y="58" width="60" height="44" rx="4" fill="#fff"/><rect x="32" y="48" width="68" height="16" rx="4" fill="#2b0f1c"/><path d="M61 48h10v54H61z" fill="#2b0f1c"/><path d="M66 48c-26-4-22-26-8-20 6 3 8 12 8 20 0-8 2-17 8-20 14-6 18 16-8 20z" fill="none" stroke="#fff" stroke-width="5"/>'
};
const face = e => { const a = team(e.artist); return `<span class="face" style="--c:${esc(a.color)};--ci:${esc(a.ink)}"><span class="mark" aria-hidden="true">${esc(a.mark || a.name.slice(0, 1))}</span><span class="t${a.label ? '' : a.name.length > 5 ? ' lg' : ''}">${esc(a.label || a.name)}</span><svg viewBox="22 24 90 92" aria-hidden="true">${ART[e.event_type] || ART['기타 특전']}</svg></span>`; };
const dtext = (t, sm) => t ? `<span class="d ${sm ? 'sm' : ''}">${t}</span>` : '';
const dbadge = e => dtext(dday(e), isOpen(e) && !e.end_at);
const inkOf = e => `style="--ci:${esc(team(e.artist).ink)}"`;
// 카드 한 장. 같은 상품이면 판매처를 묶어 한 장으로 보여줍니다
const perkLine = e => e.photo_short ? `<span class="perk">${esc(e.photo_short)}</span>` : e.perk_summary ? '' : '<span class="ask">보상 확인 필요</span>';
const card = e => {
  const g = sellers(e), many = g.length > 1, on = g.some(kept), open = isOpen(e), to = g.find(kept) || g[0];
  const ps = g.map(x => x.unit_price_krw), vary = many && ps.some(p => p !== ps[0]), warn = many ? D.groups?.[e.group]?.warn_short : e.warn_short;
  // 날짜가 있으면 D-day, 모든 판매처가 소진 시 종료면 "소진 시"를 붙입니다. 종료 조건이 판매처마다 다르면 "판매처별 상이"를, 날짜가 없을 때는 배지 자리에 붙입니다. 모두 종료일 안내가 없으면 그 자리에 "종료일 미안내"를 붙입니다
  const mixed = open && new Set(g.map(x => x.end_at?.replace(/^(.{10})$/, '$1T23:59') || (noEnd(x) ? '' : '소진'))).size > 1, dated = !open || e.end_at || g.every(x => dday(x)), b = dated ? dbadge(e) : mixed ? '<span class="d sm mix">판매처별 상이</span>' : '<span class="d sm mix">종료일 미안내</span>';
  const wait = g.every(early), tag = !open ? '' : `${wait ? '<span class="noend early">시작 전</span>' : ''}${mixed && dated ? '<span class="noend">판매처별 상이</span>' : ''}`;
  return `<li class="slot ${open ? '' : 'off'}"><a class="load" href="#e-${esc(to.id)}">${face(e)}<span class="cap"><b>${esc(e.title_version)}</b><span>${esc(e.event_type)}, ${many ? `판매처 ${g.length}곳` : esc(e.store)}</span>${perkLine(e)}${priceOk(g[0]) ? `<span class="won">${esc(price(g[0]))}${vary ? '부터' : ''}</span>` : askPrice}${wait ? `<span>${esc(from(g[0]))}</span>` : ''}${open && e.end_at ? `<span>${esc(e.show_period && e.start_at ? `${day(e.start_at)} ~ ${soon(e) ? deadline(e) : day(e.end_at)}` : soon(e) && e.end_at.length === 10 ? deadline(e) : day(e.end_at) + ' 마감')}</span>` : ''}${open && !e.end_at && /품절/.test(e.end_label || '') ? `<span>${esc(e.end_label)}</span>` : ''}${tag}${g.every(stale) ? `<span class="warn">${esc(staleWhy(e))}</span>` : ''}${warn && !(g.every(noEnd) && /^(특전 )?종료일 안내 없음$/.test(warn)) ? `<span class="warn">${esc(warn)}</span>` : ''}</span></a><div class="head" ${inkOf(e)}>${b}${open ? `<button class="keep" data-keep="${esc(to.id)}" aria-pressed="${on}" aria-label="${esc(e.title_version)} 체크리스트에 담기">${on ? '담음' : '담기'}</button>` : ''}</div></li>`;
};

// ---------- 화면 ① 홈 ----------
let query = '';
const flat = s => String(s ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, '');
// 유형은 줄임말과 풀어 쓴 말 둘 다로 찾을 수 있습니다
const ALIAS = { '럭드': '럭키드로우', '미공포': '미공개포카', '팬싸': '팬사인회', '시즌그리팅': '시그' };
const typeWords = e => e.event_type + ' ' + (ALIAS[e.event_type] || '') + (secret(e) ? ' 미공포' : '') + (signing(e) ? ' 팬싸 팬사인회' : '');
// 유형이 팬싸가 아니어도 팬사인회나 영상통화 응모가 걸린 이벤트면 "팬싸"로 찾을 때 함께 나옵니다. 유형 필터에는 쓰지 않습니다
const signing = e => e.fansign === true || /팬\s*사인회|팬싸|영상\s*통화|영통|fan\s*sign|video\s*call/i.test([e.title_version, e.photo_short, e.perk_summary].join(' '));
const hit = e => { const a = team(e.artist), t = [e.title_version, a.name, a.en, e.store, typeWords(e)].map(flat).join('\n'); return query.split(/\s+/).every(w => t.includes(flat(w))); };
// 럭드나 팬싸라도 미공개 포토카드를 주면 "미공포"로 찾을 때 함께 나옵니다
const secret = e => /미공개[^,.+]*포토카드/.test(e.perk_summary || '');
const ofType = e => !filt.type || e.event_type === filt.type || filt.type === '미공포' && secret(e);
const inStatus = e => filt.status === 'all' || isOpen(e) === (filt.status === 'open');
function home() {
  app.className = '';
  const opt = (v, t, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`;
  app.innerHTML = `<div class="top"><div><h1>포카레이더</h1><p class="tag">공식 포토카드 이벤트만 모아요</p><p class="sub"><span id="f-sum" role="status"></span> ${day(D.updated_at)} 확인 자료</p><p class="sub" id="f-note"></p></div><input id="f-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="이벤트, 팀, 판매처 검색" aria-label="이벤트, 팀, 판매처 검색" value="${esc(query)}"></div>
  <div class="seg" role="group" aria-label="그룹 구분">${[['', '모든 그룹'], ['girl', '여자 그룹'], ['boy', '남자 그룹']].map(([k, n]) => `<button data-gender="${k}" aria-pressed="${filt.gender === k}">${n}</button>`).join('')}</div>
  <div class="chipbox"><button class="more back" id="f-less" aria-label="앞쪽 팀 보기" hidden><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="chips" role="group" aria-label="팀">${[{ id: '', name: '전체' }, ...D.artists.filter(a => !filt.gender || a.gender === filt.gender)].map(a => `<button data-team="${a.id}" aria-pressed="${filt.team === a.id}">${esc(a.name)}</button>`).join('')}</div><button class="more" id="f-more" aria-label="팀 더 보기" hidden><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
  <div class="bar"><select id="f-type" aria-label="유형">${opt('', '모든 유형', filt.type)}${D.event_types.map(t => opt(t, t, filt.type)).join('')}</select>
  <select id="f-status" aria-label="진행 상태">${opt('open', '진행 중', filt.status)}${opt('closed', '마감', filt.status)}${opt('all', '진행 중 + 마감', filt.status)}</select></div>
  <div id="list"></div>`;
  $('.chips').addEventListener('scroll', chipHint, { passive: true }); chipHint();
  drawList();
}
// 팀 줄이 오른쪽으로 더 있으면 흐림 효과와 화살표를 보여줍니다
function chipHint() { const c = $('.chips'); if (c) { $('#f-less').hidden = c.scrollLeft <= 4; $('#f-more').hidden = c.scrollLeft + c.clientWidth >= c.scrollWidth - 4; } }
addEventListener('resize', chipHint); document.fonts?.ready.then(chipHint);
// 검색할 때는 목록만 다시 그립니다. 입력칸까지 새로 그리면 한글 조합이 끊깁니다
function drawList() {
  const found = events().filter(e => (!filt.gender || team(e.artist).gender === filt.gender) && (!filt.team || e.artist === filt.team) && ofType(e) && hit(e));
  const seen = new Set(), one = e => { const k = e.group ? e.group + isOpen(e) : e.id; return !seen.has(k) && seen.add(k); };
  const cards = found.filter(e => !e.exclude_reason).sort(order).filter(one), list = cards.filter(inStatus), cand = found.filter(e => e.exclude_reason && inStatus(e)).sort(order);
  // 묶인 판매처가 모두 확인 필요이거나 종료일이 없을 때만 그 칸으로 셉니다
  const all = (e, f) => sellers(e).every(f), chk = list.filter(e => all(e, stale)), live = list.filter(e => isOpen(e) && !chk.includes(e));
  const und = live.filter(e => all(e, noEnd)).length, m = list.filter(e => !isOpen(e)).length, narrowed = query.trim() || filt.gender || filt.team || filt.type;
  const parts = [filt.status !== 'closed' && `진행 중 ${live.length - und}건`, und && `종료일 미안내 ${und}건`, chk.length && `확인 필요 ${chk.length}건`, filt.status !== 'open' && `마감 ${m}건`].filter(Boolean);
  $('#f-sum').textContent = narrowed ? `${query.trim() ? '검색' : '필터'} 결과 ${list.length}건${filt.status === 'closed' ? ' (마감)' : ''}.` : parts.join(' · ') + '.';
  $('#f-note').textContent = !narrowed && und ? '종료일 미안내는 진행 중 건수에 포함되지 않고, 아래 "여유 있음" 칸에 함께 보여요.' : '';
  const sec = (t, rule, l) => l.length ? `<section><h2>${t} <small>${l.length}건</small>${rule ? `<small class="rule">${rule}</small>` : ''}</h2><ul class="binder">${l.map(card).join('')}</ul></section>` : '';
  $('#list').innerHTML = (list.length ? sec('마감 임박', `${SOON}일 이내 마감`, live.filter(soon)) + sec('여유 있음·소진 시까지', `마감까지 ${SOON + 1}일 이상 남았거나, 소진 시 종료 또는 종료일 미안내`, live.filter(e => !soon(e))) + sec('마감된 이벤트', '', list.filter(e => !isOpen(e))) + sec('확인 필요', '특전 지속 여부를 다시 확인해야 하는 항목', chk)
    : `<div class="empty"><p><b>조건에 맞는 이벤트가 없어요</b></p>${cards.length ? `<p class="sub">${filt.status === 'open' ? '마감된' : '진행 중인'} 이벤트에는 ${cards.length}건 있어요.</p>` : filt.team && !events().some(e => e.artist === filt.team) ? `<p class="sub">공식 페이지에서 확인된 ${esc(team(filt.team).name)} 이벤트가 아직 없어요. 나오면 바로 올릴게요.</p>` : ''}<div class="row">${cards.length ? '<button id="f-all">모두 보기</button>' : ''}<button id="f-reset">검색과 필터 초기화</button></div></div>`)
    + (cand.length ? `<section class="sheet cand" id="cand"><h2>제외 후보 <small>${cand.length}건</small></h2><p class="sub">최종 보상이 포토카드인지 애매해서 이벤트 목록과 건수에서 뺀 항목이에요.</p>${cand.map(e => `<a href="#e-${esc(e.id)}"><b>${esc(team(e.artist).name)} ${esc(e.title_version)}</b><small>${esc(e.store)}${e.end_at ? `, ${esc(day(e.end_at))} 마감` : ''}</small><span>${esc(e.exclude_reason)}</span></a>`).join('')}</section>` : '');
}

// ---------- 화면 ② 상세 ----------
const val = v => v ? esc(v) : '<span class="none">미확인</span>';
const gcal = e => {
  // 마감 전날 일정으로 등록: 캘린더 앱의 기본 알림이 울립니다
  const c = s => s.replaceAll('-', ''), d1 = new Date(Date.parse(e.end_at.slice(0, 10)) - 864e5).toISOString().slice(0, 10);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: `[내일 마감] ${team(e.artist).name} ${e.title_version}`, dates: `${c(d1)}T200000/${c(d1)}T203000`, ctz: 'Asia/Seoul', details: `${e.store}, 마감 ${deadline(e)}${e.source_url ? '\n' + e.source_url : ''}` });
  return 'https://calendar.google.com/calendar/render?' + q;
};
// 기간 전체를 담은 .ics. 시각이 있으면 UTC로, 날짜만 있으면 종일 일정으로 넣습니다
function ics(e) {
  const timed = e.end_at.length > 10, from = e.start_at || e.end_at.slice(0, 10);
  const utc = s => new Date(Date.parse((s.length > 10 ? s : s + 'T00:00') + ':00+09:00')).toISOString().replace(/[-:]|\.\d+/g, '');
  const date = (s, add = 0) => new Date(Date.parse(s.slice(0, 10)) + add * 864e5).toISOString().slice(0, 10).replaceAll('-', '');
  const txt = s => String(s).replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), src = safeUrl(e.source_url) || safeUrl(e.buy_url), enc = new TextEncoder();
  const fold = l => { let o = '', n = 0; for (const c of l) { const b = enc.encode(c).length; if (n + b > 74) { o += '\r\n '; n = 1; } o += c; n += b; } return o; };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PocaRadar//KO', 'BEGIN:VEVENT', `UID:${e.id}@pocaradar`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    ...(timed ? [`DTSTART:${utc(from)}`, `DTEND:${utc(e.end_at)}`] : [`DTSTART;VALUE=DATE:${date(from)}`, `DTEND;VALUE=DATE:${date(e.end_at, 1)}`]),
    `SUMMARY:${txt(`${team(e.artist).name} ${e.title_version}`)}`, `LOCATION:${txt(e.store)}`, `DESCRIPTION:${txt(`마감 ${deadline(e)}${e.perk_summary ? '\n특전: ' + e.perk_summary : ''}${e.warn_note ? '\n주의: ' + e.warn_note : ''}${src ? '\n' + src : ''}`)}`, ...(src ? [`URL:${src}`] : []),
    'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${txt(`내일 마감: ${e.title_version}`)}`, 'TRIGGER;RELATED=END:-P1D', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
// claude.ai 안에서는 파일 저장을 앱에 맡기고, 직접 올린 주소에서는 브라우저가 바로 내려받습니다
const saver = window.claude ? Promise.resolve(window.claude.use?.('downloads')).then(d => d && (f => d.save(f))).catch(() => null) : Promise.resolve(({ filename, data }) => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/calendar;charset=utf-8' })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
});
function detail(id) {
  const e = find(id); if (!e) return missing();
  const a = team(e.artist), r = rec(id), src = safeUrl(e.source_url), buy = safeUrl(e.buy_url);
  // 이미 끝난 판매처도 비교에는 "마감"으로 남깁니다. 가격 차이는 같은 상태의 판매처끼리만 계산합니다
  const g = sellers(e), rows = [...g, ...(e.group ? events().filter(x => x.group === e.group && isOpen(x) !== isOpen(e) && !x.exclude_reason) : [])].sort((a, b) => isOpen(b) - isOpen(a)), many = rows.length > 1, ps = g.map(x => x.unit_price_krw), known = ps.every(p => p != null), low = Math.min(...ps);
  const canAlarm = isOpen(e) && e.end_at && days(today(), e.end_at) >= 1;
  app.className = 'mid';
  app.innerHTML = `<a class="btn" href="#home">홈으로</a>
  <div class="hero"><div class="load slot">${face(e)}<div class="head" ${inkOf(e)}>${dbadge(e)}</div></div><div><p class="sub">${esc(a.name)}, ${esc(e.event_type)}</p>${early(e) ? '<p><span class="noend early">시작 전</span></p>' : ''}<h1>${esc(e.title_version)}</h1><p><b>${esc(e.store)}</b>${many ? ` <small>판매처 ${rows.length}곳 중 하나</small>` : ''}</p><p class="${urgent(e) ? 'hot' : ''}"><b>${isOpen(e) ? e.end_at ? '마감 ' + esc(deadline(e)) : esc(e.end_label || '종료일 미안내') : '마감됨'}</b>${isOpen(e) && !e.end_at && e.last_verified_at ? ` <small>${day(e.last_verified_at)} 마지막 확인</small>` : ''}</p></div></div>
  ${e.exclude_reason ? `<div class="alert"><b>제외 후보</b><br>${esc(e.exclude_reason)}</div>` : ''}
  ${stale(e) ? `<div class="alert"><b>확인 필요</b><br>${esc(staleWhy(e))}</div>` : ''}
  ${e.warn_note ? `<div class="alert"><b>구매 전 확인</b><br>${esc(e.warn_note)}</div>` : ''}
  <div class="row">${early(e) ? `<button class="btn wait" disabled>${esc(from(e))}</button>` : buy ? `<a class="btn pri" href="${esc(buy)}" target="_blank" rel="noopener">구매처 열기</a>` : ''}${src && (src !== buy || early(e)) ? `<a class="btn ${buy ? '' : 'pri'}" href="${esc(src)}" target="_blank" rel="noopener">${esc(e.source_label || '공식 안내 열기')}</a>` : !buy && a.x ? `<a class="btn" href="https://x.com/${esc(a.x)}" target="_blank" rel="noopener">${esc(a.name)} 공식 X 열기</a>` : ''}</div>
  ${src || buy ? '' : '<p class="sub">이 이벤트의 원문 링크는 아직 등록되지 않았어요.</p>'}
  ${many ? `<section class="sheet"><h2>판매처 ${rows.length}곳 비교</h2>${g.length > 1 ? `<p><b>${!known ? g.every(priceOk) ? '외화로 파는 판매처가 있어 가격 차이는 계산하지 않았어요.' : '가격을 확인하지 못한 판매처가 있어요.' : Math.max(...ps) === low ? `가격은 모두 ${won(low)}으로 같아요.` : `가격 차이는 최대 ${won(Math.max(...ps) - low)}이에요.`}</b></p>` : ''}${D.groups?.[e.group]?.perk_note ? `<p>${esc(D.groups[e.group].perk_note)}</p>` : ''}
  <div class="shops">${rows.map(x => { const u = safeUrl(x.buy_url) || safeUrl(x.source_url); return `<div class="shop"><p><b>${esc(x.store)}</b> ${isOpen(x) ? '' : '<span class="noend">마감</span> '}${priceOk(x) ? `<b>${esc(price(x))}</b>${g.length > 1 && known && x.unit_price_krw > low ? ` <small>+${won(x.unit_price_krw - low)}</small>` : ''}` : askPrice}</p>${x.seller_tips?.length ? `<ul class="tips">${x.seller_tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
  <p>특전: ${val(x.perk_summary)}</p><p class="sub">종료: ${esc(deadline(x)) || '미확인'}<br>배송: ${x.default_ship_info ? esc(x.default_ship_info) : '미확인'}</p>
  <div class="row">${early(x) ? `<button class="btn wait" disabled>${esc(from(x))}</button>` : u && isOpen(x) ? `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${esc(x.store)} 열기</a>` : ''}${x.id === e.id ? '<span class="now">지금 보는 판매처</span>' : `<a class="btn" href="#e-${esc(x.id)}">이 판매처로 기록</a>`}</div></div>`; }).join('')}</div></section>` : ''}
  <div class="cols even"><div><section class="sheet"><h2>내 구매·발송 기록${many ? ` <small>${esc(e.store)}</small>` : ''}</h2>
  <label class="ck"><input type="checkbox" id="r-saved" ${r.saved || r.bought ? 'checked' : ''}>체크리스트에 담기</label>
  <label class="ck"><input type="checkbox" id="r-bought" ${r.bought ? 'checked' : ''}>구매함</label>
  <label class="ck"><input type="checkbox" id="r-received" ${r.received ? 'checked' : ''}>상품 받음</label>
  <div class="two qty"><label class="f">수량<input id="r-qty" type="number" inputmode="numeric" min="1" max="999" value="${esc(r.qty || 1)}"></label><label class="f">발송 예정일<input id="r-ship" type="date" value="${esc(r.ship)}"></label></div>
  <label class="f">주문번호<input id="r-order" autocomplete="off" value="${esc(r.order)}"></label>
  <label class="f memo">메모<textarea id="r-memo">${esc(r.memo)}</textarea></label>
  <p class="sub" id="r-sum">${sumText(e)}</p></section></div>
  <div><section class="sheet"><h2>이벤트 정보</h2><dl>
  <dt>기간</dt><dd>${e.start_at || e.end_at ? `${e.start_at ? day(e.start_at) : '시작일 미확인'} ~ ${esc(deadline(e)) || '미확인'}` : val(e.end_label)}</dd>
  ${e.announce_at ? `<dt>당첨 발표일</dt><dd>${day(e.announce_at)}${e.announce_after ? ' 이후' : ''}</dd>` : ''}
  ${e.event_at ? `<dt>행사 일시</dt><dd>${day(e.event_at)}</dd>` : ''}
  <dt>가격</dt><dd>${priceOk(e) ? esc(price(e)) : `${askPrice}<p class="sub">${e.price_note ? esc(e.price_note) : src || buy ? `<a href="${esc(src || buy)}" target="_blank" rel="noopener">${src ? '공식 공지' : '구매처'}</a>에서 가격을 확인하세요.` : '판매처에서 가격을 확인하세요.'}</p>`}</dd><dt>특전</dt><dd>${e.perk_summary ? esc(e.perk_summary) : '<span class="ask">보상 확인 필요</span>'}</dd>
  <dt>증정 방식</dt><dd>${val(e.winner_method)}</dd><dt>세트 중복</dt><dd>${e.no_duplicate == null ? '<span class="ask">확인 필요</span><p class="sub">판매처 안내에 중복 여부가 없어요.</p>' : e.no_duplicate === 'na' ? '해당 없음' : e.no_duplicate ? '세트 구매 시 중복 없음' : '중복될 수 있음'}</dd>
  <dt>진행 장소</dt><dd>${val(e.mode)}</dd><dt>발송 안내</dt><dd>${val(e.default_ship_info)}</dd>
  <dt>마지막 확인</dt><dd>${e.last_verified_at ? day(e.last_verified_at) : val('')}</dd></dl>
  ${manage ? `<div class="row"><a class="btn" href="#edit-${esc(id)}">정보 수정</a></div>` : ''}</section>
  ${isOpen(e) ? `<section class="sheet"><h2>마감 알림과 캘린더</h2>${canAlarm ? `<label class="ck"><input type="checkbox" id="r-alarm" ${r.alarm ? 'checked' : ''}>마감 하루 전부터 앱을 열 때 알려주기</label><p class="sub">앱을 닫아 두면 울리지 않아요. 휴대폰 알림이 필요하면 캘린더에 넣어 두세요.</p>` : ''}${e.end_at ? `<div class="row">${canAlarm ? `<a class="btn" href="${esc(gcal(e))}" target="_blank" rel="noopener">구글 캘린더에 추가</a>` : ''}<button id="r-ics" hidden>캘린더 파일(.ics) 받기</button></div><p class="sub" id="r-noics" hidden>이 화면에서는 .ics 파일을 받을 수 없어요. ${canAlarm ? '휴대폰에서는 위의 구글 캘린더 버튼을 쓰거나, ' : ''}컴퓨터에서 claude.ai에 로그인한 뒤 받아 주세요.</p>` : '<p class="sub">종료일이 정해지지 않아 캘린더에는 넣을 수 없어요.</p>'}</section>` : ''}</div></div>`;
  saver.then(s => { const b = $(s ? '#r-ics' : '#r-noics'); if (b) b.hidden = false; });
}
const qty = r => Math.max(1, Math.min(999, parseInt(r.qty) || 1));
const sumText = e => e.unit_price_krw == null ? e.price_currency ? '외화 가격이라 합계에서 빠져요.' : '원화 금액이 확인되지 않아 합계에서 빠져요.' : `${won(e.unit_price_krw)} × ${qty(rec(e.id))} = ${won(e.unit_price_krw * qty(rec(e.id)))} (배송비 제외)`;

// ---------- 화면 ③ 체크리스트 ----------
// 여러 개를 골라 한 번에 옮깁니다. 단계: buy(살 것) → ship(배송 대기) → got(받음)
const STEPS = {
  buy: { name: '살 것', next: ['ship', '구매했어요'] },
  ship: { name: '배송 대기', next: ['got', '받았어요'], back: 'buy' },
  got: { name: '받음', back: 'ship' },
};
const stepOf = e => { const r = rec(e.id); return !r.bought ? 'buy' : r.received ? 'got' : 'ship'; };
const picked = new Set();               // 지금 체크한 이벤트. 저장하지 않습니다
const inStep = k => listed().filter(e => stepOf(e) === k);
function showPicked() {
  for (const box of document.querySelectorAll('[data-sec]')) {
    const all = box.querySelectorAll('[data-pick]'), n = [...all].filter(c => c.checked).length, a = box.querySelector('[data-all]');
    a.checked = n === all.length; a.indeterminate = n > 0 && n < all.length;
    box.querySelector('.n').textContent = n ? `${n}개 선택` : '';
    box.querySelectorAll('[data-move],[data-del]').forEach(b => { b.disabled = !n; });
  }
}
// 수량과 메모까지 지워지고 되살릴 수 없어서 팝업창으로 확인합니다
function askDelete(a) {
  const d = document.createElement('dialog'); d.id = 'ask-del'; d.setAttribute('aria-labelledby', 'ask-h');
  d.innerHTML = `<h2 id="ask-h">${a.length}개를 삭제할까요?</h2><ul>${a.slice(0, 3).map(e => `<li>${esc(team(e.artist).name)} ${esc(e.title_version)}</li>`).join('')}${a.length > 3 ? `<li>외 ${a.length - 3}개</li>` : ''}</ul>
  <p class="sub">수량, 발송 예정일, 메모도 함께 지워지고 되살릴 수 없어요.</p><div class="row"><button data-no autofocus>취소</button><button class="del" data-yes>삭제</button></div>`;
  d.addEventListener('click', ev => {
    if (ev.target.closest('[data-yes]')) {
      for (const e of a) { delete mine[e.id]; picked.delete(e.id); }
      save('checks.v1', mine); badge(); checklist(); d.close(); d.remove(); if (storeOk) toast(`${a.length}개를 삭제했어요`);
    } else if (ev.target === d || ev.target.closest('[data-no]')) { d.close(); d.remove(); }   // 바깥을 눌러도 취소
  });
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
}
addEventListener('hashchange', () => $('#ask-del')?.close());
function checklist() {
  const l = listed().sort(order), known = l.filter(e => e.unit_price_krw != null), sum = a => a.reduce((s, e) => s + e.unit_price_krw * qty(rec(e.id)), 0);
  const item = e => { const r = rec(e.id), late = r.bought && !r.received && r.ship && r.ship < today();
    return `<div class="item"><input type="checkbox" data-pick="${esc(e.id)}" ${picked.has(e.id) ? 'checked' : ''} aria-label="${esc(team(e.artist).name)} ${esc(e.title_version)} 선택"><a href="#e-${esc(e.id)}"><b>${esc(team(e.artist).name)} ${esc(e.title_version)}</b><small>${esc(e.store)}, ${qty(r)}개${e.unit_price_krw != null ? ', ' + won(e.unit_price_krw * qty(r)) : priceOk(e) ? `, ${esc(price(e))} <span class="ask">합계 제외</span>` : ' ' + askPrice}${r.bought && !r.received ? (r.ship ? `<br><span class="${late ? 'hot' : ''}">발송 예정 ${day(r.ship)}${late ? ', 예정일 지남' : ''}</span>` : '<br>발송 예정일 미입력') : ''}</small></a><span class="d ${urgent(e) && !r.bought ? 'hot' : ''}">${r.bought ? '' : dday(e)}</span></div>`; };
  const sec = (k, h) => { const s = STEPS[k], a = l.filter(e => stepOf(e) === k); return a.length ? `<section class="sheet" data-sec="${k}"><h2>${s.name} ${a.length}</h2><p class="sub">${h}</p>
  <div class="pickbar"><label class="ck"><input type="checkbox" data-all="${k}">전체 선택</label><span class="n sub" role="status"></span></div>${a.map(item).join('')}
  <div class="row"><button data-del disabled>삭제</button>${s.back ? `<button data-move="${s.back}" disabled>되돌리기</button>` : ''}${s.next ? `<button class="pri" data-move="${s.next[0]}" disabled>${s.next[1]}</button>` : ''}</div></section>` : ''; };
  app.className = 'narrow';
  app.innerHTML = `<h1>내 체크리스트</h1>${l.length ? `<section class="sheet total"><div><p class="sub">예상 지출 합계</p><div class="big">${won(sum(known))}</div></div><p class="sub">구매한 금액 ${won(sum(known.filter(e => rec(e.id).bought)))}<br>배송비 제외${l.length > known.length ? `, 금액이 없는 ${l.length - known.length}건 제외` : ''}</p></section>
  ${sec('buy', '산 것을 고르고 "구매했어요"를 누르세요.')}
  ${sec('ship', '받은 것을 고르고 "받았어요"를 누르세요. 잘못 옮겼으면 "되돌리기"를 누르세요.')}
  ${sec('got', '"되돌리기"를 누르면 배송 대기로 돌아가요.')}` : `<div class="empty" style="margin-top:18px"><p><b>아직 담은 이벤트가 없어요</b></p><p class="sub">홈에서 "담기"를 누르면 여기에 모여요.</p><a class="btn pri" href="#home">이벤트 보러 가기</a></div>`}
  <p class="sub" style="margin-top:14px">담은 이벤트와 구매 기록은 이 기기의 브라우저에만 저장돼요. 브라우저의 사이트 데이터를 지우면 함께 사라져요.</p>${window.pocaStats ? pocaStats.row() : ''}`;
  showPicked();
}

// ---------- 채널 ----------
function channels() {
  const miss = e => [['source_url', '원문 링크'], ['perk_summary', '특전'], ['winner_method', '증정 방식'], ['unit_price_krw', '원화 가격'], ['end_at', '마감일']].filter(([k]) => e[k] == null && !(k === 'end_at' && e.end_label) && !(k === 'unit_price_krw' && e.price_label && !hasNum(e.price_label))).map(x => x[1]);
  const todo = events().filter(e => isOpen(e) && miss(e).length).sort(order);
  app.className = '';
  app.innerHTML = `<h1>수집 채널</h1><p class="sub">하루 두 번(11:30, 18:30) 확인하는 곳이에요. 확인한 이벤트만 올려요.</p>
  ${manage ? `<div class="row"><a class="btn pri" href="#edit-new">이벤트 직접 추가</a><button id="x-copy">이벤트 데이터 복사</button><a class="btn" href="#manage">관리 모드</a></div>` : ''}
  ${manage && todo.length ? `<section class="sheet"><h2>채워야 할 정보 ${todo.length}</h2>${todo.map(e => `<div class="item" style="grid-template-columns:1fr auto"><a href="#edit-${esc(e.id)}"><b>${esc(team(e.artist).name)} ${esc(e.title_version)}</b><small>${miss(e).join(', ')}</small></a><a class="btn" href="#edit-${esc(e.id)}">입력</a></div>`).join('')}</section>` : ''}
  <h2>팀별 공지 채널</h2><div class="teams">${D.artists.map(a => `<section class="sheet"><div class="who" style="--c:${a.color}"><i></i><b>${esc(a.name)}</b><small>${esc(a.en)}</small></div><p><b>${esc(a.kind)}</b></p><p>${esc(a.note)}</p><p class="sub">함께 보는 곳: ${a.also.map(esc).join(', ')}</p><a href="https://x.com/${a.x}" target="_blank" rel="noopener">@${a.x}</a></section>`).join('')}</div>
  <h2>감시 판매처 ${D.stores.reduce((n, g) => n + g.items.length, 0)}곳</h2><section class="sheet">${D.stores.map(g => `<p><b>${g.group}</b></p><div class="stores">${g.items.map(s => s.url ? `<a href="${s.url}" target="_blank" rel="noopener">${esc(s.name)}</a>` : `<span class="wait">${esc(s.name)} <small>주소 입력 대기</small></span>`).join('')}</div>`).join('')}</section>`;
}

// ---------- 이벤트 입력·수정 ----------
const CHECKS = ['포스터의 날짜와 시간을 다시 읽었어요', '통화 기호($/₩)가 맞는지 봤어요', '선착순·추첨·전원 증정을 구분했어요', '세트 구매 시 중복 여부를 봤어요', '취소·환불 제한 조건을 봤어요'];
const FIELDS = ['artist', 'event_type', 'title_version', 'store', 'end_date', 'end_time', 'end_label', 'start_at', 'announce_at', 'event_at', 'status', 'winner_method', 'mode', 'no_duplicate', 'price_label', 'unit_price_krw', 'photo_short', 'perk_summary', 'source_url', 'buy_url', 'default_ship_info', 'warn_short', 'warn_note'];
const draftKey = id => 'pocaradar.draft.' + id;
const tri = v => v == null || v === '' ? '' : v === 'na' ? 'na' : v ? 'yes' : 'no';
function edit(id) {
  const old = id === 'new' ? null : find(id); if (id !== 'new' && !old) return missing();
  const v = old ? { ...old, end_date: old.end_at?.slice(0, 10), end_time: old.end_at?.slice(11, 16), start_at: old.start_at?.slice(0, 10), announce_at: old.announce_at?.slice(0, 10), event_at: old.event_at?.slice(0, 10), no_duplicate: tri(old.no_duplicate) } : { artist: D.artists[0].id, event_type: '럭드', status: 'open' };
  try { Object.assign(v, JSON.parse(sessionStorage.getItem(draftKey(id)))); } catch { }
  const inp = (k, t, x = '') => `<label class="f">${t}<input id="i-${k}" value="${esc(v[k])}" ${x}></label>`;
  const sel = (k, t, o) => `<label class="f">${t}<select id="i-${k}">${o.map(([a, b]) => `<option value="${esc(a)}" ${String(v[k] ?? '') === a ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;
  const same = a => a.map(x => [x, x]), unk = ['', '미확인'];
  app.className = 'narrow';
  app.innerHTML = `<a class="btn" href="${old ? '#e-' + esc(id) : '#channels'}">돌아가기</a><h1 style="margin-top:14px">${old ? '이벤트 수정' : '이벤트 추가'}</h1><p class="sub">모르는 칸은 비워 두세요. "미확인"으로 표시돼요. 저장한 내용은 이 기기에서만 보여요.</p>
  <form id="ed" data-id="${esc(id)}" novalidate><section class="sheet"><div class="two">${sel('artist', '팀', D.artists.map(a => [a.id, a.name]))}${sel('event_type', '유형', same(D.event_types))}</div>
  ${inp('title_version', '이벤트 이름 (필수)', 'autocomplete="off"')}${inp('store', '판매처 (필수)', 'list="stores" autocomplete="off"')}<datalist id="stores">${D.stores.flatMap(g => g.items).map(s => `<option value="${esc(s.name)}">`).join('')}</datalist>
  <div class="two">${inp('end_date', '마감일', 'type="date"')}${inp('end_time', '마감 시각', 'type="time"')}${inp('start_at', '시작일', 'type="date"')}${inp('announce_at', '당첨 발표일', 'type="date"')}${inp('event_at', '행사일', 'type="date"')}</div>
  ${inp('end_label', '마감일이 없을 때 안내', 'placeholder="예: 소진 시 마감"')}${sel('status', '상태', [['open', '진행 중 (마감일이 지나면 자동 마감)'], ['closed', '마감']])}</section>
  <section class="sheet"><h2>가격과 특전</h2><div class="two">${inp('price_label', '가격 표시', 'placeholder="예: 8,900원"')}${inp('unit_price_krw', '1개 가격 (원)', 'type="number" inputmode="numeric" min="0"')}</div>
  ${inp('photo_short', '카드에 보일 포토카드 한 줄', 'maxlength="30" placeholder="예: 포토카드 5종 중 1종 랜덤"')}${inp('perk_summary', '특전 요약', 'placeholder="예: 포토카드 7종 중 1종 랜덤"')}<div class="two">${sel('winner_method', '증정 방식', [unk, ...same(['전원', '추첨', '전원 + 추첨', '선착순', '한정 수량'])])}${sel('no_duplicate', '세트 중복', [unk, ['yes', '중복 없음'], ['no', '중복될 수 있음'], ['na', '해당 없음']])}</div>${sel('mode', '진행 장소', [unk, ...same(['온라인', '오프라인', '온·오프라인'])])}</section>
  <section class="sheet"><h2>링크와 안내</h2>${inp('source_url', '원문 공지 주소', 'type="url" placeholder="https://"')}${inp('buy_url', '구매처 주소', 'type="url" placeholder="https://"')}${inp('default_ship_info', '발송 안내')}${inp('warn_short', '카드에 보일 한 줄 주의사항', 'maxlength="30" placeholder="예: 1인 1회 제한"')}${inp('warn_note', '주의사항 전체')}</section>
  <section class="sheet"><h2>게시 전 검수</h2>${CHECKS.map((c, i) => `<label class="ck"><input type="checkbox" id="q-${i}" ${v['q' + i] ? 'checked' : ''}>${c}</label>`).join('')}<p class="sub">다섯 개를 모두 체크하면 "마지막 확인" 날짜가 오늘로 바뀌어요.</p></section>
  <div id="ed-warn"></div><div class="row"><button class="pri" id="ed-save">저장</button>${edits[id] ? `<button type="button" id="ed-del">${D.events.some(e => e.id === id) ? '원래 정보로 되돌리기' : '이벤트 삭제'}</button>` : ''}</div></form>`;
  warnForm();
}
const formVals = () => { const o = {}; for (const k of FIELDS) o[k] = $('#i-' + k).value.trim(); CHECKS.forEach((_, i) => o['q' + i] = $('#q-' + i).checked); return o; };
function review(o, id) {
  const err = [], warn = [], text = [o.title_version, o.perk_summary, o.warn_note, o.price_label].join(' ').toLowerCase();
  if (!o.title_version) err.push('이벤트 이름을 입력하세요.');
  if (!o.store) err.push('판매처를 입력하세요.');
  for (const [k, t] of [['source_url', '원문 공지'], ['buy_url', '구매처']]) if (o[k] && !safeUrl(o[k])) err.push(`${t} 주소는 https://로 시작해야 해요.`);
  if (o.unit_price_krw && !(Number.isInteger(+o.unit_price_krw) && +o.unit_price_krw >= 0)) err.push('1개 가격은 0 이상의 정수로 입력하세요.');
  if (o.end_time && !o.end_date) err.push('마감 시각을 넣으려면 마감일도 필요해요.');
  if (o.start_at && o.end_date && o.start_at > o.end_date) err.push('시작일이 마감일보다 늦어요.');
  const spam = D.spam_words.filter(w => text.includes(w)); if (spam.length) warn.push(`개인 거래 글일 수 있어요: ${spam.join(', ')}`);
  if (/[$]|usd|달러/i.test(o.price_label)) warn.push('가격에 달러 표기가 있어요. 원화 금액이 맞는지 확인하세요.');
  const num = (o.price_label.match(/^[₩\s]*([\d,]+)\s*원?$/) || [])[1]; if (num && o.unit_price_krw && +num.replaceAll(',', '') !== +o.unit_price_krw) warn.push('가격 표시와 1개 가격이 서로 달라요.');
  if (o.end_date) { const dup = events().find(e => e.id !== id && e.artist === o.artist && e.store === o.store && e.end_at?.slice(0, 10) === o.end_date); if (dup) warn.push(`팀·판매처·마감일이 같은 이벤트가 있어요: ${dup.title_version}`); }
  return { err, warn };
}
function warnForm(showErr) {
  const o = formVals(), { err, warn } = review(o, $('#ed').dataset.id), l = [...(showErr ? err : []), ...warn];
  $('#ed-warn').innerHTML = l.length ? `<div class="alert" role="alert">${l.map(esc).join('<br>')}</div>` : ''; return !err.length;
}
function saveForm() {
  if (!warnForm(true)) return $('#ed-warn').scrollIntoView({ block: 'center' });
  const key = $('#ed').dataset.id, o = formVals(), id = key === 'new' ? 'u-' + Date.now().toString(36) : key, b3 = v => v === '' ? null : v === 'na' ? 'na' : v === 'yes';
  const e = { ...(find(id) || { id, last_verified_at: null }) };
  for (const k of FIELDS) if (!/^end_(date|time)$/.test(k) && !(/^(start|announce|event)_at$/.test(k) && o[k] && e[k]?.slice(0, 10) === o[k])) e[k] = o[k] || null; // 날짜를 안 바꿨으면 원래 시각을 지킵니다
  Object.assign(e, { end_at: o.end_date ? o.end_date + (o.end_time ? 'T' + o.end_time : '') : null, unit_price_krw: o.unit_price_krw === '' ? null : +o.unit_price_krw, no_duplicate: b3(o.no_duplicate) });
  if (CHECKS.every((_, i) => o['q' + i])) e.last_verified_at = today();
  edits[id] = e; save('events.v1', edits); dropDraft(key); if (storeOk) toast('저장했어요'); location.hash = 'e-' + id;
}
const dropDraft = id => { try { sessionStorage.removeItem(draftKey(id)); } catch { } };

// ---------- 공통 ----------
// ---------- 관리 모드 ----------
function managePage() {
  app.className = 'narrow';
  app.innerHTML = `<h1>관리 모드</h1><section class="sheet"><p><b>지금 ${manage ? '켜져' : '꺼져'} 있어요</b></p><p class="sub">켜면 이 기기에서 이벤트를 추가하고 수정할 수 있어요. 고친 내용은 이 기기에서만 보이고, 다른 사람의 화면은 바뀌지 않아요. 끄면 고친 내용은 보관된 채 숨겨지고 원래 정보가 보여요.</p>
  <div class="row"><button class="pri" id="m-toggle">${manage ? '관리 모드 끄기' : '관리 모드 켜기'}</button><a class="btn" href="#channels">채널로 가기</a></div></section>`;
}
function missing() { app.className = 'narrow'; app.innerHTML = '<div class="empty"><p><b>이벤트를 찾을 수 없어요</b></p><a class="btn" href="#home">홈으로</a></div>'; }
let tt; function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2200); }
function badge() {
  $('#count').textContent = listed().filter(e => !rec(e.id).received).length || '';
  const n = events().filter(e => rec(e.id).alarm && !rec(e.id).bought && urgent(e));
  $('#notice').innerHTML = n.map(e => `<a href="#e-${esc(e.id)}">${days(today(), e.end_at) ? '내일' : '오늘'} 마감: ${esc(team(e.artist).name)} ${esc(e.title_version)}</a>`).join('<br>');
}
function route(top = true) {
  const h = location.hash.slice(1) || 'home';
  if (h.startsWith('e-')) detail(h.slice(2)); else if (h.startsWith('edit-')) manage ? edit(h.slice(5)) : missing(); else if (h === 'manage') managePage(); else ({ checklist, channels })[h] ? ({ checklist, channels })[h]() : home();
  const tab = h === 'checklist' || h === 'channels' ? h : h.startsWith('edit-') || h === 'manage' ? 'channels' : 'home';
  document.querySelectorAll('#tabs a').forEach(a => a.hash === '#' + tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  badge(); if (top) scrollTo(0, 0);
}
async function copy(t, ok) { try { await navigator.clipboard.writeText(t); toast(ok); } catch { toast('복사하지 못했어요'); } }

app.addEventListener('click', ev => {
  const t = ev.target.closest('button'); if (!t) return;
  if (t.dataset.keep) {
    const id = t.dataset.keep, g = sellers(find(id)), was = g.some(kept);
    if (g.some(e => rec(e.id).bought)) return toast('구매한 이벤트예요. 상세 화면에서 바꿀 수 있어요');
    if (was) { for (const e of g) if (rec(e.id).saved) setRec(e.id, { saved: false }); } else setRec(id, { saved: true });
    t.setAttribute('aria-pressed', !was); t.textContent = was ? '담기' : '담음';
    if (!was && g.length > 1 && storeOk) toast(`${find(id).store}로 담았어요. 판매처는 상세에서 바꿀 수 있어요`);
  } else if ('gender' in t.dataset) { filt.gender = t.dataset.gender; if (filt.team && filt.gender && team(filt.team).gender !== filt.gender) filt.team = ''; save('filter.v1', filt); home(); $(`[data-gender="${filt.gender}"]`).focus(); }
  else if ('team' in t.dataset) { const x = $('.chips').scrollLeft; filt.team = t.dataset.team; save('filter.v1', filt); home(); const c = $('.chips'), b = $('.chips [aria-pressed=true]'); c.scrollLeft = Math.min(Math.max(x, b.offsetLeft + b.offsetWidth - c.clientWidth + 80), b.offsetLeft - 80); chipHint(); }
  else if (t.id === 'f-more' || t.id === 'f-less') $('.chips').scrollBy({ left: t.id === 'f-more' ? 260 : -260, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  else if (t.id === 'f-reset') { filt = { gender: '', team: '', type: '', status: 'open' }; query = ''; save('filter.v1', filt); home(); }
  else if (t.id === 'f-all') { filt.status = 'all'; save('filter.v1', filt); home(); }
  else if (t.id === 'r-ics') { const e = find(location.hash.slice(3)); saver.then(s => s({ filename: `pocaradar-${e.id}.ics`, data: ics(e) })).catch(() => toast('파일을 저장하지 못했어요')); }
  else if (t.dataset.move) {
    // 고른 것만 옮깁니다. 수량, 발송 예정일, 메모는 그대로 둡니다
    const to = t.dataset.move, a = inStep(t.closest('[data-sec]').dataset.sec).filter(e => picked.has(e.id));
    for (const e of a) { setRec(e.id, { saved: true, bought: to !== 'buy', received: to === 'got' }); picked.delete(e.id); }
    checklist(); toast(`${a.length}개를 "${STEPS[to].name}"${to === 'ship' ? '로' : '으로'} 옮겼어요`);
  }
  else if ('del' in t.dataset) {
    askDelete(inStep(t.closest('[data-sec]').dataset.sec).filter(e => picked.has(e.id)));
  }
  else if (t.id === 'm-toggle') { manage = !manage; save('manage.v1', manage); route(); }
  else if (t.id === 'x-copy') copy(JSON.stringify(events(), null, 2), '이벤트 데이터를 복사했어요');
  else if (t.id === 'ed-del') {
    if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = '한 번 더 누르면 실행돼요'; return; }
    const id = $('#ed').dataset.id; delete edits[id]; save('events.v1', edits); dropDraft(id); location.hash = find(id) ? 'e-' + id : 'channels';
  }
});
app.addEventListener('submit', ev => { ev.preventDefault(); saveForm(); });
app.addEventListener('input', ev => {
  const t = ev.target, h = location.hash.slice(1);
  if (t.id === 'f-q') { query = t.value.trim(); return drawList(); }
  if (t.closest('#ed')) { try { sessionStorage.setItem(draftKey($('#ed').dataset.id), JSON.stringify(formVals())); } catch { } warnForm(); return; }
  if (h.startsWith('e-') && t.id.startsWith('r-') && t.type !== 'checkbox') { const id = h.slice(2), k = t.id.slice(2); setRec(id, { [k]: k === 'qty' ? qty({ qty: t.value }) : t.value }); $('#r-sum').textContent = sumText(find(id)); }
});
app.addEventListener('change', ev => {
  const t = ev.target, h = location.hash.slice(1);
  if (t.id === 'f-q') return;
  if (t.id.startsWith('f-')) { filt[t.id.slice(2)] = t.type === 'checkbox' ? t.checked : t.value; save('filter.v1', filt); home(); $('#' + t.id).focus(); }
  else if (t.id === 'r-qty') t.value = qty({ qty: t.value });
  else if (t.id.startsWith('r-') && t.type === 'checkbox') {
    const k = t.id.slice(2), on = t.checked, id = h.slice(2);
    // 단계가 서로 어긋나지 않게 맞춥니다: 받음 → 구매함 → 담음
    setRec(id, k === 'received' ? (on ? { received: true, bought: true, saved: true } : { received: false }) : k === 'bought' ? (on ? { bought: true, saved: true } : { bought: false, received: false }) : k === 'saved' ? (on ? { saved: true } : { saved: false, bought: false, received: false }) : { alarm: on });
    const r = rec(id); for (const x of ['saved', 'bought', 'received']) $('#r-' + x).checked = !!r[x];
  } else if (t.dataset.pick) { t.checked ? picked.add(t.dataset.pick) : picked.delete(t.dataset.pick); showPicked(); }
  else if (t.dataset.all) { for (const c of t.closest('[data-sec]').querySelectorAll('[data-pick]')) { c.checked = t.checked; t.checked ? picked.add(c.dataset.pick) : picked.delete(c.dataset.pick); } showPicked(); }
});
addEventListener('hashchange', () => { picked.clear(); route(); });
// 켜 둔 채 날짜가 바뀌면 D-day를 새로 계산합니다
let seen = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && seen !== today()) { seen = today(); if (!location.hash.startsWith('#edit-')) route(false); } });
route();
// 시작 시각이 되면 "시작 전" 표시를 지웁니다. 기록을 입력하는 중이면 끝날 때까지 기다립니다
let waiting = events().filter(early).length;
setInterval(() => {
  const n = events().filter(early).length, h = location.hash; if (n === waiting) return;
  if (h.startsWith('#e-')) { if (document.activeElement?.matches('input,textarea')) return; route(false); } else if (!h || h === '#home') drawList();
  waiting = n;
}, 15e3);

// 직접 호스팅할 때만 홈 화면 설치(PWA)를 켭니다
if (!window.claude && location.protocol === 'https:' || location.hostname === 'localhost') {
  const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l);
  const i = document.createElement('link'); i.rel = 'apple-touch-icon'; i.href = 'icon-192.png'; document.head.append(i);
  navigator.serviceWorker?.register('sw.js').catch(() => { });
}
}
