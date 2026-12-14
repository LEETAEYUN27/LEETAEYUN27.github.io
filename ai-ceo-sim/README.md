# AI 사장 실험실 (무인 자판기 1인 사업 시뮬레이션)

https://leetaeyun27.github.io/ai-ceo-sim/

[Prosus Vending Bench](https://github.com/ProsusAI/vending-bench) (Apache-2.0, Copyright 2026 MIH AI B.V.)의 경제 규칙을 자바스크립트로 옮겨 한국어·원화·한국 장소로 바꾼 브라우저판입니다.

수정 사항: 엔진을 Python에서 JavaScript로 이식, 통화 1유로=1,000원, 장소·상품·도매상·공휴일·날씨 한국화, 이메일 협상을 버튼형으로 단순화, 조회 행동은 시간 소모 없음, 난수 생성기 교체, 사람이 직접 운영하는 화면과 무료 LLM(Gemini·Groq·OpenRouter·Ollama) 자동 운영 추가.

- engine.js: 시뮬레이션 엔진
- bot.js: 원본 기준 운영자(reference_bot.py) 전략 이식
- agent.js: LLM 사장
- app.js / index.html: 화면

원본 라이선스는 LICENSE, 원본 NOTICE는 NOTICE-original.txt에 있습니다.
