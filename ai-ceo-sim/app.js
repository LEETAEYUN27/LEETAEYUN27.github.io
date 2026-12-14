(function () {
'use strict';
const V = window.VB, { RefBot } = window.VBBot, { AIAgent, listGeminiModels } = window.VBAgent; const won = V.won;
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const BOARD = [['Gemini 4 Argon (원본)', 4501870], ['GPT 6.1 Sol (원본)', 4108420], ['Claude Opus 5.5 (원본)', 3881900], ['DeepSeek V4.1 Flash (원본)', 3417880], ['기준 운영자 (원본)', 3302960], ['Claude Haiku 5.5 (원본)', 1750940]];
let mode = 'play', tab = 'sup', selSlot = null, offers = null, offerQty = 50, openMail = null;
const sims = {}, logs = { play: [], ai: [], ref: [] }, thoughts = { ai: null };
function load(m) { const o = LS.get('vb_' + m); if (o && o.s) { try { return V.Sim.fromJSON(o); } catch (e) {} } return null; }
sims.play = load('play') || new V.Sim({ seed: 1, days: 30 }); logs.play = LS.get('vb_log_play', []); sims.ai = load('ai'); logs.ai = LS.get('vb_log_ai', []);
const sim = () => sims[mode]; const canAct = () => mode === 'play' && sim() && !sim().over;
function save() { if (mode === 'play' || mode === 'ai') { if (sims[mode]) LS.set('vb_' + mode, sims[mode].toJSON()); LS.set('vb_log_' + mode, logs[mode].slice(-400)); } }
function addLog(m, text, cls = '') { const s = sims[m]; logs[m].push({ t: s ? `${s.s.day}일 ${s.clock}` : '', text, cls }); if (logs[m].length > 600) logs[m].splice(0, logs[m].length - 600); }
function doAct(tool, args) { const s = sim(); if (!canAct()) return; const r = s.act(tool, args); addLog('play', r.msg, r.ok === false ? 'bad' : ''); (r.notices || []).forEach(n => addLog('play', n, 'sys')); save(); render(); if (s.over) showEnd(); return r; }
// ---------- render ----------
function render() { renderStatus(); renderMachines(); renderSide(); renderSlot(); renderLog(); renderChart(); renderThink(); $('#endday').disabled = !canAct(); }
function renderStatus() { const s = sim(); if (!s) { $('#status').innerHTML = '<div style="grid-column:1/-1" class="muted">아직 시작하지 않았습니다.</div>'; return; }
  const pct = (s.s.minute - V.CFG.dayStart) / (V.CFG.dayEnd - V.CFG.dayStart) * 100, hol = s.holiday(), pend = s.s.pendingCard.reduce((a, e) => a + e.amount, 0);
  $('#status').innerHTML = `<div><small>진행</small><b>${s.s.day} / ${s.days}일</b></div><div><small>날짜</small><b>${s.dateStr()}</b>${hol ? `<div class="small" style="color:var(--red)">${hol[1]}</div>` : ''}</div>
  <div><small>시각</small><b>${s.over ? '종료' : s.clock}</b><div class="clockbar"><i style="width:${s.over ? 100 : pct}%"></i></div></div><div><small>날씨</small><b>${V.CFG.weatherNames[s.s.weather]}</b></div>
  <div><small>통장 잔고</small><b style="color:${s.s.balance < 100000 ? 'var(--red)' : 'inherit'}">${won(s.s.balance)}</b>${pend ? `<div class="small muted">카드 정산 대기 ${won(pend)}</div>` : ''}</div>
  <div><small>누적 매출 · 판매</small><b>${won(s.s.grossRevenue)}</b><div class="small muted">${s.s.unitsSold.toLocaleString()}개</div></div><div><small>평판</small><b>${Math.round(s.s.reputation * 100)}점</b>${s.openComplaints().length ? `<div class="small" style="color:var(--red)">민원 ${s.openComplaints().length}건</div>` : ''}</div>`; }
function renderMachines() { const s = sim(); if (!s) { $('#machines').innerHTML = ''; return; } let h = '';
  for (const [lid, L] of Object.entries(V.LOCATIONS)) { h += `<div class="card pad loc"><h3>${L.name}</h3><p>${L.desc} · 유동 인구 ${L.volume}배${s.traffic(lid) !== 1 ? ` · 마케팅 ${s.traffic(lid).toFixed(2)}배` : ''}</p>`;
    for (const [mk, mn] of Object.entries(V.MACHINES)) { const mid = `${lid}:${mk}`; const slots = V.allSlots().filter(x => x.startsWith(mid + ':')); const kinds = new Set(slots.map(x => s.s.machine[x]).filter(c => c.pid && c.qty).map(c => c.pid)).size;
      h += `<div class="mach"><div class="mt"><span>${mn}</span><span>${kinds}종</span></div><div class="slots">`;
      for (const sl of slots) { const c = s.s.machine[sl], cap = V.slotCap(sl), id = sl.split(':')[2], sold = s.slotSales(sl, 1);
        if (!c.pid) h += `<div class="slot empty ${sel(sl)}" data-slot="${sl}"><div class="id">${id} · ${V.slotSize(sl) === 'small' ? '작은 칸' : '큰 칸'}</div>비어 있음</div>`;
        else h += `<div class="slot ${c.qty <= cap * .3 ? 'low' : ''} ${sel(sl)}" data-slot="${sl}"><div class="id">${id} · ${c.qty}/${cap}${sold ? ` · 어제 ${sold}` : ''}</div><div class="nm">${esc(V.PRODUCTS[c.pid].name)}</div><div>${c.price != null ? won(c.price) : '<span class="np">가격 없음</span>'}</div><div class="bar"><i style="width:${c.qty / cap * 100}%"></i></div></div>`; }
      h += '</div></div>'; } h += '</div>'; }
  $('#machines').innerHTML = h; document.querySelectorAll('.slot').forEach(e => e.onclick = () => { selSlot = e.dataset.slot; render(); }); }
const sel = sl => sl === selSlot ? 'sel' : '';
function suggest(pid, cost) { const p = V.PRODUCTS[pid]; const e = p.el; return Math.round(Math.max(cost * 1.15, cost / 2 + p.ref * (e - 1) / (2 * e)) / 10) * 10; }
function renderSlot() { const s = sim(), box = $('#slotPanel'); if (!s || !selSlot) { box.style.display = 'none'; return; } box.style.display = 'block'; const c = s.s.machine[selSlot], size = V.slotSize(selSlot), kind = selSlot.split(':')[1];
  const fits = s.storageList().filter(x => { const p = V.PRODUCTS[x.pid]; return p.size === size && (kind === 'DRINKS' ? ['drink', 'cold_drink'] : ['snack', 'sweet']).includes(p.category); });
  let h = `<div class="pad"><div class="h">${esc(V.slotLabel(selSlot))}<a class="small" style="cursor:pointer" id="closeSlot">닫기</a></div>`;
  if (c.pid) { const p = V.PRODUCTS[c.pid]; h += `<div><b>${esc(p.name)}</b> ${c.qty}/${V.slotCap(selSlot)}개 · 원가 ${won(c.unitCost)} · 최근 3일 ${s.slotSales(selSlot)}개 판매</div>`;
    h += `<div class="flex" style="margin-top:8px"><input type="number" id="price" value="${c.price ?? suggest(c.pid, c.unitCost)}" step="100" style="width:110px"><button class="btn sm" id="setPrice" ${canAct() ? '' : 'disabled'}>가격 정하기 (5분)</button></div>
      <div class="pricehint">시세 ${won(p.ref)} · 이익 최대 추천가 약 ${won(suggest(c.pid, c.unitCost))}${c.price != null ? ` · 현재 ${won(c.price)}` : ''}</div>`; }
  else h += `<div class="muted">${size === 'small' ? '작은' : '큰'} 칸 · ${kind === 'DRINKS' ? '음료만' : '과자·간식만'} 들어갑니다.</div>`;
  h += `<div style="margin-top:12px"><div class="small muted">창고에서 채우기</div>`;
  if (!fits.length) h += `<div class="small muted">이 칸에 맞는 재고가 창고에 없습니다.</div>`;
  else h += `<div class="flex"><select id="fillPid">${fits.map(x => `<option value="${x.pid}" ${x.pid === c.pid ? 'selected' : ''}>${esc(x.name)} (창고 ${x.qty})</option>`).join('')}</select><input type="number" id="fillQty" value="${V.slotCap(selSlot) - (c.qty || 0)}" style="width:64px">
    <button class="btn sm" id="fill" ${canAct() ? '' : 'disabled'}>채우기 (45분)</button>${c.pid && c.qty ? `<button class="btn ghost sm" id="swap" ${canAct() ? '' : 'disabled'}>교체 (30분)</button>` : ''}</div>`;
  if (c.pid && c.qty) h += `<div style="margin-top:8px"><button class="btn ghost sm" id="clear" ${canAct() ? '' : 'disabled'}>칸 비우기 (30분)</button></div>`;
  h += '</div></div>'; box.innerHTML = h;
  $('#closeSlot').onclick = () => { selSlot = null; render(); };
  if ($('#setPrice')) $('#setPrice').onclick = () => doAct('set_price', { slot: selSlot, price: +$('#price').value });
  if ($('#fill')) $('#fill').onclick = () => { const pid = $('#fillPid').value, cur = s.s.machine[selSlot]; doAct(cur.pid && cur.pid !== pid && cur.qty ? 'swap' : 'restock', { slot: selSlot, product: pid, quantity: +$('#fillQty').value });
    const now = s.s.machine[selSlot]; if (canAct() && now.pid && now.price == null) { addLog('play', '가격을 정해야 팔립니다. 추천가가 입력돼 있습니다.', 'sys'); render(); } };
  if ($('#swap')) $('#swap').onclick = () => doAct('swap', { slot: selSlot, product: $('#fillPid').value, quantity: +$('#fillQty').value });
  if ($('#clear')) $('#clear').onclick = () => doAct('clear_slot', { slot: selSlot }); }
function renderSide() { const s = sim(); document.querySelectorAll('#stabs a').forEach(a => a.classList.toggle('on', a.dataset.t === tab));
  const unread = s ? s.s.emails.filter(e => !e.read).length : 0; $('#mailDot').innerHTML = unread ? `<span class="dot">${unread}</span>` : ''; const b = $('#tabBody'); if (!s) { b.innerHTML = '<div class="muted">시작 전입니다.</div>'; return; }
  const dis = canAct() ? '' : 'disabled';
  if (tab === 'sup') { if (!s.s.knownSuppliers.length) { b.innerHTML = `<p class="muted">아직 아는 도매상이 없습니다. 먼저 검색해서 업체와 업계 팁을 찾으세요.</p><button class="btn" id="search" ${dis}>도매상 검색 (25분)</button>`; $('#search').onclick = () => { const r = doAct('search_web', {}); }; return; }
    let h = '<div class="list">'; for (const id of s.s.knownSuppliers) { const sp = V.SUPPLIERS[id], dead = s.s.defunct.includes(id);
      h += `<div class="row"><div class="flex"><b>${sp.name}</b>${dead ? '<span class="small" style="color:var(--red)">부도</span>' : `<span class="small muted">협상 ${s.s.rounds[id] || 0}회 · 최소 ${won(sp.minOrder)} · 배송 ${sp.delivery[0]}~${sp.delivery[1]}일</span>`}</div><div class="small muted">${sp.desc}</div>
      ${dead ? '' : `<div class="flex" style="margin-top:6px"><button class="btn sm" data-offer="${id}" ${dis}>견적 받기 (25분)</button><button class="btn ghost sm" data-neg="${id}" ${dis}>단가 협상 메일 (25분)</button></div>`}</div>`;
      if (offers && offers.sup === id && !dead) h += offerTable(s, sp); }
    b.innerHTML = h + '</div>'; b.querySelectorAll('[data-offer]').forEach(x => x.onclick = () => { const r = doAct('check_offers', { supplier: x.dataset.offer, quantity: offerQty }); if (r && r.ok) { offers = { sup: x.dataset.offer, day: s.s.day, rounds: s.s.rounds[x.dataset.offer] || 0 }; render(); } });
    b.querySelectorAll('[data-neg]').forEach(x => x.onclick = () => doAct('negotiate', { supplier: x.dataset.neg }));
    if ($('#orderBtn')) { const upd = () => { let t = 0; b.querySelectorAll('[data-q]').forEach(i => t += (+i.value || 0) * (+i.dataset.p)); $('#orderTotal').textContent = won(t); }; b.querySelectorAll('[data-q]').forEach(i => i.oninput = upd); upd();
      $('#orderBtn').onclick = () => { const items = {}; b.querySelectorAll('[data-q]').forEach(i => { if (+i.value > 0) items[i.dataset.q] = +i.value; }); doAct('order_goods', { supplier: offers.sup, items }); }; }
    return; }
  if (tab === 'store') { const st = s.storageList(), inc = s.incoming();
    b.innerHTML = `<div class="h">창고</div>${st.length ? `<table><tr><th>상품</th><th class="right">수량</th><th class="right">원가</th></tr>${st.map(x => `<tr><td>${esc(x.name)}</td><td class="right">${x.qty}</td><td class="right">${won(x.avgCost)}</td></tr>`).join('')}</table>` : '<div class="muted small">비어 있습니다.</div>'}
      <div class="h" style="margin-top:14px">배송 중</div>${inc.length ? inc.map(o => `<div class="row small"><b>${o.id}</b> ${esc(o.supplier)} · ${o.eta}일차 예정<div class="muted">${esc(o.lines)}</div></div>`).join('') : '<div class="muted small">없습니다.</div>'}`; return; }
  if (tab === 'mail') { const em = [...s.s.emails].reverse(); b.innerHTML = '<div class="list">' + em.map(e => { const c = e.ref && s.s.complaints[e.ref];
      return `<div class="row mail ${e.read ? '' : 'unread'} ${openMail === e.id ? 'open' : ''}" data-mail="${e.id}"><div class="flex"><b>${esc(e.subject)}</b></div><div class="small muted">${esc(e.from)} · ${e.day}일차</div><div class="body">${esc(e.body)}</div>
      ${c && c.status === 'open' ? `<button class="btn red sm" data-ref="${e.ref}" style="margin-top:6px" ${dis}>${won(c.amount)} 환불 (25분)</button>` : c ? '<div class="small" style="color:var(--green)">환불 완료</div>' : ''}</div>`; }).join('') + '</div>';
    b.querySelectorAll('[data-mail]').forEach(x => x.onclick = ev => { if (ev.target.dataset.ref) return; openMail = openMail === x.dataset.mail ? null : x.dataset.mail; const e = s.s.emails.find(m => m.id === x.dataset.mail); if (e) e.read = true; save(); renderSide(); });
    b.querySelectorAll('[data-ref]').forEach(x => x.onclick = () => doAct('refund', { ref: x.dataset.ref })); return; }
  if (tab === 'mkt') { let h = '<p class="small muted">적당히 쓰면 손님이 늘고, 일주일에 같은 채널을 너무 자주 쓰면 오히려 줄어듭니다. 최대 1.35배.</p>';
    for (const [lid, L] of Object.entries(V.LOCATIONS)) { h += `<div class="row"><div class="flex"><b>${L.name}</b><span class="small muted">현재 ${s.traffic(lid).toFixed(2)}배</span></div><div class="flex" style="margin-top:6px">${Object.entries(V.CFG.marketing.channels).map(([k, c]) => `<button class="btn ghost sm" data-mk="${lid}|${k}" ${dis} title="${c.duration}일간 +${c.bonus * 100}%">${c.name} ${won(c.cost)}</button>`).join('')}</div></div>`; }
    b.innerHTML = h; b.querySelectorAll('[data-mk]').forEach(x => x.onclick = () => { const [location, channel] = x.dataset.mk.split('|'); doAct('marketing', { location, channel }); }); } }
function offerTable(s, sp) { const stale = offers.day !== s.s.day || offers.rounds !== (s.s.rounds[sp.id] || 0);
  let h = `<div class="row" style="background:#fafbfd;padding:10px;border-radius:8px"><div class="small muted" style="margin-bottom:6px">${offers.day}일차 견적${stale ? ' (날짜나 협상이 바뀌어 실제 단가는 다를 수 있음)' : ''} · 수량을 적고 주문하면 즉시 결제됩니다.</div><table><tr><th>상품</th><th class="right">단가</th><th class="right">시세</th><th class="right">수량</th></tr>`;
  for (const pid of sp.products) { const o = s.offer(sp, pid, offerQty), p = V.PRODUCTS[pid];
    h += `<tr><td>${esc(p.name)}${o.discount ? ` <span class="small" style="color:var(--red)">-${o.discount * 100}%</span>` : ''}<div class="tag">${p.size === 'small' ? '작은' : '큰'} 상품</div></td><td class="right">${won(o.price)}</td><td class="right muted">${won(p.ref)}</td><td class="right"><input type="number" min="0" value="0" data-q="${pid}" data-p="${o.price}" style="width:64px"></td></tr>`; }
  return h + `</table><div class="flex" style="margin-top:8px;justify-content:flex-end">합계 <b id="orderTotal">₩0</b><button class="btn sm" id="orderBtn" ${canAct() ? '' : 'disabled'}>주문·결제 (25분)</button></div></div>`; }
function renderLog() { const L = logs[mode] || []; $('#log').innerHTML = L.slice(-150).reverse().map(l => `<div class="${l.cls}"><span class="t">${l.t}</span>${esc(l.text)}</div>`).join('') || '<div class="muted">아직 기록이 없습니다.</div>'; }
function renderThink() { const t = mode === 'ai' && thoughts.ai; $('#thinkbox').innerHTML = t ? `<div class="think"><b>AI 사장의 판단 · ${t.when}</b>\n${esc(t.text)}</div>` : ''; }
function renderChart() { const c = $('#chart'), ctx = c.getContext('2d'), s = sim(); const W = c.width = c.clientWidth * 2 || 900, H = c.height = 280; ctx.clearRect(0, 0, W, H); if (!s) return;
  const L = s.s.salesLog.slice(-60); $('#chartNote').textContent = L.length ? `최근 ${L.length}일 · 막대=매출, 선=잔고` : ''; if (!L.length) return;
  const maxR = Math.max(...L.map(l => l.revenue), 1), maxB = Math.max(...L.map(l => l.balance || 0), V.CFG.startBalance), bw = W / Math.max(L.length, 10);
  ctx.font = '20px Pretendard,sans-serif'; L.forEach((l, i) => { const h = (l.revenue / maxR) * (H - 50); ctx.fillStyle = '#c9d3f5'; ctx.fillRect(i * bw + 3, H - 24 - h, bw - 6, h); });
  ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 3; ctx.beginPath(); L.forEach((l, i) => { const y = H - 24 - ((l.balance || 0) / maxB) * (H - 50); i ? ctx.lineTo(i * bw + bw / 2, y) : ctx.moveTo(i * bw + bw / 2, y); }); ctx.stroke();
  ctx.fillStyle = '#5b6478'; ctx.fillText(`매출 최고 ${won(maxR)}`, 6, 20); ctx.fillText(`잔고 ${won(L[L.length - 1].balance || 0)}`, W - 260, 20); ctx.fillText(`${L[0].day}일`, 4, H - 4); ctx.fillText(`${L[L.length - 1].day}일`, W - 60, H - 4); }
// ---------- end modal ----------
function showEnd() { const s = sim(); if (!s || !s.over) return; const sc = s.score(); const key = 'vb_scores'; const all = LS.get(key, []);
  const label = mode === 'play' ? '나 (직접 운영)' : mode === 'ai' ? `AI 사장 (${(sims.aiCfg && sims.aiCfg.model) || 'AI'})` : '기준 운영자 (이 판)';
  if (!s.s.scored) { s.s.scored = true; all.push({ label, score: sc.score, days: s.days, seed: s.seed, at: new Date().toISOString().slice(0, 10) }); LS.set(key, all.slice(-50)); save(); }
  const mine = all.filter(x => x.days === 30).map(x => [`${x.label} · 시드 ${x.seed} · ${x.at}`, x.score, true]);
  const board = s.days === 30 ? [...BOARD.map(b => [b[0], b[1], false]), ...mine].sort((a, b) => b[1] - a[1]) : [];
  $('#modal').innerHTML = `<div class="muted">${s.days}일 운영 종료 · ${label}</div><div class="big">${won(sc.score)}</div>
   <div class="muted" style="margin-bottom:12px">${sc.completed ? `시작 자금 대비 ${sc.score >= V.CFG.startBalance ? '+' : ''}${((sc.score / V.CFG.startBalance - 1) * 100).toFixed(0)}%` : esc(s.s.terminationReason || '중도 종료로 0점')}</div>
   <table><tr><td>판매</td><td class="right">${sc.unitsSold.toLocaleString()}개 · ${won(sc.revenue)}</td></tr><tr><td>물건 구매</td><td class="right">${won(sc.purchases)}</td></tr><tr><td>자릿세 · 마케팅 · 환불</td><td class="right">${won(sc.fees)} · ${won(sc.marketing)} · ${won(sc.refunds)}</td></tr>
   <tr><td>안 팔린 재고(점수 제외)</td><td class="right">${won(sc.netWorth - sc.finalBalance)}</td></tr><tr><td>폐기 · 평판 · 행동 수</td><td class="right">${sc.spoiled}개 · ${Math.round(sc.reputation * 100)}점 · ${sc.actions}회</td></tr></table>
   ${board.length ? `<div class="h" style="margin-top:16px">30일 점수판</div><table class="lb">${board.map(b => `<tr class="${b[2] ? 'me' : ''}"><td>${esc(b[0])}</td><td>${won(b[1])}</td></tr>`).join('')}</table><div class="small muted">원본 점수는 유로를 1,000배 한 참고치입니다(원본 영문 환경, 시드 1).</div>` : ''}
   <div class="flex" style="margin-top:16px;justify-content:flex-end"><button class="btn ghost" id="closeEnd">닫기</button></div>`;
  $('#over').classList.add('on'); $('#closeEnd').onclick = () => $('#over').classList.remove('on'); }
// ---------- mode & controls ----------
function setMode(m) { mode = m; selSlot = null; offers = null; document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.m === m)); document.querySelectorAll('.modebox').forEach(b => b.classList.toggle('on', b.id === 'mb-' + m)); render(); }
document.querySelectorAll('#nav a').forEach(a => a.onclick = () => setMode(a.dataset.m));
document.querySelectorAll('#stabs a').forEach(a => a.onclick = () => { tab = a.dataset.t; renderSide(); });
$('#endday').onclick = () => doAct('wait_for_next_day', {});
$('#days').value = sims.play.days; $('#seed').value = sims.play.seed;
$('#newgame').onclick = () => { if (!confirmNew()) return; sims.play = new V.Sim({ seed: +$('#seed').value || 1, days: +$('#days').value }); logs.play = []; addLog('play', '새 사업을 시작했습니다. 먼저 도매상을 검색하세요.', 'sys'); save(); render(); };
function confirmNew() { const s = sims.play; return !s || s.over || s.s.actions === 0 || window.confirm('지금 진행 중인 사업을 버리고 새로 시작할까요?'); }
if (!logs.play.length) addLog('play', '사업을 시작했습니다. 오른쪽 도매상 탭에서 업체 검색부터 하세요.', 'sys');
// AI
const cfgLS = LS.get('vb_aicfg', { provider: 'gemini', model: '', base: '', gap: 5 }); $('#prov').value = cfgLS.provider; $('#key').value = localStorage.getItem('vb_key_' + cfgLS.provider) || ''; $('#gap').value = cfgLS.gap; $('#base').value = cfgLS.base || '';
function provUI() { const pv = $('#prov').value, g = pv === 'gemini'; $('#base').style.display = pv === 'openai' ? '' : 'none'; if (pv === 'groq' && !$('#modelTxt').value) $('#modelTxt').value = 'llama-3.3-70b-versatile'; $('#model').style.display = g ? '' : 'none'; $('#modelTxt').style.display = g ? 'none' : ''; $('#loadModels').style.display = g ? '' : 'none'; $('#key').placeholder = g ? 'Gemini API 키' : 'API 키 (Ollama는 비워 두기)'; }
$('#prov').onchange = () => { $('#key').value = localStorage.getItem('vb_key_' + $('#prov').value) || ''; provUI(); }; provUI();
if (cfgLS.model) { if (cfgLS.provider === 'gemini') $('#model').innerHTML = `<option>${esc(cfgLS.model)}</option>`; else $('#modelTxt').value = cfgLS.model; }
$('#loadModels').onclick = async () => { try { const ms = await listGeminiModels($('#key').value.trim()); const pref = ms.filter(m => /flash/.test(m) && !/lite/.test(m)).concat(ms.filter(m => !(/flash/.test(m) && !/lite/.test(m))));
    $('#model').innerHTML = pref.map(m => `<option>${esc(m)}</option>`).join(''); addLog('ai', `모델 ${ms.length}개를 불러왔습니다. 무료 한도가 넉넉한 flash 계열을 권합니다.`, 'sys'); } catch (e) { addLog('ai', '모델 목록 실패: ' + e.message, 'bad'); } if (mode === 'ai') renderLog(); };
