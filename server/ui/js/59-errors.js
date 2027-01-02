/* ---------- What went wrong, and what to do about it ----------
   The API speaks to programs ("slug is missing or not right: POST …"), Node and Python speak to programmers (ENOENT,
   KeyError). A person who presses a button gets a sentence that says what to do next; apiSend (00-core.js) keeps the
   first text as err.raw. A sentence that was written for people passes as it is. */
Object.assign(I18N.en, {
  "er.reload": "The studio did not understand that press. Reload the page, then try again.", "er.field": "Check the {f}: {r}",
  "er.changed": "This video changed after you opened it. Watch it again, then decide.",
  "er.gone": "That is no longer here: it was changed or removed. Reload the page to see what is there now.",
  "er.own": "The studio takes presses only from its own page. Close this tab and open the studio again.",
  "er.full": "The disk is full. Free some space, then try again.", "er.locked": "Another program is using a file the studio needs{f}. Close it there, then try again.",
  "er.nofolder": "There is no folder at {f}. Check the path, or press Choose a folder.",
  "er.nofile": "A file is missing{f}: it was moved, renamed or deleted. Put it back, then try again.",
  "er.tool": "A program the studio needs is missing. Close the studio and double-click Start Lazycow: it installs what is missing.",
  "er.net": "The studio could not reach the other service. Check the internet connection, then try again.",
  "er.few": "Only {n} of your clips fit this video, and it needs 4. Footage shows which clips are left out, and lets them in.", "er.fewlong": "Only {n} of your clips are {s} seconds or longer and fit this video. Film a few slow, steady shots, or pick the short kind.",
  "er.broke": "That did not work, and the studio does not know why. Try again. If it happens twice, restart the studio.",
});
Object.assign(I18N.ja, {
  "er.reload": "この操作を読み取れませんでした。ページを再読み込みして、もう一度お試しください。", "er.field": "{f}を確認してください：{r}",
  "er.changed": "開いたあとに動画が変わりました。もう一度見てから決めてください。",
  "er.gone": "もうここにはありません（変更または削除されました）。ページを再読み込みすると、今あるものが見られます。",
  "er.own": "スタジオは自分のページからの操作だけを受け付けます。このタブを閉じて、スタジオを開き直してください。",
  "er.full": "ディスクがいっぱいです。空きを作ってから、もう一度お試しください。", "er.locked": "必要なファイル{f}をほかのアプリが使っています。そのアプリで閉じてから、もう一度お試しください。",
  "er.nofolder": "{f} というフォルダはありません。場所を確かめるか、「フォルダを選ぶ」を押してください。",
  "er.nofile": "ファイル{f}が見つかりません（移動・名前の変更・削除）。元に戻してから、もう一度お試しください。",
  "er.tool": "スタジオに必要なプログラムが見つかりません。スタジオを閉じて「Start Lazycow」をダブルクリックすると、足りないものが入ります。",
  "er.net": "相手のサービスにつながりませんでした。インターネット接続を確認して、もう一度お試しください。",
  "er.few": "この動画に合うクリップは{n}本で、4本必要です。使っていないクリップは「素材」で見られ、そこから使うこともできます。", "er.fewlong": "この動画に合う{s}秒以上のクリップは{n}本だけです。ゆっくり動かさずに撮った長めのクリップを足すか、短い動画を選んでください。",
  "er.broke": "うまくいきませんでした。原因は分かっていません。もう一度お試しください。2回続いたら、スタジオを再起動してください。",
});
/* What a field is called on the page, where its own name says too little. */
var ER_FIELDS = { lengths: ["minutes", "分数"], minutes: ["minutes", "分数"], days: ["number of days", "日数"], month: ["month", "月"], start: ["date", "日付"], from: ["date or folder", "日付かフォルダ"], startAt: ["time", "時刻"], at: ["time", "時刻"], time: ["time", "時刻"],
  title: ["title", "タイトル"], titles: ["titles", "タイトル"], url: ["link", "リンク"], link: ["link", "リンク"], kitUrl: ["link", "リンク"], path: ["folder", "フォルダ"], folder: ["folder", "フォルダ"], template: ["folder", "フォルダ"], line: ["line", "セリフ"], text: ["text", "文章"],
  hook: ["headline", "見出し"], speed: ["speed", "速さ"], place: ["place", "場所"], tags: ["hashtags", "ハッシュタグ"], shots: ["list of shots", "撮るもの"], clips: ["clips", "クリップ"], countries: ["countries", "国"], csv: ["file", "ファイル"], files: ["files", "ファイル"], usd: ["amount", "金額"],
  friends: ["number of friends", "友だちの数"], overCap: ["number of posts", "投稿数"], everyDays: ["number of days", "日数"], perRun: ["number of clips", "クリップ数"], key: ["key", "キー"], name: ["name", "名前"] };
