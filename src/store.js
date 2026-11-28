/* 상태·시간·슬롯·시드 데이터 */
const Store = (() => {
  const pad = n => String(n).padStart(2, '0');
  const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const ts = (date, time) => { const [y, m, d] = date.split('-').map(Number); const [h, mi] = time.split(':').map(Number); return new Date(y, m - 1, d, h, mi); };
  const addMin = (time, min) => { const [h, m] = time.split(':').map(Number); const t = h * 60 + m + min; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const dateLabel = date => { const d = ts(date, '00:00'); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`; };

  const OPEN = '09:30', CLOSE = '23:00', BREAK_FROM = '11:30', BREAK_TO = '15:00'; // 일반 회원 브레이크(선수부 훈련)
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

  function weekdays(now, n) {
    const out = []; const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    while (out.length < n) { if (d.getDay() >= 1 && d.getDay() <= 5) out.push(dstr(d)); d.setDate(d.getDate() + 1); }
    return out;
  }
  /* 오늘부터 거꾸로 n번째 평일. 지난 기록도 체육관 운영일(월~금)에만 생기게 한다. */
  function weekdayAgo(now, n) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    while (n > 0) { d.setDate(d.getDate() - 1); if (d.getDay() >= 1 && d.getDay() <= 5) n--; }
    return d;
  }
  const slotKey = (gymId, date, start) => `${gymId}|${date}|${start}`;
  const ACTIVE = ['requested', 'accepted', 'confirmed', 'ready'];

  function slotsFor(state, gymId, date, now) {
    const out = []; const dow = ts(date, '00:00').getDay();
    if (dow < 1 || dow > 5) return out;
    for (let t = toMin(OPEN); t + 30 <= toMin(CLOSE); t += 30) {
      const start = `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
      if (t >= toMin(BREAK_FROM) && t < toMin(BREAK_TO)) continue;
      const key = slotKey(gymId, date, start);
      let st = 'free';
      if (ts(date, start) < new Date(now.getTime() + 2 * 3600000)) st = 'past';
      else if (state.closed.includes(key) || (state.gyms.find(g => g.id === gymId) || {}).status === 'suspended') st = 'closed';
      else if (state.bookings.some(b => ACTIVE.includes(b.status) && slotKey(b.gymId, b.date, b.start) === key) || (state.opens || []).some(o => slotKey(o.gymId, o.date, o.start) === key)) st = 'taken'; // 열린 자리도 링 시간을 잡고 있다
      out.push({ start, end: addMin(start, 30), state: st, key });
    }
    return out;
  }

  const nextId = (state, p) => `${p}${++state.seq}`;
  function notify(state, uid, text, now) { state.notes.unshift({ id: nextId(state, 'n'), uid, text, at: now.toISOString(), read: false }); }

  /* blankMe: 내 데이터(프로필·레벨·예약·기록)만 비우고 다른 회원·체육관·행사·운영 예시는 그대로 둔다 */
  function seed(now, withHistory, blankMe) {
    const d = weekdays(now, 12);
    const U = (id, nick, gender, weight, years, level, gymId, region, intensityMax, extra) => Object.assign({ id, nick, gender, weight, years, level, verified: true, gymId, region, intensityMax, sparCount: 0, strikes: 0, bannedUntil: null, guideOk: false, consents: consentDefaults(true) }, extra || {});
    const users = [
      U('me', '하늘', 'M', 68, 2, 3, 'g1', '성동', 2),
      U('u1', '서연', 'F', 52, 1, 2, 'g1', '성동', 1),
      U('u2', '지우', 'F', 55, 2, 3, 'g1', '성동', 2),
      U('u3', '하은', 'F', 57, 3, 3, 'g2', '성동', 2),
      U('u4', '유나', 'F', 60, 4, 4, 'g2', '성동', 3, { guideOk: true }),
      U('u5', '다인', 'F', 61, 5, 4, 'g1', '성동', 3, { guideOk: true }),
      U('u6', '소율', 'F', 64, 2, 3, 'g3', '중구', 2),
      U('u7', '도현', 'M', 66, 2, 3, 'g1', '성동', 2),
      U('u8', '민재', 'M', 70, 3, 3, 'g1', '성동', 3),
      U('u9', '준서', 'M', 71, 4, 4, 'g2', '성동', 3, { guideOk: true }),
      U('u10', '시우', 'M', 75, 1, 2, 'g3', '중구', 1),
      U('u11', '건우', 'M', 79, 5, 4, 'g2', '성동', 3),
      U('u12', '태민', 'M', 83, 3, 3, 'g1', '성동', 2),
      U('u13', '현우', 'M', 88, 4, 4, 'g3', '중구', 3),
      U('u14', '지호', 'M', 64, 0, 1, 'g2', '성동', 1, { verified: false }),
      U('u15', '은찬', 'M', 69, 2, 3, 'g3', '중구', 2),
      U('u16', '라온', 'M', 72, 3, 3, 'g2', '성동', 2),
      // 청소년 회원(만 15~18세): 청소년끼리만 매칭된다
      U('u17', '도윤', 'M', 66, 2, 3, 'g1', '성동', 2, { ageGroup: 'youth' }),
      U('u18', '서진', 'M', 70, 2, 3, 'g1', '성동', 2, { ageGroup: 'youth' }),
      U('u19', '하린', 'F', 54, 2, 3, 'g1', '성동', 2, { ageGroup: 'youth' }),
    ];
    users[0].consents.sensitive = false; // 시연: 나는 아직 건강정보 처리에 동의하지 않은 상태로 시작
    if (blankMe) Object.assign(users[0], { nick: '', gender: '', ageGroup: '', weight: null, years: null, level: 0, verified: false, profileDone: false, intensityMax: 2 });
    else users[0].profileDone = true;
    const state = {
      version: 1, mode: blankMe ? 'blank' : 'example', seq: 100, meId: 'me', role: 'user', offsetMs: 0,
      users,
      gyms: [
        { id: 'g1', name: '왕십리 예시복싱', region: '성동', addr: '서울 성동구 (예시 주소)', coachId: 'c1' },
        { id: 'g2', name: '옥수 예시복싱', region: '성동', addr: '서울 성동구 (예시 주소)', coachId: 'c2' },
        { id: 'g3', name: '을지로 예시복싱', region: '중구', addr: '서울 중구 (예시 주소)', coachId: 'c3' },
      ],
      coaches: [
        { id: 'c1', nick: '김 코치', gymId: 'g1', region: '성동', isCoach: true },
        { id: 'c2', nick: '박 코치', gymId: 'g2', region: '성동', isCoach: true },
        { id: 'c3', nick: '최 코치', gymId: 'g3', region: '중구', isCoach: true },
        // 협약 협회가 섭외한 지도선수(선수·선수 출신). 체육관 코치처럼 지도 스파링을 맡는다
        { id: 'c4', nick: '정 선수', gymId: 'g1', region: '성동', isCoach: true, assoc: true },
        { id: 'c5', nick: '윤 선수', gymId: 'g3', region: '중구', isCoach: true, assoc: true },
      ],
      // 주심은 협약 협회에 등록된 심판이 맡는다(예시)
      referees: [
        { id: 'r1', name: 'A', regions: ['성동'], cert: '협회 등록 심판(예시)' },
        { id: 'r2', name: 'B', regions: ['성동', '중구'], cert: '협회 등록 심판(예시)' },
        { id: 'r3', name: 'C', regions: ['중구'], cert: '협회 등록 심판(예시)' },
      ],
      // 협약 협회와 함께 여는 연 2회 토너먼트(예시 일정). 결과는 협회 공식 기록으로 관리하고 앱의 스파링 기록·레벨에는 넣지 않는다
      tournaments: [
        { id: 't1', title: '2027 상반기 생활체육 복싱 토너먼트', host: '지역 복싱협회(예시) 주관 · K-복서 공동 운영', date: '2027-05-22', place: '구민체육관 (예시)', deadline: '2027-04-30', capacity: 64, fee: 30000, open: true, applicants: [{ uid: 'u8', div: '일반부 남자 · 중급' }, { uid: 'u2', div: '일반부 여자 · 중급' }, { uid: 'u9', div: '일반부 남자 · 상급·선수급' }, { uid: 'u18', div: '청소년부 남자 · 중급' }] },
        { id: 't2', title: '2027 하반기 생활체육 복싱 토너먼트', host: '지역 복싱협회(예시) 주관 · K-복서 공동 운영', date: '2027-11-20', place: '구민체육관 (예시)', deadline: '2027-10-29', capacity: 64, fee: 30000, open: false, applicants: [] },
      ],
      levelStd: LEVEL_STD_COPY(), guideReviews: [],
      closed: [], bookings: [], opens: [], ledger: [], incidents: [], notes: [], reports: [], pending: [],
      verifyReqs: [
        { id: 'v1', uid: 'u14', from: 1, to: 2, note: '입문 클래스 3회 수료', status: 'pending' },
      ],
      events: [
        { id: 'e1', gymId: 'g1', kind: 'women', title: '여성 스파링 데이', date: d[4], start: '19:00', rings: 1, capacity: 8, fee: 0, applicants: ['u2', 'u5', 'u6'], bracket: null, refereeIds: [] },
        { id: 'e2', gymId: 'g2', kind: 'open', band: 'mid', title: '중급 스파링 데이', date: d[6], start: '19:30', rings: 1, capacity: 10, fee: 0, applicants: ['u8', 'u12', 'u15', 'u16', 'u7'], bracket: null, refereeIds: [] },
        { id: 'e3', gymId: 'g1', kind: 'heavy', title: '헤비급 스파링 데이 (81kg 이상)', date: d[8], start: '20:00', rings: 1, capacity: 6, fee: 0, applicants: ['u13'], bracket: null, refereeIds: [] },
        { id: 'e4', gymId: 'g2', kind: 'open', band: 'low', title: '입문·초급 스파링 데이', date: d[5], start: '19:00', rings: 1, capacity: 8, fee: 0, applicants: ['u1', 'u10'], guides: [], bracket: null, refereeIds: [] },
        { id: 'e5', gymId: 'g3', kind: 'open', band: 'high', title: '상급 스파링 데이', date: d[7], start: '20:00', rings: 1, capacity: 8, fee: 0, applicants: ['u4', 'u5'], bracket: null, refereeIds: [] },
        { id: 'e6', gymId: 'g1', kind: 'youth', title: '청소년 스파링 데이', date: d[6], start: '18:00', rings: 1, capacity: 8, fee: 0, applicants: ['u17', 'u18'], bracket: null, refereeIds: [] },
      ],
      dates: d,
    };
    // 데모용 예약 하나: 다른 이용자가 이미 잡은 슬롯
    state.bookings.push({ id: 'b1', kind: 'match', aId: 'u8', bId: 'u7', gymId: 'g1', date: d[1], start: '19:00', intensity: 2, status: 'confirmed', consent: { u8: true, u7: true }, gear: { u8: true, u7: true }, paid: { u8: 20000, u7: 20000 }, refereeId: 'r1', checkIn: {}, report: {}, createdAt: now.toISOString() });
    state.ledger.push({ id: 'l1', bookingId: 'b1', uid: 'u8', amount: 20000, type: 'deposit' }, { id: 'l2', bookingId: 'b1', uid: 'u7', amount: 20000, type: 'deposit' });
    // 다른 회원이 열어 둔 자리(상대 모집 중). 조건이 맞는 회원이 신청하면 수락을 기다리지 않고 바로 상대가 정해진다 (두 모드 공통)
    const at = now.toISOString();
    state.opens.push(
      { id: 'o1', uid: 'u16', gymId: 'g2', date: d[2], start: '21:00', intensity: 2, gap: 5, createdAt: at },
      { id: 'o2', uid: 'u2', gymId: 'g1', date: d[4], start: '18:00', intensity: 2, gap: 5, createdAt: at },
      { id: 'o3', uid: 'u9', gymId: 'g2', date: d[3], start: '20:30', intensity: 3, gap: 5, createdAt: at });
    addGuidedHistory(state, now); // 다른 회원들의 지도 스파링 기록과 후기 (두 모드 공통)
    if (withHistory && !blankMe) addHistory(state, now);
    return state;
  }
  const LEVEL_STD_COPY = () => (typeof Core !== 'undefined' ? Core : require('./core.js')).LEVEL_STD.map(r => r.slice());
  const opensOf = state => state.opens || (state.opens = []); // 예전에 저장된 상태에는 없을 수 있다
  const toursOf = state => state.tournaments || (state.tournaments = []);
  const levelStdOf = state => state.levelStd || (state.levelStd = LEVEL_STD_COPY());
  /* 시연용: 다른 회원이 받은 지도 스파링과 지도자 후기. 지도자 카드에 후기 요약이 보이게 한다. */
  function addGuidedHistory(state, now) {
    const rows = [ // [평일 기준 며칠 전, 배우는 사람, 지도자, 설명, 강도, 다시, 한 줄 후기]
      [3, 'u1', 'u5', true, true, true, '가드 올리는 법을 천천히 다시 보여 주셔서 좋았어요'],
      [6, 'u1', 'u5', true, true, true, ''],
      [8, 'u1', 'c1', true, true, false, '설명은 좋았는데 시간이 조금 짧았어요'],
      [4, 'u10', 'u9', true, false, false, '중간에 강도가 조금 세졌어요'],
      [7, 'u10', 'u9', true, true, true, '거리 재는 법을 알려 주셔서 도움이 됐습니다'],
      [5, 'u10', 'c3', true, true, true, ''],
    ];
    rows.forEach(([ago, learner, guide, clear, kept, again, comment], i) => {
      const d = weekdayAgo(now, ago); const gym = (user(state, guide) || {}).gymId || 'g1';
      d.setHours(18, 35 + i * 3); // 리포트·후기를 남긴 시각(스파링이 끝난 직후)
      const b = { id: 'gh' + (i + 1), kind: 'guided', aId: learner, bId: guide, gymId: gym, date: dstr(d), start: '18:00', intensity: 1, status: 'done', consent: { [learner]: true, [guide]: true }, gear: { [learner]: true, [guide]: true }, paid: { [learner]: 20000 }, refereeId: null, needsReferee: false, checkIn: {}, report: {}, createdAt: d.toISOString() };
      b.report[learner] = { manner: 5, control: kept ? 5 : 3, skill: null, intensityFelt: kept ? 1 : 2, injured: false, injurySkipped: false, injuryNote: '', at: d.toISOString() };
      state.bookings.push(b); state.ledger.push({ id: 'lg' + i, bookingId: b.id, uid: learner, amount: 20000, type: 'deposit' }, { id: 'lgr' + i, bookingId: b.id, uid: learner, amount: 20000, type: 'return' }); // 끝난 스파링이라 보증금은 돌려줌
      state.guideReviews.push({ id: 'gr' + (i + 1), guideId: guide, bookingId: b.id, from: learner, clear, kept, again, comment, hidden: false, at: d.toISOString() });
    });
  }
  /* 시연용 지난 기록: 내가 이미 3번 스파링한 상태로 시작해 기록 화면이 비어 보이지 않게 한다 */
  function addHistory(state, now) {
    const past = [[2, 'u7', 'same', 'same'], [4, 'u8', 'same', 'higher'], [6, 'u7', 'same', 'same']]; // 평일 기준 며칠 전
    past.forEach(([ago, opp, skillMe, skillOpp], i) => {
      const d = weekdayAgo(now, ago); const date = dstr(d); const start = ['19:00', '20:00', '21:00'][i];
      d.setHours(19 + i, 40);
      const b = { id: 'h' + (i + 1), kind: 'match', aId: 'me', bId: opp, gymId: 'g1', date, start, intensity: 2, status: 'done', consent: { me: true, [opp]: true }, gear: { me: true, [opp]: true }, paid: { me: 20000, [opp]: 20000 }, refereeId: 'r1', needsReferee: false, checkIn: {}, report: {}, createdAt: d.toISOString() };
      const rep = (skill, manner, control) => ({ manner, control, skill, intensityFelt: 2, injured: false, injuryNote: '', at: d.toISOString() });
      b.report.me = rep(skillMe, 5, 4); b.report[opp] = rep(skillOpp, 4, 5);
      state.bookings.push(b);
      state.reports.push({ bookingId: b.id, from: 'me', to: opp, ...b.report.me }, { bookingId: b.id, from: opp, to: 'me', ...b.report[opp] });
      ['me', opp].forEach((x, k) => state.ledger.push({ id: `lh${i}${k}`, bookingId: b.id, uid: x, amount: 20000, type: 'deposit' }, { id: `lhr${i}${k}`, bookingId: b.id, uid: x, amount: 20000, type: 'return' })); // 두 사람 모두 보증금을 맡겼다가 돌려받음
    });
    state.users.find(u => u.id === 'me').sparCount = 3;
    // 앞으로 예정된 확정 예약 1건, 받은 요청 1건
    const d2 = state.dates[2], d3 = state.dates[3];
    state.bookings.push(
      { id: 'h4', kind: 'match', aId: 'me', bId: 'u8', gymId: 'g1', date: d2, start: '20:00', intensity: 2, status: 'confirmed', consent: { me: true, u8: true }, gear: { me: true, u8: true }, paid: { me: 20000, u8: 20000 }, refereeId: 'r1', needsReferee: false, checkIn: {}, report: {}, createdAt: now.toISOString() },
      { id: 'h5', kind: 'match', aId: 'u16', bId: 'me', gymId: 'g2', date: d3, start: '19:30', intensity: 2, status: 'requested', consent: {}, gear: {}, paid: {}, refereeId: null, needsReferee: false, checkIn: {}, report: {}, createdAt: now.toISOString() });
    state.ledger.push({ id: 'lh4', bookingId: 'h4', uid: 'me', amount: 20000, type: 'deposit' }, { id: 'lh5', bookingId: 'h4', uid: 'u8', amount: 20000, type: 'deposit' });
  }

  /* 동의 항목. 필수 3개는 가입 때 받은 것으로 가정하고, 건강정보(민감정보)와 알림 수신은 선택 */
  const consentDefaults = sensitive => ({ terms: true, privacy: true, gymShare: true, sensitive: !!sensitive, marketing: false });
  const consentsOf = u => u.consents || (u.consents = consentDefaults(false));
  const clock = state => new Date(Date.now() + (state.offsetMs || 0));
  const user = (state, id) => state.users.find(u => u.id === id) || state.coaches.find(c => c.id === id);
  const gym = (state, id) => state.gyms.find(g => g.id === id);
  /* 보증금 요약: 맡김(deposit) − 반환(return) − 미반환(forfeit) = 지금 맡아 둔 금액 */
  function depositSummary(state, bookings) {
    const ids = new Set(bookings.map(b => b.id)); const led = state.ledger.filter(l => ids.has(l.bookingId));
    const sum = t => led.filter(l => l.type === t).reduce((s, l) => s + l.amount, 0);
    const held = sum('deposit'), returned = sum('return'), forfeited = sum('forfeit');
    return { held, returned, forfeited, holding: held - returned - forfeited };
  }

  return { depositSummary, toursOf, opensOf, weekdayAgo, levelStdOf, consentDefaults, consentsOf, addHistory, pad, dstr, ts, addMin, dateLabel, weekdays, slotKey, slotsFor, nextId, notify, seed, clock, user, gym, ACTIVE, BREAK_FROM, BREAK_TO, OPEN, CLOSE, toMin };
})();
if (typeof module !== 'undefined') module.exports = Store;
