# 象棋工坊 Xiangqi Gongfang

完全离线的中国象棋 App（Android / Capacitor）。无任何后端、无云端请求——引擎、复盘分析、成长数据全部在本机运行。

## 特性
- **离线 AI**：Pikafish 引擎编译为 WASM，浏览器/WebView 内直接对弈，多档难度、让子模式
- **复盘分析**：逐着评估 + 精度曲线 + 宜走提示，支持旧局回看（数据存本机 localStorage）
- **成长系统**：段位（棋童→棋圣）、积分、连胜徽章、招式图鉴（布阵/技法/绝杀命名 19 招）
- **古战场氛围**：军旗、烽火、火星粒子、漫画拟声式战斗特效（震屏、爆炸、战死飞出、阵营光环）
- **可解锁皮肤**：棋子/棋盘皮肤随战绩解锁
- 手机适配：安全区、竖屏布局、后台自动静音

## 技术栈
- 前端：原生 JS + CSS（无框架）
- 引擎：[Pikafish](https://github.com/pikafishchess/pikafish)（WASM 移植）
- 壳：Capacitor 7 → APK

## 构建
```bash
npm install
npx cap sync android
cd android && sh gradlew assembleRelease   # 需 JDK 21 + keystore.properties
```

## 致谢与许可
- 基于 [myname11773/chinese-chess](https://github.com/myname11773/chinese-chess) 二次开发
- Pikafish 引擎（GPLv3）
- 本应用仅供学习交流