/* A rule only the page itself can break: a list, an address of the API, a switch. The person cannot put that right. */
var ER_MACHINE = /\/api\/|\b(GET|POST) |true or false|\bone (or more )?of\b|\ba list (of|such)\b|\ban object\b|[{}]|\bunknown\b|not a field|\bJSON object\b|\bas JSON\b/, ER_IDS = /^(slugs?|ids?|n|do|set|action|script|into|networks?|provider|status|kind|which|what|account|engine|preset|style|format|privacy|model|lang)$/;
/** @param {any} msg what the server said @param {number} [status] */
function plainError(msg, status = 0) {
  let m = String(msg || "").trim();
  const at = /['"]([^'"]*[\\/][^'"]+)['"]/.exec(m)?.[1]?.split(/[\\/]/).filter(Boolean).pop(), f = at ? (lang === "ja" ? `「${at}」` : ` (${at})`) : "";
  const dir = /^(?:ValueError: )?not a folder: (.+)$/.exec(m)?.[1]; if (dir) return tr("er.nofolder", { f: dir });
  if (/^(TypeError: )?(Failed to fetch|Load failed|NetworkError\b)/.test(m)) return tr("sys.noserver");
  if (/could not start Python|\bspawn\b.*\bENOENT\b/.test(m)) return tr("er.tool");
  if (/\bENOSPC\b|\[Errno 28\]|\[WinError 112\]/.test(m)) return tr("er.full");
  if (/\b(EBUSY|EPERM|EACCES)\b|\[Errno 13\]|\[WinError (5|32|33)\]/.test(m)) return tr("er.locked", { f });
  if (/\bENOENT\b|\[Errno 2\]|\[WinError [23]\]/.test(m)) return tr("er.nofile", { f });
  if (/\b(ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|ETIMEDOUT)\b|^(TypeError: )?fetch failed|<?urlopen error|getaddrinfo|Max retries exceeded|\[WinError 100\d\d\]/.test(m)) return tr("er.net");
  const few = /^(?:RuntimeError: )?only (\d+) (?:usable assets? for this theme|clips of ([\d.]+) s or longer suit this theme)/.exec(m);
  if (few) return tr(few[2] ? "er.fewlong" : "er.few", { n: few[1], s: few[2] });
  m = m.replace(/^KeyError: (['"])(\S+ \S+ .+)\1$/, "$2");  // Python puts a sentence given to KeyError in quotes
  if (!m || /^(HTTP )?\d{3}$/.test(m) || /^\s*<(!doctype|html)/i.test(m) || /Traceback \(most recent|Cannot read propert|is not a function|is not defined|\b(Key|Type|Index|Name|Attribute|Reference|Syntax)Error\b|^(Expecting value|Extra data|Unexpected token|Unexpected end of JSON)\b/.test(m)) return tr("er.broke");
  if (/^no such route\b/.test(m)) return tr("sys.oldserver");
  if (/only answers its own page/.test(m)) return tr("er.own");
  if (/^no such [a-z ]+$/.test(m)) return tr("er.gone");
  if (/^This video changed after it was opened/.test(m)) return tr("er.changed");
  m = m.replace(/^(?:\w+\.)*\w*(?:Error|Exception): (?=\S)/, "");  // "studio.shot.ShotError: …" keeps its sentence only
  if (status !== 400) return m;
  if (/ is missing or not right: /.test(m) || /^[a-z][A-Za-z]*(, [a-z]+)*( (and|or) [a-z]+)*( \(.*\))?$/.test(m) || /^folder path( and mode)?$|^(id|name|limit|force|slug) (and|is|must) /.test(m)) return tr("er.reload");
  const [, name, rule] = /^([a-z][A-Za-z]*): (.+)$/s.exec(m) || [];
  if (!name) return m;
  if (ER_IDS.test(name) || ER_MACHINE.test(rule)) return tr("er.reload");
  const own = ER_FIELDS[name];
  return own ? tr("er.field", { f: own[lang === "ja" ? 1 : 0], r: rule }) : rule[0].toUpperCase() + rule.slice(1);
}
