<div align="center">

<img src="server/brand/icon-192.png" width="88" height="88" alt="Lazycow Studio のアイコン: 眠そうな牛">

# Lazycow Studio

**撮ったのはあなた。編集は Lazycow。**

スマホに眠っている動画から、投稿できる短い動画を作ります。<br/>
無料です。「承認」を押した動画だけが外に出ます。元の動画は、パソコンに置いたままです。

<a href="https://kensaur.us/lazycow/ja/"><img src="docs/media/real-reels.webp" width="840" alt="できあがったリール5本を並べて再生：たこ焼き、草原の建物、図で説明する動画、上から見た秋のカラマツ、白黒の冬の谷。どれも日本語の見出しに英語が付いています。"></a>

*Lazycow が作り、私たちが承認して自分たちの場所のために投稿した、実際のリールです。[大きく見る](https://kensaur.us/lazycow/ja/)*

<a href="https://github.com/kensaurus/lazycow-studio/releases/latest/download/Lazycow-Studio.zip"><img src="https://img.shields.io/badge/%E3%83%80%E3%82%A6%E3%83%B3%E3%83%AD%E3%83%BC%E3%83%89-4d6b45?style=for-the-badge" width="240" alt="Lazycow をダウンロード"></a>

Windows 10・11、Apple のチップ（M1以降）の Mac、Linux。コードは不要です。ダウンロードして、展開して、開くだけ。パソコンで動きます。スマホ、タブレット、Chromebook では動きません。今スマホで見ているときは、このページを自分に送ってください。

小さなホテル、ゲストハウス、カフェ、お店、クリエイターの方に · [English](README.md)

</div>

## ひとことで言うと

- **してくれること:** スマホの動画が入ったフォルダーを渡すと、良い場面を見つけて、言葉と音楽のついた短い動画を作ります。
- **あなたがすること:** 1本ずつ見て、**承認** か **却下** を押します。それまでは、何も外に出ません。
- **費用:** 無料です（4人以上の会社は[こちら](#ライセンス)）。ご自分のパソコンで動き、会員登録もいりません。
- **いまの段階:** ベータ版です。自分たちは毎日使っていて、新しい版は Windows、Mac、Linux に実際に入れて確かめています。外の方に使っていただいた数はまだ少ないので、小さな不具合があります。困ったことは[教えてください](https://github.com/kensaurus/lazycow-studio/issues)。
- **かかる時間:** 準備は最初の一度だけ、10〜30分。そのあとは週に10分ほどです。

## あなたはどれですか

いちばん近いものを押してください。用意するもの、できあがるもの、最初に書くひとことがわかります。

<table>
<tr>
<td width="25%" align="center" valign="top"><a href="docs/use-cases.ja.md#カフェお店飲食店"><img src="docs/img/uses/pick-cafe.webp" alt="カウンターの上のカップとドリッパーの絵"></a><br/><b><a href="docs/use-cases.ja.md#カフェお店飲食店">カフェ・お店</a></b></td>
<td width="25%" align="center" valign="top"><a href="docs/use-cases.ja.md#ゲストハウス宿キャンプ場"><img src="docs/img/uses/pick-inn.webp" alt="窓辺のベッドの絵"></a><br/><b><a href="docs/use-cases.ja.md#ゲストハウス宿キャンプ場">宿・キャンプ場</a></b></td>
<td width="25%" align="center" valign="top"><a href="docs/use-cases.ja.md#語学の先生"><img src="docs/img/uses/pick-teacher.webp" alt="ローマ字とタイ文字の吹き出しの絵"></a><br/><b><a href="docs/use-cases.ja.md#語学の先生">語学の先生</a></b></td>
<td width="25%" align="center" valign="top"><a href="docs/use-cases.ja.md#アプリを作っている人"><img src="docs/img/uses/pick-app.webp" alt="アプリを映したスマホの絵"></a><br/><b><a href="docs/use-cases.ja.md#アプリを作っている人">アプリを作っている</a></b></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><a href="docs/use-cases.ja.md#旅を撮る人"><img src="docs/img/uses/pick-travel.webp" alt="山のふもとの湖に浮かぶ舟の絵"></a><br/><b><a href="docs/use-cases.ja.md#旅を撮る人">旅を撮る</a></b></td>
<td width="25%" align="center" valign="top"><a href="docs/use-cases.ja.md#djバンド"><img src="docs/img/uses/pick-dj.webp" alt="ブースに立つDJの絵"></a><br/><b><a href="docs/use-cases.ja.md#djバンド">DJ・バンド</a></b></td>
<td width="25%" align="center" valign="top"><a href="docs/use-cases.ja.md#一日中撮っているカメラ"><img src="docs/img/uses/pick-camera.webp" alt="三脚に載ったカメラの絵"></a><br/><b><a href="docs/use-cases.ja.md#一日中撮っているカメラ">一日中撮っているカメラ</a></b></td>
<td width="25%" align="center" valign="top"><a href="docs/use-cases.ja.md#aiエージェントに任せる"><img src="docs/img/uses/pick-agent.webp" alt="眠っている牛の絵"></a><br/><b><a href="docs/use-cases.ja.md#aiエージェントに任せる">AIに任せる</a></b></td>
</tr>
</table>

## ひとことで、設定が終わる

まっさらな画面が「何をしていますか？」と聞くので、いつもの言葉で答えます。設定を探す必要はありません。

> 京都で小さなパン屋「こむぎ」をやっています。InstagramとTikTokに週2本。値段は書かないで。

<a href="docs/one-prompt-setup.ja.md"><img src="docs/img/one-prompt-setup.ja.webp" width="840" alt="設定のチャット。左に質問と答え、右に、その答えから建っていく小さなスタジオ。屋根に名前の看板、時計、投稿先ごとの郵便受け、最初の動画が映る画面。"></a>

- **話すたびに、建っていきます。** どの質問にも、おすすめの答えが出ます。変わるところは先に全部見られて、「すべて元に戻す」で戻せます。
- **あとからも聞けます。** 迷ったら、上の **？**（スマホではランプ→ **聞く**）を押して「投稿が出ないのはなぜ？」と聞いてください。理由を答えて、そのページを開きます。
- **会員登録はいりません。** AIがなくても、スタジオが7つの質問をします。Claude Codeや、お使いのAIエージェントとも話せます。

[くわしい説明](docs/one-prompt-setup.ja.md)

## 動画で見る使い方

声と字幕のついた短い動画です。絵を押すと開きます。[1ページで全部見る](https://kensaur.us/lazycow/ja/guide/)、[文字で読む](docs/user-guide.ja.md)。

<table>
<tr>
<td width="33%" align="center" valign="top"><a href="https://kensaur.us/lazycow/ja/guide/#idea"><img src="docs/img/howto/ja/idea.webp" alt="動画「これはなに？」を開く"></a><br/><b>これはなに？</b></td>
<td width="33%" align="center" valign="top"><a href="https://kensaur.us/lazycow/ja/guide/#install-windows"><img src="docs/img/howto/ja/install-windows.webp" alt="動画「1. パソコンに入れる」を開く"></a><br/><b>1. パソコンに入れる</b></td>
<td width="33%" align="center" valign="top"><a href="https://kensaur.us/lazycow/ja/guide/#add"><img src="docs/img/howto/ja/add.webp" alt="動画「2. 動画を入れる」を開く"></a><br/><b>2. 動画を入れる</b></td>
</tr>
<tr>
<td width="33%" align="center" valign="top"><a href="https://kensaur.us/lazycow/ja/guide/#make"><img src="docs/img/howto/ja/make.webp" alt="動画「3. 1本作る」を開く"></a><br/><b>3. 1本作る</b></td>
<td width="33%" align="center" valign="top"><a href="https://kensaur.us/lazycow/ja/guide/#watch"><img src="docs/img/howto/ja/watch.webp" alt="動画「4. 見て、OKを出す」を開く"></a><br/><b>4. 見て、OKを出す</b></td>
<td width="33%" align="center" valign="top"><a href="https://kensaur.us/lazycow/ja/guide/#post"><img src="docs/img/howto/ja/post.webp" alt="動画「5. 投稿する」を開く"></a><br/><b>5. 投稿する</b></td>
</tr>
</table>

## 3つのステップ

### 1. ダウンロードして、ダブルクリック

1. [Lazycow をダウンロード](https://github.com/kensaurus/lazycow-studio/releases/latest/download/Lazycow-Studio.zip)して、ずっと置いておく場所に展開します。このフォルダがLazycowの本体です。
2. **Start Lazycow** をダブルクリックします。
   - 「WindowsによってPCが保護されました」と出たら、**詳細情報**、**実行** の順に押します。Windowsがまだ、このファイルを知らないためです。[中身はすべて読めます](scripts/bootstrap/windows.ps1)。 「実行」が出ないときは、知っているアプリだけを開く設定になっています（学校や会社のパソコンに多い設定です）。今は別のパソコンをお使いください。
   - Mac の初回は、**Start Lazycow.command** を開くと Mac が止めます。「完了」を押し（「ゴミ箱に入れる」ではありません）、1時間以内に「システム設定 › プライバシーとセキュリティ」を下まで進めて「このまま開く」を押します。Mac のパスワードを入力します。
   - Linux は、**Start Lazycow.sh** を右クリックして「プログラムとして実行」を選びます（ターミナルなら `bash "Start Lazycow.sh"`）。
3. **はじめる** を押して、あとは待つだけです。質問はありません。必要なものをダウンロードし（約1.3GB、10〜30分）、終わるとスタジオが開きます。
   - Mac と Linux では、文字だけの画面が開きます。そのままで大丈夫です。質問には Enter を押してください。
4. まっさらな画面が、何をしているかを聞きます。ひとこと答えると、[スタジオが建っていきます](#ひとことで設定が終わる)。飛ばすときは **あとで** を押します。

途中で止まったら、もう一度 Start Lazycow をダブルクリックしてください。続きから始まります。困ったとき、更新、削除の方法は[こちら](docs/reference.ja.md#困ったとき)です。

<details>
<summary>このパソコンで使えるか不安な方へ：何もインストールしない、10秒の確認</summary>

READY（使えます）、SLOW（遅めです）、BLOCKED（使えません）と、その理由が出ます。セットアップの最初に同じ確認をするので、飛ばしても大丈夫です。

Windows（PowerShell）:

```
irm https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.ps1 | iex
```

Mac・Linux（ターミナル）:

```
curl -fsSL https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.sh | sh
```

</details>

### 2. 動画を入れる

画面に動画をドラッグするか、フォルダを選びます。まだスマホの中なら、**スマホから** を押します。何をしているかを答えてあれば、1本目のリール（スマホ用の短い縦の動画）を作るボタンがひとつ出ています。飛ばした場合は、カフェ、宿、キャンプ場、お店など、いちばん近いものを押します。

手元に動画がないときは、**サンプルのカフェで試す**を押すと、架空のカフェの写真10枚からリールが1本できます。

### 3. 見て、承認を押す

長さ、カット、言葉も変えられます。そのあとは、スマホに送って自分で投稿するか、SNSをつないで Lazycow に投稿させます。つなぎ方は画面が1つずつ教えてくれます。YouTube と Facebook は、最初に一度だけ設定が必要です（YouTube は10分ほど）。

![確認でリールを再生し、ポインターを承認ボタンに置いたところ。続いて、各SNSに1日1本ずつ予約済みの投稿の週表](docs/img/approve.gif)

### 迷ったら、画面の下を見てください

どのページの下にも、そのページの役割が出ます。**次へ** を押すと次のページへ進みます。**今日 › 道のり** は、5つの手順を牛が歩く地図です。**今日 › まきば** では、撮った動画が花になり、できた動画で納屋が建ちます。目標は週に3つだけです（[くわしく・オフにする方法](docs/pasture.md)、英語）。

![道のり：素材から結果までの5つの駅を描いたドット絵の地図。駅を押すと牛がそこへ歩き、やることが出る](docs/img/pages/way.gif)

次は、[はじめての1本](docs/first-reel.ja.md)（作業は10分ほど）へ。そのあと、[撮影ガイド](docs/filming-guide.ja.md)と[ストーリーボックス](docs/story-boxes.ja.md)をどうぞ。細かいことを調べるときは[くわしい使い方](docs/reference.ja.md)があります。

## 使う前と、使ったあと

<img src="docs/media/before-after.ja.gif" width="720" alt="これまで：撮ったままの動画でいっぱいのスマホ。Lazycow なら：良い場面を選んで短いリールを作ります。承認を押すと、1週間のうち5日分の投稿が予約されます（自分で投稿するSNSは準備まで）。">

## 動画は、どこにあるの？

ずっと、あなたのパソコンの中です。**承認** を押すまで、何も投稿されません。

<p align="center"><img src="docs/img/how-it-works.ja.svg" width="480" alt="あなた（ブラウザ）、AI、自分のスクリプトは、どれもあなたのパソコンの中のスタジオにつながります。写真と動画は読むだけで変えません。場面を選び、リールを作るのもパソコンの中です。あなたが承認を押したあとで、使っているSNSへ出ます。クラウドのAIは、自分の有料キーを入れるまでオフです。"></p>

外に出るのは、承認した投稿と、有料のAIツールのキーを入れたときだけです。[何が、どこへ送られるか](docs/architecture.md#what-leaves-your-computer)（英語）。

## アプリの画面

ブラウザで開き、あなたのパソコンの中で動きます。動画を入れたあとは、最初のページで、予約済みの投稿と、あなたの対応が必要なことがわかります。

<p align="center"><img src="docs/img/pages/today.gif" width="840" alt="「今日」のページ：眠る牛と「All quiet. Your posts are booked.」の文字。次に出る投稿がスマホの中で再生され、下に素材・作る・確認・投稿・学ぶの5枚のカードが並びます。"></p>

<table>
<tr>
<td width="50%" valign="top">
<b>素材</b><br/>
点の1つ1つが、あなたが撮った写真や動画です。写っているものごとに集まります。右の一覧が、次に撮るものを教えます。<br/><br/>
<img src="docs/img/tour/01-footage.webp" alt="素材のページ：山、キッチン、テント、夜などに分かれた点の地図と、右に次に撮るものの一覧">
</td>
<td width="50%" valign="top">
<b>作る</b><br/>
テーマを選んでボタンを押します。言葉に合うクリップを Lazycow が選び、音楽を付けてリールにします。<br/><br/>
<img src="docs/img/make-reels.webp" alt="作るページ：テーマが並び、1つを選んだところ。下にリールを作るボタン">
</td>
</tr>
<tr>
<td width="50%" valign="top">
<b>確認</b><br/>
リールを見て、必要ならクリップ、言葉、音楽を変えます。<br/><br/>
<img src="docs/img/review.webp" alt="リール編集：素材の一覧、プレーヤー、文字・動画・音楽・効果音のタイムライン">
</td>
<td width="50%" valign="top">
<b>投稿</b><br/>
どの日の何時に、どのSNSへ何が出るかがわかります。<br/><br/>
<img src="docs/img/pages/wall.gif" alt="投稿のページ：これから数日のリールが大きな表紙で並び、時刻とSNSが付いています。ポインターを置いた1本が再生されます">
</td>
</tr>
</table>

*群馬の嬬恋牧場Work&Campのリールを作っている、私たちのスタジオです（映っている人は全員了承済み）。画像は英語表示ですが、日本語に切り替えられます。*

## 投稿できるSNS

| SNS | 承認のあと、誰が投稿するか |
|:--|:--|
| YouTube ショート、Facebook ページ、Instagram ストーリーズ、Bluesky、Mastodon | スタジオ |
| n8n、Make、Zapier、自分のプログラム（[つなぎ方](docs/integrations.md)） | 予約した時刻に、スタジオが動画を渡します |
| そのほかのネットワーク（[プラグイン](docs/plugins.md)） | プラグインをオンにすると、スタジオが投稿します |
| TikTok、LinkedIn、Pinterest、Google マップ、LINE | あなた（ファイルと文章は用意します）。あなたの Chrome に入力させることもできます。各サイトの規約がスクリプトを禁じているため、はじめはオフです。 |
| Instagram フィードのリール | オンにすると、スタジオが投稿します。別の人が運用しているアカウントも多いため、はじめはオフです。 |
| Threads | あなた（ファイルと文章は用意します） |
| X | あなた。[Xの有料サービス](docs/integrations.md#x)につなぐと、スタジオが投稿します（1投稿 約0.015ドルをXに支払い） |

各SNSへの投稿は1日1本、週5本までです。投稿の時間には、パソコンをつけておいてください。理由と規約: [How each network is posted](docs/network-rules.md)（英語）。

## 費用

スタジオ、検索、音楽、投稿は無料です。スローモーションや音声などの有料AIツールは任意で、自分のキーを使います。金額の上限も決められます。[費用のくわしい説明](docs/reference.ja.md#費用)

リール1本は、速いデスクトップで6〜7分、8スレッドのパソコンでその約2倍かかります。メモリは6GB以上、ディスクの空きは9GB以上が必要です。

## 開発者とAIエージェント向け

スタジオを起動してから、AIツールに追加します。エージェントは、リールの作成、投稿の計画、承認済みリールの投稿ができます。承認はできません。

```
claude mcp add --scope user lazycow -- npx -y lazycow mcp
```

プラグインとして入れると、素材から承認済みリールまでの進め方もClaudeに伝わります：`/plugin marketplace add kensaurus/lazycow-studio`、
続けて `/plugin install lazycow@lazycow-studio`。

[Claude Desktop、Cursor、VS Code](docs/reference.ja.md#3-aiエージェントをつなぐ) · [MCP](docs/mcp.md) · [アシスタント（Claude Codeに下書きを任せる）](docs/assistant.md) · [HTTP API](docs/openapi.yaml) · [Docker・サーバー](docs/self-host.md) · [しくみ](docs/architecture.md) · [予定](docs/ROADMAP.md) · [変更履歴](CHANGELOG.md)（リンク先は、1つ目のほかは英語）

## 応援する

スタジオは無料で、これからも無料です。編集の手間が減ったと感じたら、開発費としてお支払いいただけます。一度だけでも（金額は自由）、月額でも（月 ¥500 から）大丈夫です。支払ってもアプリの機能は増えません。

プランの内容と解約の方法: [SUPPORTING.md の日本語の説明](docs/SUPPORTING.md#日本語)

## ライセンス

スタジオのコードは **[Apache License 2.0](LICENSE)** です。

> **Remotion のライセンスは別です。** 画面の文字を描くのと、プロダクト動画の書き出しに [Remotion](https://www.remotion.dev) を使っています。Remotion には独自のライセンスがあります（remotion-dev/remotion の `LICENSE.md`）。個人、非営利団体、従業員3人までの営利企業なら無料です。**従業員が4人以上の会社がこのスタジオでリールやプロダクト動画を作るには、[Remotion の会社向けライセンス](https://www.remotion.dev/license)が必要です。** これはあなたと Remotion の間の契約で、スタジオの Apache ライセンスには含まれません。[NOTICE](NOTICE) も見てください。

ほかの部品、モデル、フォント、音楽とそれぞれのライセンスは [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md) にあります。「Lazycow」「Lazycow Studio」という名前とアイコンは kensaurus LLC の商標で、ライセンスの対象外です。フォークするときは、別の名前とアイコンを付けてください（[TRADEMARKS.md](docs/TRADEMARKS.md)）。

## 作者

Lazycow Studio は **[kensaurus](https://kensaur.us)** が作っています。使うだけなら、何もしなくて大丈夫です。https://kensaur.us へのリンクをいただけると、とてもうれしいです。

AIエージェントでアプリを作る方へ。オープンソースをあと2つ公開しています。アプリにつける不具合報告ボタン [Mushi Mushi](https://kensaur.us/mushi-mushi/) と、コーディング用AIの手順書集 [kenji skills](https://github.com/kensaurus/skills) です。

