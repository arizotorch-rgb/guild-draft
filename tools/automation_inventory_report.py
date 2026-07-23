import csv
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from openpyxl import load_workbook


ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web_app"
DOCS = ROOT / "docs"
OUT_CSV = DOCS / "automation_inventory.csv"
OUT_MD = DOCS / "automation_inventory_report.md"


TYPE_LABELS = {
    "adventurer": "冒険者",
    "operation": "運営",
    "quest": "クエスト",
    "danger": "危険",
}

LEVEL_ORDER = {
    "完全自動": 0,
    "選択後自動": 1,
    "確認後自動": 2,
    "途中まで自動": 3,
    "分類済み・未実装": 4,
    "未分類": 5,
    "要確認": 6,
    "手動維持": 7,
    "手動": 8,
}


def load_data_js():
    text = (WEB / "data.js").read_text(encoding="utf-8-sig")
    prefix = "window.BOARDGAME_DATA = "
    if not text.startswith(prefix):
        raise ValueError("data.js prefix not found")
    return json.loads(text[len(prefix) : text.rfind(";")])


def load_excel_rows():
    workbook = load_workbook(ROOT / "excel" / "card_format_v91_danger_automation.xlsx", read_only=True, data_only=False)
    rows = {}
    for sheet_name in workbook.sheetnames:
        sheet = workbook[sheet_name]
        values = list(sheet.iter_rows(values_only=True))
        if not values:
            continue
        headers = [str(value) if value is not None else "" for value in values[0]]
        for raw in values[1:]:
            if not raw or not raw[0]:
                continue
            card_id = str(raw[0])
            rows[(sheet_name, card_id)] = {headers[index]: raw[index] for index in range(min(len(headers), len(raw)))}
    return rows


def text_of(*values):
    return " ".join(str(value or "") for value in values)


def has_any(text, keywords):
    return any(keyword in text for keyword in keywords)


def app_line_for(pattern, app_js):
    match = re.search(pattern, app_js)
    if not match:
        return None
    return app_js[: match.start()].count("\n") + 1


def function_line(name, app_js):
    return app_line_for(rf"function\s+{re.escape(name)}\s*\(", app_js)


def evidence(functions, app_js):
    parts = []
    for name in functions:
        line = function_line(name, app_js)
        parts.append(f"{name}()" + (f":{line}" if line else ""))
    return " → ".join(parts)


def excel_for(excel_rows, card_type, card_id):
    sheet_by_type = {
        "adventurer": "冒険者カード",
        "operation": "運営カード",
        "quest": "クエストカード",
        "danger": "危険カード",
    }
    return excel_rows.get((sheet_by_type[card_type], card_id), {})


def excel_summary(row, effect_kind):
    if not row:
        return "Excel行なし"
    if effect_kind == "隊列効果":
        keys = ["分類", "隊列自動化モード", "隊列処理タイミング", "隊列主処理", "隊列処理値", "隊列実装状態"]
    elif effect_kind in ("運営効果", "クエスト運営効果"):
        keys = ["分類", "運営自動化モード", "運営処理タイミング", "運営主処理", "運営処理値", "運営実装状態"]
    else:
        keys = ["危険分類", "危険自動化モード", "危険処理タイミング", "危険主処理", "危険処理値", "危険実装状態"]
    values = [f"{key}:{row.get(key)}" for key in keys if row.get(key) not in (None, "", "なし")]
    return " / ".join(values) if values else "分類なし"


def implementation_mark(card, effect_kind, row):
    fields = []
    if effect_kind == "隊列効果":
        fields = [card.get("adventurerFormationImplementationStatus"), row.get("隊列実装状態")]
    elif effect_kind in ("運営効果", "クエスト運営効果"):
        fields = [
            card.get("operationImplementationStatus"),
            card.get("adventurerOperationImplementationStatus"),
            card.get("questOperationImplementationStatus"),
            row.get("運営実装状態"),
        ]
    else:
        fields = [card.get("implementationStatus"), card.get("dangerImplementationStatus"), row.get("危険実装状態")]
    return " / ".join(str(value) for value in fields if value not in (None, "", "なし"))


def operation_action(card):
    return text_of(
        card.get("operationAutomationAction"),
        card.get("adventurerOperationAutomationAction"),
        card.get("questOperationAutomationAction"),
    )


