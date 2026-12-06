# Devpost submission — 붙여넣기용 초안 (2026-12-06)

> 상태(2026-12-06 19:50 KST): Devpost에 프로젝트 초안 생성, **3/5 단계 저장 완료**, 제출 버튼은 누르지 않음.
> 초안 주소: https://devpost.com/submit-to/32026-open-agentic-web-challenge/manage/submissions/1337415-mungmap-nightvet-where-your-dog-can-go
> (비로그인 접속 시 로그인 화면 → 아직 공개되지 않은 초안)
>
> 저장된 것: 이름·엘리베이터 피치·프로젝트 스토리(마크다운 3,556자)·Built with 태그 8개·Try it out 링크 2개
> (mungmap.vercel.app, GitHub)·이미지 2장(캡션 포함)·공개 사이트 URL·필수 스크린샷 파일.
>
> **남은 것 = 데모 영상 1개.** Project details의 "Video demo link"가 비어 있고, 최종 제출도 하지 않았다.
> 영상은 규정상 본인이 육성으로 설명해야 하므로 대신 만들 수 없다.

## Project name

Mungmap + Nightvet — where your dog can go, answered by two sites

## Elevator pitch / tagline (한 줄)

Two independent agentic websites answer one real question together: where can my dog go
tonight, and where is a vet open if something goes wrong — with the entry rules decided by
code, not by a model.

## Inspirations / What it does (설명 텍스트)

The facts a dog owner needs are owned by different offices and change at different speeds.
A municipal notice says which dogs may enter a playground (animal registration, size split,
fees, closed days). A licence record says which clinics exist, and a separate national list
says which report 24-hour service. No single site holds both, and a single chatbot ends up
guessing — "probably open" is how someone drives 40 minutes at midnight for nothing.

Mungmap and Nightvet are two open agentic websites built to the Open Agentic Web MVP Profile
0.3, on two origins, that answer together:

