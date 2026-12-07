<div align="center">

<img src="server/brand/icon-192.png" width="88" height="88" alt="Lazycow Studio のアイコン: 眠そうな牛">

# Lazycow Studio

**撮ったのはあなた。編集は Lazycow。**

スマホで撮ったままの動画を、短い投稿に仕上げます。承認（Approve）を押すと投稿します。自動で投稿できないSNSには、ファイルと文章を用意します。<br/>
無料です。投稿はすべてあなたが承認します。動画はあなたのパソコンに置いたままです。

<img src="docs/media/before-after.ja.gif" width="720" alt="これまで：撮ったままの動画でいっぱいのスマホ。Lazycow なら：良い場面を選んで短いリールを作ります。承認を押すと、1週間のうち5日分の投稿が予約されます（自分で投稿するSNSは準備まで）。">

<a href="https://github.com/kensaurus/lazycow-studio/releases/latest"><img src="https://img.shields.io/badge/%E3%83%80%E3%82%A6%E3%83%B3%E3%83%AD%E3%83%BC%E3%83%89-4d6b45?style=for-the-badge" width="240" alt="Lazycow をダウンロード"></a>

Windows 10・11、Apple シリコンの Mac、Linux。コードは不要です。ダウンロードして、展開して、ダブルクリック。

小さなホテル、ゲストハウス、カフェ、お店、クリエイターの方に · [English](README.md)

</div>

## 使う前と、使ったあと

| これまで | Lazycow なら |
|:--|:--|
| スマホに動画が何百本。投稿はゼロ | フォルダの中から良い場面を見つけます |
| 動画1本の編集に、ひと晩 | 無料の音楽に合わせた、縦型の短いリールに |
| 何週間も投稿を忘れる | 1本ずつ承認すると、1週間分の投稿を予約（自分で投稿するSNSは準備まで） |
| 何を撮ればいいかわからない | 次に撮るものを教えます |

- **承認を押すまで、何も投稿されません。** AIは下書きを作れますが、承認はできません。
- **素材は、あなたのパソコンの中に置いたまま。** スタジオはファイルを読むだけです。外に出るのは、承認した投稿と、有料のAIツールのキーを入れたときだけです。

## 3つのステップ

### 1. パソコンを確認する（10秒）

1行を貼り付けます。READY（使えます）、SLOW（遅めです）、BLOCKED（使えません）と、その理由が出ます。何もインストールしません。

Windows（PowerShell）:

```
irm https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.ps1 | iex
```

Mac・Linux（ターミナル）:

```
curl -fsSL https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.sh | sh
```

飛ばしても大丈夫です。セットアップの最初に、同じ確認をします。

### 2. ダウンロードして、ダブルクリック