def operation_value(card):
    return text_of(
        card.get("operationAutomationValue"),
        card.get("adventurerOperationAutomationValue"),
        card.get("questOperationAutomationValue"),
    )


def classify_operation(card, effect, app_js):
    cid = card.get("id")
    name = card.get("name", "")
    action = operation_action(card)
    combined = text_of(action, operation_value(card), effect)
    explicit = {
        "OPR-001": ("確認後自動", ["useHandOperation", "applySourceExileMoneyOperation", "confirmSourceExileChoice"], "1金獲得後、発動元を除外するか確認して捨て札/除外へ移動"),
        "OPR-008": ("完全自動", ["useHandOperation", "applySourceExileMoneyOperation", "finishSourceCardToZone"], "2金獲得後、発動元を除外へ移動"),
        "OPR-043": ("完全自動", ["useHandOperation", "applyBadReputationOperation"], "専用分岐で悪評処理を実行"),
        "OPR-036": ("完全自動", ["useHandOperation", "applyExpeditionPlanOperation"], "専用分岐で未公開クエスト確認と危険枚数補正を保持"),
        "OPR-023": ("完全自動", ["useHandOperation", "revealQuestDeckTopToPublic"], "専用分岐で未公開クエストを公開"),
        "OPR-032": ("完全自動", ["useHandOperation", "applySpyReportOperation"], "専用分岐で他プレイヤー山札公開分岐を処理"),
        "OPR-038": ("選択後自動", ["useHandOperation", "applyLobbyingOperation", "confirmOpponentRandomDiscardOperation"], "対象プレイヤー選択後にランダム捨て札"),
        "OPR-039": ("選択後自動", ["useHandOperation", "applyPrebuyPromiseOperation", "enqueueOpponentHandDiscardChoices", "confirmOperationChoice"], "他プレイヤーごとの金策カード選択後に捨て札"),
        "OPR-040": ("選択後自動", ["useHandOperation", "applyPassagePermitOperation", "enqueueOpponentHandDiscardChoices", "confirmOperationChoice"], "他プレイヤーごとの冒険者カード選択後に捨て札"),
        "OPR-041": ("選択後自動", ["useHandOperation", "applyTipOffOperation", "confirmOpponentHandDiscardOperation"], "対象プレイヤーと手札選択後に捨て札+1金"),
        "OPR-046": ("選択後自動", ["useHandOperation", "applyGuildCouncilOperation", "confirmOperationChoice"], "自分の手札選択後に相手ランダム捨て札分岐"),
        "OPR-018": ("完全自動", ["useHandOperation", "applyLegendMapOperation"], "手札除外と未公開クエスト山札上捨て札を処理"),
        "ADV-004": ("確認後自動", ["useHandOperation", "deckTopPlacementConfig", "confirmDeckTopPlacement"], "プレイヤー山札上を確認して上/下に戻し、その後1枚ドロー"),
        "ADV-024": ("確認後自動", ["useHandOperation", "deckTopPlacementConfig", "confirmDeckTopPlacement"], "未公開クエスト山札上を確認して上へ戻す"),
        "ADV-045": ("確認後自動", ["useHandOperation", "applyMoneyThenMarketRefreshOperation", "confirmMarketRefreshOneChoice"], "2金獲得後、市場カード1枚リフレッシュを任意確認"),
        "ADV-052": ("完全自動", ["useHandOperation", "drawQuestDeck", "refillGameQuests"], "公開クエストが6枚になるまで未公開クエストを公開"),
    }
    if cid in explicit:
        level, funcs, reason = explicit[cid]
        return level, evidence(funcs, app_js), reason, "専用処理"
    if cid == "OPR-005" or name == "一時雇用契約":
        return "選択後自動", evidence(["useHandOperation", "marketAcquireChoiceConfig", "confirmOperationChoice"], app_js), "市場から対象カード選択後に獲得と発動元除外", "市場獲得"
    if has_any(combined, ["山札確認+カード取得", "山札を上から3枚確認"]):
        if has_any(combined, ["危険山札", "市場山札", "クエスト山札"]):
            return "要確認", evidence(["useHandOperation", "deckTopPickChoiceConfig"], app_js), "山札種別が通常デッキ取得処理の対象外", "山札確認"
        return "選択後自動", evidence(["useHandOperation", "deckTopPickChoiceConfig", "confirmOperationChoice"], app_js), "山札上確認モーダルで選択後に手札/捨て札移動", "山札確認+取得"
    if "危険山札確認" in combined:
        return "確認後自動", evidence(["useHandOperation", "dangerDeckTopPlacementConfig", "confirmDangerDeckTopPlacement"], app_js), "危険山札上を上/下に戻す確認処理", "危険山札確認"
    if "手札除外+金獲得" in combined:
        return "選択後自動", evidence(["useHandOperation", "optionalHandExileForMoneyConfig", "confirmOperationChoice"], app_js), "除外する手札選択後に金獲得", "手札除外+金"
    if (
        "カードを1枚捨て札にして山札からカードを2枚引く" in effect
        or ("カードを1枚捨て札にする" in effect and "カードを2枚引く" in effect)
        or "手札を2枚捨て札にしてカードを2枚引く" in effect
        or ("手札を1枚除外してもよい" in effect and "除外した場合は山札から1枚引く" in effect)
        or ("手札から運営カード1枚を除外してもよい" in effect and "除外した場合、カードを2枚引く" in effect)
        or cid == "OPR-010"
    ):
        return "選択後自動", evidence(["useHandOperation", "preDrawChoiceConfig", "confirmOperationChoice"], app_js), "手札/山札上の選択後に移動とドロー", "手札選択+ドロー"
    if "市場から" in effect and ("捨て札" in effect or "獲得" in effect):
        return "選択後自動", evidence(["useHandOperation", "marketAcquireChoiceConfig", "confirmOperationChoice"], app_js), "市場カード選択後に獲得", "市場獲得"
    if "公開クエスト" in effect and "未公開クエスト山札の一番下" in effect:
        return "選択後自動", evidence(["useHandOperation", "publicQuestReturnChoiceConfig", "confirmOperationChoice"], app_js), "公開クエスト選択後に山札下へ戻す", "公開クエスト移動"
    if "市場山札" in effect and ("市場カード" in effect or "市場札" in effect) and "入れ替えてもよい" in effect:
        return "選択後自動", evidence(["useHandOperation", "postDrawChoiceConfig", "confirmOperationChoice"], app_js), "市場カード入れ替えモーダルで処理", "市場入れ替え"
    if "任意の枚数手札からカードを除外" in effect or "捨て札から冒険者を1枚除外" in effect:
        return "選択後自動", evidence(["useHandOperation", "postDrawChoiceConfig", "confirmOperationChoice"], app_js), "ドロー後の選択モーダルで除外", "後続選択"
    if "他プレイヤー" in effect or "すべての他のプレイヤー" in effect:
        if "すべての他のプレイヤーもカードを1枚引く" in effect:
            return "完全自動", evidence(["useHandOperation", "drawCards"], app_js), "他プレイヤー全員1枚ドローまで実処理", "他者ドロー"
        return "途中まで自動", evidence(["useHandOperation", "postDrawChoiceConfig"], app_js), "自分の処理後、他プレイヤー処理は案内モーダル/ログに落ちる", "他者干渉"
    if has_any(combined, ["統率補正", "追加クエスト", "クエスト挑戦回数", "能力無効耐性", "危険離脱無効", "危険無効", "危険引き直し", "除外を離脱", "市場調査後購入許可", "購入カード山札上置き", "災厄無効", "参加者全除外", "条件付き危険枚数減少", "行動禁止", "次手札補正"]):
        return "完全自動", evidence(["useHandOperation", "addAutomationActionFlags"], app_js), "自動化アクションが turnModifiers などへ反映される", "ターン補正"
    if has_any(effect, ["金を得る", "金", "カードを1枚引く", "カードを2枚引く"]) and not has_any(effect, ["その後", "他プレイヤー", "捨て札から", "市場山札"]):
        return "完全自動", evidence(["useHandOperation", "moneyFromCard", "drawCards"], app_js), "金/ドローの汎用処理に到達", "金/ドロー"
    if implementation_mark(card, "運営効果", {}):
        return "分類済み・未実装", evidence(["useHandOperation"], app_js), "分類はあるが専用/汎用実処理への到達を確認できない", "未接続"
    return "未分類", evidence(["useHandOperation"], app_js), "分類も処理分岐も確認できない", "未分類"


