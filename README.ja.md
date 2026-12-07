<div align="center">

# Lazycow Studio

**撮ったのはあなた。編集は Lazycow。**

スマホに撮りっぱなしの動画を、短い投稿にします。あなたが承認（Approve）を押すと、投稿します。<br/>
無料で、あなたのパソコンの中で動きます。

<img src="docs/media/before-after.ja.gif" width="720" alt="これまで：撮りっぱなしの動画でいっぱいのスマホ。Lazycow なら：良い場面を選び、短いリールを作り、あなたが承認を押すと、1週間のうち5日分の投稿が予約されます。">

<a href="https://github.com/kensaurus/lazycow-studio/releases/latest"><img src="https://img.shields.io/badge/%E3%83%80%E3%82%A6%E3%83%B3%E3%83%AD%E3%83%BC%E3%83%89-4d6b45?style=for-the-badge" width="240" alt="Lazycow をダウンロード"></a>

Windows 10・11、Apple シリコンの Mac、Linux。コードは不要です。ダウンロードして、展開して、ダブルクリック。

小さなホテル、ゲストハウス、カフェ、お店、クリエイターの方に · [English](README.md)

</div>

## 使う前と、使ったあと

| これまで | Lazycow なら |
|:--|:--|
| スマホに動画が何百本。投稿はゼロ | フォルダの中から良い場面を見つけます |
| 動画1本の編集に、ひと晩 | 無料の音楽に合わせた、縦型の短いリールに |
| 何週間も投稿を忘れる | 1本ずつ承認したら、1週間分の投稿を予約 |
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

同じ作者のアプリ: [Mushi Mushi](https://kensaur.us/mushi-mushi/?utm_source=lazycow&utm_medium=readme&utm_campaign=family) · [kenji skills](https://kensaur.us/notes/kenji-skills/?utm_source=lazycow&utm_medium=readme&utm_campaign=family) · [嬬恋牧場Work&Camp](https://tsumagoi.kensaur.us/?utm_source=lazycow&utm_medium=readme&utm_campaign=family) · [すべてのアプリ](https://kensaur.us/?view=portfolio&utm_source=lazycow&utm_medium=readme&utm_campaign=family)