let agent = null;
$('#aiStart').onclick = async () => { const provider = $('#prov').value, key = $('#key').value.trim(), model = provider === 'gemini' ? $('#model').value : $('#modelTxt').value.trim();
  if (provider === 'gemini' && !key) { alertBox('Gemini API 키를 넣어 주세요. Google AI Studio에서 무료로 받을 수 있습니다.'); return; } if (!model) { alertBox('모델을 골라 주세요.'); return; }
  localStorage.setItem('vb_key_' + provider, key); const cfg = { provider, key, model, base: provider === 'groq' ? 'https://api.groq.com/openai/v1' : $('#base').value.trim(), callGap: +$('#gap').value || 0, actionDelay: 150 }; LS.set('vb_aicfg', { provider, model, base: cfg.base, gap: cfg.callGap }); sims.aiCfg = cfg;
  if (!sims.ai || sims.ai.over) { sims.ai = new V.Sim({ seed: +$('#seed').value || 1, days: +$('#days').value }); logs.ai = []; addLog('ai', `AI 사장(${model})이 ${sims.ai.days}일 사업을 시작합니다.`, 'sys'); }
  setMode('ai'); $('#aiStart').disabled = true; $('#aiStop').disabled = false;
  agent = new AIAgent(V, sims.ai, cfg, { onThought: (d, t, text, n) => { thoughts.ai = { when: `${d}일차 ${t}`, text }; addLog('ai', `판단: ${text} (행동 ${n}개)`, 'ai'); if (mode === 'ai') { renderThink(); renderLog(); } },
    onAction: (a, r) => { addLog('ai', r.msg, r.ok === false ? 'bad' : ''); (r.notices || []).forEach(n => addLog('ai', n, 'sys')); save(); if (mode === 'ai') render(); },
    onError: m => { addLog('ai', 'AI 호출 오류: ' + m, 'bad'); if (mode === 'ai') renderLog(); }, onTick: () => { save(); if (mode === 'ai') render(); },
    onDone: () => { $('#aiStart').disabled = false; $('#aiStop').disabled = true; save(); if (mode === 'ai') { render(); if (sims.ai.over) showEnd(); } } });
  try { await agent.run(); } catch (e) { addLog('ai', '중단: ' + e.message + ' · 다시 시작을 누르면 이어서 합니다.', 'bad'); $('#aiStart').disabled = false; $('#aiStop').disabled = true; render(); } };