def classify_quest_reward(card, effect, app_js):
    combined = text_of(operation_action(card), operation_value(card), effect)
    if card.get("id") == "QST-034":
        return "選択後自動", evidence(["applyQuestRewardEffect", "enqueueOpponentHandDiscardChoices", "confirmOperationChoice"], app_js), "OPR-039と同じ相手別の金策カード捨て札選択キューで処理。候補なしは手札公開確認ログ。", "他プレイヤー金策捨て札"
    if card.get("id") == "QST-032":
        return "確認後自動", evidence(["availableInterferenceShields", "openInterferenceShieldChoice", "acceptInterferenceShield"], app_js), "運営効果の妨害カテゴリーで対象になった時に手札から提示して無効化", "妨害防御"
    if card.get("id") == "QST-022":
        return "確認後自動", evidence(["applyQuestRewardEffect", "deckTopPlacementConfig", "confirmDeckTopPlacement"], app_js), "未公開クエスト山札上を確認して上へ戻す", "山札確認"
    if "手札の冒険者1枚を捨て札に置く" in effect:
        return "選択後自動", evidence(["applyQuestRewardEffect", "questRewardChoiceConfig", "confirmOperationChoice"], app_js), "手札冒険者選択後に自分の捨て札へ移動。他プレイヤー捨て札は手動案内", "手札移動"
    if "手札を1枚除外してもよい" in effect:
        return "選択後自動", evidence(["applyQuestRewardEffect", "questRewardChoiceConfig", "confirmOperationChoice"], app_js), "任意除外選択後に移動", "手札除外"
    if "手札冒険者移動" in combined:
        return "選択後自動", evidence(["applyQuestRewardEffect", "handAdventurerToAnyDiscardConfig", "confirmHandAdventurerToAnyDiscard"], app_js), "冒険者と捨て札先選択後に移動", "手札冒険者移動"
    level, route, reason, common = classify_operation(card, effect, app_js)
    route = route.replace("useHandOperation()", "applyQuestRewardEffect()")
    return level, route, reason, common


