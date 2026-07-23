# Render デプロイ手順

このプロジェクトを Render.com の Web Service として動かすためのメモです。
身内で1ゲームごとに遊び切る前提なので、ルーム状態はサーバーメモリ保持のまま運用します。

## 方針

- 起動対象は `boardgame_project_latest`。
- サーバーは `web_app/server.mjs`。
- Render では環境変数 `PORT` が渡されるため、アプリ側では `process.env.PORT` を使って起動する。
- ルームはサーバーメモリ上の `rooms` に保持する。
- 対戦ログ、戦績、ユーザーアカウント、途中再開は保存しない。
- 1回ごとにルームを作成し、その場で遊び切る。

## Render 側の設定

Render の Web Service を作成し、以下を設定する。

| 項目 | 値 |
| --- | --- |
| Runtime | Node |
| Build Command | `npm install --omit=dev` |
| Start Command | `npm start` |
| Health Check Path | `/healthz` |
| Auto Deploy | `commit` |
| Environment Variable | `NODE_ENV=production` |

リポジトリのルートが `boardgame_project_latest` の親フォルダになる場合は、Render 側の Root Directory に `boardgame_project_latest` を指定する。

## Blueprint を使う場合

プロジェクト直下の `render.yaml` を使うと、上記設定を Render Blueprint として扱える。

## 公開後の確認

1. Render のデプロイログで `Boardgame web app server` が出ることを確認する。
2. `https://.../healthz` にアクセスし、`{"ok":true,...}` が返ることを確認する。
3. 公開URLを複数ブラウザで開き、ルーム作成、参加、手番同期を確認する。
4. 実際に身内テストを行う場合は、全員が同じ公開URLから同じルームIDへ参加する。

## このままでよい理由

このゲームは1ゲーム完結型なので、DB保存は必須ではありません。
プレイ中の状態が消えなければよく、ゲーム終了後に履歴を残す必要がないためです。

そのため、最終構成は以下で十分です。

- Render Web Service 1台
- Nodeサーバー1プロセス
- ルーム状態はメモリ保持
- 共有URL + ルームIDで身内プレイ

## 注意点

- サーバーが再起動すると進行中のルームは消える。
- デプロイ更新中も進行中のルームは消える。
- 無料プランではスリープ復帰が発生する可能性がある。
- 安定して遊ぶ日は、デプロイ更新をせず、同時に1つのサーバーで運用する。
- 複数インスタンスへスケールしない。メモリ上のルームを共有できなくなるため。
- WebP画像はリポジトリへ含める。Render上で画像変換は行わない。

## いずれ必要になったら検討するもの

以下が必要になった場合だけ、Redis や Postgres などの保存先を検討します。

- プレイ途中の再開
- 戦績保存
- ユーザーアカウント
- 複数サーバーでの水平スケール
- 大人数・多数ルームの常時運用
