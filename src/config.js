// 게임 데이터(장비 · 눈사람 · 스테이지 · 경제). 밸런스 조정은 이 파일에서만 한다.

export const WEAPONS = {
  kick: {
    id: 'kick', name: '발차기', icon: '🥾', price: 0, tier: 1,
    tag: '밀어서 볼링', desc: '맞은 눈덩이가 통째로 날아가 뒤의 눈사람을 덮쳐요.',
    special: '회오리 돌려차기', dmg: 14, wind: 0.075, recover: 0.2, reach: 1.45,
    mode: 'launch', launch: 15, push: 5.5, weight: 0.45,
  },
  bat: {
    id: 'bat', name: '야구방망이', icon: '🏏', price: 160, tier: 2,
    tag: '휩쓸어 홈런', desc: '옆으로 크게 휘둘러 나란히 선 눈사람을 한 번에! 머리를 치면 홈런.',
    special: '그랜드슬램', dmg: 21, wind: 0.095, recover: 0.24, reach: 1.75,
    mode: 'sweep', launch: 23, push: 6.5, arc: 2.5, weight: 0.55,
  },
  hammer: {
    id: 'hammer', name: '사탕망치', icon: '🔨', price: 620, tier: 3,
    tag: '내리찍어 지진', desc: '느리지만 땅까지 울려요. 충격파가 주변을 띄우고 얼음도 박살.',
    special: '대지진', dmg: 48, wind: 0.2, recover: 0.44, reach: 2.0,
    mode: 'slam', launch: 6, push: 3, radius: 2.45, weight: 1,
  },
  cannon: {
    id: 'cannon', name: '눈꽃대포', icon: '🎆', price: 1500, tier: 4,
    tag: '누르면 연사', desc: '꾹 누르면 오너먼트 탄을 쏟아내요. 다섯 번째 탄은 폭발탄!',
    special: '폭죽 융단폭격', dmg: 24, wind: 0.02, recover: 0.12, reach: 99,
    mode: 'shoot', launch: 30, push: 2.5, radius: 1.2, weight: 0.3, auto: true,
  },
  sled: {
    id: 'sled', name: '루돌프 썰매', icon: '🛷', price: 3400, tier: 5,
    tag: '올라타고 돌진', desc: '썰매를 타고 줄지은 눈사람을 끝까지 뚫고 지나가요.',
    special: '산타 편대 비행', dmg: 60, wind: 0.05, recover: 0.9, reach: 0,
    mode: 'ram', launch: 17, push: 9, width: 1.15, weight: 0.85,
  },
  globe: {
    id: 'globe', name: '오로라 스노우볼', icon: '🔮', price: 0, tier: 6, hidden: true,
    tag: '빨아들여 폭발', desc: '중력 소용돌이가 모두를 한 점으로 끌어모은 뒤 터뜨려요.',
    special: '초신성', dmg: 180, wind: 0.12, recover: 0.4, reach: 99,
    mode: 'well', launch: 16, push: 0, radius: 5.8, weight: 0.9,
  },
};
export const WEAPON_ORDER = ['kick', 'bat', 'hammer', 'cannon', 'sled', 'globe'];
export const MAX_LEVEL = 10;

export const upgradeCost = (id, lvl) => {
  const base = { kick: 45, bat: 80, hammer: 190, cannon: 340, sled: 620, globe: 950 }[id];
  return Math.round((base * Math.pow(1.42, lvl)) / 5) * 5;
};
export const levelDamage = (lvl) => 1 + lvl * 0.2;

export const PERKS = {
  pocket: { name: '두둑한 주머니', icon: '🧦', desc: '코인 획득 +12%', max: 5, cost: (l) => Math.round(110 * Math.pow(1.85, l) / 5) * 5 },
  mitten: { name: '뜨끈한 벙어리장갑', icon: '🧤', desc: '콤보 유지 시간 +0.4초', max: 5, cost: (l) => Math.round(90 * Math.pow(1.8, l) / 5) * 5 },
  clover: { name: '행운의 겨우살이', icon: '🌿', desc: '치명타 확률 +4%', max: 5, cost: (l) => Math.round(130 * Math.pow(1.85, l) / 5) * 5 },
};

// 공 하나의 [반지름, 체력]. 아래 → 위 순서.
export const TYPES = {
  kid:    { name: '꼬마 눈사람', balls: [[0.40, 9], [0.28, 6]], coins: 4, mat: 0, hats: ['none', 'beanie', 'santa'] },
  normal: { name: '눈사람', balls: [[0.52, 20], [0.39, 13], [0.29, 8]], coins: 7, mat: 0, hats: ['tophat', 'santa', 'beanie', 'bucket'] },
  tall:   { name: '꺽다리 눈사람', balls: [[0.52, 24], [0.43, 18], [0.36, 13], [0.28, 9]], coins: 11, mat: 0, hats: ['tophat', 'santa'] },
  ice:    { name: '얼음 눈사람', balls: [[0.52, 62], [0.40, 44], [0.30, 28]], coins: 16, mat: 1, hats: ['crown', 'none'] },
  gift:   { name: '선물 눈사람', balls: [[0.48, 18], [0.37, 14], [0.28, 9]], coins: 45, mat: 2, hats: ['gift'], hop: true },
  bomb:   { name: '폭죽 눈사람', balls: [[0.48, 16], [0.34, 9]], coins: 9, mat: 3, hats: ['fuse'], explode: true },
};