def classify_formation(card, effect, app_js):
    if not effect:
        return None
    if card.get("id") == "ADV-022":
        return "確認後自動", evidence(["openDangerInterruptionIfNeeded", "collectDangerInterventions", "confirmDangerIntervention", "applyDangerResolutionContext"], app_js), "自身が危険カードの離脱対象になった時だけ無効化候補に入り、確認後に対象効果を無効化", "危険割り込み"
    if card.get("id") == "ADV-032":
        return "完全自動", evidence(["confirmQuestChallenge", "applyQuestDangerReductionFormations", "questDangerCount"], app_js), "クエスト挑戦開始時に危険カード枚数を1枚減らす補正として自動適用", "危険枚数補正"
    if "未公開クエストに挑む時" in effect and "危険カードを引く枚数を2枚減ら" in effect:
        return "完全自動", evidence(["confirmQuestChallenge", "applyHiddenQuestDangerReductionFormation", "questDangerCount"], app_js), "未公開クエスト挑戦開始時に危険枚数補正を結果へ保持", "危険枚数補正"
    if "危険カードを引く前に" in effect and "山札の一番上か下" in effect:
        return "確認後自動", evidence(["drawDangerForQuestModal", "openPreDangerDeckPlacementFormation", "confirmDangerDeckTopPlacement"], app_js), "危険カードを引く前に上/下確認モーダル", "危険山札確認"
    if "危険カードを引いた" in effect and "引き直" in effect:
        return "確認後自動", evidence(["drawDangerForQuestModal", "openDangerRerollChoice", "confirmDangerRerollChoice"], app_js), "危険公開後に引き直し確認", "危険引き直し"
    if has_any(effect, ["対象を", "対象に変更", "代わり", "無効", "受けない", "離脱しない", "除外"]):
        if "手札に冒険者" in effect and "代わりに参加" in effect:
            return "選択後自動", evidence(["openDangerInterruptionIfNeeded", "applyDangerInterventionItem", "confirmReplacementAdventurerJoin"], app_js), "割り込み後に手札冒険者選択で交代参加", "危険割り込み+交代"
        return "確認後自動", evidence(["openDangerInterruptionIfNeeded", "collectDangerInterventions", "confirmDangerIntervention", "applyDangerInterventionItem"], app_js), "危険対象確定後の対象変更/身代わり/無効化割り込み", "危険割り込み"
    if "次の手札を6枚" in effect:
        return "確認後自動", evidence(["useFormationEffect", "applyFormationEffect"], app_js), "成功時の隊列効果使用後に次手札補正", "成功時補正"
    if "未公開クエスト山札の一番下" in effect:
        return "確認後自動", evidence(["useFormationEffect", "applyFormationEffect", "movePendingHiddenFailureQuestToDeckBottom"], app_js), "失敗時の隊列効果使用後に未公開クエストを山札下へ戻す", "失敗時クエスト移動"
    if "獲得したクエストを捨て札ではなく山札の一番上" in effect:
        return "確認後自動", evidence(["useFormationEffect", "applyFormationEffect"], app_js), "成功時の隊列効果使用後に獲得クエストを山札上へ移動", "成功時クエスト移動"
    if "隊列の最後尾へ移動" in effect or "山札の一番上に戻" in effect:
        return "確認後自動", evidence(["useFormationEffect", "applyFormationEffect"], app_js), "隊列効果ボタン使用後に移動処理", "隊列/山札移動"
    if card.get("adventurerFormationImplementationStatus") or card.get("formationAutomationAction"):
        return "分類済み・未実装", evidence(["canUseFormationEffect", "useFormationEffect"], app_js), "分類はあるが具体処理分岐への到達を確認できない", "未接続"
    return "未分類", evidence(["canUseFormationEffect"], app_js), "分類も処理分岐も確認できない", "未分類"


