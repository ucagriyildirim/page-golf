# Page Golf

Play mini golf on any web page. **[Try it here](https://ucagriyildirim.github.io/page-golf/)**

![A ball bouncing off paragraphs and dropping into a link](docs/demo.gif)

The page you are reading becomes the course:

| On the page | On the course |
|---|---|
| Text | Walls |
| Pictures | Sand, the ball slows down |
| Buttons and form fields | Bumpers |
| Links | Holes |

Pull the ball back, aim, let go. Five holes, with a par for each one. Press Esc to quit and the page is back as it was.

## Play on any site

Open the [demo page](https://ucagriyildirim.github.io/page-golf/), drag the **Page Golf** link to your bookmarks bar, then click it on any page.

The holes are picked so that the ball can always reach them: before you start, the game floods the page from the tee and only uses links it can get to.

## Add it to your own site

```html
<script src="golf.js"></script>
<button onclick="golf()">Bored? Play golf</button>
```

It works well on a 404 page. One file, nothing to install, no dependencies.

`golf()` takes a few options:

| Option | Default | What it does |
|---|---|---|
| `holes` | `5` | How many holes to play |
| `lang` | the page's language | `"en"` or `"tr"` |
| `onquit` | none | Called when the player leaves |

## Good to know

- Everything runs in your browser. Nothing is sent anywhere.
- Your page is not changed. The game draws on top and removes itself when you quit.
- Dark pages get a night course.
- Menus pinned to the window are not part of the course.
- Dropping the ball into a link does not open it.
- Some browsers block bookmarklets on sites with a strict security policy.
- Pages that are one solid wall of text may not have five reachable links. You get fewer holes.

## License

MIT. The demo page uses the font Familjen Grotesk, under the [SIL Open Font License](FONT-LICENSE.txt).

Made by Cagri Yildirim.
