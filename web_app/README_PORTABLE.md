# Boardgame Web Portable

このフォルダは、別のPCでも開けるようにまとめたWebアプリ一式です。

## 開き方

1. `boardgame_web_portable` フォルダを別PCにコピーします。
2. フォルダ内の `index.html` をブラウザで開きます。

`index.html`、`app.js`、`data.js`、`styles.css`、`cards/`、`assets/` は同じフォルダ構成のまま置いてください。フォルダ名は変更しても構いませんが、中の相対位置は変えないでください。

## 入っているもの

- `index.html`: 起動用HTML
- `app.js`: 画面表示、半自動プレイ、運営/危険カード処理
- `data.js`: Webアプリ用カードデータ
- `styles.css`: 画面スタイル
- `cards/`: カード種別ごとのJSON書き出し
- `assets/`: カード画像などの参照素材

## 注意

一部ブラウザ設定や社内PCの制限で、ローカルHTMLの直接実行が止められる場合があります。その場合は、このフォルダをローカルWebサーバーで配信して `index.html` を開いてください。
