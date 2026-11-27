# 合成大 JIWOO

直向手機休閒合成遊戲（玩法參考《合成大西瓜》），以 JIWOO／人物圖片取代水果。
技術：HTML5 + CSS3 + JavaScript（ES Modules）＋ Vite ＋ Matter.js（2D 物理）。

## 本機執行

```bash
npm install
npm run dev           # 開發伺服器（--host，同網段手機可連）
npm run build         # 產出 dist/
npm run preview       # 預覽 build 結果
npm run test:physics  # 物理 / 合成完整測試（14 組情境、66 項斷言，不需瀏覽器）
npm run test:legacy   # 早期冒煙測試
npm run placeholders  # 重新生成佔位圖
```

## 線上試玩（GitHub Pages）

推送到 `main` 分支後，GitHub Actions 會自動 build 並發佈：

```
https://zn0u.github.io/jiwoo-merge/
```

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
- 顯示半徑預設等於碰撞半徑，**看到的大小就是實際撞到的大小**。

## 操作

- 移動滑鼠／手指瞄準，放開投放。
- 相同等級碰撞 → 合成下一等級。
- 角色堆過頂部紅色警戒線並停留 → 遊戲結束。

## 物理與合成設計

目標是盡量貼近《合成大西瓜》的手感，同時保證手機上的穩定性。

**掉落與碰撞**（`src/config/gameConfig.js`）

| 參數 | 值 | 作用 |
| --- | --- | --- |
| `gravityY` | 1.25 | 稍重的重力，下墜不飄 |
| `restitution` | 0.12 | 角色間低度彈性，能滾但不亂跳 |
| `friction` / `frictionStatic` | 0.45 / 0.6 | 會滾動、堆疊後不打滑 |
| `frictionAir` | 0.008 | 自由落體自然、不會無限加速 |
| `slop` | 0.05 | 引擎預設值，減少堆疊抖動 |
| `positionIterations` / `velocityIterations` | 10 / 8 | 提高求解品質，堆疊更穩 |

**穩定性防護**

- `PhysicsWorld.contain()`：每個物理步之後限制速度／角速度上限，並把「穿透超過 2px」的角色拉回容器內。正常接觸完全不受影響，但穿牆、穿地板、飛出畫面都會被擋下。
- 牆壁厚度 200，從根本上避免高速穿牆。
- 固定 60Hz 步長，每幀最多推進 3 步；掉幀時丟棄積餘，不會雪崩式卡頓。

**合成機制**（`src/core/MergeSystem.js`）

- 只在 `collisionStart` 排隊，等物理步結束後才真正合併。
- 被合成的角色立刻標記 `merged`，同一組碰撞不會被第二次消耗。
- 單步合成有上限（32 組），避免大量碰撞時單幀卡死。
- 新角色生成在中點並**夾在容器內**（新角色比舊的大，貼牆合成時不會卡進牆裡）。
- 新角色速度歸零（Suika 式），不會被父角色動量彈飛。
- 連鎖合成靠「下一步的新碰撞」自然發生，不會一幀內無限遞迴。

**結束判定**（`src/core/GameOverDetector.js`）

必須同時滿足「頂端超過警戒線 + 幾乎靜止 + 已存在 1.1 秒以上」，並持續 1.4 秒才判負；
離開警戒區或開始移動時計時器會快速回落，所以短暫碰撞、彈跳都不會誤判。

**渲染效能**（`src/render/Renderer.js`）

每個等級的角色外觀（圓形裁切、漸層光澤、外圈）只畫一次並存成離屏精靈，
之後每幀只做 `drawImage`；陰影也預先做成貼圖。原本每幀要為每個角色建立
3 個漸層 + clip + 縮放圖片，現在降到每次 2 個 `drawImage`。

## 測試

`npm run test:physics` 會模擬 Game 的固定步長迴圈，涵蓋：

1. 自然重力與落地　　2. 基本合成　　3. 三個同級不重複合成　　4. 連鎖合成
5. 最高級不合成　　6. 合成位置夾在容器內　　7. 高速穿地／穿牆防護
8. 70 顆投放壓力測試　　9. 堆疊靜置穩定度　　10. 結束判定不誤觸發
11. 半徑設定合理性　　12. 不重複生成角色　　13. 效能取樣　　14. 設定合理性
