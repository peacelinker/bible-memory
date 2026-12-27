# 개역한글 1961년판 본문 검증

2026년 12월 27일에 기존 보관 자료와 새로 수집한 자료를 각각 검사했다. 기준은 [대한성서공회 HAN](https://www.bskorea.or.kr/bible/korbibReadpage.php?linkBible=BHANrev001001)이다. [YouVersion KRV 88](https://www.bible.com/ko/bible/88/REV.1.KRV)도 같은 번역의 전산 자료이므로 독립 인쇄본 대조로 계산하지 않았다.

|검사|결과|
|---|---|
|기준|data/verified/revelation.krv.json · KRV · HAN 1961|
|이력|82db614에서 도입, 작업 전 기준 bf2478d에서 본문 변경 없음|
|보관 자료|출처별 22장, 원본 응답 44개 체크섬과 장절·문자열 확인|
|새 수집|별도 디렉터리에서 44개 응답 추출, 404절 일치, 충돌·미검증 0|
|기준 파일과 새 추출 파일의 SHA-256|7e774038a78319ad7706b9eb3e88e785c6bd765bf315b63fd281011c366384b9|
|구조|22장 404절, 누락·중복·빈 절 0|
|재결합|초급 2,302구간, 중급 1,498구간, 고급 851구간. 각 수준 404절 일치|

프런트엔드는 src/lib/book.ts에서 기준 파일을 읽고 SHA-256을 확인한다. 저장소의 Supabase 스키마는 기준 성경을 별도 관리하지 않는다. 현재 연결된 프로젝트에서 천국고시의 user_settings, gateway_sessions, verse_progress, error_records, verse_similarity 테이블이 확인되지 않았다. 운영 DB 직접 대조 및 동기화 검증은 보류했다.

[기존 판본과 출처 검증 절차](SCRIPTURE_VERIFICATION.md)와 [절별 청킹 보고서](CHUNKING_404_REPORT.md)를 함께 확인한다. 테스트에서는 보관 자료 및 새 수집과 대조한 기존 해시를 해당 로컬 프로세스에만 전달했다. 운영 변수와 기준 파일은 변경하지 않았다. 원문 해시와 별개로 청킹 학습 품질 검토가 남아 있다.
