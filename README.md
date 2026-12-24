# 눈사람 스매시 ⛄💥

차고, 휘두르고, 내리찍어 크리스마스 눈사람을 와르르 무너뜨리는 1인칭 물리 파괴 게임입니다.
설치나 로그인 없이 링크만 열면 PC와 휴대폰에서 바로 할 수 있습니다.

**플레이 주소(GitHub Pages를 켠 뒤):** https://hyuck121212.github.io/Snowman-Smash/

[데모 영상 (54초, 소리 포함)](docs/demo.mp4)

![표지](public/cover.jpg)

## 조작

| | PC | 휴대폰 |
|---|---|---|
| 때리기 | 눈사람 클릭 | 눈사람 탭 |
| 강하게(PERFECT) | 누르고 있다가 링이 금빛일 때 놓기 | 같음 |
| 방향 바꾸기 | 누른 채 끌기 | 누른 채 끌기 |
| 스페셜 | Space 또는 오른쪽 아래 버튼 | 오른쪽 아래 버튼 |
| 무기 바꾸기 | 숫자 1~6 | 아래 무기 버튼 |
| 일시정지 | Esc / P | 오른쪽 위 버튼 |

## 무엇이 들어 있나

- **무기 6종**: 발차기(볼링), 야구방망이(휩쓸기·홈런), 사탕망치(지진), 눈꽃대포(연사), 루돌프 썰매(돌진), 숨김 무기 1종. 무기마다 스페셜이 다릅니다.
- **스테이지 6곳**: 앞마당, 마켓, 호수, 선물 공장, 산꼭대기, 그리고 스테이지마다 숨은 별을 하나씩(모두 5개) 찾으면 열리는 숨김 스테이지. 트리, 대형 오너먼트, 얼음 기둥, 폭발 상자, 종 등 때릴 수 있는 배경이 있습니다.
- **눈사람 6종 + 스테이지별 보스**: 붉은 조준점이 급소이고, 보스가 던진 눈덩이는 되받아칠 수 있습니다.
- **60초 러시**: 점수를 `?vs=점수` 링크로 공유해 친구에게 도전장을 보냅니다. 서버가 없으므로 점수는 링크에만 담기고 검증되지 않습니다.
- 진행 상황은 브라우저(localStorage)에만 저장됩니다. 기기를 바꾸면 이어지지 않습니다.

## 개발

```bash
npm install
npm run dev      # http://127.0.0.1:5199
npm test         # 시뮬레이션·저장 테스트
npm run build    # dist/ 생성
```

- `src/sim` 화면 없이도 도는 물리와 규칙 · `src/render` three.js 화면 · `src/audio` 소리 · `src/ui` 메뉴와 HUD · `src/config.js` 밸런스 수치
- `node tests/balance.mjs`, `rush.mjs`, `campaign.mjs`: 봇으로 밸런스 측정
- `tests/browser/*.mjs`: 설치된 Chrome으로 실제 화면을 조작하는 점검(`journey`, `stage`, `extra`, `perf`, `latency`, `demo` 등)
- 주소 뒤 `?q=low|medium|high`로 그래픽 품질을 고정할 수 있습니다.

## 배포

`main`에 푸시하면 `.github/workflows/deploy.yml`이 테스트 → 빌드 → GitHub Pages 배포를 합니다.
처음 한 번 저장소 **Settings → Pages → Source**를 **GitHub Actions**로 바꿔야 합니다. 무료 요금제에서는 저장소가 공개(public)여야 Pages를 쓸 수 있습니다. 켠 뒤 **Actions → GitHub Pages 배포 → Run workflow**를 한 번 누르면 배포됩니다(Pages를 켜기 전의 푸시는 테스트와 빌드만 합니다).

## 소리·글꼴·라이브러리

- 효과음: 전부 `tools/make-sounds.mjs`가 수식으로 합성한 자체 제작 음원입니다. 외부 음원을 쓰지 않았습니다.
- 음악: 저작권이 만료된 전통 캐럴의 선율을 `src/audio/music.js`가 실시간으로 연주합니다. 녹음 음원은 없습니다.
- 글꼴: [Jua](https://fonts.google.com/specimen/Jua), SIL Open Font License 1.1 (`src/assets/Jua-LICENSE.txt`). 쓰는 글자만 추린 파일입니다. 화면 문구에 새 글자를 넣으면 `tools/subset-font.mjs`를 다시 실행하세요.
- [three.js](https://threejs.org) (MIT)
