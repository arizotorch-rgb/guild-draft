# Render 移行前チェックリスト

## ローカル

- `node --check web_app/app.js` が通る。
- `node --check web_app/server.mjs` が通る。
- `npm start` または `node web_app/server.mjs` で起動できる。
- `http://localhost:3000/healthz` が `{"ok":true,...}` を返す。

## Git

- Render に接続する GitHub リポジトリへ最新版を push する。
- リポジトリのルートが `boardgame_project_latest` の場合、Render の Root Directory は空欄でよい。
- 親フォルダをリポジトリにする場合、Root Directory は `boardgame_project_latest` にする。

## Render

- Web Service として作成する。
- Runtime は Node。
- Build Command は `npm install --omit=dev`。
- Start Command は `npm start`。
- Health Check Path は `/healthz`。
- 環境変数 `NODE_ENV=production` を設定する。
- 身内プレイ中はデプロイ更新を避ける。
- インスタンス数は1つにする。

## 公開後

- 公開URLを1人が開いてルームを作成する。
- 他プレイヤーは同じURLを開き、ルームIDで参加する。
- 別ブラウザまたは別端末で、手番・市場購入・クエスト挑戦が同期するか確認する。