- **Mungmap** (https://mungmap.vercel.app) publishes 458 dog-accessible places in Korea — dog
  playgrounds, companion cafés and restaurants, highway rest stops, training centres — as a
  public agent network. Ask in plain language, or filter by region, kind of place, dog size
  and free entry. Its `entry_desk` agent answers "can my dog go in?" by running the site's own
  rule engine over the record (`check_visit_ready`): animal registration, size rule, hours,
  closed days. The rule that shapes the product: **a fact the record does not state is
  "unknown", and any unknown makes the verdict "check", never "yes".** A "check" always comes
  with the phone number.
- **Nightvet** (https://nightvet.vercel.app) publishes 5,505 animal clinics, 125 of them on
  the national list that reports 24-hour service, with the phone number first. It calls no
  one; it shares `search_vets`, `get_vet` and a catalogue read with **every** site, so any
  personal agent can ask it for a clinic in a district.
- **The composition is the demo.** Ask Mungmap for a 24-hour vet near the park: before
  anything is sent, a consent card names the origin and shows the request. After you allow it,
  Nightvet's network is fetched and run **in your browser, on your model and your key**, with
  only the reads its bridge shares. Mungmap never sends your key; Nightvet cannot change your
  router.

Everything is static: no server, no account, no cookie, no analytics, no site-owned model key.
Your key stays in your browser and goes only to the provider you pick. Writes (a walk list, a
visit note) stay in your own browser and are labelled as such — the site does not pretend to
run a community feed it cannot host.

## How we built it

- The network is authored in Neuro SAN HOCON (the canonical form) and published as resolved,
  data-only JSON by the challenge's `build_network.mjs`, which validates it against the
  runtime's own parser, writes the discovery files and the action-bridge page. Nothing
  generated is edited by hand.
- Two agents on Mungmap: a front agent that owns search, the walk list and the overall answer,
  and `entry_desk`, a specialist that owns one question — may this dog enter — so that
  "silence is not permission" lives in one place.
- Seven site actions (four reads, three undoable writes) on Mungmap, three reads on Nightvet,
  each with a JSON Schema and an effect classification the model cannot change.
- One copy of the rules: `lib/places-core.js` is imported by the page, by the actions and by
  the action bridge, so a visitor clicking a card and an agent calling `check_visit_ready` get
  the same answer because they run the same function.
- Static hosting on Vercel with `Access-Control-Allow-Origin: *` on the published agent files,
  and the required Content-Security-Policy on `runtime/sandbox-worker.js`.
- Tests: 20 Node tests drive the real runtime objects (`ActionRegistry`, `AgentNetwork`,
  `validateNetwork`) and the real page code; both live sites pass the challenge's
  `check_partner.mjs` in both directions.

## Challenges we ran into

- **Honest grounding vs. a useful answer.** Korean records are uneven: some state the size
  rule, many do not. The temptation is to fill the gap; the product would be a lie. Making
  "check" the normal answer — and always pairing it with the phone number — turned the
  weakness into the feature.
- **One set of rules, three callers.** The page, the assistant's tools and the bridge that
  other sites load must not drift. Extracting a page-free core module was the fix, and the
  bridge can now answer without a DOM.
- **What a static site cannot do.** A shared "condition report" needs a server and moderation.
  We kept the write, scoped it to the visitor's browser and said so in the UI, the action
  result and the agent's instructions, rather than shipping a fake feed.
- **Two origins on one machine.** Different ports are different origins, but a loopback cookie
  is not; `scripts/set-partner.mjs` moves both sites from loopback to live URLs in one step.

## Accomplishments we are proud of

- A rule engine whose worst case is "ask the office", demonstrated on real public data.
- A second origin that any agent site can call, sharing only what its public page shows.
- The whole thing runs with no server, no account and no site-paid model call.

## What we learned

The open agentic web is most convincing where the alternative is a guess. A directory that
publishes its rules as data and refuses to upgrade silence into permission is more useful to
an agent than a fluent assistant that always answers.

## What's next

- Korean UI chrome (the records are already Korean).
- A reusable drop-in module so any public-facility dataset can carry the same
  "silence is not permission" rule engine.
- Listing both networks in the challenge's `docs/agentic_websites.md` and the NANDA Index so
  other entries can call them.

## Built with

`open agentic web` · `MVP Profile 0.3` · `Neuro SAN HOCON` · `JSON Schema` · `JavaScript modules`
· `Web Components-free vanilla DOM` · `action bridge` · `BYOK` · `Vercel` · `Node.js 22 test runner`
· `Korean public data (행정안전부, 국가동물보호정보시스템)`

## Links

- Try it: https://mungmap.vercel.app
- Second origin: https://nightvet.vercel.app
- Code: https://github.com/wlgh9291-cmd/mungmap-agentic-web
- Network URLs: `https://mungmap.vercel.app/mungmap` · `https://nightvet.vercel.app/nightvet`
- Video: **<YouTube 링크 — 촬영 후 입력>**

## Demo 영상 2분 구성안 (본인이 직접 설명)

| 초 | 화면 | 말할 내용 |
| --- | --- | --- |
| 0-10 | mungmap.vercel.app 첫 화면 | "강아지랑 갈 수 있는 곳을 찾는 질문은 한 사이트가 답을 못 합니다. 규칙은 지자체 공고에, 야간 진료는 다른 기록에 있거든요." |
| 10-30 | 필터로 지역·대형견·무료 선택, 카드 열기 | "여기 458곳은 공공데이터로 만든 목록이고, 각 장소의 입장 규칙을 그대로 갖고 있습니다." |
| 30-60 | 채팅: "양산 근처 대형견 무료 장소?" → "그곳 우리 개 들어갈 수 있어? 12kg, 등록했어" | "답은 모델이 아니라 사이트 코드가 계산합니다. 기록에 없는 규칙은 'check'로 두고 전화번호를 줍니다." |
| 60-85 | "거기 근처 24시간 동물병원?" → 동의 카드 등장 → Allow | "다른 사이트입니다. 보내기 전에 어디로 무엇을 보내는지 보여주고, 허락하면 그 사이트 에이전트가 제 브라우저에서 제 키로 돕니다." |
| 85-105 | Nightvet 답변(병원명·전화번호) | "키는 넘어가지 않고, 이 사이트가 제 모델을 바꿀 수도 없습니다." |
| 105-120 | 저장(워크리스트) + 마무리 | "서버도 계정도 없이, 공개된 JSON 네트워크 두 개로 끝났습니다." |

촬영 시 주의: 제3자 상표·저작권 음원 금지, 2분 초과분은 심사하지 않음, 본인 육성 설명 필수.