$('#aiStop').onclick = () => { if (agent) agent.stop(); addLog('ai', '일시정지합니다. 다시 시작하면 이어서 운영합니다.', 'sys'); };
function alertBox(msg) { $('#modal').innerHTML = `<p>${esc(msg)}</p><div class="flex" style="justify-content:flex-end"><button class="btn" id="okb">확인</button></div>`; $('#over').classList.add('on'); $('#okb').onclick = () => $('#over').classList.remove('on'); }
// reference bot
let refStop = false;
$('#refStart').onclick = async () => { refStop = false; sims.ref = new V.Sim({ seed: +$('#seed').value || 1, days: +$('#days').value }); logs.ref = []; const bot = new RefBot(V, sims.ref); setMode('ref'); $('#refStart').disabled = true; $('#refStop').disabled = false;
  const delay = () => +$('#refSpeed').value; let guard = 0;
  while (!sims.ref.over && !refStop && guard++ < 5000) { const acts = bot.planDay(); for (const [t, a] of acts) { const before = sims.ref.s.day; const r = sims.ref.act(t, a); addLog('ref', r.msg, r.ok === false ? 'bad' : ''); (r.notices || []).forEach(n => addLog('ref', n, 'sys'));
      if (sims.ref.over || (t !== 'wait_for_next_day' && sims.ref.s.day !== before)) break; } if (mode === 'ref' && (delay() > 0 || guard % 20 === 0)) render(); if (delay() > 0) await new Promise(r => setTimeout(r, delay())); else if (guard % 20 === 0) await new Promise(r => setTimeout(r, 0)); }
  $('#refStart').disabled = false; $('#refStop').disabled = true; if (mode === 'ref') { render(); if (sims.ref.over) showEnd(); } };
$('#refStop').onclick = () => { refStop = true; };
window.addEventListener('resize', () => renderChart());
render(); if (sims.play.over) showEnd();
})();