def danger_action(card):
    return text_of(card.get("automationAction"), card.get("dangerAutomationAction"), card.get("automationMode"), card.get("dangerAutomationMode"))


def classify_danger(card, effect, app_js):
    cid = card.get("id")
    action = danger_action(card)
    combined = text_of(action, effect, card.get("automationTarget"), card.get("target"))
    explicit = {
        "DNG-006": ("選択後自動", ["applyDangerAutomation", "applyAllPlayersHandDiscardChoice", "confirmOperationChoice"], "各プレイヤーの手札冒険者選択後に捨て札。候補1枚/なしは自動ログ", "全員手札選択"),
        "DNG-007": ("完全自動", ["applyDangerAutomation", "refreshAllMarketCards"], "市場全更新を専用分岐で即時処理", "市場更新"),
        "DNG-013": ("確認後自動", ["applyDangerAutomation", "confirmDangerFormationSwap"], "隊列先頭/最後尾入れ替え確認後に処理", "隊列入替"),
        "DNG-019": ("選択後自動", ["applyDangerAutomation", "applyAllPlayersHandDiscardChoice", "confirmOperationChoice"], "各プレイヤーの手札運営カード選択後に捨て札。候補1枚/なしは自動ログ", "全員手札選択"),
        "DNG-023": ("選択後自動", ["applyDangerAutomation", "applyAllPlayersDiscardOperationExile", "confirmOperationChoice"], "捨て札運営カード選択または山札上除外", "全員捨て札参照"),
        "DNG-030": ("確認後自動", ["applyDangerAutomation", "confirmDangerDeckTopTwoOrder"], "危険山札上2枚の順序確認", "危険山札順序"),
        "DNG-046": ("選択後自動", ["applyDangerAutomation", "applyDullCommandDanger", "confirmDangerTargetChoice"], "条件対象から1人選択後に除外", "条件対象選択"),
        "DNG-047": ("完全自動", ["applyDangerAutomation", "drawCards"], "他プレイヤー全員へ1枚ドローを即時処理", "他者ドロー"),
        "DNG-052": ("選択後自動", ["applyDangerAutomation", "applyHollowVictoryDanger", "confirmDangerTargetChoice"], "能力合計最低対象の同値選択後に除外", "成功時対象選択"),
    }
    if cid in explicit:
        level, funcs, reason, common = explicit[cid]
        return level, evidence(funcs, app_js), reason, common
    if has_any(combined, ["離脱", "除外", "能力0", "能力無効", "複合", "自動成功"]):
        if has_any(combined, ["山札", "市場", "捨て札", "危険山札", "他プレイヤードロー"]) and not has_any(combined, ["離脱", "除外", "能力0", "能力無効"]):
            return "完全自動", evidence(["applyDangerAutomation"], app_js), "非隊列の山札/市場系として自動処理分岐を使用", "山札/市場処理"
        return "確認後自動", evidence(["applyDangerAutomation", "openDangerInterruptionIfNeeded", "applyDangerResolutionContext"], app_js), "隊列対象解決レイヤーで対象/割り込みを処理", "危険対象解決"
    if has_any(combined, ["市場", "危険山札", "山札", "捨て札"]):
        return "途中まで自動", evidence(["applyDangerAutomation"], app_js), "一部の山札/市場処理は専用分岐、候補選択やログ確認へ落ちる場合あり", "山札/市場処理"
    if card.get("implementationStatus") or card.get("dangerImplementationStatus") or action:
        return "分類済み・未実装", evidence(["applyDangerAutomation"], app_js), "分類はあるが具体的な実処理分岐を確認できない", "未接続"
    return "未分類", evidence(["applyDangerAutomation"], app_js), "分類も処理分岐も確認できない", "未分類"


