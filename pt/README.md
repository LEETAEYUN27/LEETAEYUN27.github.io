# 오늘의 PT

맞춤 루틴·식단, 운동 도감, 카메라 자세 코치를 담은 무료 웹앱(PWA). 서버 없이 브라우저에서만 동작합니다.

- 자세 인식: Google MediaPipe Pose Landmarker 1.4.0 (Apache-2.0) - `vendor/mediapipe`, `models/`
- 판정 엔진 구조: yakupzengin/fitness-trainer-pose-estimation (MIT) - `LICENSE-fitness-trainer-pose-estimation.txt`
- 운동 사진·영문 설명: yuhonas/free-exercise-db (Unlicense) - `LICENSE-free-exercise-db.txt`

파일: `js/plan.js`(루틴·식단), `js/exercises.js`(엄선 54종 한국어), `js/pose-rules.js`(판정 규칙 11종), `js/coach.js`(카메라), `js/app.js`(화면)
