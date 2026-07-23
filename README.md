# Boardgame Project Master

このフォルダは、ボードゲーム制作に関するファイルを集約するための基準フォルダです。

## フォルダ構成

- `web_app/`
  - Webテストプレイ用アプリ一式。
  - `index.html` を開くと起動できます。
  - `app.js`, `data.js`, `styles.css`, `cards/`, `assets/` を同じ相対位置で管理します。
- `excel/`
  - カードマスター、データ仕様、自動化分類を含むExcelの基準ファイル置き場。
- `automation_specs/`
  - 危険カード、運営効果、隊列効果などの自動化仕様・検証ファイル置き場。
- `docs/`
  - ルール、仕様、同期方針、設計メモ。
- `change_logs/`
  - 変更履歴。今後の修正内容はここに追記します。
- `exports/`
  - Web出力、カード画像、配布用ファイルなどの生成物置き場。
- `archive/`
  - 古い版や比較用ファイルの退避場所。

## 現在の基準

- Webアプリ基準: `web_app/`
- Excel基準: `excel/card_format_v91_danger_automation.xlsx`
- 自動化仕様基準: `automation_specs/card_format_v91_danger_automation.xlsx`

## 運用ルール

1. Web側を修正した場合、必要に応じてExcel側にも反映します。
2. Excel側を修正した場合、必要に応じてWeb側の `data.js` や `cards/*.json` に反映します。
3. カード情報の同期はカードIDを基準にします。
4. 仕様変更や判断理由は `docs/` または `change_logs/` に残します。
5. 古い版を消さずに残したい場合は `archive/` にコピーします。

## 直近の重要修正

- 危険カードを引き切る前にクエスト成功/失敗が確定していた問題を修正。
- 未公開クエスト失敗時に、挑戦したクエストを公開クエストとして残す処理を整理。
- ネリの「市場札」表記でも市場入れ替えモーダルへ進むように修正。
