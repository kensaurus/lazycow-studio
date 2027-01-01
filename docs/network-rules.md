# How each network is posted, and what its rules say

Lazycow Studio reaches a network in one of three ways:

- **The studio posts it.** It uses the network's own sign-in and API, the way the network invites apps to post.
- **You post it.** The studio saves the reel and its words, ready to post. It shows them in Posting, sends them to your phone if you like (a QR code), and reminds you at the time. You press Post on the network yourself.
- **Your Chrome posts it.** For networks with no posting API the studio can use, a helper fills in the network's own scheduler in your signed-in Chrome ([docs/helper.md](helper.md)). It rehearses first and refuses to send when the site shows a different date or text.

The third way drives a website with a script. Several networks forbid that in their terms. Lazycow does not offer it for X. For the others it is **off on a new install**. You can turn it on per network in **Settings › Accounts**; the switch quotes that network's rule, and you use it at your own risk.

| Network | How the studio reaches it | What the network says | Default on a new install |
|---|---|---|---|
| YouTube Shorts | The studio posts it (YouTube Data API). YouTube holds the scheduled time, so your computer can be off. | Uploads through the API are what the API is for. Realistic AI-made or AI-altered picture or sound must be disclosed; the studio sets `status.containsSyntheticMedia` on a reel that used an AI helper that makes picture or voice ([YouTube Data API](https://developers.google.com/youtube/v3/docs/videos), [YouTube help](https://support.google.com/youtube/answer/14328491)). | On, once you connect your own Google project. |
| Facebook Page | The studio posts it at its time (Graph API, your own Meta app), so this computer must be on then: reels uploaded days ahead with Facebook's own schedule reached almost no one in our test. | Posting through the Graph API is allowed for Pages you manage. | On, once you connect. |
| Instagram | Stories: the studio posts them through the Facebook connection (Graph API, `media_type=STORIES`). Reels to the feed: off until you switch them on, because many accounts are run by someone else. | Stories expire after 24 hours ([Meta](https://developers.facebook.com/docs/instagram-platform/content-publishing)). Instagram recommends only the original when it finds identical content ([Instagram](https://creators.instagram.com/recommendations-and-originality)). | Stories on once connected; feed Reels off. |
| Bluesky | The studio posts it (AT Protocol, an app password). | Automated accounts should not reply to people who did not ask; the studio never replies by itself on Bluesky. | On, once connected. |
| Mastodon | The studio posts it at its time, with a token from your own server. | Each server sets its own rules: read them on its About page. | On, once connected. |
| Threads | You post it. | | You post it. |
| Webhook | The studio hands the video to an address of yours. | The rules of whatever you connect behind it apply. | Off until you give an address. |
| X | **You post it**, or the studio posts it through X's paid API once you [connect it](integrations.md#x). | X's automation rules forbid "non-API-based forms of automation, such as scripting the X website" and warn this may lead to permanent suspension ([X automation rules](https://help.x.com/en/rules-and-policies/x-automation)). | You post it. Your Chrome never opens X, neither to post nor to read view counts. |
| TikTok | You post it, or your Chrome posts it if you turn that on. | TikTok's terms forbid using automated scripts to collect information from or otherwise interact with the service ([TikTok terms](https://www.tiktok.com/legal/page/row/terms-of-service/en)). TikTok's Content Posting API needs an audited app. | You post it. |
| LinkedIn | You post it, or your Chrome posts it if you turn that on. | LinkedIn's User Agreement forbids "bots or other unauthorized automated methods" ([LinkedIn](https://www.linkedin.com/legal/user-agreement), section 8.2). | You post it. |
| Pinterest | You post it, or your Chrome posts it if you turn that on. | Pinterest's terms forbid accessing it "by using automated means" without its permission ([Pinterest](https://policy.pinterest.com/en/terms-of-service)). Pinterest has an API for approved apps. | You post it. |
| Google Maps (Business Profile) | You post it, or your Chrome posts it if you turn that on. | Google offers posts through the Business Profile API to approved projects; that API has no scheduled time ([Google](https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts/create)). | You post it. |
| LINE Official Account | You post it, or your Chrome books the broadcast if you turn that on. | A broadcast to all friends counts one message per friend. The free plan in Japan includes 200 messages a month ([LINE](https://developers.line.biz/en/docs/messaging-api/pricing/)); the studio shows how many a booking will use before it books. | You post it. |
| 小红书 (Xiaohongshu) | You post it. | | You post it. |

## What the studio does to keep an account in good standing

- **Your Chrome reads view counts only where you turn that on** (TikTok, LinkedIn, Pinterest, Google Maps: Settings › Accounts). The rules above cover
  reading by script too. Until 0.73.0 a linked Chrome read them, and X, by itself every hour; that was wrong, and X reading is gone.
- **One post per network per day at most**, and five a week (Monday to Sunday).
- **A clip in no more than three posted reels in 90 days**, and no headline twice on one network within 30 days. YouTube does not pay for videos it calls mass-produced or repetitive ([YouTube](https://support.google.com/youtube/answer/1311392)).
- **A network has to earn its place.** A network with ten or more posts in 30 days and almost no views is paused, with one line saying why. It is booked again when a post there is seen.
- **Faces are blurred** in footage of people who have not agreed to be filmed, and a reel with people waits for your consent tick before it can be approved.

This page is not legal advice, and terms change. Read each network's current terms before you rely on any of this. The links above were checked on 30 November 2026.
