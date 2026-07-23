# 自動化実装状況レポート

## 判定ルール
- 実装済み判定は `web_app/app.js` の実処理経路を基準にする。
- Excel分類や `data.js` の実装状態だけでは自動化済みにしない。
- `operationChoice`、対象選択、確認モーダルに入るものは `選択後自動` または `確認後自動` とする。
- ログ案内、候補なしの手札公開確認、他プレイヤー処理の手動案内に落ちるものは `途中まで自動` とする。

## 集計
- 棚卸し対象: 191 効果
- 効果種別: クエスト運営効果 27 / 危険カード効果 52 / 運営効果 75 / 隊列効果 37
- 自動化レベル: 完全自動 71 / 選択後自動 34 / 確認後自動 86

## 効果種別 x 自動化レベル
|効果種別|完全自動|選択後自動|確認後自動|
|---|---|---|---|
|クエスト運営効果|20|5|2|
|危険カード効果|2|5|45|
|運営効果|47|23|5|
|隊列効果|2|1|34|

## 次に自動化すべき低リスク効果トップ10
|カードID|カード名|カード種別|効果種別|自動化レベル|手動になる理由|自動化する場合の共通処理タイプ|
|---|---|---|---|---|---|---|

## 要確認・未実装・途中手動の一覧
|カードID|カード名|カード種別|効果種別|自動化レベル|手動になる理由|アプリ上の処理関数|
|---|---|---|---|---|---|---|

