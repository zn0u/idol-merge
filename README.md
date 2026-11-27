# IDOL MERGE

直向手機休閒合成遊戲（玩法參考《合成大西瓜》），以偶像／人物圖片取代水果。
技術：HTML5 + CSS3 + JavaScript（ES Modules）＋ Vite ＋ Matter.js（2D 物理）。

## 本機執行

```bash
npm install
npm run dev           # 開發伺服器（--host，同網段手機可連）
npm run build         # 產出 dist/
npm run preview       # 預覽 build 結果
npm run test:physics  # Node 邏輯冒煙測試（不需瀏覽器）
npm run placeholders  # 重新生成佔位圖
```

## 線上試玩（GitHub Pages）

本 repo 使用 GitHub Actions 自動部署：推送到 `main` 分支後，會自動 build 並發佈到：

```
https://<你的帳號>.github.io/idol-merge/
```

**首次啟用（只需一次）**：到 repo 的 Settings → Pages，把 Source 選成 **GitHub Actions**。
之後每次 `git push` 就會自動更新線上版本。

## 替換人物素材

把 PNG（透明背景）覆蓋到 `public/assets/images/`：

| 檔名 | 等級 |
| --- | --- |
| idol-01.png | 1（最小） |
| idol-02.png | 2 |
| … | … |
| idol-11.png | 11（最大） |

- 等級名稱、**碰撞半徑 `radius`**、**顯示倍率 `displayScale`**（兩者可分開調）、分數、檔名都集中在 `src/config/idols.js`。
- 素材路徑由 `IMAGE_DIR` 集中產生，遊戲邏輯不寫死路徑；圖片載入失敗會自動畫替代表情。

## 操作

- 移動滑鼠／手指瞄準，放開投放。
- 相同等級碰撞 → 合成下一等級。
- 角色堆過頂部紅色警戒線並停留 → 遊戲結束。