const boss = (name, hp, coins, mat, scale, hat, opt = {}) => ({ name, hp, coins, mat, scale, hat, throwEvery: 5, minions: 'kid', ...opt });

export const STAGES = [
  {
    id: 0, name: '우리 집 앞마당', sub: '트리를 치면 눈이 와르르!', hp: 1, coin: 1, friction: 1, gravity: 1, par: 45, comboGoal: 15, lob: 9,
    waves: [
      { f: 'trio', mix: { kid: 3 } },
      { f: 'pins', mix: { kid: 4, normal: 2 } },
      { f: 'rows', mix: { normal: 5, kid: 3 }, gift: 1 },
      { boss: boss('대장 눈사람', 380, 60, 0, 2.5, 'tophat', { throwEvery: 6 }) },
    ], props: ['tree', 'tree'],
  },
  {
    id: 1, name: '크리스마스 마켓', sub: '매달린 대형 오너먼트를 날려 보세요', hp: 1.35, coin: 1.45, friction: 1, gravity: 1, par: 55, comboGoal: 25, lob: 7.5,
    waves: [
      { f: 'rows', mix: { normal: 6 } },
      { f: 'pins', mix: { normal: 6, bomb: 2, kid: 2 } },
      { f: 'circle', mix: { tall: 2, normal: 5, kid: 3 }, gift: 1 },
      { f: 'rows', mix: { tall: 3, normal: 4, bomb: 2 } },
      { boss: boss('마켓 터줏대감', 880, 120, 0, 2.7, 'santa', { throwEvery: 5, minions: 'bomb' }) },
    ], props: ['wrecker'],
  },
  {
    id: 2, name: '얼어붙은 호수', sub: '얼음 위에선 뭐든 끝까지 미끄러져요', hp: 1.9, coin: 2.1, friction: 0.1, gravity: 1, par: 65, comboGoal: 30, lob: 7,
    waves: [
      { f: 'pins', mix: { normal: 6, ice: 2 } },
      { f: 'rows', mix: { ice: 3, normal: 5, kid: 3 } },
      { f: 'circle', mix: { ice: 4, bomb: 3, normal: 3 }, gift: 1 },
      { f: 'rows', mix: { ice: 5, tall: 3, kid: 3 } },
      { boss: boss('얼음 대왕', 1500, 210, 1, 2.7, 'crown', { throwEvery: 4.5, minions: 'kid' }) },
    ], props: ['pillar', 'pillar', 'pillar'],
  },
  {
    id: 3, name: '산타의 선물 공장', sub: '빨간 폭발 상자를 노리세요', hp: 2.7, coin: 3, friction: 0.8, gravity: 1, par: 66, comboGoal: 35, lob: 6.5,
    waves: [
      { f: 'rows', mix: { normal: 7, bomb: 3 } },
      { f: 'circle', mix: { ice: 4, tall: 4, kid: 4 }, gift: 1 },
      { f: 'pins', mix: { tall: 5, bomb: 4, ice: 3 } },
      { f: 'rows', mix: { ice: 6, tall: 4, normal: 3 }, gift: 1 },
      { boss: boss('공장장 눈사람', 3300, 340, 0, 2.9, 'bucket', { throwEvery: 4, minions: 'bomb' }) },
    ], props: ['tnt', 'tnt', 'tnt', 'tnt'],
  },
  {
    id: 4, name: '눈사태 산꼭대기', sub: '종을 울리면 눈사태가 쏟아져요', hp: 3.9, coin: 4.4, friction: 0.7, gravity: 1, par: 60, comboGoal: 40, lob: 6,
    waves: [
      { f: 'rows', mix: { tall: 6, ice: 4 } },
      { f: 'pins', mix: { ice: 7, bomb: 4, normal: 3 }, gift: 1 },
      { f: 'circle', mix: { tall: 7, ice: 4, kid: 4 } },
      { f: 'rows', mix: { ice: 8, tall: 4, bomb: 3 }, gift: 1 },
      { boss: boss('설산의 왕', 7600, 620, 1, 3.2, 'crown', { throwEvery: 3.6, minions: 'normal' }) },
    ], props: ['bell'],
  },
  {
    id: 5, name: '스노우볼 속 세계', sub: '중력이 약한 비밀의 밤', hidden: true, hp: 5, coin: 5.5, friction: 0.5, gravity: 0.3, par: 55, comboGoal: 35, lob: 6,
    waves: [
      { f: 'circle', mix: { normal: 8, gift: 2 } },
      { f: 'pins', mix: { ice: 6, bomb: 6, gift: 2 } },
      { f: 'rows', mix: { tall: 8, ice: 5, gift: 2 } },
      { boss: boss('오로라 수호자', 9500, 1200, 1, 3.3, 'crown', { throwEvery: 3.4, minions: 'gift' }) },
    ], props: ['tnt', 'tnt', 'wrecker'],
  },
];

export const RUSH = { duration: 60, lob: 8, startHp: 1, friction: 0.8, gravity: 1, props: ['tnt', 'tnt', 'tree'] };

export const CHARGE = { full: 0.55, perfectFrom: 0.5, perfectTo: 0.74, mult: 2.3, perfectMult: 1.5 };
export const COMBO_TIME = 3.2;