## 全棚卸し表
詳細CSV: `docs\automation_inventory.csv`
|カードID|カード名|カード種別|効果種別|Excel上の分類|アプリ上の処理関数|自動化レベル|手動になる理由|次に自動化できるか|自動化する場合の共通処理タイプ|
|---|---|---|---|---|---|---|---|---|---|
|QST-001|森の盗賊討伐|クエスト|クエスト運営効果|分類:ドロー / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:ドロー / 運営処理値:1枚ドロー / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-002|古代遺跡の調査|クエスト|クエスト運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得 / 運営処理値:2金 / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-005|箱庭精霊の発見|クエスト|クエスト運営効果|分類:獲得 / 運営自動化モード:選択 / 運営処理タイミング:獲得時 / 運営主処理:市場獲得 / 運営処理値:2コスト以下1枚を獲得 / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → marketAcquireChoiceConfig():5209 → confirmOperationChoice():2699|選択後自動||不要|市場獲得|
|QST-006|魔王城攻略|クエスト|クエスト運営効果|分類:ドロー・追加挑戦 / 運営自動化モード:複合 / 運営処理タイミング:獲得時+ターン中 / 運営主処理:ドロー+追加クエスト / 運営処理値:2枚ドロー/追加挑戦1回 / 運営実装状態:要フラグ追加|applyQuestRewardEffect():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|QST-007|山賊の頭領討伐|クエスト|クエスト運営効果|分類:ドロー / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:ドロー / 運営処理値:1枚ドロー / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-009|砦の奪還|クエスト|クエスト運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得 / 運営処理値:1金 / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-010|見習いの初陣|クエスト|クエスト運営効果|分類:強化 / 運営自動化モード:継続 / 運営処理タイミング:獲得時+ターン中 / 運営主処理:統率補正 / 運営処理値:統率+1 / 運営実装状態:要フラグ追加|applyQuestRewardEffect():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|QST-011|失われた遺跡の調査|クエスト|クエスト運営効果|分類:圧縮・ドロー / 運営自動化モード:選択 / 運営処理タイミング:獲得時 / 運営主処理:手札運営除外+ドロー / 運営処理値:運営1枚除外/2枚ドロー / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → preDrawChoiceConfig():5276 → confirmOperationChoice():2699|選択後自動||不要|手札選択+ドロー|
|QST-012|呪われた森の踏破|クエスト|クエスト運営効果|分類:妨害 / 運営自動化モード:選択 / 運営処理タイミング:獲得時 / 運営主処理:手札冒険者移動 / 運営処理値:冒険者1枚を捨て札 / 運営実装状態:要UI追加|applyQuestRewardEffect():5433 → questRewardChoiceConfig():5397 → confirmOperationChoice():2699|選択後自動||不要|手札移動|
|QST-014|廃坑の地図作成|クエスト|クエスト運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得 / 運営処理値:2金 / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-015|海峡の貿易干渉|クエスト|クエスト運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得 / 運営処理値:1金 / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-016|貴族の和解|クエスト|クエスト運営効果|分類:金策・ドロー / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得+ドロー / 運営処理値:2金/1枚ドロー / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-018|不思議な箱をあけて|クエスト|クエスト運営効果|分類:金策・ドロー / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得+ドロー / 運営処理値:2金/1枚ドロー / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-019|農村の害獣退治|クエスト|クエスト運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得 / 運営処理値:1金 / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-020|薬草の採取依頼|クエスト|クエスト運営効果|分類:ドロー / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:ドロー / 運営処理値:1枚ドロー / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-022|賢者の扉問答|クエスト|クエスト運営効果|分類:情報 / 運営自動化モード:選択 / 運営処理タイミング:獲得時 / 運営主処理:クエスト山札確認 / 運営処理値:確認して戻す / 運営実装状態:部分実装済み|applyQuestRewardEffect():5433 → deckTopPlacementConfig():5145 → confirmDeckTopPlacement():3078|確認後自動||不要|山札確認|
|QST-023|孤高の竜狩り|クエスト|クエスト運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得 / 運営処理値:2金 / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-024|影の回廊突破|クエスト|クエスト運営効果|分類:ドロー / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:ドロー / 運営処理値:1枚ドロー / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-025|王家の密命|クエスト|クエスト運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得 / 運営処理値:2金 / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-028|飛空艇の空路調査|クエスト|クエスト運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得 / 運営処理値:1金 / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-029|村祭りの護衛|クエスト|クエスト運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得 / 運営処理値:1金 / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|QST-030|砂漠の護送|クエスト|クエスト運営効果|分類:圧縮 / 運営自動化モード:選択 / 運営処理タイミング:獲得時 / 運営主処理:手札除外 / 運営処理値:1枚除外 / 運営実装状態:部分実装済み|applyQuestRewardEffect():5433 → questRewardChoiceConfig():5397 → confirmOperationChoice():2699|選択後自動||不要|手札除外|
|QST-031|協会の修繕|クエスト|クエスト運営効果|分類:強化 / 運営自動化モード:継続 / 運営処理タイミング:獲得時+ターン中 / 運営主処理:能力無効耐性 / 運営処理値:能力無効化を受けない / 運営実装状態:要フラグ追加|applyQuestRewardEffect():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|QST-032|防壁の補修|クエスト|クエスト運営効果|分類:防御 / 運営自動化モード:継続 / 運営処理タイミング:提示時 / 運営主処理:妨害耐性 / 運営処理値:妨害効果を受けない / 運営実装状態:要フラグ追加|availableInterferenceShields():1045 → openInterferenceShieldChoice():6483 → acceptInterferenceShield():6525|確認後自動||不要|妨害防御|
|QST-033|夜市の巡回依頼|クエスト|クエスト運営効果|分類:ドロー / 運営自動化モード:複合 / 運営処理タイミング:獲得時 / 運営主処理:全員ドロー / 運営処理値:自分2枚/他1枚ドロー / 運営実装状態:要実装|applyQuestRewardEffect():5724 → drawCards():4307|完全自動||不要|他者ドロー|
|QST-034|水路網の再建|クエスト|クエスト運営効果|分類:妨害 / 運営自動化モード:選択 / 運営処理タイミング:使用時 / 運営主処理:他プレイヤー金策捨て札 / 運営処理値:金策カード1枚捨て札 / 運営実装状態:実装済み|applyQuestRewardEffect():5433 → enqueueOpponentHandDiscardChoices():5565 → confirmOperationChoice():2699|選択後自動||不要|他プレイヤー金策捨て札|
|QST-036|聖公女の密書輸送|クエスト|クエスト運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:獲得時 / 運営主処理:金獲得 / 運営処理値:3金 / 運営実装状態:実装済み|applyQuestRewardEffect():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-003|砂漠剣リオード|冒険者|隊列効果|隊列自動化モード:選択 / 隊列処理タイミング:危険処理時 / 隊列主処理:対象変更/代替処理 / 隊列処理値:対象変更または代替移動 / 隊列実装状態:部分実装済み|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-004|星読セイン|冒険者|運営効果|分類:情報・ドロー / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:ドロー / 運営処理値:1枚ドロー / 運営実装状態:実装済み|useHandOperation():5724 → deckTopPlacementConfig():5145 → confirmDeckTopPlacement():3078|確認後自動||不要|専用処理|
|ADV-005|裏路地のファン|冒険者|運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:金獲得 / 運営処理値:1金 / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-005|裏路地のファン|冒険者|隊列効果|分類:金策 / 隊列自動化モード:継続 / 隊列処理タイミング:クエスト結果時 / 隊列主処理:クエスト結果補正 / 隊列処理値:獲得先変更/失敗処理/成功化/次手札補正 / 隊列実装状態:要フラグ追加|useFormationEffect():4029 → applyFormationEffect():3960|確認後自動||不要|隊列/山札移動|
|ADV-006|衛兵ガルド|冒険者|隊列効果|隊列自動化モード:選択 / 隊列処理タイミング:危険処理時 / 隊列主処理:対象変更/代替処理 / 隊列処理値:対象変更または代替移動 / 隊列実装状態:部分実装済み|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-007|森渡りのシア|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-008|チーズ商人カルロ|冒険者|運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:金獲得 / 運営処理値:1金 / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-009|屋根走りリカ|冒険者|隊列効果|隊列自動化モード:選択 / 隊列処理タイミング:危険処理時 / 隊列主処理:対象変更/代替処理 / 隊列処理値:対象変更または代替移動 / 隊列実装状態:部分実装済み|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-010|火の鍛冶師バーン|冒険者|運営効果|分類:危険対策 / 運営自動化モード:継続 / 運営処理タイミング:使用時+ターン中 / 運営主処理:能力無効耐性 / 運営処理値:状態フラグ / 運営実装状態:要フラグ追加|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|ADV-011|隻眼のオーレ|冒険者|隊列効果|隊列自動化モード:選択 / 隊列処理タイミング:危険処理時 / 隊列主処理:対象変更/代替処理 / 隊列処理値:対象変更または代替移動 / 隊列実装状態:部分実装済み|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-012|先見のヴェラ|冒険者|運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:金獲得 / 運営処理値:2金 / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-012|先見のヴェラ|冒険者|隊列効果|分類:金策 / 隊列自動化モード:選択 / 隊列処理タイミング:危険公開前 / 隊列主処理:危険山札確認 / 隊列処理値:山札上1枚を上か下へ戻す / 隊列実装状態:実装済み|drawDangerForQuestModal():3611 → openPreDangerDeckPlacementFormation():1186 → confirmDangerDeckTopPlacement():3043|確認後自動||不要|危険山札確認|
|ADV-013|古道のエド|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-014|鐘守イアン|冒険者|運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:金獲得 / 運営処理値:2金 / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-014|鐘守イアン|冒険者|隊列効果|分類:金策 / 隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-015|退役軍師エルデン|冒険者|運営効果|分類:ドロー・危険対策 / 運営自動化モード:複合 / 運営処理タイミング:使用時+ターン中 / 運営主処理:ドロー+危険引き直し / 運営処理値:1枚ドロー/次危険カード引き直し / 運営実装状態:実装済み|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|ADV-015|退役軍師エルデン|冒険者|隊列効果|分類:ドロー・危険対策 / 隊列自動化モード:継続 / 隊列処理タイミング:危険公開前 / 隊列主処理:危険カード枚数補正 / 隊列処理値:未公開クエスト危険カード枚数-2 / 隊列実装状態:実装済み|confirmQuestChallenge():6033 → applyHiddenQuestDangerReductionFormation():1170 → questDangerCount():1245|完全自動||不要|危険枚数補正|
|ADV-016|水都のミナミ|冒険者|隊列効果|隊列自動化モード:選択 / 隊列処理タイミング:危険処理時 / 隊列主処理:対象変更/代替処理 / 隊列処理値:対象変更または代替移動 / 隊列実装状態:部分実装済み|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-017|煤払いノルン|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-018|治癒士リゼ|冒険者|運営効果|分類:ドロー・失敗支援 / 運営自動化モード:複合 / 運営処理タイミング:使用時+ターン中 / 運営主処理:ドロー+次手札補正 / 運営処理値:1枚ドロー / 運営実装状態:要フラグ追加|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|ADV-019|鉄壁のマルク|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-020|遺跡研究家トーマ|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト結果時 / 隊列主処理:クエスト結果補正 / 隊列処理値:獲得先変更/失敗処理/成功化/次手札補正 / 隊列実装状態:要フラグ追加|useFormationEffect():4029 → applyFormationEffect():3960|確認後自動||不要|成功時クエスト移動|
|ADV-021|朝市のネリ|冒険者|運営効果|分類:金策・市場操作 / 運営自動化モード:選択 / 運営処理タイミング:使用時 / 運営主処理:金獲得+市場山札確認+市場入替 / 運営処理値:1金/市場山札上1枚確認 / 運営実装状態:部分実装済み|useHandOperation():5724 → postDrawChoiceConfig():5349 → confirmOperationChoice():2699|選択後自動||不要|市場入れ替え|
|ADV-022|雨宿りミロ|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-023|斥候サーシャ|冒険者|隊列効果|隊列自動化モード:選択 / 隊列処理タイミング:危険処理時 / 隊列主処理:対象変更/代替処理 / 隊列処理値:対象変更または代替移動 / 隊列実装状態:部分実装済み|openDangerInterruptionIfNeeded():933 → applyDangerInterventionItem():3303 → confirmReplacementAdventurerJoin()|選択後自動||不要|危険割り込み+交代|
|ADV-024|情報屋ユナ|冒険者|運営効果|分類:情報 / 運営自動化モード:選択 / 運営処理タイミング:使用時 / 運営主処理:クエスト山札確認 / 運営処理値:確認して戻す / 運営実装状態:部分実装済み|useHandOperation():5724 → deckTopPlacementConfig():5145 → confirmDeckTopPlacement():3078|確認後自動||不要|専用処理|
|ADV-025|荷物持ちのポロック|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-026|白煙のサーラ|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-027|不屈のロウ|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-028|古銭カルメ|冒険者|運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:金獲得 / 運営処理値:2金 / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-029|黒旗のベイル|冒険者|隊列効果|隊列自動化モード:選択 / 隊列処理タイミング:危険公開時 / 隊列主処理:危険引き直し / 隊列処理値:公開危険カード1枚を引き直し / 隊列実装状態:実装済み|drawDangerForQuestModal():3611 → openDangerRerollChoice():3136 → confirmDangerRerollChoice():3183|確認後自動||不要|危険引き直し|
|ADV-030|塔守リンド|冒険者|運営効果|分類:金策・ドロー・情報 / 運営自動化モード:選択 / 運営処理タイミング:使用時 / 運営主処理:金獲得+クエスト公開 / 運営処理値:1金/1枚ドロー/1枚公開 / 運営実装状態:部分実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-031|硝子指のミア|冒険者|隊列効果|隊列自動化モード:自動 / 隊列処理タイミング:危険処理後 / 隊列主処理:冒険者補充/参加継続 / 隊列処理値:冒険者1枚を参加 / 隊列実装状態:実装済み|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-032|灰冠セシリア|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:危険公開前 / 隊列主処理:危険カード枚数/引き直し補正 / 隊列処理値:-1枚 / 隊列実装状態:要フラグ追加|confirmQuestChallenge():6033 → applyQuestDangerReductionFormations():1148 → questDangerCount():1245|完全自動||不要|危険枚数補正|
|ADV-033|十字路のライナ|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト結果時 / 隊列主処理:クエスト結果補正 / 隊列処理値:獲得先変更/失敗処理/成功化/次手札補正 / 隊列実装状態:実装済み|useFormationEffect():4029 → applyFormationEffect():3960 → movePendingHiddenFailureQuestToDeckBottom():3945|確認後自動||不要|失敗時クエスト移動|
|ADV-034|金枝オスカー|冒険者|運営効果|分類:金策・危険対策 / 運営自動化モード:複合 / 運営処理タイミング:使用時+ターン中 / 運営主処理:金獲得+危険カード補正+能力無効耐性+購入条件分岐 / 運営処理値:3金 / 運営実装状態:要フラグ追加|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|ADV-034|金枝オスカー|冒険者|隊列効果|分類:金策・危険対策 / 隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-035|「暁光」アリア|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-036|「黎明」アレン|冒険者|運営効果|分類:圧縮・金策 / 運営自動化モード:選択 / 運営処理タイミング:使用時 / 運営主処理:任意手札除外+金獲得 / 運営処理値:1金/任意枚数除外 / 運営実装状態:部分実装済み|useHandOperation():5724 → optionalHandExileForMoneyConfig():5177 → confirmOperationChoice():2699|選択後自動||不要|手札除外+金|
|ADV-036|「黎明」アレン|冒険者|隊列効果|分類:圧縮・金策 / 隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-037|「紅蓮」イリス|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト結果時 / 隊列主処理:クエスト結果補正 / 隊列処理値:獲得先変更/失敗処理/成功化/次手札補正 / 隊列実装状態:実装済み|useFormationEffect():4029 → applyFormationEffect():3960|確認後自動||不要|成功時補正|
|ADV-038|「夜風」セレス|冒険者|運営効果|分類:ドロー / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:手札捨て札+ドロー / 運営処理値:手札1枚捨て札/2枚ドロー / 運営実装状態:実装済み|useHandOperation():5724 → preDrawChoiceConfig():5276 → confirmOperationChoice():2699|選択後自動||不要|手札選択+ドロー|
|ADV-038|「夜風」セレス|冒険者|隊列効果|分類:ドロー / 隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-039|「不破」グレイ|冒険者|運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:金獲得 / 運営処理値:3金 / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-039|「不破」グレイ|冒険者|隊列効果|分類:金策 / 隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-040|祈りのネネ|冒険者|運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:金獲得 / 運営処理値:1金 / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-040|祈りのネネ|冒険者|隊列効果|分類:金策 / 隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-041|石橋のロト|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-042|暴風のカイル|冒険者|運営効果|分類:ドロー / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:ドロー / 運営処理値:1枚ドロー / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-043|白墨のノア|冒険者|運営効果|分類:手札補充 / 運営自動化モード:継続 / 運営処理タイミング:使用時+ターン中 / 運営主処理:次手札補正 / 運営処理値:状態フラグ / 運営実装状態:要フラグ追加|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|ADV-044|赤盾ミラ|冒険者|運営効果|分類:強化 / 運営自動化モード:継続 / 運営処理タイミング:使用時+ターン中 / 運営主処理:統率補正 / 運営処理値:状態フラグ / 運営実装状態:要フラグ追加|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|ADV-045|月市場のルク|冒険者|運営効果|分類:金策・市場 / 運営自動化モード:選択 / 運営処理タイミング:使用時 / 運営主処理:金獲得+市場更新 / 運営処理値:2金/市場1枚リフレッシュ / 運営実装状態:要UI追加|useHandOperation():5724 → applyMoneyThenMarketRefreshOperation():5704 → confirmMarketRefreshOneChoice():3008|確認後自動||不要|専用処理|
|ADV-046|双剣のイエーナ|冒険者|隊列効果|隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-047|蒼式のエレナ|冒険者|運営効果|分類:ドロー・金策 / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:金獲得+ドロー / 運営処理値:1金/1枚ドロー / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-048|白狼レイ|冒険者|運営効果|分類:獲得 / 運営自動化モード:選択 / 運営処理タイミング:使用時 / 運営主処理:市場獲得 / 運営処理値:4コスト以下1枚を捨て札へ / 運営実装状態:部分実装済み|useHandOperation():5724 → marketAcquireChoiceConfig():5209 → confirmOperationChoice():2699|選択後自動||不要|市場獲得|
|ADV-048|白狼レイ|冒険者|隊列効果|分類:獲得 / 隊列自動化モード:選択 / 隊列処理タイミング:危険処理時 / 隊列主処理:対象変更/代替処理 / 隊列処理値:対象変更または代替移動 / 隊列実装状態:部分実装済み|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-049|銀嶺のサフィ|冒険者|運営効果|分類:情報 / 運営自動化モード:選択 / 運営処理タイミング:使用時 / 運営主処理:公開クエスト戻し / 運営処理値:1枚を未公開クエスト山札下へ / 運営実装状態:実装済み|useHandOperation():5724 → publicQuestReturnChoiceConfig():5258 → confirmOperationChoice():2699|選択後自動||不要|公開クエスト移動|
|ADV-049|銀嶺のサフィ|冒険者|隊列効果|分類:情報 / 隊列自動化モード:継続 / 隊列処理タイミング:クエスト結果時 / 隊列主処理:クエスト結果補正 / 隊列処理値:獲得先変更/失敗処理/成功化/次手札補正 / 隊列実装状態:要フラグ追加|useFormationEffect():4029 → applyFormationEffect():3960 → movePendingHiddenFailureQuestToDeckBottom():3945|確認後自動||不要|失敗時クエスト移動|
|ADV-050|大賢者マーリン|冒険者|運営効果|分類:ドロー / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:ドロー / 運営処理値:2枚ドロー / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-050|大賢者マーリン|冒険者|隊列効果|分類:ドロー / 隊列自動化モード:継続 / 隊列処理タイミング:クエスト結果時 / 隊列主処理:クエスト結果補正 / 隊列処理値:獲得先変更/失敗処理/成功化/次手札補正 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-051|竜血のレオン|冒険者|運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:金獲得 / 運営処理値:3金 / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|ADV-051|竜血のレオン|冒険者|隊列効果|分類:金策 / 隊列自動化モード:継続 / 隊列処理タイミング:クエスト中 / 隊列主処理:危険/妨害耐性 / 隊列処理値:離脱/除外/能力無効の軽減 / 隊列実装状態:要フラグ追加|openDangerInterruptionIfNeeded():933 → collectDangerInterventions():882 → confirmDangerIntervention():3272 → applyDan...|確認後自動||不要|危険割り込み|
|ADV-052|星界のリュミエール|冒険者|運営効果|分類:情報 / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:公開クエスト補充 / 運営処理値:公開クエスト6枚まで / 運営実装状態:実装済み|useHandOperation():5724 → drawQuestDeck():1273 → refillGameQuests():4784|完全自動||不要|専用処理|
|ADV-052|星界のリュミエール|冒険者|隊列効果|分類:情報 / 隊列自動化モード:継続 / 隊列処理タイミング:クエスト結果時 / 隊列主処理:クエスト結果補正 / 隊列処理値:獲得先変更/失敗処理/成功化/次手札補正 / 隊列実装状態:要フラグ追加|useFormationEffect():4029 → applyFormationEffect():3960|確認後自動||不要|成功時補正|
|ADV-053|ギルドマスター|冒険者|運営効果|分類:金策 / 運営自動化モード:自動 / 運営処理タイミング:使用時 / 運営主処理:金獲得 / 運営処理値:2金 / 運営実装状態:実装済み|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|DNG-001|奇襲|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-002|伏兵|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-003|呪いの霧|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-004|魔界の炎|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-005|女神の加護|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-006|大疫病|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → applyAllPlayersHandDiscardChoice():4334 → confirmOperationChoice():2699|選択後自動||不要|全員手札選択|
|DNG-007|市場崩壊|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → refreshAllMarketCards():4328|完全自動||不要|市場更新|
|DNG-008|落とし穴|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-009|毒の霧|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-010|魔力封じ|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-011|砂嵐|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-012|暗殺者の刃|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-013|混乱|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → confirmDangerFormationSwap():3206|確認後自動||不要|隊列入替|
|DNG-014|重傷|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-015|呪縛|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-016|深淵の恐怖|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-017|英雄降臨|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-018|天使の息吹|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-019|大地震|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → applyAllPlayersHandDiscardChoice():4334 → confirmOperationChoice():2699|選択後自動||不要|全員手札選択|
|DNG-020|亡霊のささやき|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-021|血濡れの門|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-022|奈落の亀裂|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-023|黒い徴税人|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → applyAllPlayersDiscardOperationExile():4372 → confirmOperationChoice():2699|選択後自動||不要|全員捨て札参照|
|DNG-024|地割れ|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-025|ねじれた道標|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-026|裏切りの噂|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-027|古い護符|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-028|戦場の幻影|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-029|焦げた契約書|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-030|星明かり|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → confirmDangerDeckTopTwoOrder():3106|確認後自動||不要|危険山札順序|
|DNG-031|死者の行列|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-032|虚無|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-033|鎧砕き|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-034|記憶の迷路|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-035|泥濘の足場|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-036|黒鎖|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-037|断絶の風|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-038|魔封じの杭|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-039|崩れる足場|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-040|魂抜き|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-041|探究者の幸運|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-042|凍てつく風|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-043|古傷の痛み|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-044|迷い霧|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-045|乱れた足並み|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-046|鈍い号令|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → applyDullCommandDanger():4538 → confirmDangerTargetChoice():3371|選択後自動||不要|条件対象選択|
|DNG-047|四面楚歌|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → drawCards():4307|完全自動||不要|他者ドロー|
|DNG-048|真紅の烙印|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-049|封心の呪句|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-050|疑心暗鬼|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-051|壊れた退路|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → openDangerInterruptionIfNeeded():933 → applyDangerResolutionContext():3829|確認後自動||不要|危険対象解決|
|DNG-052|虚ろな勝利|危険|危険カード効果|分類なし|applyDangerAutomation():4625 → applyHollowVictoryDanger():4561 → confirmDangerTargetChoice():3371|選択後自動||不要|成功時対象選択|
|OPR-001|ギルド資金帳|運営|運営効果|分類:金策|useHandOperation():5724 → applySourceExileMoneyOperation():5675 → confirmSourceExileChoice():3031|確認後自動||不要|専用処理|
|OPR-002|補給契約|運営|運営効果|分類:金策|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|OPR-003|戦闘訓練|運営|運営効果|分類:ドロー|useHandOperation():5724 → preDrawChoiceConfig():5276 → confirmOperationChoice():2699|選択後自動||不要|手札選択+ドロー|
|OPR-004|緊急招集|運営|運営効果|分類:ドロー|useHandOperation():5724 → deckTopPickChoiceConfig():5111 → confirmOperationChoice():2699|選択後自動||不要|山札確認+取得|
|OPR-005|一時雇用契約|運営|運営効果|分類:獲得|useHandOperation():5724 → marketAcquireChoiceConfig():5209 → confirmOperationChoice():2699|選択後自動||不要|市場獲得|
|OPR-006|行商ネットワーク|運営|運営効果|分類:金策|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|OPR-007|大口依頼料|運営|運営効果|分類:金策|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|OPR-008|遺産の活用|運営|運営効果|分類:金策|useHandOperation():5724 → applySourceExileMoneyOperation():5675 → finishSourceCardToZone():3016|完全自動||不要|専用処理|
|OPR-009|情報収集|運営|運営効果|分類:ドロー・情報|useHandOperation():5724 → postDrawChoiceConfig():5349 → confirmOperationChoice():2699|選択後自動||不要|市場入れ替え|
|OPR-010|緊急伝令|運営|運営効果|分類なし|useHandOperation():5724 → preDrawChoiceConfig():5276 → confirmOperationChoice():2699|選択後自動||不要|手札選択+ドロー|
|OPR-011|古文書の解読|運営|運営効果|分類:ドロー・金策・圧縮|useHandOperation():5724 → optionalHandExileForMoneyConfig():5177 → confirmOperationChoice():2699|選択後自動||不要|手札除外+金|
|OPR-012|倉庫整理|運営|運営効果|分類:ドロー・圧縮|useHandOperation():5724 → preDrawChoiceConfig():5276 → confirmOperationChoice():2699|選択後自動||不要|手札選択+ドロー|
|OPR-013|引退勧告|運営|運営効果|分類:ドロー・圧縮|useHandOperation():5724 → postDrawChoiceConfig():5349 → confirmOperationChoice():2699|選択後自動||不要|後続選択|
|OPR-014|臨時パーティ|運営|運営効果|分類:強化|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-015|精霊の護符|運営|運営効果|分類:金策・防御|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|OPR-016|富豪の後援|運営|運営効果|分類:ドロー・金策|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|OPR-017|ギルド総動員|運営|運営効果|分類なし|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-018|伝説の地図|運営|運営効果|分類なし|useHandOperation():5724 → applyLegendMapOperation():5651|完全自動||不要|専用処理|
|OPR-019|出陣の命令|運営|運営効果|分類:強化|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-020|敏腕ギルドマスター|運営|運営効果|分類:ドロー・金策|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|OPR-021|死の行軍|運営|運営効果|分類:強化・圧縮|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-022|戦略的采配|運営|運営効果|分類:金策・強化|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-023|現地案内人|運営|運営効果|分類:情報・金策|useHandOperation():5724 → revealQuestDeckTopToPublic():4482|完全自動||不要|専用処理|
|OPR-024|予備の松明|運営|運営効果|分類:金策・強化|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-025|馬車の手配|運営|運営効果|分類:ドロー・金策|useHandOperation():5724 → preDrawChoiceConfig():5276 → confirmOperationChoice():2699|選択後自動||不要|手札選択+ドロー|
|OPR-026|臨時の護衛|運営|運営効果|分類:強化|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-027|古道の噂|運営|運営効果|分類:情報・金策|useHandOperation():5724 → dangerDeckTopPlacementConfig():5133 → confirmDangerDeckTopPlacement():3043|確認後自動||不要|危険山札確認|
|OPR-028|迅速な手配|運営|運営効果|分類:獲得|useHandOperation():5724 → marketAcquireChoiceConfig():5209 → confirmOperationChoice():2699|選択後自動||不要|市場獲得|
|OPR-029|帳簿の整理|運営|運営効果|分類:金策|useHandOperation():5724 → optionalHandExileForMoneyConfig():5177 → confirmOperationChoice():2699|選択後自動||不要|手札除外+金|
|OPR-030|紹介状|運営|運営効果|分類:金策・購入補助|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-031|撤退計画|運営|運営効果|分類:強化|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-032|密偵の報告|運営|運営効果|分類:金策・妨害|useHandOperation():5724 → applySpyReportOperation():5531|完全自動||不要|専用処理|
|OPR-033|備蓄放出|運営|運営効果|分類:金策|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-034|堅牢分隊|運営|運営効果|分類:強化・防御|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-035|王都の後ろ盾|運営|運営効果|分類:金策・強化|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-036|遠征計画書|運営|運営効果|分類:情報・強化|useHandOperation():5724 → applyExpeditionPlanOperation():4464|完全自動||不要|専用処理|
|OPR-037|英雄譚の朗読|運営|運営効果|分類:強化・金策|useHandOperation():5724 → addAutomationActionFlags():5035|完全自動||不要|ターン補正|
|OPR-038|根回し|運営|運営効果|分類:妨害|useHandOperation():5724 → applyLobbyingOperation():5556 → confirmOpponentRandomDiscardOperation():2912|選択後自動||不要|専用処理|
|OPR-039|先買いの約束|運営|運営効果|分類:妨害|useHandOperation():5724 → applyPrebuyPromiseOperation():5602 → enqueueOpponentHandDiscardChoices():5565 → confirmOper...|選択後自動||不要|専用処理|
|OPR-040|通行証|運営|運営効果|分類:妨害|useHandOperation():5724 → applyPassagePermitOperation():5615 → enqueueOpponentHandDiscardChoices():5565 → confirmOper...|選択後自動||不要|専用処理|
|OPR-041|密告状|運営|運営効果|分類:金策・妨害|useHandOperation():5724 → applyTipOffOperation():5628 → confirmOpponentHandDiscardOperation()|選択後自動||不要|専用処理|
|OPR-042|華麗な立ち回り|運営|運営効果|分類:ドロー・金策・防御|useHandOperation():5724 → deckTopPickChoiceConfig():5111 → confirmOperationChoice():2699|選択後自動||不要|山札確認+取得|
|OPR-043|悪評の流布|運営|運営効果|分類:ドロー・妨害|useHandOperation():5724 → applyBadReputationOperation():4415|完全自動||不要|専用処理|
|OPR-044|守秘契約|運営|運営効果|分類:金策・防御|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
|OPR-045|市場監査|運営|運営効果|分類:獲得|useHandOperation():5724 → marketAcquireChoiceConfig():5209 → confirmOperationChoice():2699|選択後自動||不要|市場獲得|
|OPR-046|ギルド評議会|運営|運営効果|分類:妨害|useHandOperation():5724 → applyGuildCouncilOperation():5638 → confirmOperationChoice():2699|選択後自動||不要|専用処理|
|OPR-047|王印の保護状|運営|運営効果|分類:ドロー・金策・防御|useHandOperation():5724 → moneyFromCard():4881 → drawCards():4307|完全自動||不要|金/ドロー|
