# 画像軽量化運用

紙カード用の元画像は `web_app/assets/images/card_art/` にPNGとして残します。
Webアプリでは、別枠で生成したWebP画像を優先して表示します。

## ディレクトリ

| 用途 | パス |
| --- | --- |
| 紙カード/元画像 | `web_app/assets/images/card_art/` |
| Webアプリ表示用 | `web_app/assets/images/card_art_webp/` |

## 生成コマンド

通常は以下を使います。

```bash
pnpm install
node tools/generate_web_art.mjs --width 960 --quality 76
```

または、`sharp` がインストール済みなら以下でも動きます。

```bash
npm run optimize:images
```

## 生成内容

- PNG元画像は削除しない。
- WebPは `card_art_webp/` に同じカードID名で生成する。
- `web_app/cards/*.json`、`web_app/cards/images.json`、`web_app/data.js` に `webArtPath` を追加/更新する。
- アプリ表示は `webArtPath` を優先し、存在しない場合は `artPath` のPNGへフォールバックする。

## 推奨設定

- 幅: `960`
- 品質: `76`

この設定では、今回の画像198枚が約531.67MBから約20.39MBになりました。
カード詳細表示でも十分見やすく、盤面表示ではかなり軽くなります。

## 新しい画像を追加した後

1. `tools/card_art_importer.mjs` でPNGを取り込む。
2. `node tools/generate_web_art.mjs --width 960 --quality 76` を実行する。
3. `node tools/verify_card_art.mjs` でPNG元画像を確認する。
4. `node --check web_app/app.js` と `node --check web_app/server.mjs` を実行する。
5. `CHANGELOG.md` に記録する。
6. GitHubへpushし、Renderの自動デプロイを待つ。
