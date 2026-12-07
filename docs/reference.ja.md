# くわしい使い方

[README](../README.ja.md) に書ききれない、始め方、最初の流れ、各ページ、費用の説明です。

## はじめ方は3通り

### 1. ダブルクリックで始める（おすすめ）

ターミナルも、Node や Python の事前インストールもいりません。

1. [最新のリリース](https://github.com/kensaurus/lazycow-studio/releases/latest)から **Lazycow-Studio-&lt;バージョン&gt;.zip** をダウンロードし、置いておく場所に展開します。
2. まず **README.TXT** を開いてください。1997年ふうの説明書で、最後に日本語の手順もあります。
3. **Start Lazycow** をダブルクリックします（Mac は初回だけ **Start Lazycow.command** を右クリック › 開く）。「WindowsによってPCが保護されました」と出たら、「詳細情報」›「実行」を選びます。新しいファイルだという意味で、危険なファイルという意味ではありません。中身はすべて [`scripts/bootstrap/windows.ps1`](../scripts/bootstrap/windows.ps1) で読めます。
4. 青いセットアップ画面が、スタジオの作業データの保存先と、素材の場所を聞きます。そのあと Node、Python、ffmpeg の固定版をダウンロードします。どれも SHA-256 を確認してからユーザーフォルダに置くので、管理者権限はいりません。10〜30分、約1.3 GB です。
5. スタジオが開き、Lazy Kenji が案内します。次からは、デスクトップの **Lazycow Studio** をダブルクリックしてください。

対応しているのは Windows 10/11（64ビット）と、Apple シリコンの Mac（macOS 14 以降）です。途中で止まったら、もう一度 **Start Lazycow** をダブルクリックしてください。続きから再開します。何が起きたかは `setup.log` に残ります。

### 2. ターミナルから: `npx lazycow install`

Node 20 以降が入っていれば、1行でインストールできます。

```
npx lazycow install
```

このバージョンのリリース zip を GitHub からダウンロードし、パッケージに組み込まれた SHA-256 と照合してから、`~/Lazycow Studio` に展開します。そのあとは、ダブルクリックと同じセットアップが始まります。別のフォルダに入れるときは `--dir <空のフォルダ>` を付けます。

コードから動かしたい開発者は、`git clone` のあと `npm ci`、`npm run setup`、`npm run review` の順に実行し、**http://127.0.0.1:4317** を開いてください。必要なものと詳しい手順は [Reference の Quick start](reference.md#quick-start) にあります。

**Docker で動かす:** clone したフォルダの `.env` に24文字以上の API トークンを書いてから（ないと起動しません）、`docker compose up -d` を実行すると、スタジオがコンテナで動きます（イメージは `ghcr.io/kensaurus/lazycow-studio`）。素材フォルダ、ポート、更新のしかたは [docs/self-host.md](self-host.md)（英語）へ。

### 3. AIエージェントをつなぐ

![Claude Code が「レビュー待ちは？」と聞くと、lazycow のMCPサーバーが確認待ちの15本を一覧にし、承認は人が行うと答えます](img/tour/07-agent.webp)

先にスタジオを起動しておきます。そのあと、ボタン1つで追加できます。Claude Code なら1行です。

[![Claude Desktop: lazycow.mcpb をダウンロード](https://img.shields.io/badge/Claude_Desktop-lazycow.mcpb-D97757?logo=claude&logoColor=white)](https://github.com/kensaurus/lazycow-studio/releases/latest/download/lazycow.mcpb)
[![Cursor に lazycow を追加](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/install-mcp?name=lazycow&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsImxhenljb3ciLCJtY3AiXX0%3D)
[![VS Code に lazycow をインストール](https://img.shields.io/badge/VS_Code-Install_lazycow-0098FF?logo=visualstudiocode&logoColor=white)](https://vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522lazycow%2522%252C%2522command%2522%253A%2522npx%2522%252C%2522args%2522%253A%255B%2522-y%2522%252C%2522lazycow%2522%252C%2522mcp%2522%255D%257D)

```
claude mcp add lazycow -- npx -y lazycow mcp
```

- **Claude Desktop:** ダウンロードした `lazycow.mcpb` を開くと、拡張機能として入ります。スタジオをダブルクリックのセットアップで入れたなら、設定は空のままで大丈夫です。ポートとトークンはスタジオの `.env` から読みます。そうでなければ、スタジオのフォルダを選んでください。
- **Cursor、VS Code、Claude Code** などの MCP クライアントは `npx -y lazycow mcp` を動かします（`{ "mcpServers": { "lazycow": { "command": "npx", "args": ["-y", "lazycow", "mcp"] } } }`）。PATH の通った Node 20 以降が必要です。ダブルクリックで入れた場合、スタジオ専用の Node は PATH に入りません。そのときは、スタジオの **Settings › Keys & AI › Use with Claude or Cursor** に出る行を使ってください。あなたの環境のパスが入った状態で表示されます。
- **MCP を使わないなら:** 同じスタジオを HTTP でも動かせます。[OpenAPI 3.1](openapi.yaml)、または `npx lazycow api GET /api/overview`。

エージェントにできるのは、スタジオの状態を見る、リールを作る、投稿を計画する、承認済みのリールを投稿する、といったことです。承認するツールはありません。ツールの一覧は [docs/mcp.md](mcp.md)（英語）にあります。

## 最初の流れ

画面の名前は、アプリの表示どおり英語で書いています。

1. 上のバーの **System**: すべての行が緑か黄色なら準備完了です。赤い行には、足りないものが書かれています。
2. **Footage › Add a folder**: 素材のフォルダを選びます。タグ付けは自動で始まります。
3. **Settings › Keys & AI › This project**: 名前、リンク、ハッシュタグ、使ってはいけない言葉を入れます。
4. **Reels › Make reels › New theme**: 見出しと、本当のことを書いた2〜3行、それぞれの行に合うカットの種類を書きます。
5. **Make reels** を押し、できたリールを1本ずつ **Review** します。見て、長さを整え、カットを入れ替えてから、**Approve** か **Reject** を押します。
6. **Settings › Accounts** で各SNSを一度だけつなぎます。**Posting › Plan posts** が、承認済みのリールを1つのSNSに1日1本ずつ予約します。

くわしい手順は [User guide](user-guide.md)（英語）にあります。

## 各ページを動きで見る

作者自身のスタジオ（群馬の嬬恋牧場Work&Camp用。映っている人は全員了承済み）で録画しました。どのGIFもページを開き、スクロールし、再生するだけで、承認・予約・適用は押していません。

| | |
|:--|:--|
| ![今日：今日出る投稿、確認待ち、夜のあいだに終わったこと、今週と先週の再生](img/pages/today.gif) **今日。** 今日出る投稿とその出し方、あなたを待っているもの、夜のあいだに終わったこと、今週と先週の再生数、素材の残り。 | ![設定 › ワークフロー：リールが通る工程をブロックでつなぎ、AIサービスと1本あたりの費用を表示。テンプレートつき](img/pages/workflow.gif) **ワークフロー。** リールが通る工程をブロックで表示。どのAIサービスが動くか、手元かクラウドか、1本あたりの費用。ブロックを押せばサービスを切り替えられます。「無料・手元だけ」「プロ仕上げ」などのテンプレートは、適用する前に変わる所と費用を見せます。 |
| ![リール：スタジオ モニターと状態別の週の表。リールを指すと中身をざっと見られます](img/pages/reels.gif) **リール。** スタジオ モニターに、段階ごとの本数・次に出る投稿・状態で色分けした7日間の表。リールの上でマウスを動かすと中身をざっと見られます。その下に、作った日ごとの全リール。 | ![確認：リールを再生し、使ったクリップと言葉を見て、承認](img/pages/review.gif) **確認。** クリップと言葉を見ながら1本ずつ再生。承認するとどのSNSの何日に入るかも表示。 |
| ![リール編集：素材、プレーヤー、設定、問題の列つきのタイムライン](img/pages/editor.gif) **リール編集。** 素材・プレーヤー・設定・タイムラインを1画面で。問題の列が各問題の位置を示し、押すとそこへ飛びます。 | ![投稿 › 週：SNSごとの列と日ごとの欄、状態別の投稿、承認済みリールのトレイ](img/pages/posting.gif) **投稿。** SNSごとの列と日ごとの欄に、状態別の投稿。スタジオが送る投稿はドラッグで別の日へ。承認済みのリールをトレイから枠に落とし、「予約する」を押したときだけ予約されます。 |
| ![結果：SNS別の再生、予想の幅と実際の再生、投稿に向いた時間のヒートマップ](img/pages/results.gif) **結果。** SNS別の再生数、誰にも表示されていないSNS、投稿ごとの予想の幅と実際の再生、あなた自身の数字から見た投稿に向いた時間。 | ![素材：あと何日分の投稿があるか、撮影場所の地図、使用済み・未使用のクリップ](img/pages/footage.gif) **素材。** 素材があと何日分の投稿になるかと撮影の目安日、撮った場所の地図、まだ使っていないクリップ。 |
| ![バージョン：予約済みリールのより良い版を、ショットごとに並べて変化を表示](img/pages/versions.gif) **バージョン。** 予約済みリールのより良い版ができたら、ショットごとに並べて違いを表示。 | ![言葉：見出しごとの使い込み具合と、それを使ったリールの成績](img/pages/words.gif) **言葉。** 見出しと文ごとに、どれだけ使い込んだかと、それを使ったリールの成績。新しいリールは新鮮な言葉を選べます。 |
| ![処理の記録：直近1日の処理を種類ごとの列で、結果別の色で表示](img/pages/log.gif) **処理の記録。** 直近1日または1週間の処理を、種類ごとの列に結果別の色で。棒を押すとログを表示。 | |
| ![設定 › アカウント：SNSごとの投稿方法と、残りのひと手間](img/pages/accounts.gif) **設定 › アカウント。** SNSごとに、どう投稿されるかと、残りのひと手間。 | ![セットアップ：InstallShield風のウィザード](img/pages/setup.gif) **セットアップ。** 1998年風のInstallShieldウィザードが、ケンジと一緒に一歩ずつ案内。 |
| ![押さないで：1999年風のポップアップで各ページを説明](img/pages/popups.gif) **押さないで。** 1999年風のポップアップで全ページを案内（Escで止まります）。 | |

## 承認は、人だけ

スタジオが決して破らないルールは、これ一つです。

- 新しいリールは下書きです。人が **Approve** を押すまで、予約もアップロードも投稿もできません。
- 顔が映っているリールは、本人の同意を確かめる（**Consent OK**）か、顔をぼかすまで承認できません。
- リールの文字を変えると、もう一度レビューに戻ります。
- 予約済みのリールを新しいバージョンに替えるのは、人が **Use the new version** を押したときだけです。
- AIのチェックで「言葉と映像が合っていない」と出たリールは、作り直すか「言葉を確認した」にチェックするまで承認できません。「すべて承認」はありません。
- AIツール、エージェント、スクリプトは、下書きを作ったり変更を提案したりできます。承認はできません。

## 費用

スタジオ、検索モデル、音楽、投稿は無料です。お金がかかるのは、自分で選んだときだけです。

- 有料のAIツール（fal.ai、OpenRouter）と、Web を調べる Firecrawl は任意です。使うときは自分のキーを入れます。Together AI のキーは保存できますが、いまはどのツールも使っていません。
- 有料の呼び出しは、先に金額を出し、上限を超えると実行しません。初期値は1日2ドル、1本2ドル、合計20ドルです。**Settings › Keys & AI** で変えられます。
- AIが承認済みのリールを書き換えることはありません。新しい下書きを作り、それをまた人がレビューします。