1. スマホの動画を、パソコンのフォルダにコピーします。
2. [最新リリース](https://github.com/kensaurus/lazycow-studio/releases/latest)から **Lazycow-Studio-&lt;version&gt;.zip** をダウンロードし、ずっと置いておく場所に展開します。
3. **Start Lazycow** をダブルクリックします。
   - Mac の初回は、**Start Lazycow.command** を右クリックして「開く」。
   - 「WindowsによってPCが保護されました」と出たら、**詳細情報**、**実行** の順に押します。新しいファイルなので出る表示です。[中身はすべて読めます](scripts/bootstrap/windows.ps1)。
   - Linux は、展開したフォルダで `bash scripts/bootstrap/linux.sh` を実行します。
4. 動画の場所を聞かれたあと、必要なものをダウンロードします（約1.3GB、10〜30分）。

途中で止まったら、もう一度 Start Lazycow をダブルクリックしてください。続きから始まります。

### 3. 最初のリールを承認する

1. **Make reels** を押して、テーマを選びます。
2. リールを見ます。長さ、カット、言葉も変えられます。
3. **Approve**（承認）を押します。SNSを一度つなげば、投稿を予約します。

![確認でリールを再生し、ポインターを承認ボタンに置いたところ。続いて、各SNSに1日1本ずつ予約済みの投稿の週表](docs/img/approve.gif)

*群馬の嬬恋牧場Work&Campのリールを作っている、私たちのスタジオです（映っている人は全員了承済み）。[40秒のデモ動画](docs/media/lazycow-demo.mp4)*

次は、[くわしい使い方](docs/reference.ja.md)と[撮影ガイド](docs/filming-guide.ja.md)へ。

## 投稿できるSNS

| 承認のあと、Lazycow が投稿 | あなたが投稿（ファイルと文章は用意します） |
|:--|:--|
| YouTube ショート、Facebook ページ、Instagram ストーリーズ、Bluesky | X、TikTok、LinkedIn、Pinterest、Google マップ、LINE |

各SNSへの投稿は週5本までです。投稿の時間には、パソコンをつけておいてください。理由と規約: [How each network is posted](docs/network-rules.md)（英語）。

## 費用

スタジオ、検索、音楽、投稿は無料です。スローモーションや音声などの有料AIツールは任意で、自分のキーを使います。金額の上限も決められます。[費用のくわしい説明](docs/reference.ja.md#費用)

リール1本は、速いデスクトップで6〜7分、8スレッドのパソコンでその約2倍かかります。メモリは6GB以上、ディスクの空きは9GB以上が必要です。

## 開発者とAIエージェント向け

スタジオを起動してから、AIツールに追加します。エージェントは、リールの作成、投稿の計画、承認済みリールの投稿ができます。承認はできません。

```
claude mcp add lazycow -- npx -y lazycow mcp
```

[Claude Desktop、Cursor、VS Code](docs/reference.ja.md#3-aiエージェントをつなぐ) · [MCP](docs/mcp.md) · [HTTP API](docs/openapi.yaml) · [Docker・サーバー](docs/self-host.md) · [しくみ](docs/architecture.md) · [予定](docs/ROADMAP.md) · [変更履歴](CHANGELOG.md)（リンク先は、1つ目のほかは英語）

## 応援する

スタジオは無料で、これからも無料です。編集の手間が減ったと感じたら、開発費としてお支払いいただけます。一度だけでも（金額は自由）、月額でも（月 ¥500 から）大丈夫です。支払ってもアプリの機能は増えません。

プランの内容と解約の方法: [SUPPORTING.md の日本語の説明](docs/SUPPORTING.md#日本語)

## ライセンス

スタジオのコードは **[Apache License 2.0](LICENSE)** です。

> **Remotion のライセンスは別です。** 画面の文字を描くのと、プロダクト動画の書き出しに [Remotion](https://www.remotion.dev) を使っています。Remotion には独自のライセンスがあります（remotion-dev/remotion の `LICENSE.md`）。個人、非営利団体、従業員3人までの営利企業なら無料です。**従業員が4人以上の会社がこのスタジオでリールやプロダクト動画を作るには、[Remotion の会社向けライセンス](https://www.remotion.dev/license)が必要です。** これはあなたと Remotion の間の契約で、スタジオの Apache ライセンスには含まれません。[NOTICE](NOTICE) も見てください。

ほかの部品、モデル、フォント、音楽とそれぞれのライセンスは [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md) にあります。「Lazycow」「Lazycow Studio」という名前とアイコンは kensaurus LLC の商標で、ライセンスの対象外です。フォークするときは、別の名前とアイコンを付けてください（[TRADEMARKS.md](docs/TRADEMARKS.md)）。

## 作者

Lazycow Studio は **[kensaurus](https://kensaur.us)** が作っています。使うだけなら、何もしなくて大丈夫です。https://kensaur.us へのリンクをいただけると、とてもうれしいです。

## 同じ作者のほかのアプリ

<!-- apps:start (generated from kensaur.us/apps.json: node scripts/gen-readme-apps.mjs) -->
| | |
| --- | --- |
| <img src="https://tsumagoi.kensaur.us/apple-touch-icon.png" width="20" height="20" alt="嬬恋牧場Work&Camp icon"> **[嬬恋牧場Work&Camp](https://tsumagoi.kensaur.us/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: 自分たちで運営する、山の24時間ラウンジ | <img src="https://kensaur.us/mushi-mushi/docs/apple-touch-icon.png" width="20" height="20" alt="Mushi Mushi icon"> **[Mushi Mushi](https://kensaur.us/mushi-mushi/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: AIで作ったアプリが壊れた理由を説明し、直し方をエディタに渡す |
| <img src="https://solo-boss.kensaur.us/apple-touch-icon.png" width="20" height="20" alt="一人社長 icon"> **[一人社長](https://solo-boss.kensaur.us/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: 一人会社の帳簿づけから、決算・申告まで | <img src="https://kensaurus.github.io/skills/logo.png" width="20" height="20" alt="kenji skills icon"> **[kenji skills](https://github.com/kensaurus/skills?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: AIのコーディング助手を、最後まで正しく動かす手順書集 |
| <img src="https://kensaur.us/tsumagoi-plan/cabbage-icon.svg" width="20" height="20" alt="牧場計画 icon"> **[牧場計画](https://kensaur.us/tsumagoi-plan/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: 嬬恋牧場Work&Campの事業計画書 | <img src="https://kensaur.us/daily-reports/favicon.svg" width="20" height="20" alt="日報台帳 icon"> **[日報台帳](https://kensaur.us/daily-reports/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: チームの日々の作業を記録する日報アプリ |
| <img src="https://kensaur.us/skin-analysis/apple-touch-icon.png" width="20" height="20" alt="肌診断 icon"> **[肌診断](https://kensaur.us/skin-analysis/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: 自撮り1枚で、肌のスコアとケアのヒント | <img src="https://kensaur.us/project-flow/favicon.svg" width="20" height="20" alt="ProjectFlow icon"> **[ProjectFlow](https://kensaur.us/project-flow/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: 案件・見積・請求・納品を、ひとつの画面で |
| <img src="https://kensaur.us/glot-it/icon-512.png" width="20" height="20" alt="glot.it icon"> **[glot.it](https://kensaur.us/glot-it/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: AIの先生と話せる、タイ語学習アプリ | <img src="https://kensaur.us/cheezu/assets/apple-touch-icon.png" width="20" height="20" alt="Cheezu icon"> **[Cheezu](https://kensaur.us/cheezu/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: ゲスト全員に、使い捨てカメラを |
| <img src="https://kensaur.us/yen-yen/apple-icon.png" width="20" height="20" alt="yen-yen icon"> **[yen-yen](https://kensaur.us/yen-yen/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: 銀行ログイン不要、ふたりでつける家計簿 | <img src="https://kensaur.us/the-wanting-mind/pwa-512x512.png" width="20" height="20" alt="渇望する心 icon"> **[渇望する心](https://kensaur.us/the-wanting-mind/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: 人はなぜ欲しがるのか。無料で読める本 |
| <img src="https://talk.kensaur.us/pwa-192.png" width="20" height="20" alt="lets-talk icon"> **[lets-talk](https://talk.kensaur.us/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: 気まずい一文を送る前に採点 |  |
<!-- apps:end -->
