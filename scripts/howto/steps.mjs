/**
 * FILE: scripts/howto/steps.mjs
 * PURPOSE: What is said and pressed in each how-to video, in English and Japanese.
 * OVERVIEW: FILMS in the order a newcomer meets them. A step has the spoken line (en, ja) and `do`, what the browser does
 *           while it is read. scripts/howto/record.mjs has the verbs: look (the camera), point, press, type, cut.
 *           say: { ja } gives another spelling to the voice where it reads the written one wrong.
 * NOTES: Said the way one would say it to a parent sitting beside you: one thing at a time, the words that are on the
 *        button, and no word that only the studio knows.
 */
/** @typedef {{ en: string, ja: string, say?: { en?: string, ja?: string }, do?: (h: any) => Promise<void> }} Step */
const at = (/** @type {string} */ hash) => (/** @type {string} */ base) => `${base}/#/${hash}`;
const page = (/** @type {string} */ name) => (/** @type {string} */ _base, /** @type {string} */ lang) => new URL(`./${name}.html#${lang}`, import.meta.url).href;

/** @type {{ id: string, color: string, fresh?: boolean, start: (base: string, lang: string) => string, settle?: number, roots?: (v: any, lang: string) => any, title: { en: string, ja: string }, next: { en: string, ja: string }, steps: Step[] }[]} */
export const FILMS = [
  { id: "idea", color: "#ffd23f", start: page("idea"), settle: 400,
    title: { en: "What is Lazycow?", ja: "Lazycowって、なに？" }, next: { en: "Next: put it on your computer", ja: "次は、パソコンに入れます" },
    steps: [
      { en: "You have lots of videos on your phone. Nobody ever sees them.", ja: "スマホの中に、動画がたくさん。でも、だれも見ていません。" },
      { en: "Lazycow looks at every one of them, on your own computer.", ja: "Lazycowは、その全部に目を通します。ご自分のパソコンの中だけで。", say: { ja: "レイジーカウは、その全部に目を通します。ご自分のパソコンの中だけで。" }, do: async (h) => { await h.page.evaluate("go(1)"); } },
      { en: "It picks the best moments, and makes one short video with words and music.", ja: "いい場面を選んで、言葉と音楽のついた短い動画を1本作ります。", do: async (h) => { await h.page.evaluate("go(2)"); } },
      { en: "You watch it. Nothing goes out until you say yes.", ja: "できたら、見て確かめます。「はい」と言うまで、どこにも出ません。", do: async (h) => { await h.page.evaluate("go(3)"); } },
      { en: "Then you post it: on YouTube, on Instagram, or wherever your friends and customers are.", ja: "そして投稿します。YouTubeでも、Instagramでも、見てほしい人のいる場所へ。", do: async (h) => { await h.page.evaluate("go(4)"); } },
      { en: "It is free. You need a Windows computer, or a Mac. Let's put it on yours.", ja: "無料です。WindowsかMacのパソコンが必要です。さっそく、入れてみましょう。", do: async (h) => { await h.page.evaluate("go(5)"); } },
    ] },
  { id: "install-windows", color: "#7cc0ff", start: page("install-windows"), settle: 400,
    title: { en: "Put it on a Windows computer", ja: "Windowsに入れる" }, next: { en: "Next: bring in your videos", ja: "次は、動画を入れます" },
    steps: [
      { en: "On the Lazycow page, press Download.", ja: "Lazycowのページで「無料でダウンロード」を押します。", say: { ja: "レイジーカウのページで、無料でダウンロード、を押します。" }, do: async (h) => { await h.press("#get"); } },
      { en: "Open your Downloads folder. Press the file with the right button of the mouse, choose Extract All, and then Extract.", ja: "「ダウンロード」フォルダを開きます。ファイルを右クリックして「すべて展開」を選び、「展開」を押します。", do: async (h) => { await h.page.evaluate("go('folder')"); await h.wait(1.2); await h.press("#zip"); await h.wait(1.4); await h.press("#extract"); await h.wait(1); await h.press("#extract2"); } },
      { en: "Open the new folder, and press Start Lazycow twice, quickly.", ja: "新しいフォルダを開いて「Start Lazycow」をダブルクリックします。", say: { ja: "新しいフォルダを開いて、スタート・レイジーカウを、ダブルクリックします。" }, do: async (h) => { await h.wait(.8); await h.press("#start"); } },
      { en: "Windows may say that it protected your PC. That is because it does not know Lazycow yet. Press More info.", ja: "「WindowsによってPCが保護されました」と出ることがあります。Windowsがまだ、Lazycowを知らないためです。「詳細情報」を押します。", say: { ja: "ウィンドウズによってピーシーが保護されました、と出ることがあります。ウィンドウズがまだ、レイジーカウを知らないためです。詳細情報、を押します。" }, do: async (h) => { await h.look("#guard"); await h.wait(4.2); await h.press("#more"); } },
      { en: "Then press Run anyway.", ja: "次に「実行」を押します。", do: async (h) => { await h.press("#run"); } },
      { en: "This window opens. Press Set it up. That is all: it takes ten to thirty minutes, only this first time, and it asks nothing.", ja: "この画面が開いたら、「はじめる」を押します。あとは待つだけです。10分から30分かかるのは、初めの1回だけです。", do: async (h) => { await h.wait(1.6); await h.press("#go"); await h.wait(1); await h.look(null); } },
      { en: "That's it. Keep that folder, because it is the program. Next time, press the cow on your desktop, twice.", ja: "これで完了です。さっきのフォルダは、消さないでください。次からは、デスクトップの牛をダブルクリックします。", do: async (h) => { await h.page.evaluate("go('done')"); await h.wait(1.6); await h.point("#icon"); } },
    ] },
  { id: "install-mac", color: "#7cc0ff", start: page("install-mac"), settle: 400,
    title: { en: "Put it on a Mac", ja: "Macに入れる" }, next: { en: "Next: bring in your videos", ja: "次は、動画を入れます" },
    steps: [
      { en: "On the Lazycow page, press Download.", ja: "Lazycowのページで「無料でダウンロード」を押します。", say: { ja: "レイジーカウのページで、無料でダウンロード、を押します。" }, do: async (h) => { await h.press("#get"); } },
      { en: "In your Downloads folder, open the file, then the new folder, and then Start Lazycow.", ja: "「ダウンロード」フォルダでファイルを開き、新しいフォルダの「Start Lazycow」を開きます。", say: { ja: "ダウンロードフォルダでファイルを開き、新しいフォルダの、スタート・レイジーカウを開きます。" }, do: async (h) => { await h.page.evaluate("go('folder')"); await h.wait(1.4); await h.press("#zip"); await h.wait(1.4); await h.press("#start"); } },
      { en: "Your Mac says it cannot check this program. That is because it does not know Lazycow yet. Press Done.", ja: "「確認できませんでした」と出ます。Macがまだ、Lazycowを知らないためです。「完了」を押します。", say: { ja: "確認できませんでした、と出ます。マックがまだ、レイジーカウを知らないためです。完了、を押します。" }, do: async (h) => { await h.look("#guard"); await h.wait(4.4); await h.press("#ok"); } },
      { en: "Open System Settings, then Privacy and Security. Go down, and press Open Anyway.", ja: "「システム設定」の「プライバシーとセキュリティ」を開きます。下のほうの「このまま開く」を押します。", do: async (h) => { await h.look(null); await h.page.evaluate("go('settings')"); await h.wait(1.8); await h.press("#privacy"); await h.wait(1.2); await h.look("#anyrow"); await h.wait(.8); await h.press("#anyway"); } },
      { en: "A window full of writing opens. That is normal. When it asks something, just press the Return key. It takes ten to thirty minutes, the first time only.", ja: "文字だけの画面が開きますが、そのままで大丈夫です。何か聞かれたら、returnキーを押します。10分から30分かかるのは、初めの1回だけです。", say: { ja: "文字だけの画面が開きますが、そのままで大丈夫です。何か聞かれたら、リターンキーを押します。10分から30分かかるのは、初めの1回だけです。" }, do: async (h) => { await h.look(null); } },
      { en: "That's it. Keep that folder, because it is the program. Next time, open Lazycow Studio on your desktop.", ja: "これで完了です。さっきのフォルダは、消さないでください。次からは、デスクトップの「Lazycow Studio」を開きます。", say: { ja: "これで完了です。さっきのフォルダは、消さないでください。次からは、デスクトップの、レイジーカウ・スタジオを開きます。" }, do: async (h) => { await h.page.evaluate("go('done')"); await h.wait(1.6); await h.point("#icon"); } },
    ] },
  { id: "add", color: "#6fdc8c", fresh: true, start: at("footage/sources"),
    title: { en: "Bring in your videos", ja: "動画を入れる" }, next: { en: "Next: make your first video", ja: "次は、最初の動画を作ります" },
    // Folders everybody has, in place of this computer's own drives. HOWTO_CLIPS is the folder that plays "Videos".
    roots: (_v, lang) => [{ path: "C:/Users/Public/Pictures", label: lang === "ja" ? "ピクチャ" : "Pictures", kind: "home" }, { path: process.env.HOWTO_CLIPS || "C:/Users/Public/Videos", label: lang === "ja" ? "ビデオ" : "Videos", kind: "home" }, { path: "C:/Users/Public/Downloads", label: lang === "ja" ? "ダウンロード" : "Downloads", kind: "home" }],
    steps: [
      { en: "This is Lazycow. First, it needs some of your videos.", ja: "Lazycowの画面です。まず、動画を入れましょう。", say: { ja: "レイジーカウの画面です。まず、動画を入れましょう。" } },
      { en: "Press Choose a folder.", ja: "「フォルダを選ぶ」を押します。", do: async (h) => { await h.wait(.4); await h.press("[data-pickfolder]"); } },
      { en: "These are the folders on your computer. Press Videos, and then the folder you want.", ja: "パソコンの中のフォルダです。「ビデオ」を押して、使いたいフォルダを押します。", do: async (h) => { await h.wait(1.6); await h.press("[data-fsgo^='V']"); await h.wait(1); await h.press(".pk-dirs button"); } },
      { en: "Press Choose this folder, and then Add folder.", ja: "「このフォルダを選ぶ」を押して、「フォルダを追加」を押します。", do: async (h) => { await h.press("#fsDiscover"); const add = h.at("#fsInclude:not([disabled])"); await add.waitFor(); await h.wait(.7);
        for (let k = 0; k < 3 && await add.count(); k++) { await h.press(add); await h.wait(1); } } },  // the list may be drawn again under the pointer
      { en: "Now the cow looks at every video, and remembers what is in it. Your videos stay where they are.", ja: "牛が1本ずつ見て、何が映っているかを覚えます。動画は、元の場所に残ったままです。", do: async (h) => { await h.look(null); await h.wait(3); await h.cut(async () => { await h.idle((/** @type {any} */ o) => (o.library?.videos || 0) >= 16); await h.page.goto(`${h.base}/#/footage/library`); await h.page.waitForTimeout(2500); }); } },
      { en: "Looking for one? Type what is in it. Fire, for example.", ja: "探すときは、映っているものを書きます。たとえば「焚き火」。", do: async (h) => { await h.type("#footQ", h.lang === "ja" ? "焚き火" : "fire"); await h.wait(1.5); } },
      { en: "Are they still on your phone? Then go to Add footage, and press From my phone.", ja: "まだスマホの中ですか？そのときは「素材を追加」の「スマホから」を押します。", do: async (h) => { await h.press("a[href='#/footage/sources']"); await h.wait(.5); await h.press("[data-fromphone]"); } },
      { en: "Point the phone's camera at this square. Choose your videos on the phone, and they arrive here.", ja: "スマホのカメラを、このQRコードに向けます。スマホで動画を選ぶと、ここに届きます。", do: async (h) => { await h.look("#fpBox"); } },
    ] },
  { id: "make", color: "#ff9eb8", start: at("home"),
    title: { en: "Make your first video", ja: "最初の動画を作る" }, next: { en: "Next: watch it, and say yes", ja: "次は、見て、OKを出します" },
    steps: [
      { en: "Your videos are in. Now the cow makes something out of them.", ja: "動画が入りました。ここから、牛が1本の動画を作ります。" },
      { en: "What is it about? This one is a small inn, so I press Guesthouse.", ja: "何の動画ですか？ここは小さな宿なので「宿・ゲストハウス」を押します。", do: async (h) => { await h.look(".fj, .hm-storyrow"); await h.wait(1.8); await h.press("[data-starter='guesthouse']"); await h.wait(1.2); } },
      { en: "That is all. The cow starts to make a reel: a short, upright video for the phone.", ja: "押すのは、これだけです。牛がリールを作りはじめます。スマホ用の、短い縦の動画のことです。", do: async (h) => { await h.look(".fj"); } },
      { en: "It picks the best moments, and adds words and music. That takes about ten minutes. Have a cup of tea.", ja: "いい場面を選び、言葉と音楽をつけます。10分ほどかかるので、お茶でもどうぞ。", do: async (h) => { await h.page.goto(`${h.base}/#/home`); await h.wait(1.5); await h.look(".fj"); await h.wait(4); await h.cut(async () => { await h.idle((/** @type {any} */ o) => o.reels.some((/** @type {any} */ r) => !r.house && r.rendered)); await h.page.reload(); await h.page.waitForTimeout(2500); }); } },
      { en: "And there it is: your first video.", ja: "できました。最初の動画です。", do: async (h) => { await h.look(".fj"); } },
    ] },
  { id: "watch", color: "#ffd23f", start: at("review"), settle: 3000,
    title: { en: "Watch it, and say yes", ja: "見て、OKを出す" }, next: { en: "Next: put it out", ja: "次は、投稿します" },
    steps: [
      { en: "A finished video waits for you here, in Review. Press it, to watch it.", ja: "できた動画は「確認」で待っています。押すと、再生します。", do: async (h) => { await h.wait(1.5); await h.press("[data-revplay]"); await h.look(".rvvid"); await h.wait(8); } },
      { en: "Would you like other words? Press a picture.", ja: "言葉を変えたいときは、写真を押します。", do: async (h) => { await h.look(null); await h.press("[data-sbshot='1']"); } },
      { en: "Write your own words, and press Use these words.", ja: "ご自分の言葉を書いて「この言葉にする」を押します。", do: async (h) => { await h.look("[data-sbsay]"); await h.press("#sbWords"); await h.page.keyboard.press("Control+A"); await h.page.keyboard.type(h.lang === "ja" ? "朝ごはんは、\n火のそばで。" : "Breakfast\nby the fire.", { delay: 70 }); await h.wait(.4); await h.press("[data-sbsay] button[type='submit']"); } },
      { en: "The cow makes the video again, with your words in it.", ja: "牛が、その言葉でもう一度作り直します。", do: async (h) => { await h.look(null); await h.wait(2.2); await h.cut(async () => { await h.page.waitForTimeout(4000); await h.idle(); await h.page.goto(`${h.base}/#/review`); await h.page.reload(); await h.page.waitForTimeout(3500); }); } },
      { en: "There they are. If you like it, press Approve. If not, press Reject, and it stays at home.", ja: "言葉が新しくなりました。気に入ったら「承認」。気に入らなければ「却下」で、どこにも出ません。", do: async (h) => { await h.press("[data-revplay]"); await h.look(".rvvid"); await h.wait(4.2); await h.look(null); await h.point("[data-revok]"); await h.wait(2.2); await h.point("[data-tdrej]"); await h.wait(1.5); } },
      { en: "Nothing ever goes out without your yes.", ja: "「承認」を押さないかぎり、動画が外に出ることはありません。", do: async (h) => { await h.press("[data-revok]"); } },
    ] },
  { id: "post", color: "#7cc0ff", start: at("home"), settle: 2500,
    title: { en: "Put it out", ja: "投稿する" }, next: { en: "Next: ten minutes a week", ja: "次は、週に10分のお世話" },
    steps: [
      { en: "You said yes. Now people can see it. There are two ways.", ja: "OKを出しました。あとは、見ていただくだけです。方法は2つあります。", do: async (h) => { await h.look(".fj"); } },
      { en: "The easy one: press Send to my phone.", ja: "かんたんなほうは「スマホに送る」です。", do: async (h) => { await h.press("[data-fjphone]"); } },
      { en: "Point the phone's camera at the square, save the video, and post it in the app you always use.", ja: "スマホのカメラをQRコードに向けて、動画を保存します。あとは、いつものアプリで投稿します。", do: async (h) => { await h.look("#fpBox"); } },
      { en: "The other way: on YouTube, Facebook and a few more, the studio posts for you. Press Connect an account.", ja: "もう1つは、おまかせ。YouTubeやFacebookなどは、スタジオが投稿します。「アカウントをつなぐ」を押します。", do: async (h) => { await h.press(".fp-box .primary"); await h.look(null); await h.press(".fj a[href='#/accounts']"); } },
      { en: "Choose one. The page shows you each step.", ja: "1つ選びます。つなぎ方は、画面が1つずつ教えてくれます。", do: async (h) => { await h.wait(1); await h.press("text=YouTube"); await h.wait(.6); } },
      { en: "After that, every video you say yes to gets a day and a time. You see them all in Post.", ja: "そのあとは、OKを出した動画に日と時間が決まります。「投稿」のページで全部見られます。", do: async (h) => { await h.press(".topnav [data-page='posting']"); await h.wait(.6); if (await h.page.locator("[data-pobyhand]").first().isVisible()) { await h.press("[data-pobyhand]"); await h.wait(.6); } await h.point("#lnWeek :text-is('YouTube')"); await h.wait(1.5); await h.look(null); } },
    ] },
  { id: "week", color: "#c0a6ff", start: at("pasture"), settle: 2500,
    title: { en: "Ten minutes a week", ja: "週に10分だけ" }, next: { en: "Now it's your turn", ja: "さあ、あなたの番です" },
    steps: [
      { en: "This is your pasture. Every clip you film is a flower, and every video builds the barn.", ja: "ここは、あなたの「まきば」です。撮った動画は花になり、できた動画で納屋が建ちます。" },
      { en: "There are three small goals each week: film a little, make one video, and send it out.", ja: "目標は、毎週3つだけです。少し撮る、1本作る、1本出す。", do: async (h) => { await h.look(".gm-panel"); } },
      { en: "Too much? Press minus. The goals are yours.", ja: "多すぎるときは「−」を押します。目標の数は、ご自分で決められます。", say: { ja: "多すぎるときは、マイナスを押します。目標の数は、ご自分で決められます。" }, do: async (h) => { await h.press("[data-gmsize='film']"); } },
      { en: "Choose a day to film. It stays here, so you do not forget.", ja: "撮る日を決めておきます。ここに出るので、忘れません。", do: async (h) => { await h.press(".gm-tabs [data-gmtab='plan']"); } },
      { en: "And if you make something, the cow gets something new to wear.", ja: "動画ができると、牛の着るものが増えます。", do: async (h) => { await h.press(".gm-tabs [data-gmtab='wear']"); await h.wait(.6); await h.press("[data-gmwear='straw']"); await h.look(null); } },
      { en: "Missed a week? Nothing is lost. Come back when you like.", ja: "1週間休んでも、なにも減りません。またいつでもどうぞ。", do: async (h) => { await h.look(null); } },
    ] },
];