def row(card, card_type, effect_kind, effect, excel_row, level, route, reason, common):
    return {
        "カードID": card.get("id", ""),
        "カード名": card.get("name", ""),
        "カード種別": TYPE_LABELS.get(card_type, card_type),
        "効果種別": effect_kind,
        "Excel上の分類": excel_summary(excel_row, effect_kind),
        "アプリ上の処理関数": route,
        "自動化レベル": level,
        "手動になる理由": reason if level in ("途中まで自動", "分類済み・未実装", "未分類", "要確認", "手動", "手動維持") else "",
        "次に自動化できるか": "可能" if level in ("途中まで自動", "分類済み・未実装", "要確認") else ("不要" if level in ("完全自動", "選択後自動", "確認後自動") else "要確認"),
        "自動化する場合の共通処理タイプ": common,
        "実装表記": implementation_mark(card, effect_kind, excel_row),
        "効果本文": effect,
    }


def main():
    DOCS.mkdir(exist_ok=True)
    data = load_data_js()
    excel_rows = load_excel_rows()
    app_js = (WEB / "app.js").read_text(encoding="utf-8-sig")
    rows = []

    for card in data.get("adventurers", []):
        excel_row = excel_for(excel_rows, "adventurer", card.get("id"))
        if card.get("operationEffect"):
            level, route, reason, common = classify_operation(card, card.get("operationEffect", ""), app_js)
            rows.append(row(card, "adventurer", "運営効果", card.get("operationEffect", ""), excel_row, level, route, reason, common))
        if card.get("formationEffect"):
            level, route, reason, common = classify_formation(card, card.get("formationEffect", ""), app_js)
            rows.append(row(card, "adventurer", "隊列効果", card.get("formationEffect", ""), excel_row, level, route, reason, common))

    for card in data.get("operations", []):
        excel_row = excel_for(excel_rows, "operation", card.get("id"))
        effect = card.get("effect") or card.get("moneyEffect") or ""
        if effect:
            level, route, reason, common = classify_operation(card, effect, app_js)
            rows.append(row(card, "operation", "運営効果", effect, excel_row, level, route, reason, common))

    for card in data.get("quests", []):
        excel_row = excel_for(excel_rows, "quest", card.get("id"))
        effect = card.get("rewardEffect") or card.get("operationEffect") or ""
        if effect:
            level, route, reason, common = classify_quest_reward(card, effect, app_js)
            rows.append(row(card, "quest", "クエスト運営効果", effect, excel_row, level, route, reason, common))

    for card in data.get("dangers", []):
        excel_row = excel_for(excel_rows, "danger", card.get("id"))
        effect = card.get("effect") or ""
        if effect:
            level, route, reason, common = classify_danger(card, effect, app_js)
            rows.append(row(card, "danger", "危険カード効果", effect, excel_row, level, route, reason, common))

    rows.sort(key=lambda item: (item["カード種別"], item["カードID"], item["効果種別"]))

    with OUT_CSV.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    by_kind = Counter(item["効果種別"] for item in rows)
    by_level = Counter(item["自動化レベル"] for item in rows)
    matrix = defaultdict(Counter)
    for item in rows:
        matrix[item["効果種別"]][item["自動化レベル"]] += 1

    low_risk = [
        item
        for item in rows
        if item["自動化レベル"] in ("途中まで自動", "分類済み・未実装", "要確認")
        and item["自動化する場合の共通処理タイプ"] in ("金/ドロー", "ターン補正", "手札選択+ドロー", "市場獲得", "山札確認+取得", "公開クエスト移動", "山札/市場処理")
    ][:10]
    if len(low_risk) < 10:
        low_risk.extend(
            item
            for item in rows
            if item["自動化レベル"] in ("途中まで自動", "分類済み・未実装", "要確認") and item not in low_risk
        )
    low_risk = low_risk[:10]

    manual_rows = [item for item in rows if item["自動化レベル"] in ("途中まで自動", "分類済み・未実装", "未分類", "要確認", "手動", "手動維持")]

    def md_table(items, fields):
        lines = ["|" + "|".join(fields) + "|", "|" + "|".join(["---"] * len(fields)) + "|"]
        for item in items:
            values = []
            for field in fields:
                value = str(item.get(field, "")).replace("\n", " ").replace("|", " / ")
                if len(value) > 120:
                    value = value[:117] + "..."
                values.append(value)
            lines.append("|" + "|".join(values) + "|")
        return "\n".join(lines)

    summary_lines = [
        "# 自動化実装状況レポート",
        "",
        "## 判定ルール",
        "- 実装済み判定は `web_app/app.js` の実処理経路を基準にする。",
        "- Excel分類や `data.js` の実装状態だけでは自動化済みにしない。",
        "- `operationChoice`、対象選択、確認モーダルに入るものは `選択後自動` または `確認後自動` とする。",
        "- ログ案内、候補なしの手札公開確認、他プレイヤー処理の手動案内に落ちるものは `途中まで自動` とする。",
        "",
        "## 集計",
        f"- 棚卸し対象: {len(rows)} 効果",
        "- 効果種別: " + " / ".join(f"{key} {value}" for key, value in sorted(by_kind.items())),
        "- 自動化レベル: " + " / ".join(f"{key} {value}" for key, value in sorted(by_level.items(), key=lambda kv: LEVEL_ORDER.get(kv[0], 99))),
        "",
        "## 効果種別 x 自動化レベル",
    ]
    levels = [level for level, _ in sorted(by_level.items(), key=lambda kv: LEVEL_ORDER.get(kv[0], 99))]
    summary_lines.append("|効果種別|" + "|".join(levels) + "|")
    summary_lines.append("|---|" + "|".join(["---"] * len(levels)) + "|")
    for kind in sorted(matrix):
        summary_lines.append("|" + kind + "|" + "|".join(str(matrix[kind].get(level, 0)) for level in levels) + "|")

    summary_lines.extend(
        [
            "",
            "## 次に自動化すべき低リスク効果トップ10",
            md_table(
                low_risk,
                ["カードID", "カード名", "カード種別", "効果種別", "自動化レベル", "手動になる理由", "自動化する場合の共通処理タイプ"],
            ),
            "",
            "## 要確認・未実装・途中手動の一覧",
            md_table(
                manual_rows,
                ["カードID", "カード名", "カード種別", "効果種別", "自動化レベル", "手動になる理由", "アプリ上の処理関数"],
            ),
            "",
            "## 全棚卸し表",
            f"詳細CSV: `{OUT_CSV.relative_to(ROOT)}`",
            md_table(
                rows,
                ["カードID", "カード名", "カード種別", "効果種別", "Excel上の分類", "アプリ上の処理関数", "自動化レベル", "手動になる理由", "次に自動化できるか", "自動化する場合の共通処理タイプ"],
            ),
            "",
        ]
    )
    OUT_MD.write_text("\n".join(summary_lines), encoding="utf-8")
    print(f"wrote {OUT_MD}")
    print(f"wrote {OUT_CSV}")
    print(json.dumps({"total": len(rows), "by_level": by_level, "by_kind": by_kind}, ensure_ascii=False, default=dict))


if __name__ == "__main__":
    main()
