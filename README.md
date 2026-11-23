# Ludens Homepage

2026-11-05 편집용 사이트 디자인을 반영했습니다. 콘텐츠·스타일 수정 위치는 [website/README.md](website/README.md)를 확인하세요. `npm run dev` 및 `npm run build` 실행 시 편집용 HTML·JSON을 자동으로 반영합니다.

관리자 화면은 `/admin`입니다. 승인된 Google 관리자 계정으로 로그인합니다. 계정·저장소·배포 연결 방법과 운영 흐름은 [콘텐츠 관리 안내](website/ADMIN.md)에 정리했습니다.

<img src="https://img.shields.io/badge/nextdotjs-000000?style=for-the-badge&logo=nextdotjs&logoColor=white"><img src="https://img.shields.io/badge/16.4.6-515151?style=for-the-badge">&nbsp;&nbsp;
<img src="https://img.shields.io/badge/react-61DAFB?style=for-the-badge&logo=react&logoColor=white"><img src="https://img.shields.io/badge/19.2.4-515151?style=for-the-badge">

<br>

## 🛠️ How to start

1. **Prerequisites**
- Node.js@22.12.0.

2. **Run npm install**
   ```sh
   npm install
   ```

3. **Run npm run dev**
   ```sh
   npm run dev
   ```

<br>

## 📦 Libraries
| Library | Version | Description |
|:-----:|:-----:|:-----:|
| **embla-carousel-react** | 8.5.2 | carousel UI 적용하는데 사용 |
| **embla-carousel-autoplay** | 8.5.2 | carousel autoplay 위해 사용 |
| **framer-motion** | 12.4.5 | animation 적용하는데 사용 |
| **tailwind-scrollbar-hide** | 2.0.0 | 일부 tab 에서 가로 scrollbar 숨기는 용도로 사용 |
| **react-countup** | 6.5.3 | count up 효과 적용하는데 사용 |
| **tailwindcss** | 3.4.17 |  |

<br>

## 📂 Project Structure

[**Bulletproof Filestructure**](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md)를 따릅니다.

```
src
|
+-- app               # application layer containing:
|   |                 
|   +-- pages         # application pages
|   +-- layout.tsx    # main application component
+-- assets            # assets folder can contain all the static files such as images, fonts, etc.
|
+-- components        # shared components used across the entire application
|
+-- config            # global configurations, exported env variables etc.
|
+-- features          # feature based modules
|
+-- hooks             # shared hooks used across the entire application
|
+-- lib               # reusable libraries preconfigured for the application
|
+-- stores            # global state stores
|
+-- testing           # test utilities and mocks
|
+-- types             # shared types used across the application
|
+-- utils             # shared utility functions
```

