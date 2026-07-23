# カードイラスト取り込み手順

カードイラスト追加時は、パスずれと表示漏れを防ぐため `tools/card_art_importer.mjs` を使う。

## 取り込み

```powershell
node tools/card_art_importer.mjs --card ADV-026 --source "C:\Users\有地\Desktop\画像フォルダ\キャラ\example.png" --sync-excel
```

`--source` が見つからない場合、同名ファイルを次の順で探す。

1. 指定されたパス
2. 指定フォルダ配下または隣接する `完了` フォルダ
3. `C:\Users\有地\Desktop\画像フォルダ` 配下
4. `C:\Users\有地\Desktop` 配下

## 検証

```powershell
node tools/verify_card_art.mjs
```

`imageStatus` が `実装済み` のカードについて、Web側の `artPath` にPNGが存在するか確認する。

## 運用メモ

- カードIDを基準に同期する。
- Web側は `web_app/data.js`、`web_app/cards/*.json`、`web_app/cards/images.json` を更新する。
- `--sync-excel` を付けた場合、Excelマスターの対象シートと `画像管理` の画像状態も `実装済み` にする。
- イラスト追加後は `change_logs/CHANGELOG.md` に記録する。