/** Films that are not on the web page's guide (test/guide.test.mjs holds FILMS to it): made with --only <id>, in a brand-new studio whose
 *  Claude Code is signed in. `thinks` leaves out the seconds the answer took, after a look at the dots. */
const until = async (/** @type {any} */ h, /** @type {string} */ js) => { for (let k = 0; k < 450; k++) { if (await h.page.evaluate(js).catch(() => false)) return; await h.page.waitForTimeout(200); } throw new Error("The page did not get there: " + js); };  // the page allows no eval, which waitForFunction needs
const thinks = async (/** @type {any} */ h) => { await h.wait(1.1); await h.cut(async () => { await until(h, "!document.querySelector('.cv-talk .dots') && !cv.busy"); await h.page.waitForTimeout(300); }); };
const opt = (/** @type {any} */ h, /** @type {string} */ en, /** @type {string} */ ja) => h.press(`.cv-opts [data-cvpick="${h.lang === "ja" ? ja : en}"]`);
/** @type {(typeof FILMS[number] & { later?: { en: string, ja: string }, who?: { en: string, ja: string } })[]} */
export const MORE = [
  { id: "setup", color: "#7cc0ff", fresh: true, start: at("home"), settle: 3500, later: { en: "A few seconds later", ja: "数秒後" },
    who: { en: "Slow Rails is a made-up channel.", ja: "Slow Railsは架空のチャンネルです。" },
    title: { en: "One chat sets up your studio", ja: "おしゃべりで、設定が終わる" }, next: { en: "Next: bring in your videos", ja: "次は、動画を入れます" },
    steps: [
      { en: "A new studio is empty, and there are about thirty things to set. You don't have to find them. It asks you.", ja: "新しいスタジオは、からっぽです。決めることは30ほどありますが、探さなくて大丈夫。スタジオのほうから聞いてきます。" },
      { en: "First: what kind of videos? An advert, a lesson, a vlog, a DJ set. Slow Rails is about train trips, so I press Vlog, and Travel.", ja: "まず、どんな動画ですか？広告、レッスン、Vlog、DJ。ここは列車の旅なので、「Vlog」と「旅・観光」を押します。", say: { ja: "まず、どんな動画ですか？広告、レッスン、ブイログ、ディージェー。ここは列車の旅なので、ブイログと、旅・観光を押します。" }, do: async (h) => { await h.look(".cv-opts"); await h.wait(4); await h.press(`#cv [data-vktab="feel"]`); await h.wait(.6); await opt(h, "Vlog", "Vlog"); await opt(h, "Travel", "旅・観光"); await h.wait(.6); } },
      { en: "This choice changes how each video is cut, how it sounds, and how it uses words.", ja: "ここで選んだものが、動画のつなぎ方、音、言葉の入れ方まで決めます。", do: async (h) => { await h.look(null); await h.press("[data-cvpicked]"); await thinks(h); } },
      { en: "Then I say what it is about, in my own words.", ja: "次に、何の動画かを、自分の言葉で書きます。", do: async (h) => { await h.type("#cvSay", h.lang === "ja" ? "チューリヒから、列車でめぐる週末の旅。チャンネル名は Slow Rails です" : "Weekend trips by train from Zurich. The channel is called Slow Rails."); await h.page.keyboard.press("Enter"); await thinks(h); } },
      { en: "One sentence, and it has the name, the subject, and a first idea for a video. The little studio is built while you talk.", ja: "ひとことで、名前と、テーマと、最初の動画の案まで決まりました。話すたびに、小さなスタジオが建っていきます。" },
      { en: "Where, and how often? YouTube and Instagram, two a week. And never a price.", ja: "どこに、どのくらい？YouTubeとInstagramに、週2本。値段は書かない。", say: { ja: "どこに、どのくらい？ユーチューブとインスタグラムに、週に2本。値段は書かない。" }, do: async (h) => { await h.type("#cvSay", h.lang === "ja" ? "YouTubeとInstagramに週2本。値段は書かないで" : "YouTube and Instagram, two a week, no prices"); await h.page.keyboard.press("Enter"); await thinks(h);
        await h.cut(async () => { for (let k = 0; k < 8 && !(await h.page.locator("[data-spgo]:visible").count()); k++) { await h.page.locator(".cv-quick button:visible").last().click(); await h.page.waitForTimeout(400); await until(h, "!document.querySelector('.cv-talk .dots') && !cv.busy"); await h.page.waitForTimeout(500); } }); } },
      { en: "Nothing has changed yet. Here is the list, before and after. Take the tick away from anything you don't like.", ja: "まだ何も変わっていません。変わるところが、前と後で並びます。いやなものは、チェックを外します。", do: async (h) => { await h.wait(.6); await h.look("[data-sprow]"); await h.wait(3); await h.look(null); } },
      { en: "Then press Set it up.", ja: "そして「設定する」を押します。", do: async (h) => { await h.press("[data-spgo]"); await h.wait(1.5); await h.cut(async () => { await until(h, "!document.querySelector('dialog[open]')").catch(() => {}); await h.page.waitForTimeout(1500); if (await h.page.locator("dialog[open]").count()) await h.page.locator("[data-cvclose]:visible").first().click().catch(() => {}); await h.page.goto(`${h.base}/#/home`); await h.page.locator(".hm-next").waitFor({ state: "visible", timeout: 60000 }); await h.page.waitForTimeout(1500); }); } },
      { en: "And it tells you what to do next: the shots to film, for your first video. Changed your mind? Undo all is in Settings.", ja: "次にすることも、教えてくれます。最初の動画のために撮るのは、これだけ。気が変わったら、設定の「すべて元に戻す」で戻せます。", do: async (h) => { await h.look(".hm-next"); } },
    ] },
];
