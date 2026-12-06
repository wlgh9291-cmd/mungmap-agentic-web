# Open Agentic Web Challenge — 공식 요건 정리와 우리 충족 현황

작성 2026-12-06. 근거: devpost 대회 페이지·Rules(2026-11-11 확인), `cognizant-ai-labs/agentic-web` 저장소
(README + `docs/worldwide_agentic_web_mvp_spec.md` MVP Profile 0.3, 2026-11-18).

## 1. 일정

| 항목 | 내용 |
| --- | --- |
| 제출 기간 | 2026-11-11 20:00 PT ~ **2027-01-11 08:00 PST = 2027-01-12 01:00 KST** |
| 심사 | 2027-01-11 ~ 2027-01-18 PT |
| 발표 | 2027-01-19 전후 PT |
| 상금 | 1등 $5,000 · 2등 $3,000 · 3등 $2,000 · 직원상 1명 (+ Mozilla Otari 크레딧, SWAG) |

## 2. 제출물 (Rules "What to Submit")

1. **공개된 에이전틱 웹사이트 URL** — 아래 4가지를 모두 포함해야 한다.
   - 공개 접근 가능한 `.json` 파일(에이전트 네트워크와 능력 설명) → `agent-manifest.json` + `mungmap.network.json`
   - 브라우저에서 그 네트워크를 실행하는 `runtime` → `runtime/`
   - 사용자·에이전트가 네트워크와 상호작용하는 인터페이스 → 페이지의 검색 UI + 채팅
   - (선택) 사용자가 LLM과 키를 설정하는 인터페이스 → ⚙ AI model settings (Otari/OpenRouter/직접 입력)
   - 네트워크가 자기 사이트와 상호작용하고, (선택) 다른 에이전틱 사이트와 호출·피호출 → Nightvet 피어 호출, 양쪽 bridge 공유
2. **설명 텍스트** (기능과 동작)
3. **데모 영상** — 2분 미만, 브라우저에서 실행되는 장면, **출품자 본인이 직접 설명(음성/화면, AI 생성 불가)**, YouTube 공개 업로드 + 링크, 제3자 상표·저작권 음원 금지
4. **스크린샷 1장 이상**
5. (해당 시) Otari 사용 계정 이메일 + Otari 사용 중 겪은 문제 1~2문장

## 3. 프로젝트 요건

- 표준 오픈 웹 기술로 만든 **동작하는** 에이전틱 웹사이트, 규격 준수
- 공개 접근 가능, 현재 브라우저에서 일관되게 동작, 영상·설명과 실제 동작이 일치
- 신규 프로젝트이거나, 기존 프로젝트면 제출 기간 이후 **실질적으로 갱신**되었음

## 4. 심사 기준 (4개 축)

1. Technological Implementation — 규격을 얼마나 효과적으로 쓰는가
2. Design — 기술 시연이 아니라 완결된 제품 경험인가
3. Potential Impact — 실제 문제·실제 사용자를 구체적으로 다루는가, 커뮤니티에 공유한 도구가 있는가
4. Quality of the Idea — 창의적이고 비자명한가, 문제 공간을 진짜로 이해하는가

## 5. MVP Spec 0.3 요건 → 구현 대응표

| 규격 요건 | 근거 조항 | Mungmap | Nightvet |
| --- | --- | --- | --- |
| 데이터 전용 네트워크 정의 (include/치환 없는 resolved JSON) | §2, §2.1, §2.2 | `mungmap.network.json` (에이전트 2, `mungmap_guide`+`entry_desk`) | `nightvet.network.json` (에이전트 1) |
| 안정적 네트워크 이름·설명·front agent | §2.1 | manifest `networks[0]` | 동일 |
| 호출 가능한 에이전트의 JSON Schema 입력 | §2.1 | 모든 action `inputSchema` | 동일 |
| 모델 설정은 힌트, caller의 router 우선 | §2.1, §4 | `llm_config.model_name`만 지정 | 동일 |
| 사설 컨텍스트(sly_data) 기본 차단 | §2.1, §5 | 사용하지 않음(전달할 사설 데이터 없음) | 동일 |
| 브라우저 실행 런타임 | §3 | `runtime/` (참조 런타임 사본) | 동일 |
| 파싱·검증 후 실행, 실패는 fail-closed | §3.1, §5 | `validateNetwork` 통과, 테스트로 확인 | 동일 |
| 사이트 액션 등록(name/설명/schema/effect/handler) | §3.1 | 7개(read 4, write 3) | 3개(read 3) |
| 쓰기 전 사용자 확인 | §3.1, §5 | irreversible 액션이 없음(모두 되돌릴 수 있는 로컬 쓰기) | 쓰기 없음 |
| 상대 사이트 로딩 프로토콜 (URL = base + network 이름) | §3.2 | `https://nightvet.vercel.app/nightvet` | 피호출 측 |
| 상대 네트워크는 caller 브라우저·caller 키로 실행 | §3.2, §4 | 런타임이 그렇게 동작 | 동일 |
| 접촉 전 동의(origin·요청 내용 표시) | §3.2, §5 | `link_labels` + `allowed_peers`(closed) | — |
| manifest 정확 일치 실패 처리 | §3.2 | `nightvet` 이름 일치 | 동일 |
| 공개 파일 CORS | §3.3, §3.4 | `vercel.json` 헤더, 실측 확인 | 동일 |
| `links.json` 공개 | §3.3 | 있음(빈 맵) | 있음 |
| BYOK — 키는 caller 브라우저에, provider에게만 | §4 | 사이트 키 없음, 프록시 없음 | 동일 |
| 상대는 caller의 router를 바꿀 수 없음 | §4 | 런타임 동작 | 동일 |
| 신뢰 경계·관찰 가능성 | §5 | 채팅의 액션 로그·동의 카드 표시 | 동일 |

### MVP §6 상호운용 체크 대응

- 두 에이전트 HOCON 네트워크 + manifest를 HTTPS 호스트에서 공개 → **Mungmap 2 에이전트, Vercel HTTPS**
- 사이트 기본 router/BYOK로 브라우저에서 실행 → **Otari(hosted) 기본, 방문자 키**
- 내부 에이전트 호출 + grounded capability 호출 → **`entry_desk` 위임 + `website_check_visit_ready`**
- 사용자 승인 후 다른 origin의 named 네트워크 로드·실행 → **Mungmap → Nightvet, `check_partner.mjs` OK**
- 두 번째 사이트가 키를 받지 않고 router를 못 바꿈 → **런타임 구조상 보장(교차 호출 시 caller router 사용)**
- 사설 컨텍스트 미전달 → **sly_data 미사용**
- 잘못된 네트워크·순환·예산 초과·거부 origin에 대한 가시적 오류 → **런타임 기본 동작 + closed peer policy**

## 6. 아직 남은 제출 요건

| 요건 | 상태 | 비고 |
| --- | --- | --- |
| Devpost 등록 | 완료 | 2026-12-06, GitHub OAuth |
| 사이트 URL | 완료 | mungmap.vercel.app / nightvet.vercel.app |
| 공개 저장소 | 진행 | GitHub push 예정 |
| 설명 텍스트 | 초안 있음 | README 기반으로 Devpost 양식에 맞게 |
| 스크린샷 | 있음 | `docs/shots/*-live-*.png` |
| **데모 영상(2분, 본인 육성 설명)** | **없음 — 사용자 본인 촬영 필요** | 대회 규정상 AI 생성·대리 설명 불가 |
| Otari 계정 이메일·피드백 | 선택 | Otari를 쓰지 않으면 불필요(현재 기본 router는 Otari지만 방문자 키) |
